import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  BaseLayout,
  MainContainer,
  PDFContainer,
} from '../components/layout/BaseLayout';
import { ViewerHeader } from '../components/viewer/ViewerHeader';
import { ViewerFooter } from '../components/viewer/ViewerFooter';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/pdf';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { saveAs } from 'file-saver';
import '../styles/viewer.css';

// NOTE: 화면 구성은 V2 그대로. 드래그&드롭/단축키로 PDF/JSON 불러오기만 추가 (UI 변경 없음)

// ===== 고정 프레임 크기 (boundaryUtils와 동일 값 사용) =====
const FRAME_W = 520;
const FRAME_H = 736;

// ===== 타입 =====
type RenderTaskType = { promise: Promise<unknown>; cancel: () => void };
type OverlayType =
  | 'circleslash'
  | 'textbox'
  | 'checkbox'
  | 'calendar'
  | 'signature';

interface OverlayItem {
  uid: string;
  id: string;
  type: OverlayType;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  page: number; // 논리 페이지 (1-based)
  value: string;
}

type Attachment =
  | {
      type: 'text';
      text: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      type: 'image';
      src: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      type: 'video';
      src: string;
      x: number;
      y: number;
      width: number;
      height: number;
      autoplay?: boolean;
      loop?: boolean;
      muted?: boolean;
      controls?: boolean;
    };

interface LogicalPage {
  page: number;
  width: number;
  height: number;
  isChange?: 'Y' | 'N';
  components?: any[];
  pdfPageNo?: number; // 1-based 실제 PDF 페이지, 없거나 <=0 면 가상페이지
  attachments?: Attachment[];
}

const isSquare = (t: OverlayType) => t === 'checkbox' || t === 'circleslash';

// 캔버스 내부 드로잉 박스(Aspect-Fit) 계산
function fitIntoBox(
  viewportW: number,
  viewportH: number,
  BW = FRAME_W,
  BH = FRAME_H
) {
  const s = Math.min(BW / viewportW, BH / viewportH);
  const drawW = viewportW * s;
  const drawH = viewportH * s;
  const offsetX = (BW - drawW) / 2;
  const offsetY = (BH - drawH) / 2;
  return { s, drawW, drawH, offsetX, offsetY };
}

