import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { BaseLayout } from '../components/layout/BaseLayout';
import { ViewerHeader } from '../components/viewer/ViewerHeader';
import { ViewerFooter } from '../components/viewer/ViewerFooter';
import type { TemplateDoc, OverlayItem, Attachment } from '../types';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/pdf';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { PDF_BOUNDARY } from '../lib/boundaryUtils';

// ===== A4 비율 기준 (에디터와 동일) =====
const DESIGN_RATIO = PDF_BOUNDARY.height / PDF_BOUNDARY.width; // 736/520
const BASE_W = 720;
const BASE_H = Math.round(BASE_W * DESIGN_RATIO);

// JSON용 LogicalPage 타입
type LogicalPage = {
  page: number;
  width: number;
  height: number;
  isChange?: 'Y' | 'N';
  components?: Array<
    Partial<OverlayItem> & {
      x?: number;
      y?: number;
      width?: number;
      height?: number;
      value?: string;
    }
  >;
  /** 1-based 실제 PDF 페이지, <=0 또는 생략이면 가상페이지 */
  pdfPageNo?: number;
  attachments?: Attachment[];
};

// 프레임 안에 페이지를 aspect-fit
function getPageFit(
  viewportW: number,
  viewportH: number,
  BW: number,
  BH: number
) {
  const s = Math.min(BW / viewportW, BH / viewportH);
  const drawW = viewportW * s;
  const drawH = viewportH * s;
  const offsetX = (BW - drawW) / 2;
  const offsetY = (BH - drawH) / 2;
  return { drawW, drawH, offsetX, offsetY };
}

// 페이지 방향에 따라 카드 프레임 선택 (가로 페이지면 프레임도 가로)
function pickFrameForPage(viewW: number, viewH: number) {
  const isLandscape = viewW > viewH;
  return {
    w: isLandscape ? BASE_H : BASE_W,
    h: isLandscape ? BASE_W : BASE_H,
  };
}

