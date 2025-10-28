import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BaseLayout,
  MainContainer,
  PDFContainer,
} from '../components/layout/BaseLayout';
import { ViewerHeader } from '../components/viewer/ViewerHeader';
import { ViewerFooter } from '../components/viewer/ViewerFooter';
import type { V1TemplateDoc, V1OverlayItem } from '../types';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/pdf';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';
import '../styles/viewer.css';

const BOX_W = 520;
const BOX_H = 736;

function fitBox(w: number, h: number) {
  const s = Math.min(BOX_W / w, BOX_H / h);
  const drawW = w * s;
  const drawH = h * s;
  return {
    drawW,
    drawH,
    offsetX: (BOX_W - drawW) / 2,
    offsetY: (BOX_H - drawH) / 2,
  };
}

export function ViewerPage() {
  // ======= 뷰어 상태 =======
  const [currentFile, setCurrentFile] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<string | undefined>(undefined);
  const [zoomLevel, setZoomLevel] = useState(100);

  // pdf.js
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(1);
  const [page, setPage] = useState(1);

  // 현재 페이지 렌더 관련
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  const [fit, setFit] = useState({
    drawW: BOX_W,
    drawH: BOX_H,
    offsetX: 0,
    offsetY: 0,
  });

  // v1 템플릿 오버레이 (페이지별)
  const [overlaysByPage, setOverlaysByPage] = useState<
    Record<number, V1OverlayItem[]>
  >({});

  // ======= pdf.js 워커 =======
  useEffect(() => {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerSrc;
  }, []);

  // ======= PDF 로드 =======
  useEffect(() => {
    let mounted = true;
    const url = fileUrl ?? '/sample_pdf/sample-1mb.pdf';
    (async () => {
      try {
        const loadingTask = (pdfjsLib as any).getDocument(url);
        const pdf: PDFDocumentProxy = await loadingTask.promise;
        if (!mounted) return;
        setDoc(pdf);
        setNumPages(pdf.numPages);
        setPage(1);
      } catch (e) {
        console.error('[ViewerPage] PDF load error', e);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [fileUrl]);

  // ======= 현재 페이지 렌더 =======
  useEffect(() => {
    if (!doc) return;
    const p = Math.min(Math.max(page, 1), doc.numPages);

    const render = async () => {
      try {
        renderTaskRef.current?.cancel();
      } catch {}
      renderTaskRef.current = null;

      const pg: PDFPageProxy = await doc.getPage(p);
      const vp = pg.getViewport({ scale: 1 });
      const f = fitBox(vp.width, vp.height);
      setFit(f);

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      // 고정 프레임 사이즈(BOX_W/H)를 CSS로 유지
      canvas.style.width = `${BOX_W}px`;
      canvas.style.height = `${BOX_H}px`;
      canvas.width = Math.floor(BOX_W * dpr);
      canvas.height = Math.floor(BOX_H * dpr);

      const scale = f.drawW / vp.width;
      const transform: [number, number, number, number, number, number] = [
        scale * dpr,
        0,
        0,
        scale * dpr,
        f.offsetX * dpr,
        f.offsetY * dpr,
      ];

      const task: any = (pg as any).render({
        canvasContext: ctx,
        viewport: vp,
        transform,
      });
      renderTaskRef.current = task;
      try {
        await task.promise;
      } catch {
      } finally {
        renderTaskRef.current = null;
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
  }, [doc, page]);

  // ======= ViewerHeader 핸들러 =======
  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 25, 500));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 25, 25));
  const handleRotate = () => console.log('회전'); // 필요시 확장
  const handleDownload = () => console.log('다운로드'); // 필요시 확장
  const handleSearch = () => console.log('검색'); // 필요시 확장

  // ======= 파일/템플릿 버튼 =======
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
        const json = JSON.parse(await f.text()) as V1TemplateDoc;
        const map: Record<number, V1OverlayItem[]> = {};
        json.pages.forEach(pg => {
          (pg.components || []).forEach(c => {
            // 퍼센트 좌표가 있으면 사용, 없으면 절대값을 페이지 크기로 환산
            const W = pg.width || 720;
            const H = pg.height || 1020;
            const xPct = (c as any).xPct ?? c.x / W;
            const yPct = (c as any).yPct ?? c.y / H;
            const wPct = (c as any).wPct ?? c.width / W;
            const hPct = (c as any).hPct ?? c.height / H;
            (map[pg.page] ||= []).push({
              uid: `${c.type}-${Math.random()}`,
              id: String(
                c.id ?? `${pg.page}-${(map[pg.page] || []).length + 1}`
              ),
              type: c.type,
              page: pg.page,
              xPct,
              yPct,
              wPct,
              hPct,
              value: (c as any).value ?? '',
            });
          });
        });
        setOverlaysByPage(map);
        setPage(1);
        console.log('[ViewerPage] 템플릿 로드 완료:', {
          pages: json.pages.length,
          controls: Object.values(map).reduce((a, b) => a + b.length, 0),
        });
      } catch (e) {
        console.error('[ViewerPage] 템플릿 로드 실패', e);
      }
    };
    input.click();
  };

  // ======= 현재 페이지 오버레이 =======
  const overlays = overlaysByPage[page] || [];

  // 줌 레벨을 CSS 스케일로 적용 (컨테이너 전체 확대/축소)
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
            page {Math.min(Math.max(page, 1), Math.max(1, numPages))} /{' '}
            {numPages || '?'}
          </div>

          {/* 줌 스케일 적용 래퍼 */}
          <div
            style={{
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              width: BOX_W,
              height: BOX_H,
            }}
          >
            <PDFContainer>
              <canvas
                ref={canvasRef}
                style={{ width: BOX_W, height: BOX_H, display: 'block' }}
              />
            </PDFContainer>

            {/* 입력 컨트롤 레이어 (draw 박스 좌표계 기준) */}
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

                // 공통 스타일 (포인터 허용)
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
            </div>
          </div>

          {/* 페이지 네비게이션 */}
          {numPages > 1 && (
            <div className="absolute bottom-2 right-2 flex items-center gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-2 py-1 text-xs rounded border border-gray-300 bg-white/90 hover:bg-white"
              >
                ◀
              </button>
              <span className="text-xs">
                {page} / {numPages}
              </span>
              <button
                onClick={() => setPage(p => Math.min(numPages, p + 1))}
                disabled={page >= numPages}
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
        totalPages={numPages}
        fileSize={fileSize}
      />
    </BaseLayout>
  );
}
