import {
  useEffect,
  useRef,
  useState,
  forwardRef,
  useImperativeHandle,
} from 'react';
import { MainContainer, PDFContainer } from '../layout/BaseLayout';
import type { ToolCategory } from './EditorHeader';
import { useEditorStore } from '../../stores/editorStore';

// pdf.js
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/pdf';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';

// === v1 호환 템플릿 타입 (types/index.ts에 추가해 둔 최종 스키마와 호환) ===
import type {
  TemplateDoc,
  OverlayItem,
  Attachment,
  TemplateComponent,
} from '../../types';

// (선택) 에디터용 드래그 컴포넌트 / 각 툴 렌더 — 프로젝트 구조에 맞게 유지
// import { DraggableComponent } from './DraggableComponent';
// import { BanToolsManager, CircleToolsManager, TextToolsManager, SignatureToolsManager, CheckboxToolsManager, CalendarToolsManager } from './tools/...';

type PDFWorkspaceProps = {
  isOverlayVisible?: boolean;
  selectedCategory?: ToolCategory | null;
  selectedTool?: string;
};

// v2 기본 프레임(세로)
const FRAME_W = 520;
const FRAME_H = 736;

// 프레임 안에서 콘텐츠(원본 페이지 or 가상페이지)를 aspect-fit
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
    }
  >;
  pdfPageNo?: number; // 1-based 실제 PDF 페이지, <=0 또는 생략이면 가상페이지
  attachments?: Attachment[];
};