export function ViewerPage() {
  // ===== 상태 =====
  const [currentFile, setCurrentFile] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomLevel, setZoomLevel] = useState(100); // Header와 동기화
  const [fileSize, setFileSize] = useState<string | undefined>(undefined);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfNumPages, setPdfNumPages] = useState(0);

  const [vPages, setVPages] = useState<LogicalPage[] | null>(null); // JSON 논리 페이지
  const [overlays, setOverlays] = useState<OverlayItem[]>([]); // 값 포함 입력 상태

  // 렌더 보조 상태
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTaskType | null>(null);
  const [pageBox, setPageBox] = useState({ w: FRAME_W, h: FRAME_H }); // 카드 프레임(가로/세로 스위치)
  const [fit, setFit] = useState({
    drawW: FRAME_W,
    drawH: FRAME_H,
    offsetX: 0,
    offsetY: 0,
  });

  // 전역 스크롤 제거 (V2 레이아웃 유지)
  useLayoutEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlH = html.style.height;
    const prevBodyH = body.style.height;
    const prevBodyM = body.style.margin;
    const prevBodyOv = body.style.overflow;
    html.style.height = '100%';
    body.style.height = '100%';
    body.style.margin = '0';
    body.style.overflow = 'hidden';
    return () => {
      html.style.height = prevHtmlH;
      body.style.height = prevBodyH;
      body.style.margin = prevBodyM;
      body.style.overflow = prevBodyOv;
    };
  }, []);

  // pdf.js 워커
  useEffect(() => {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerSrc;
  }, []);

  // ===== 드래그&드롭으로 파일 불러오기 (PDF/JSON) =====
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const onDrop = async (e: DragEvent) => {
      e.preventDefault();
      const f = e.dataTransfer?.files?.[0];
      if (!f) return;
      if (/\.pdf$/i.test(f.name)) {
        await openPdfFile(f);
      } else if (/\.(json)$/i.test(f.name)) {
        await openJsonFile(f);
      }
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  // ===== PDF 열기 =====
  const openPdfFile = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const tryLoad = async (withCMap: boolean) => {
        const task = (pdfjsLib as any).getDocument(
          withCMap
            ? { data: buffer, cMapUrl: '/pdfjs/cmaps/', cMapPacked: true }
            : { data: buffer }
        );
        const doc: PDFDocumentProxy = await task.promise;
        setPdfDoc(doc);
        setPdfNumPages(doc.numPages);
        setCurrentPage(1);
        setCurrentFile(file.name);
        setFileSize(`${(file.size / 1024 / 1024).toFixed(2)} MB`);
        // JSON 상태 초기화
        setVPages(null);
        setOverlays([]);
        console.log('📄 [ViewerPage] PDF 로드 완료:', {
          pages: doc.numPages,
          name: file.name,
        });
      };
      try {
        await tryLoad(true);
      } catch {
        await tryLoad(false);
      }
    } catch (e) {
      console.error('❌ [ViewerPage] PDF 로드 실패:', e);
    }
  };

  // ===== JSON 열기 (논리/가상 페이지 + 컴포넌트 값 복원) =====
  const openJsonFile = async (file: File) => {
    try {
      const txt = await file.text();
      const obj = JSON.parse(txt);
      if (!Array.isArray(obj?.pages)) {
        alert('올바른 JSON 포맷이 아닙니다.');
        return;
      }

      const lp: LogicalPage[] = (obj.pages as any[]).map(
        (p: any, i: number) => ({
          page: Number(p.page) || i + 1,
          width: Number(p.width) || FRAME_W,
          height: Number(p.height) || FRAME_H,
          isChange: p.isChange === 'Y' ? 'Y' : 'N',
          components: Array.isArray(p.components) ? p.components : [],
          pdfPageNo: typeof p.pdfPageNo === 'number' ? p.pdfPageNo : undefined,
          attachments: Array.isArray(p.attachments) ? p.attachments : [],
        })
      );
      setVPages(lp);
      setCurrentPage(1);

      const restored: OverlayItem[] = [];
      lp.forEach(pg => {
        const W = pg.width || FRAME_W;
        const H = pg.height || FRAME_H;
        (pg.components || []).forEach((c: any) => {
          const xPct = typeof c.xPct === 'number' ? c.xPct : c.x / W;
          const yPct = typeof c.yPct === 'number' ? c.yPct : c.y / H;
          const wPct = typeof c.wPct === 'number' ? c.wPct : c.width / W;
          const hPct = typeof c.hPct === 'number' ? c.hPct : c.height / H;
          restored.push({
            uid: `${c.type}-${Math.random()}`,
            id: String(c.id ?? ''),
            type: (c.type as OverlayType) || 'textbox',
            xPct: Math.max(0, Math.min(1, xPct)),
            yPct: Math.max(0, Math.min(1, yPct)),
            wPct: Math.max(0.01, Math.min(1, wPct)),
            hPct: Math.max(0.01, Math.min(1, hPct)),
            page: pg.page,
            value: typeof c.value === 'string' ? c.value : '',
          });
        });
      });
      setOverlays(restored);

      console.log('📦 [ViewerPage] JSON 서식 로드 완료:', {
        pages: lp.length,
        components: restored.length,
        name: file.name,
      });
    } catch (e) {
      console.error('❌ [ViewerPage] JSON 로드 실패:', e);
    }
  };

  // ===== 렌더링 =====
  useEffect(() => {
    if (!pdfDoc) return;

    const render = async () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
        renderTaskRef.current = null;
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const hasVP = Array.isArray(vPages) && vPages.length > 0;
      const lp = hasVP ? vPages![currentPage - 1] : undefined;
      const mappedNo =
        lp && typeof lp.pdfPageNo === 'number' && lp.pdfPageNo > 0
          ? lp.pdfPageNo
          : null;
      const isVirtual = hasVP && !mappedNo;
      const realNo =
        mappedNo ?? Math.min(Math.max(currentPage, 1), pdfDoc.numPages);

      if (!isVirtual) {
        // 실제 PDF 페이지 렌더
        const page: PDFPageProxy = await pdfDoc.getPage(realNo);
        const vp = page.getViewport({ scale: 1 });
        const isLandscape = vp.width > vp.height;
        const BW = isLandscape ? FRAME_H : FRAME_W;
        const BH = isLandscape ? FRAME_W : FRAME_H;
        setPageBox({ w: BW, h: BH });

        const { s, drawW, drawH, offsetX, offsetY } = fitIntoBox(
          vp.width,
          vp.height,
          BW,
          BH
        );
        setFit({ drawW, drawH, offsetX, offsetY });

        // DPR & Zoom (zoomLevel은 프레임 scale에만 반영하여 UI 스케일 유지)
        const dpr = window.devicePixelRatio || 1;
        canvas.style.width = `${BW}px`;
        canvas.style.height = `${BH}px`;
        canvas.width = Math.floor(BW * dpr);
        canvas.height = Math.floor(BH * dpr);

        const task = (page as any).render({
          canvasContext: ctx as any,
          viewport: vp,
          transform: [s * dpr, 0, 0, s * dpr, offsetX * dpr, offsetY * dpr],
        }) as any;
        renderTaskRef.current = task as RenderTaskType;
        try {
          await task.promise;
        } catch {
        } finally {
          renderTaskRef.current = null;
        }
      } else {
        // 가상 페이지 렌더 (흰 배경)
        const W = lp?.width || FRAME_W;
        const H = lp?.height || FRAME_H;
        const isLandscape = W > H;
        const BW = isLandscape ? FRAME_H : FRAME_W;
        const BH = isLandscape ? FRAME_W : FRAME_H;
        setPageBox({ w: BW, h: BH });
        setFit({ drawW: BW, drawH: BH, offsetX: 0, offsetY: 0 });

        const dpr = window.devicePixelRatio || 1;
        canvas.style.width = `${BW}px`;
        canvas.style.height = `${BH}px`;
        canvas.width = Math.floor(BW * dpr);
        canvas.height = Math.floor(BH * dpr);

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, BW, BH);
        ctx.restore();
      }
    };

    void render();
    const onResize = () => void render();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
        renderTaskRef.current = null;
      }
    };
  }, [pdfDoc, currentPage, vPages]);

  // ===== 오버레이 렌더 (입력 가능) =====
  const renderOverlay = (ov: OverlayItem) => {
    switch (ov.type) {
      case 'textbox':
        return (
          <textarea
            value={ov.value}
            onChange={e => updateValue(ov.uid, e.currentTarget.value)}
            rows={3}
            style={{
              width: '100%',
              height: '100%',
              border: '1px solid #aaa',
              padding: 0,
              resize: 'none',
              overflow: 'hidden',
              boxSizing: 'border-box',
              fontSize: '12px',
              lineHeight: 1.25,
            }}
          />
        );
      case 'checkbox': {
        const checked = (ov.value || '').toLowerCase() === 'y';
        return (
          <input
            type="checkbox"
            checked={checked}
            onChange={e =>
              updateValue(ov.uid, e.currentTarget.checked ? 'y' : 'n')
            }
            style={{ width: '80%', height: '80%', cursor: 'pointer' }}
          />
        );
      }
      case 'circleslash': {
        const order = ['', '◯', '⌀', 'N/A'];
        const label = ov.value || '공란';
        return (
          <button
            onClick={() => {
              const idx = order.indexOf(ov.value);
              const next = order[(idx + 1 + order.length) % order.length];
              updateValue(ov.uid, next);
            }}
            title="'', ◯, ⌀, N/A 순환"
            style={{ padding: '2px 6px', fontSize: 12 }}
          >
            {label}
          </button>
        );
      }
      case 'calendar':
        return (
          <input
            type="date"
            value={ov.value}
            onChange={e => updateValue(ov.uid, e.currentTarget.value)}
            style={{ width: '96%', height: '80%' }}
          />
        );
      case 'signature':
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {ov.value?.startsWith('data:image/') ? (
              <img
                src={ov.value}
                alt="서명"
                aria-hidden="true"
                style={{ maxWidth: '70%', maxHeight: '70%' }}
              />
            ) : (
              <span style={{ fontSize: 12, color: '#666' }}>서명 없음</span>
            )}
            <button
              onClick={() => pickSignature(ov.uid)}
              style={{ fontSize: 12 }}
            >
              업로드
            </button>
          </div>
        );
      default:
        return <div />;
    }
  };

  const updateValue = (uid: string, value: string) => {
    setOverlays(prev => prev.map(o => (o.uid === uid ? { ...o, value } : o)));
  };

  const pickSignature = (uid: string) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = e => {
      const f = (e.currentTarget as HTMLInputElement).files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => updateValue(uid, String(reader.result || ''));
      reader.readAsDataURL(f);
    };
    input.click();
  };

  // ===== 값 포함 JSON 저장 =====
  const saveJsonWithValues = () => {
    const pages: LogicalPage[] =
      vPages && vPages.length > 0
        ? vPages
        : Array.from({ length: pdfNumPages }, (_, i) => ({
            page: i + 1,
            width: FRAME_W,
            height: FRAME_H,
            pdfPageNo: i + 1,
            attachments: [],
          }));

    const out: any = {
      creationDate: new Date().toISOString(),
      pages: [] as any[],
    };

    pages.forEach(pg => {
      const comps = overlays.filter(o => o.page === pg.page);
      out.pages.push({
        page: pg.page,
        width: pg.width || FRAME_W,
        height: pg.height || FRAME_H,
        isChange: comps.length > 0 ? 'Y' : 'N',
        pdfPageNo: typeof pg.pdfPageNo === 'number' ? pg.pdfPageNo : -1,
        attachments: pg.attachments || [],
        components: comps.map(c => ({
          id: c.id,
          type: c.type,
          xPct: c.xPct,
          yPct: c.yPct,
          wPct: c.wPct,
          hPct: c.hPct,
          value: c.value || '',
          // px 좌표도 필요하면 아래 주석 해제
          x: Math.round(c.xPct * (pg.width || FRAME_W)),
          y: Math.round(c.yPct * (pg.height || FRAME_H)),
          width: Math.round(c.wPct * (pg.width || FRAME_W)),
          height: Math.round(c.hPct * (pg.height || FRAME_H)),
        })),
      });
    });

    const blob = new Blob([JSON.stringify(out, null, 2)], {
      type: 'application/json',
    });
    saveAs(blob, `viewer_filled_${new Date().toISOString().slice(0, 10)}.json`);
  };

  // ===== 헤더 핸들러 =====
  const handleZoomIn = () => {
    setZoomLevel(prev => Math.min(prev + 25, 500));
    console.log('확대');
  };
  const handleZoomOut = () => {
    setZoomLevel(prev => Math.max(prev - 25, 25));
    console.log('축소');
  };
  const handleRotate = () => {
    console.log('회전');
  };
  const handleDownload = () => {
    saveJsonWithValues();
    console.log('다운로드(JSON with values)');
  };
  const handleSearch = () => {
    console.log('검색');
  };

  // ===== UI =====
  return (
    <BaseLayout>
      <ViewerHeader
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onRotate={handleRotate}
        onDownload={handleDownload}
        onSearch={handleSearch}
        zoomLevel={zoomLevel}
      />

      <MainContainer>
        <PDFContainer>
          <div
            className="relative viewer-slide-in"
            style={{ width: FRAME_W, height: FRAME_H, margin: '0 auto' }}
          >
            {/* PDF/가상 페이지 캔버스 */}
            <div
              className="absolute inset-0"
              style={{
                transform: `scale(${zoomLevel / 100})`,
                transformOrigin: 'top center',
                borderRadius: 6,
                boxShadow: '0 6px 16px rgba(0,0,0,0.12)',
                background: '#fff',
              }}
            >
              <canvas
                ref={canvasRef}
                style={{ width: '100%', height: '100%', display: 'block' }}
              />

              {/* 입력 오버레이 (Aspect-Fit 기준 배치) */}
              <div
                className="pointer-events-auto"
                style={{
                  position: 'absolute',
                  left: fit.offsetX,
                  top: fit.offsetY,
                  width: fit.drawW,
                  height: fit.drawH,
                }}
              >
                {overlays
                  .filter(o => o.page === currentPage)
                  .map(ov => {
                    const w = Math.round(ov.wPct * fit.drawW);
                    const h = Math.round(ov.hPct * fit.drawH);
                    const x = Math.round(ov.xPct * fit.drawW);
                    const y = Math.round(ov.yPct * fit.drawH);
                    const size = isSquare(ov.type) ? Math.min(w, h) : undefined;
                    return (
                      <div
                        key={ov.uid}
                        style={{
                          position: 'absolute',
                          left: x,
                          top: y,
                          width: size ?? w,
                          height: size ?? h,
                          boxSizing: 'border-box',
                        }}
                      >
                        {renderOverlay(ov)}
                      </div>
                    );
                  })}

                {/* 가상 페이지 첨부물 미리보기 */}
                {(() => {
                  const lp = vPages?.[currentPage - 1];
                  if (!lp?.attachments?.length) return null;
                  const sx = fit.drawW / (lp.width || pageBox.w);
                  const sy = fit.drawH / (lp.height || pageBox.h);
                  return (
                    <>
                      {lp.attachments.map((a, idx) => {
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
                          const v: any = a;
                          return (
                            <div
                              key={`att-${idx}`}
                              style={{
                                position: 'absolute',
                                left,
                                top,
                                width,
                                height,
                              }}
                            >
                              <video
                                src={v.src}
                                width={width}
                                height={height}
                                controls={v.controls ?? true}
                                autoPlay={v.autoplay ?? false}
                                loop={v.loop ?? false}
                                muted={v.muted ?? true}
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
                            }}
                          >
                            {'text' in a ? a.text : ''}
                          </div>
                        );
                      })}
                    </>
                  );
                })()}
              </div>

              {/* 힌트 레이어 (드래그&드롭 안내) */}
              {!pdfDoc && !vPages && (
                <div className="absolute inset-0 flex items-center justify-center text-center text-gray-500">
                  <div className="bg-white/85 px-4 py-3 rounded-lg border border-gray-200 shadow-sm">
                    <div className="text-sm font-medium">
                      PDF 또는 JSON 파일을 이 영역으로 드래그&드롭하여 열 수
                      있습니다
                    </div>
                    <div className="text-xs mt-1">
                      JSON의 가상페이지는 흰 배경으로 표시됩니다
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </PDFContainer>
      </MainContainer>

      <ViewerFooter
        currentFile={currentFile}
        currentPage={currentPage}
        totalPages={vPages?.length || pdfNumPages || 1}
        fileSize={fileSize}
      />

      {/* 페이지 슬라이더 간단 키보드 네비게이션 */}
      <PageKeysNav
        total={vPages?.length || pdfNumPages || 1}
        page={currentPage}
        setPage={setCurrentPage}
      />
    </BaseLayout>
  );
}

// ===== 간단 키보드 네비게이션 (좌/우) =====
function PageKeysNav({
  total,
  page,
  setPage,
}: {
  total: number;
  page: number;
  setPage: (p: number) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setPage(Math.max(1, page - 1));
      if (e.key === 'ArrowRight') setPage(Math.min(total, page + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total, page, setPage]);
  return null;
}
