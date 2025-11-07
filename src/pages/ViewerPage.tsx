import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BaseLayout,
  MainContainer,
  PDFContainer,
} from '../components/layout/BaseLayout';
import { ViewerHeader } from '../components/viewer/ViewerHeader';
import { ViewerFooter } from '../components/viewer/ViewerFooter';
import type { TemplateDoc, OverlayItem, Attachment } from '../types';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/pdf';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';
import '../styles/viewer.css';

// ===== 내부 보조 타입 =====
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

const BOX_W = 520;
const BOX_H = 736;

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

function pickFrameForPage(viewW: number, viewH: number) {
  const isLandscape = viewW > viewH;
  return { w: isLandscape ? BOX_H : BOX_W, h: isLandscape ? BOX_W : BOX_H };
}

export function ViewerPage() {
  // ===== 뷰어 상태 =====
  const [currentFile, setCurrentFile] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<string | undefined>(undefined);
  const [zoomLevel, setZoomLevel] = useState(100);

  // pdf.js
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [pdfNumPages, setPdfNumPages] = useState(1);

  // 템플릿의 논리 페이지 + 오버레이
  const [vPages, setVPages] = useState<LogicalPage[] | null>(null);
  const [overlaysByPage, setOverlaysByPage] = useState<
    Record<number, OverlayItem[]>
  >({});

  // 네비/렌더
  const totalPages = vPages && vPages.length > 0 ? vPages.length : pdfNumPages;
  const [page, setPage] = useState(1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  const [fit, setFit] = useState({
    drawW: BOX_W,
    drawH: BOX_H,
    offsetX: 0,
    offsetY: 0,
  });
  const [frame, setFrame] = useState<{ w: number; h: number }>({
    w: BOX_W,
    h: BOX_H,
  });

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

  // ===== 현재 페이지 렌더 (실제/가상 분기) =====
  useEffect(() => {
    if (!doc) return;
    const p = Math.min(Math.max(page, 1), totalPages);

    const render = async () => {
      try {
        renderTaskRef.current?.cancel();
      } catch {}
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
        // === 실제 PDF 페이지 렌더 ===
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
        } catch {
        } finally {
          renderTaskRef.current = null;
        }
      } else {
        // === 가상 페이지 렌더 ===
        const W = lp?.width || 720;
        const H = lp?.height || 1020;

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
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, fr.w, fr.h);
        ctx.restore();
      }
    };

    void render();
    const onResize = () => void render();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      try {
        renderTaskRef.current?.cancel();
      } catch {}
    };
  }, [doc, page, vPages, totalPages]);

  // ===== ViewerHeader 핸들러 =====
  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 25, 500));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 25, 25));
  const handleRotate = () => console.log('회전');
  const handleDownload = () => console.log('다운로드');
  const handleSearch = () => console.log('검색');

  // ===== 파일/템플릿 버튼 =====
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
          width: Number(p.width) || 720,
          height: Number(p.height) || 1020,
          isChange: p.isChange === 'Y' ? 'Y' : 'N',
          components: p.components,
          pdfPageNo: typeof p.pdfPageNo === 'number' ? p.pdfPageNo : undefined,
          attachments: Array.isArray(p.attachments) ? p.attachments : [],
        }));
        setVPages(lp);

        const map: Record<number, OverlayItem[]> = {};
        lp.forEach(pg => {
          const W = pg.width || 720;
          const H = pg.height || 1020;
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
    w: vPages?.[page - 1]?.width || 720,
    h: vPages?.[page - 1]?.height || 1020,
  };

  const scale = useMemo(
    () => Math.max(0.25, Math.min(5, zoomLevel / 100)),
    [zoomLevel]
  );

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
        <div className="relative" style={{ width: BOX_W, height: BOX_H }}>
          {/* 우측 상단: 파일/템플릿 불러오기 */}
          <div className="absolute right-2 top-2 z-10 flex gap-2">
            <button
              onClick={pickPdf}
              className="px-3 py-1.5 rounded bg-emerald-600/90 text-white text-xs hover:bg-emerald-600"
              title="PDF 파일 불러오기"
            >
              PDF 불러오기
            </button>
            <button
              onClick={pickJson}
              className="px-3 py-1.5 rounded bg-emerald-600/90 text-white text-xs hover:bg-emerald-600"
              title="템플릿(JSON) 불러오기"
            >
              템플릿 불러오기
            </button>
          </div>

          {/* 페이지 표시 / 네비 */}
          <div className="absolute left-2 top-2 text-[11px] text-blue-600 bg-blue-500/10 px-2 py-1 rounded">
            page {Math.min(Math.max(page, 1), Math.max(1, totalPages))} /{' '}
            {totalPages || '?'}
          </div>

          {/* 줌 스케일 적용 래퍼 (프레임 크기 반영) */}
          <div
            style={{
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              width: frame.w,
              height: frame.h,
            }}
          >
            <PDFContainer>
              <canvas
                ref={canvasRef}
                style={{ width: frame.w, height: frame.h, display: 'block' }}
              />
            </PDFContainer>

            {/* 입력 컨트롤 & 첨부 레이어 (draw 박스 좌표계 기준) */}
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
              {/* 오버레이 컨트롤 */}
              {overlays.map(o => {
                const left = o.xPct * fit.drawW;
                const top = o.yPct * fit.drawH;
                const w = o.wPct * fit.drawW;
                const h = o.hPct * fit.drawH;

                const style: React.CSSProperties = {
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
                      defaultChecked={
                        o.value === 'y' || o.value === 'Y' || o.value === 'true'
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
              {attachments.length > 0 && (
                <>
                  {attachments.map((a, idx) => {
                    const sx = fit.drawW / (logicalSize.w || 720);
                    const sy = fit.drawH / (logicalSize.h || 1020);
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
                </>
              )}
            </div>
          </div>

          {/* 페이지 네비게이션 */}
          {totalPages > 1 && (
            <div className="absolute bottom-2 right-2 flex items-center gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-2 py-1 text-xs rounded border border-gray-300 bg-white/90 hover:bg-white"
              >
                ◀
              </button>
              <span className="text-xs">
                {page} / {totalPages}
              </span>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-2 py-1 text-xs rounded border border-gray-300 bg-white/90 hover:bg-white"
              >
                ▶
              </button>
            </div>
          )}
        </div>
      </MainContainer>

      <ViewerFooter
        currentFile={currentFile}
        currentPage={page}
        totalPages={totalPages}
        fileSize={fileSize}
      />
    </BaseLayout>
  );
}