export function ViewerPage() {
  // ===== 파일/상태 =====
  const [currentFile, setCurrentFile] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<string | undefined>(undefined);
  const [zoomLevel, setZoomLevel] = useState(100); // 25 ~ 100%

  // pdf.js 상태
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [pdfNumPages, setPdfNumPages] = useState(0);

  // 템플릿 논리페이지 / 오버레이
  const [vPages, setVPages] = useState<LogicalPage[] | null>(null);
  const [overlaysByPage, setOverlaysByPage] = useState<
    Record<number, OverlayItem[]>
  >({});

  // 네비
  const totalPages = vPages && vPages.length > 0 ? vPages.length : pdfNumPages;
  const [page, setPage] = useState(1);

  // 캔버스 / 렌더
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  const [fit, setFit] = useState({
    drawW: BASE_W,
    drawH: BASE_H,
    offsetX: 0,
    offsetY: 0,
  });

  // 현재 페이지 카드 프레임 (가로/세로에 따라 바뀜)
  const [frame, setFrame] = useState<{ w: number; h: number }>({
    w: BASE_W,
    h: BASE_H,
  });

  // 헤더 / 푸터 / 센터 높이 측정 (에디터와 동일 컨셉)
  const headerRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const centerRef = useRef<HTMLDivElement | null>(null);
  const [pageScale, setPageScale] = useState(1);

  // ===== pdf.js 워커 =====
  useEffect(() => {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerSrc;
  }, []);

  // ===== PDF 로드 =====
  useEffect(() => {
    let mounted = true;
    const url = fileUrl ?? '/sample_pdf/sample-1mb.pdf';

    (async () => {
      try {
        const loadingTask = (pdfjsLib as any).getDocument(url);
        const pdf: PDFDocumentProxy = await loadingTask.promise;
        if (!mounted) return;
        setDoc(pdf);
        setPdfNumPages(pdf.numPages);
        setPage(1);
        // PDF 교체 시 템플릿 상태 초기화
        setVPages(null);
        setOverlaysByPage({});
      } catch (e) {
        console.error('[ViewerPage] PDF load error', e);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [fileUrl]);

  // ===== 현재 페이지 렌더링 (가로/세로 프레임 + Aspect-Fit) =====
  useEffect(() => {
    if (!doc) return;
    const p = Math.min(Math.max(page, 1), totalPages);

    const render = async () => {
      try {
        renderTaskRef.current?.cancel();
      } catch (err) {
        console.warn('[ViewerPage] renderTask cancel error', err);
      }
      renderTaskRef.current = null;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const hasVP = Array.isArray(vPages) && vPages.length > 0;
      const lp = hasVP ? vPages![p - 1] : undefined;
      const mappedNo =
        lp && typeof lp.pdfPageNo === 'number' && lp.pdfPageNo > 0
          ? Math.min(Math.max(1, lp.pdfPageNo), doc.numPages)
          : null;
      const isVirtual = hasVP && !mappedNo;

      const dpr = window.devicePixelRatio || 1;

      if (!isVirtual) {
        // 실제 PDF 페이지 렌더
        const realNo = mappedNo ?? Math.min(Math.max(p, 1), doc.numPages);
        const pg: PDFPageProxy = await doc.getPage(realNo);
        const vp = pg.getViewport({ scale: 1 });

        const fr = pickFrameForPage(vp.width, vp.height);
        setFrame(fr);

        const f = getPageFit(vp.width, vp.height, fr.w, fr.h);
        setFit(f);

        canvas.style.width = `${fr.w}px`;
        canvas.style.height = `${fr.h}px`;
        canvas.width = Math.floor(fr.w * dpr);
        canvas.height = Math.floor(fr.h * dpr);

        const task: any = (pg as any).render({
          canvasContext: ctx,
          viewport: vp,
          transform: [
            (f.drawW / vp.width) * dpr,
            0,
            0,
            (f.drawH / vp.height) * dpr,
            f.offsetX * dpr,
            f.offsetY * dpr,
          ],
        });
        renderTaskRef.current = task;
        try {
          await task.promise;
        } catch (err) {
          console.warn('[ViewerPage] render cancelled or failed', err);
        } finally {
          renderTaskRef.current = null;
        }
      } else {
        // 가상 페이지 (흰 배경)
        const W = lp?.width || BASE_W;
        const H = lp?.height || BASE_H;

        const fr = pickFrameForPage(W, H);
        setFrame(fr);

        const f = getPageFit(W, H, fr.w, fr.h);
        setFit(f);

        canvas.style.width = `${fr.w}px`;
        canvas.style.height = `${fr.h}px`;
        canvas.width = Math.floor(fr.w * dpr);
        canvas.height = Math.floor(fr.h * dpr);

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, fr.w, fr.h);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, fr.w, fr.h);
        ctx.restore();
      }
    };

    void render();

    return () => {
      try {
        renderTaskRef.current?.cancel();
      } catch (err) {
        console.warn('[ViewerPage] renderTask cancel error (cleanup)', err);
      }
    };
  }, [doc, page, vPages, totalPages]);

  // ===== 스케일 계산 (에디터와 동일 컨셉, 프레임 크기에 맞춤) =====
  const recalcScale = useCallback(() => {
    const headerH = headerRef.current?.offsetHeight ?? 0;
    const footerH = footerRef.current?.offsetHeight ?? 0;
    const centerW = centerRef.current?.offsetWidth ?? window.innerWidth;

    const verticalPadding = 24; // 위아래 여유 (py-3 * 2)
    const horizontalPadding = 32; // 좌우 여유

    const availableH = window.innerHeight - headerH - footerH - verticalPadding;
    const availableW = centerW - horizontalPadding;

    const sH = availableH / frame.h;
    const sW = availableW / frame.w;

    const base = Math.min(1, Math.max(0.1, Math.min(sH, sW)));
    const zoomFactor = zoomLevel / 100;
    setPageScale(base * zoomFactor);
  }, [zoomLevel, frame.h, frame.w]);

  useLayoutEffect(() => {
    recalcScale();

    const onResize = () => recalcScale();
    window.addEventListener('resize', onResize);

    const ro = new ResizeObserver(() => recalcScale());
    if (headerRef.current) ro.observe(headerRef.current);
    if (footerRef.current) ro.observe(footerRef.current);
    if (centerRef.current) ro.observe(centerRef.current);

    requestAnimationFrame(() => recalcScale());

    return () => {
      window.removeEventListener('resize', onResize);
      ro.disconnect();
    };
  }, [recalcScale]);

  // ===== Header 줌 핸들러 =====
  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 10, 100));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 10, 25));

  // ===== 파일/JSON 선택 (뷰어 전용 버튼) =====
  const pickPdf = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return;
      setCurrentFile(f.name);
      setFileSize(`${(f.size / 1024 / 1024).toFixed(2)} MB`);
      setFileUrl(URL.createObjectURL(f));
    };
    input.click();
  };

  const pickJson = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        const json = JSON.parse(await f.text()) as TemplateDoc;

        const lp: LogicalPage[] = (json.pages || []).map((p, i) => ({
          page: Number(p.page) || i + 1,
          width: Number(p.width) || BASE_W,
          height: Number(p.height) || BASE_H,
          isChange: p.isChange === 'Y' ? 'Y' : 'N',
          components: p.components,
          pdfPageNo: typeof p.pdfPageNo === 'number' ? p.pdfPageNo : undefined,
          attachments: Array.isArray(p.attachments) ? p.attachments : [],
        }));
        setVPages(lp);

        const map: Record<number, OverlayItem[]> = {};
        lp.forEach(pg => {
          const W = pg.width || BASE_W;
          const H = pg.height || BASE_H;
          (pg.components ?? []).forEach((c, idx) => {
            const xPct = typeof c.xPct === 'number' ? c.xPct : (c.x ?? 0) / W;
            const yPct = typeof c.yPct === 'number' ? c.yPct : (c.y ?? 0) / H;
            const wPct =
              typeof c.wPct === 'number' ? c.wPct : (c.width ?? 0) / W;
            const hPct =
              typeof c.hPct === 'number' ? c.hPct : (c.height ?? 0) / H;
            (map[pg.page] ||= []).push({
              uid: `${c.type ?? 'textbox'}-${Date.now()}-${Math.random()}`,
              id: String(c.id ?? `${pg.page}-${idx + 1}`),
              type: (c.type as OverlayItem['type']) ?? 'textbox',
              page: pg.page,
              xPct: Math.max(0, Math.min(1, xPct)),
              yPct: Math.max(0, Math.min(1, yPct)),
              wPct: Math.max(0.01, Math.min(1, wPct)),
              hPct: Math.max(0.01, Math.min(1, hPct)),
              value: typeof c.value === 'string' ? c.value : '',
            });
          });
        });
        setOverlaysByPage(map);
        setPage(1);
      } catch (e) {
        console.error('[ViewerPage] 템플릿 로드 실패', e);
      }
    };
    input.click();
  };

  const overlays = overlaysByPage[page] || [];
  const attachments: Attachment[] = vPages?.[page - 1]?.attachments || [];
  const logicalSize = {
    w: vPages?.[page - 1]?.width || BASE_W,
    h: vPages?.[page - 1]?.height || BASE_H,
  };

  const scale = useMemo(() => pageScale, [pageScale]);

  // 카드 스타일 (에디터 카드와 비슷)
  const cardStyle: CSSProperties = {
    position: 'relative',
    width: frame.w,
    height: frame.h,
    background: '#ffffff',
    boxShadow: '0 4px 12px rgba(0,0,0,0.18)',
    borderRadius: 8,
    border: '1px solid rgba(148,163,184,0.6)',
  };

  // ===== 페이지 이동 (풋터 → ViewerPage) =====
  const handlePrevPage = () => {
    if (totalPages === 0) return;
    setPage(p => Math.max(1, p - 1));
  };

  const handleNextPage = () => {
    if (totalPages === 0) return;
    setPage(p => Math.min(totalPages, p + 1));
  };

  const handlePageChange = (target: number) => {
    if (totalPages === 0) return;
    const clamped = Math.min(Math.max(1, target), totalPages);
    setPage(clamped);
  };

  return (
    <BaseLayout>
      {/* 헤더 */}
      <div ref={headerRef}>
        <ViewerHeader
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          zoomLevel={zoomLevel}
          // 나머지 버튼은 일단 로그만
          onRotate={() => console.log('rotate')}
          onDownload={() => console.log('download')}
          onSearch={() => console.log('search')}
        />
      </div>

      {/* 가운데 영역 – 에디터와 비슷한 구조, 세로 스크롤 없음 */}
      <div ref={centerRef} className="flex flex-1 overflow-hidden bg-slate-100">
        <div className="flex flex-1 justify-center items-start overflow-hidden py-3">
          {/* 좌상단 PDF / JSON 버튼 */}
          <div className="absolute left-4 top-3 z-20 flex gap-2">
            <button
              onClick={pickPdf}
              className="px-3 py-1.5 rounded bg-emerald-600/90 text-white text-xs hover:bg-emerald-600"
            >
              PDF 불러오기
            </button>
            <button
              onClick={pickJson}
              className="px-3 py-1.5 rounded bg-emerald-600/90 text-white text-xs hover:bg-emerald-600"
            >
              JSON 불러오기
            </button>
          </div>

          {/* 페이지 카드 + 스케일 */}
          <div
            style={{
              width: frame.w,
              height: frame.h,
              transform: `scale(${scale})`,
              transformOrigin: 'top center',
            }}
          >
            {doc ? (
              <div style={cardStyle}>
                <canvas
                  ref={canvasRef}
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'block',
                    borderRadius: 8,
                  }}
                />

                {/* 오버레이/첨부 레이어 (뷰어용, 읽기 전용) */}
                <div
                  style={{
                    position: 'absolute',
                    left: fit.offsetX,
                    top: fit.offsetY,
                    width: fit.drawW,
                    height: fit.drawH,
                    pointerEvents: 'none',
                  }}
                >
                  {overlays.map(o => {
                    const left = o.xPct * fit.drawW;
                    const top = o.yPct * fit.drawH;
                    const w = o.wPct * fit.drawW;
                    const h = o.hPct * fit.drawH;

                    const style: CSSProperties = {
                      position: 'absolute',
                      left,
                      top,
                      width: w,
                      height: h,
                      pointerEvents: 'auto',
                    };

                    if (o.type === 'textbox') {
                      return (
                        <input
                          key={o.uid}
                          defaultValue={o.value || ''}
                          readOnly
                          style={{
                            ...style,
                            padding: '4px 6px',
                            fontSize: 13,
                            border: '1px solid #ddd',
                            borderRadius: 4,
                            background: 'rgba(255,255,255,.98)',
                          }}
                        />
                      );
                    }

                    if (o.type === 'checkbox') {
                      const size = Math.min(w, h, 28);
                      return (
                        <input
                          key={o.uid}
                          type="checkbox"
                          readOnly
                          checked={
                            o.value === 'y' ||
                            o.value === 'Y' ||
                            o.value === 'true'
                          }
                          style={{
                            ...style,
                            width: size,
                            height: size,
                            background: 'white',
                          }}
                        />
                      );
                    }

                    if (o.type === 'calendar') {
                      return (
                        <input
                          key={o.uid}
                          type="date"
                          defaultValue={o.value || ''}
                          readOnly
                          style={{
                            ...style,
                            padding: '4px 6px',
                            fontSize: 13,
                            border: '1px solid #ddd',
                            borderRadius: 4,
                            background: 'rgba(255,255,255,.98)',
                          }}
                        />
                      );
                    }

                    if (o.type === 'signature') {
                      return (
                        <div
                          key={o.uid}
                          style={{
                            ...style,
                            border: '1px dashed #999',
                            borderRadius: 6,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 12,
                            color: '#666',
                            background: 'rgba(255,255,255,.6)',
                          }}
                        >
                          서명
                        </div>
                      );
                    }

                    // circleslash / 기타
                    const size = Math.min(w, h);
                    return (
                      <div
                        key={o.uid}
                        style={{
                          ...style,
                          width: size,
                          height: size,
                          color: '#111',
                        }}
                      >
                        <svg viewBox="0 0 100 100" width="100%" height="100%">
                          <circle
                            cx="50"
                            cy="50"
                            r="40"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="8"
                          />
                          <line
                            x1="20"
                            y1="80"
                            x2="80"
                            y2="20"
                            stroke="currentColor"
                            strokeWidth="10"
                            strokeLinecap="round"
                          />
                        </svg>
                      </div>
                    );
                  })}

                  {/* 가상 페이지 첨부 미리보기 */}
                  {attachments.length > 0 &&
                    attachments.map((a, idx) => {
                      const sx = fit.drawW / (logicalSize.w || BASE_W);
                      const sy = fit.drawH / (logicalSize.h || BASE_H);
                      const left = Math.round((a.x || 0) * sx);
                      const top = Math.round((a.y || 0) * sy);
                      const width = Math.round((a.width || 0) * sx);
                      const height = Math.round((a.height || 0) * sy);

                      if (a.type === 'image') {
                        return (
                          <div
                            key={`att-${idx}`}
                            style={{
                              position: 'absolute',
                              left,
                              top,
                              width,
                              height,
                              pointerEvents: 'none',
                            }}
                          >
                            <img
                              src={a.src}
                              alt="attachment"
                              style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'contain',
                                display: 'block',
                              }}
                            />
                          </div>
                        );
                      }

                      if (a.type === 'video') {
                        return (
                          <div
                            key={`att-${idx}`}
                            style={{
                              position: 'absolute',
                              left,
                              top,
                              width,
                              height,
                              pointerEvents: 'auto',
                            }}
                          >
                            <video
                              src={a.src}
                              width={width}
                              height={height}
                              controls={a.controls ?? true}
                              autoPlay={a.autoplay ?? false}
                              loop={a.loop ?? false}
                              muted={a.muted ?? true}
                              style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'contain',
                                display: 'block',
                                borderRadius: 4,
                              }}
                            />
                          </div>
                        );
                      }

                      return (
                        <div
                          key={`att-${idx}`}
                          style={{
                            position: 'absolute',
                            left,
                            top,
                            width,
                            height,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-start',
                            color: '#333',
                            fontSize: 14,
                            pointerEvents: 'none',
                          }}
                        >
                          {a.text}
                        </div>
                      );
                    })}
                </div>

                {/* 페이지 번호 뱃지 */}
                <div
                  style={{
                    position: 'absolute',
                    right: 12,
                    bottom: 8,
                    fontSize: 11,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'rgba(15,23,42,0.75)',
                    color: '#e5e7eb',
                  }}
                >
                  {page} / {totalPages || '?'}
                </div>
              </div>
            ) : (
              <div className="w-full mt-16 flex justify-center">
                <div className="text-sm text-slate-400 text-center">
                  상단의 <b>PDF 불러오기</b> 버튼으로 파일을 선택해 주세요.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 푸터 */}
      <div ref={footerRef}>
        <ViewerFooter
          currentFile={currentFile}
          fileSize={fileSize}
          currentPage={page}
          totalPages={totalPages}
          onPrevPage={handlePrevPage}
          onNextPage={handleNextPage}
          onPageChange={handlePageChange}
        />
      </div>
    </BaseLayout>
  );
}