export const PDFWorkspace = forwardRef(function PDFWorkspace(
  {
    isOverlayVisible = false,
    // selectedCategory,
    // selectedTool,
  }: PDFWorkspaceProps,
  ref
) {
  const { currentPage } = useEditorStore();

  // ===== PDF 상태 =====
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfNumPages, setPdfNumPages] = useState(0);
  const [fileUrl, setFileUrl] = useState<string | null>(null);

  // ===== v1 논리 페이지 + 오버레이 =====
  const [vPages, setVPages] = useState<LogicalPage[] | null>(null);
  const [overlaysByPage, setOverlaysByPage] = useState<
    Record<number, OverlayItem[]>
  >({});

  // ===== 프레임/드로우 영역 =====
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);

  // 현재 “프레임” 크기 (세로/가로 자동 전환)
  const [frame, setFrame] = useState<{ w: number; h: number }>({
    w: FRAME_W,
    h: FRAME_H,
  });
  // 현재 draw 박스(프레임 내부 실제 렌더 영역)
  const [fit, setFit] = useState({
    drawW: FRAME_W,
    drawH: FRAME_H,
    offsetX: 0,
    offsetY: 0,
  });

  // ===== pdf.js 워커 설정 =====
  useEffect(() => {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerSrc;
  }, []);

  // ===== PDF 로드 =====
  useEffect(() => {
    let mounted = true;
    const url = fileUrl ?? '/sample_pdf/sample-1mb.pdf';
    (async () => {
      try {
        const task = (pdfjsLib as any).getDocument(url);
        const doc: PDFDocumentProxy = await task.promise;
        if (!mounted) return;
        setPdfDoc(doc);
        setPdfNumPages(doc.numPages);
        // PDF 갈아끼우면 JSON 상태 리셋
        setVPages(null);
        setOverlaysByPage({});
      } catch (e) {
        console.error('[PDFWorkspace] PDF load error', e);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [fileUrl]);

  // 총 페이지(논리 페이지가 있으면 그것을 우선)
  const totalPages = vPages?.length ? vPages.length : pdfNumPages;
  const pageNo = Math.min(
    Math.max(currentPage || 1, 1),
    Math.max(1, totalPages)
  );

  // ===== 현재 페이지 렌더 (실제/가상 분기 + 가로/세로 프레임 전환) =====
  useEffect(() => {
    if (!pdfDoc) return;

    const render = async () => {
      try {
        renderTaskRef.current?.cancel();
      } catch {
        /* noop: ignore render cancel error */
      }
      renderTaskRef.current = null;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // 논리/실제 판별
      const hasVP = Array.isArray(vPages) && vPages.length > 0;
      const lp = hasVP ? vPages![pageNo - 1] : undefined;
      const mappedNo =
        lp && typeof lp.pdfPageNo === 'number' && lp.pdfPageNo > 0
          ? Math.min(Math.max(1, lp.pdfPageNo), pdfDoc.numPages)
          : null;
      const isVirtual = hasVP && !mappedNo;

      // 프레임을 가로/세로로 전환 (v1과 동일 UX)
      let frameW = FRAME_W;
      let frameH = FRAME_H;

      if (!isVirtual) {
        // 실제 PDF 페이지
        const realNo =
          mappedNo ?? Math.min(Math.max(pageNo, 1), pdfDoc.numPages);
        const page: PDFPageProxy = await pdfDoc.getPage(realNo);
        const vp = page.getViewport({ scale: 1 });
        const isLandscape = vp.width > vp.height;
        if (isLandscape) {
          frameW = FRAME_H; // swap
          frameH = FRAME_W;
        }
        setFrame({ w: frameW, h: frameH });

        // canvas 사이즈 고정
        const dpr = window.devicePixelRatio || 1;
        canvas.style.width = `${frameW}px`;
        canvas.style.height = `${frameH}px`;
        canvas.width = Math.floor(frameW * dpr);
        canvas.height = Math.floor(frameH * dpr);

        // draw 박스
        const f = getPageFit(vp.width, vp.height, frameW, frameH);
        setFit(f);

        // 변환행렬
        const transform: [number, number, number, number, number, number] = [
          (f.drawW / vp.width) * dpr,
          0,
          0,
          (f.drawH / vp.height) * dpr,
          f.offsetX * dpr,
          f.offsetY * dpr,
        ];

        const task: any = (page as any).render({
          canvasContext: ctx,
          viewport: vp,
          transform,
        });
        renderTaskRef.current = task;
        try {
          await task.promise;
        } catch {
          /* noop: render canceled or unmounted */
        } finally {
          renderTaskRef.current = null;
        }
      } else {
        // 가상 페이지
        const W = lp?.width || 720;
        const H = lp?.height || 1020;
        const isLandscape = W > H;
        if (isLandscape) {
          frameW = FRAME_H;
          frameH = FRAME_W;
        }
        setFrame({ w: frameW, h: frameH });

        const dpr = window.devicePixelRatio || 1;
        canvas.style.width = `${frameW}px`;
        canvas.style.height = `${frameH}px`;
        canvas.width = Math.floor(frameW * dpr);
        canvas.height = Math.floor(frameH * dpr);

        const f = getPageFit(W, H, frameW, frameH);
        setFit(f);

        // 흰 배경
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, frameW, frameH);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, frameW, frameH);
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
      } catch {
        /* noop */
      }
    };
  }, [pdfDoc, pageNo, vPages]);

  // ===== 오버레이/첨부 계산 =====
  const overlays = overlaysByPage[pageNo] || [];
  const attachments: Attachment[] = vPages?.[pageNo - 1]?.attachments || [];
  const logicalSize = {
    w: vPages?.[pageNo - 1]?.width || 720,
    h: vPages?.[pageNo - 1]?.height || 1020,
  };

  // ===== 템플릿 I/O 노출 (EditorHeader에서 wsRef로 호출) =====
  // 저장: 현재 overlaysByPage + vPages 정보를 TemplateDoc으로 직렬화 (값 포함)
  const buildTemplateJson = (): TemplateDoc => {
    const pages: TemplateDoc['pages'] = [];
    const total = vPages?.length ? vPages.length : pdfNumPages || 1;

    for (let i = 1; i <= total; i++) {
      const lp = vPages?.[i - 1];
      const W = lp?.width || logicalSize.w || 720;
      const H = lp?.height || logicalSize.h || 1020;

      const pageOverlays = overlaysByPage[i] ?? [];

      const comps: TemplateComponent[] = pageOverlays.map(o => ({
        uid: o.uid,
        id: o.id,
        type: o.type,
        xPct: o.xPct,
        yPct: o.yPct,
        wPct: o.wPct,
        hPct: o.hPct,
        page: o.page,
        value: o.value ?? '',
        // px 절대좌표 동시 저장(옵션)
        x: Math.round(o.xPct * W),
        y: Math.round(o.yPct * H),
        width: Math.round(o.wPct * W),
        height: Math.round(o.hPct * H),
      }));

      pages.push({
        page: i,
        width: W,
        height: H,
        isChange: comps.length > 0 ? 'Y' : 'N',
        pdfPageNo: typeof lp?.pdfPageNo === 'number' ? lp.pdfPageNo : -1,
        attachments: lp?.attachments ?? [],
        components: comps, // ← 불필요한 캐스팅 제거
      });
    }

    return {
      creationDate: new Date().toISOString(),
      user: 'editor',
      department: 'default',
      pdfInfo: {
        totalPages: total,
        canvasWidth: FRAME_W,
        canvasHeight: FRAME_H,
      },
      pages,
    };
  };

  const saveTemplateToFile = () => {
    const data = buildTemplateJson();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `template_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
    console.log('[PDFWorkspace] 템플릿 저장 완료:', a.download);
  };

  const loadTemplateFromFile = async (file: File) => {
    try {
      const txt = await file.text();
      const json = JSON.parse(txt) as TemplateDoc;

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
          const wPct = typeof c.wPct === 'number' ? c.wPct : (c.width ?? 0) / W;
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

      console.log('[PDFWorkspace] 템플릿 불러오기 완료:', {
        logicalPages: lp.length,
        controls: Object.values(map).reduce((a, b) => a + b.length, 0),
      });
    } catch (e) {
      console.error('❌ [PDFWorkspace] 템플릿 불러오기 실패', e);
    }
  };

  const importPdfFile = (file: File) => {
    const url = URL.createObjectURL(file);
    setFileUrl(url);
    console.log('[PDFWorkspace] PDF 파일 교체 로드:', file.name);
  };

  useImperativeHandle(ref, () => ({
    saveTemplateToFile,
    loadTemplateFromFile,
    importPdfFile,
  }));

  // ===== 렌더 =====
  return (
    <MainContainer>
      <div className="relative" style={{ width: frame.w, height: frame.h }}>
        {/* PDF 배경 */}
        <PDFContainer>
          <canvas
            ref={canvasRef}
            style={{ width: frame.w, height: frame.h, display: 'block' }}
          />
        </PDFContainer>

        {/* 페이지 표시 */}
        <div
          style={{
            position: 'absolute',
            left: 8,
            top: 8,
            fontSize: 11,
            color: '#2563eb',
            background: 'rgba(59,130,246,.08)',
            padding: '2px 6px',
            borderRadius: 6,
          }}
        >
          page {pageNo} / {totalPages || '?'}
        </div>

        {/* 입력 오버레이 (draw 박스 기준) */}
        {isOverlayVisible && (
          <div
            className="absolute"
            style={{
              left: fit.offsetX,
              top: fit.offsetY,
              width: fit.drawW,
              height: fit.drawH,
              pointerEvents: 'none',
            }}
          >
            {(overlays || []).map(o => {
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
                  style={{ ...style, width: size, height: size, color: '#111' }}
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

              // text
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
                  {'text' in a ? a.text : ''}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </MainContainer>
  );
});
