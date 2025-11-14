// src/components/editor/PDFWorkspace.tsx
import React, {
  useState,
  useEffect,
  useRef,
  useImperativeHandle,
  forwardRef,
  useCallback,
} from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/pdf';
import type { TemplatePage } from '../../types';
import { Rnd } from 'react-rnd';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { saveAs } from 'file-saver';
import { PDF_BOUNDARY } from '../../lib/boundaryUtils';

// ===== Types =====
export type OverlayType =
  | 'circleslash'
  | 'textbox'
  | 'checkbox'
  | 'calendar'
  | 'signature';

export interface OverlayItem {
  uid: string;
  id: string;
  type: OverlayType;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  page: number; // 1-based (논리 페이지 번호)
  value?: string;

  // 🔹 앵커 정보 (옵션) — 자동/재조정용
  anchor?: {
    text: string;
    pageHint?: number;
    nth?: number;
    offsetXPct?: number;
    offsetYPct?: number;
    baseXPct?: number;
    baseYPct?: number;
    locked?: boolean;
  };
}

// 🔹 앵커 JSON 용 레코드 타입
interface AnchorRecord {
  componentId: string; // OverlayItem.id
  pageHint?: number;
  text: string;
  nth?: number;
  offsetXPct: number;
  offsetYPct: number;
  baseXPct?: number;
  baseYPct?: number;
}

type RenderTaskType = { promise: Promise<unknown>; cancel: () => void };

// 🔹 pdf.js 텍스트 앵커
type PageTextAnchor = {
  text: string;
  normX: number; // 0~1 (페이지 폭 기준)
  normY: number; // 0~1 (페이지 높이 기준, 위쪽=0)
  itemIndex: number;
};

// 🔹 디자인 기준 사이즈 (V1 과 동일 컨셉)
const DESIGN_RATIO = PDF_BOUNDARY.height / PDF_BOUNDARY.width;
const FIXED_W = 720;
const FIXED_H = Math.round(FIXED_W * DESIGN_RATIO); // ≒ 1020

const isSquareType = (t: OverlayType) =>
  t === 'checkbox' || t === 'circleslash';

// 공용 유틸
const withUpdatedAnchorOffset = (
  o: OverlayItem,
  xPct: number,
  yPct: number
): OverlayItem => {
  const a = o.anchor;
  if (a && a.baseXPct != null && a.baseYPct != null && !a.locked) {
    return {
      ...o,
      xPct,
      yPct,
      anchor: {
        ...a,
        offsetXPct: xPct - a.baseXPct,
        offsetYPct: yPct - a.baseYPct,
      },
    };
  }
  return { ...o, xPct, yPct };
};

// 페이지를 BW x BH 박스 안에 균일 스케일로 맞춤
function getPageFit(
  viewportW: number,
  viewportH: number,
  BW: number = FIXED_W,
  BH: number = FIXED_H
) {
  const s = Math.min(BW / viewportW, BH / viewportH);
  const drawW = viewportW * s;
  const drawH = viewportH * s;
  const offsetX = (BW - drawW) / 2;
  const offsetY = (BH - drawH) / 2;
  return { s, drawW, drawH, offsetX, offsetY };
}

// 📌 특정 페이지의 텍스트와 위치(0~1 좌표) 목록 얻기
const getPageTextAnchors = async (
  pageNo: number,
  doc: PDFDocumentProxy
): Promise<PageTextAnchor[]> => {
  try {
    const page = await doc.getPage(pageNo);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();
    const anchors: PageTextAnchor[] = [];

    (textContent.items as any[]).forEach((item, idx) => {
      const str = (item.str || '').trim();
      if (!str) return;

      const m = item.transform || item.textMatrix;
      if (!m || m.length < 6) return;

      const x = m[4];
      const y = m[5];

      // 시작점 → 뷰포트 좌표
      const [vx, vy] = (viewport as any).convertToViewportPoint(x, y);

      // item.width가 있으면 오른쪽 끝으로 변환해 중앙 X를 구함
      let cx = vx;
      try {
        const w = item.width || 0;
        const [vx2] = (viewport as any).convertToViewportPoint(x + w, y);
        cx = (vx + vx2) / 2;
      } catch {
        // width가 없으면 시작점을 그대로 사용
        cx = vx;
      }

      const normX = cx / viewport.width;
      const normY = 1 - vy / viewport.height; // 위쪽=0

      anchors.push({
        text: str,
        normX,
        normY,
        itemIndex: idx,
      });
    });

    return anchors;
  } catch (e) {
    console.warn('[PDFWorkspace] getPageTextAnchors error', e);
    return [];
  }
};

// ===== Props/Handle =====
export interface PDFWorkspaceProps {
  // 공통(에디터/뷰어) : 현재 페이지/총 페이지 변경 알림
  onPageInfoChange?: (info: {
    currentPage: number;
    totalPages: number;
  }) => void;

  // 공통 : 오버레이 보이기/숨기기
  isOverlayVisible?: boolean;

  // ⭐ 에디터 전용 : 헤더에서 넘어오는 선택 도구 상태 (지금은 안 써도 OK)
  selectedCategory?: string | null;
  selectedTool?: string | null;

  // 뷰어 모드 플래그 (true 이면 입력만, 위치편집/단축키 모두 막기)
  readonly?: boolean;

  // 부모에서 주는 전체 스케일 (Zoom)
  scale?: number;

  // ----- 뷰어 전용 props -----
  fileUrl?: string; // PDF 파일 URL
  overlays?: Record<number, OverlayItem[]>; // JSON 에서 넘어온 오버레이 (페이지별)
  logicalPages?: TemplatePage[]; // JSON 의 논리 페이지(가상페이지 + pdfPageNo 매핑)
  currentPage?: number; // 외부 제어용 현재 페이지(뷰어)
}

export interface PDFWorkspaceHandle {
  // 파일/JSON (에디터용)
  loadPdfFile: (file: File) => void;
  restoreFromJson: (file: File) => Promise<void>;
  downloadJson: () => void;
  downloadJsonAs: () => void;
  changeDocKey: () => void;

  // 컴포넌트 조작 (에디터용)
  addOverlay: (type: OverlayType) => void;
  clearPage: () => void;
  clearAll: () => void;

  alignLeft: () => void;
  alignHCenter: () => void;
  alignRight: () => void;
  alignTop: () => void;
  alignVCenter: () => void;
  alignBottom: () => void;
  distributeHorizontally: () => void;
  distributeVertically: () => void;

  resizeSelectedPlus: () => void;
  resizeSelectedMinus: () => void;

  // 페이지 이동 (에디터/뷰어 공통)
  goPrevPage: () => void;
  goNextPage: () => void;
  goToPage: (page: number) => void;
  getPageInfo: () => { currentPage: number; totalPages: number };

  // 🔹 앵커 관련
  generateAnchorsForCurrentPdf: () => Promise<void>; // 앵커 자동 생성
  repositionByExistingAnchors: () => Promise<void>; // 기존 앵커로 위치 재조정

  // (선택) 앵커 JSON 저장/로드
  downloadAnchorJson: () => void;
  restoreAnchorsFromJson: (file: File) => Promise<void>;

  // 새로 추가: 기준 컨트롤 기준 상대이동 모드
  shiftFromSelectedOnPage: () => void;  // 현재 페이지, 기준 아래만
  shiftFromSelectedAll: () => void;     // 기준 아래 + 이후 페이지 전체
}

// ======================================================================
//  PDFWorkspace (에디터 + 뷰어 겸용)
// ======================================================================
export const PDFWorkspace = forwardRef<PDFWorkspaceHandle, PDFWorkspaceProps>(
  (props, ref) => {
    const {
      onPageInfoChange,
      isOverlayVisible = true,
      readonly = false,
      scale = 1,
      fileUrl,
      currentPage: externalPage,
      logicalPages,
    } = props;

    // 뷰어에서 JSON으로 넘겨주는 오버레이 맵
    const overlaysByPage = props.overlays;

    // ====== PDF 로딩 상태 ======
    const [file, setFile] = useState<File | null>(null); // 에디터에서만 사용
    const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
    const [numPages, setNumPages] = useState(0); // 실제 PDF 페이지 수
    const [currentPage, setCurrentPage] = useState(() => externalPage ?? 1); // "논리 페이지" 기준
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const renderTaskRef = useRef<RenderTaskType | null>(null);

    // 현재 페이지 프레임 (세로/가로에 따라 720x1020 또는 1020x720)
    const [pageBox, setPageBox] = useState<{ w: number; h: number }>({
      w: FIXED_W,
      h: FIXED_H,
    });

    const [anchorDebug] = useState<
      Record<
        string,
        { page: number; text: string; normX: number; normY: number }
      >
    >({});

    // Aspect-Fit 결과 — pageBox 기준
    const [fit, setFit] = useState({
      drawW: FIXED_W,
      drawH: FIXED_H,
      offsetX: 0,
      offsetY: 0,
    });

    // ====== 오버레이 / 메타 / 채번 ======
    const [overlays, setOverlays] = useState<OverlayItem[]>([]);
    const [docKey, setDocKey] = useState('2345A');
    const seqRef = useRef({
      circleslash: 1000,
      textbox: 2000,
      checkbox: 3000,
      calendar: 4000,
      signature: 5000,
    });
    const [meta, setMeta] = useState({
      creationDate: '',
      user: 'admin',
      department: '경영팀',
    });

    // ====== 편집 전용 상태 (뷰어에서는 거의 사용 안 함) ======
    const innerRef = useRef<HTMLDivElement | null>(null);
    const [selected, setSelected] = useState<string[]>([]);
    const [isMarquee, setIsMarquee] = useState(false);
    const [marquee, setMarquee] = useState({ x: 0, y: 0, w: 0, h: 0 });
    const marqueeStartRef = useRef<{ x: number; y: number } | null>(null);

    const groupDragRef = useRef<{
      active: boolean;
      anchorUid: string | null;
      startPxByUid: Record<string, { x: number; y: number }>;
      startAnchorPx: { x: number; y: number } | null;
    }>({
      active: false,
      anchorUid: null,
      startPxByUid: {},
      startAnchorPx: null,
    });

    const clipboardRef = useRef<OverlayItem[] | null>(null);

    // ====== pdf.js worker 설정 ======
    useEffect(() => {
      (pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerSrc;
    }, []);

    // ====== 외부 currentPage props 변화 (뷰어용) ======
    useEffect(() => {
      if (typeof externalPage === 'number') {
        setCurrentPage(externalPage);
      }
    }, [externalPage]);

    // =================================================================
    //  선택된 오버레이를 px 단위로 이동 (에디터 전용)
    //  🔹 키보드 useEffect보다 위에 선언! (deps에 안전하게 넣기 위함)
    // =================================================================
    const toPx = (ov: OverlayItem) => {
      const w = ov.wPct * fit.drawW;
      const h = ov.hPct * fit.drawH;
      const x = ov.xPct * fit.drawW;
      const y = ov.yPct * fit.drawH;
      if (isSquareType(ov.type)) {
        const s = Math.min(w, h);
        return { x, y, w: s, h: s };
      }
      return { x, y, w, h };
    };

    const moveSelectedByPx = useCallback(
      (dx: number, dy: number) => {
        if (readonly) return;
        setOverlays(prev =>
          prev.map(o => {
            if (o.page !== currentPage || !selected.includes(o.uid)) return o;
            const r = toPx(o);
            const nx = Math.max(0, Math.min(fit.drawW - r.w, r.x + dx));
            const ny = Math.max(0, Math.min(fit.drawH - r.h, r.y + dy));
            return withUpdatedAnchorOffset(o, nx / fit.drawW, ny / fit.drawH);
          })
        );
      },
      [readonly, currentPage, selected, fit]
    );

    // =================================================================
    //  PDF 로드 1) 에디터 : File 기준
    // =================================================================
    useEffect(() => {
      if (!file) {
        if (!fileUrl) {
          setPdfDoc(null);
          setNumPages(0);
          setCurrentPage(1);
        }
        return;
      }

      const reader = new FileReader();
      reader.onload = async () => {
        const arrayBuffer = reader.result as ArrayBuffer;

        const tryLoad = async (withCMap: boolean) => {
          const loadingTask = (pdfjsLib as any).getDocument(
            withCMap
              ? {
                  data: arrayBuffer,
                  cMapUrl: '/pdfjs/cmaps/',
                  cMapPacked: true,
                }
              : { data: arrayBuffer }
          );
          const doc: PDFDocumentProxy = await loadingTask.promise;
          setPdfDoc(doc);
          setNumPages(doc.numPages);
          setCurrentPage(1);
          setMeta(genMeta());
        };

        try {
          await tryLoad(true);
        } catch (e) {
          console.warn('[PDFWorkspace] load with CMap failed, retry', e);
          await tryLoad(false);
        }
      };

      reader.readAsArrayBuffer(file);
    }, [file, fileUrl]);

    // =================================================================
    //  PDF 로드 2) 뷰어 : fileUrl 기준
    // =================================================================
    useEffect(() => {
      if (!fileUrl) return;

      const loadFromUrl = async () => {
        try {
          const res = await fetch(fileUrl);
          const arrayBuffer = await res.arrayBuffer();

          const tryLoad = async (withCMap: boolean) => {
            const loadingTask = (pdfjsLib as any).getDocument(
              withCMap
                ? {
                    data: arrayBuffer,
                    cMapUrl: '/pdfjs/cmaps/',
                    cMapPacked: true,
                  }
                : { data: arrayBuffer }
            );
            const doc: PDFDocumentProxy = await loadingTask.promise;
            setPdfDoc(doc);
            setNumPages(doc.numPages);
            setCurrentPage(1);
            setMeta(genMeta());
          };

          try {
            await tryLoad(true);
          } catch (e1) {
            console.warn(
              '[PDFWorkspace] load from url failed, retry without CMap',
              e1
            );
            try {
              await tryLoad(false);
            } catch (e2) {
              console.error(
                '[PDFWorkspace] load from url failed completely',
                e2
              );
            }
          }
        } catch (err) {
          console.error('[PDFWorkspace] fetch fileUrl failed', err);
        }
      };

      void loadFromUrl();
    }, [fileUrl]);

    // =================================================================
    //  현재 페이지 렌더링 (Aspect-Fit + DPR, 가로/세로 + 가상페이지)
    // =================================================================
    useEffect(() => {
      if (!pdfDoc) return;

      const render = async () => {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch (e) {
            console.warn('[PDFWorkspace] cancel renderTask failed', e);
          }
          renderTaskRef.current = null;
        }

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // ----- 뷰어 전용 : 논리 페이지/가상 페이지 처리 -----
        const hasLogical =
          readonly && Array.isArray(logicalPages) && logicalPages.length > 0;

        const lp = hasLogical ? logicalPages![currentPage - 1] : undefined;
        const mappedNo =
          lp &&
          typeof (lp as any).pdfPageNo === 'number' &&
          (lp as any).pdfPageNo > 0
            ? Math.min(
                Math.max(1, (lp as any).pdfPageNo as number),
                pdfDoc.numPages
              )
            : null;

        const isVirtual = hasLogical && !mappedNo;
        const realPageNo =
          mappedNo ?? Math.min(Math.max(currentPage, 1), pdfDoc.numPages);

        if (!isVirtual) {
          // === 실제 PDF 페이지 렌더 ===
          const page: PDFPageProxy = await pdfDoc.getPage(realPageNo);
          const viewport = page.getViewport({ scale: 1 });

          const isLandscape = viewport.width > viewport.height;
          const BW = isLandscape ? FIXED_H : FIXED_W;
          const BH = isLandscape ? FIXED_W : FIXED_H;

          setPageBox({ w: BW, h: BH });

          const { s, drawW, drawH, offsetX, offsetY } = getPageFit(
            viewport.width,
            viewport.height,
            BW,
            BH
          );
          setFit({ drawW, drawH, offsetX, offsetY });

          const dpr = window.devicePixelRatio || 1;
          canvas.style.width = `${BW}px`;
          canvas.style.height = `${BH}px`;
          canvas.width = Math.floor(BW * dpr);
          canvas.height = Math.floor(BH * dpr);

          const task = (page as any).render({
            canvasContext: ctx as any,
            viewport,
            transform: [s * dpr, 0, 0, s * dpr, offsetX * dpr, offsetY * dpr],
          }) as any;
          renderTaskRef.current = task as RenderTaskType;
          try {
            await task.promise;
          } catch (e) {
            console.warn('[PDFWorkspace] render task error (ignored)', e);
          } finally {
            renderTaskRef.current = null;
          }
        } else {
          // === 가상 페이지 렌더 (논리 페이지에만 존재, 실제 PDF 없음) ===
          const W = (lp as any)?.width || FIXED_W;
          const H = (lp as any)?.height || FIXED_H;
          const isLandscape = W > H;
          const BW = isLandscape ? FIXED_H : FIXED_W;
          const BH = isLandscape ? FIXED_W : FIXED_H;

          setPageBox({ w: BW, h: BH });
          // 가상 페이지는 프레임 전체가 draw 영역
          setFit({ drawW: BW, drawH: BH, offsetX: 0, offsetY: 0 });

          const dpr = window.devicePixelRatio || 1;
          canvas.style.width = `${BW}px`;
          canvas.style.height = `${BH}px`;
          canvas.width = Math.floor(BW * dpr);
          canvas.height = Math.floor(BH * dpr);

          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, BW, BH);
          ctx.restore();
        }
      };

      void render();

      return () => {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch (e) {
            console.warn('[PDFWorkspace] cancel on cleanup failed', e);
          }
          renderTaskRef.current = null;
        }
      };
    }, [pdfDoc, currentPage, readonly, logicalPages]);

    // =================================================================
    //  상위(Page)에 현재 페이지/총 페이지 전달
    // =================================================================
    useEffect(() => {
      const total =
        readonly && Array.isArray(logicalPages) && logicalPages.length > 0
          ? logicalPages.length
          : numPages;
      onPageInfoChange?.({ currentPage, totalPages: total });
    }, [currentPage, numPages, onPageInfoChange, readonly, logicalPages]);

    // =================================================================
    //  뷰어 모드일 때 JSON에서 넘어온 오버레이 적용
    // =================================================================
    useEffect(() => {
      if (!readonly || !overlaysByPage) return;
      const list = overlaysByPage[currentPage] ?? [];
      // 페이지 이동 시 해당 페이지 오버레이 값 복원
      setOverlays(list.map(o => ({ ...o })));
    }, [readonly, overlaysByPage, currentPage]);

    // =================================================================
    //  공통 유틸
    // =================================================================
    const genMeta = () => {
      const now = new Date();
      const z = (n: number) => String(n).padStart(2, '0');
      return {
        creationDate: `${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(
          now.getDate()
        )} ${z(now.getHours())}:${z(now.getMinutes())}:${z(now.getSeconds())}`,
        user: meta.user,
        department: meta.department,
      };
    };

    const nextId = (type: OverlayType, page: number) => {
      const cur = ++(seqRef.current as any)[type];
      const p = String(page).padStart(3, '0');
      const c = String(cur).padStart(4, '0');
      return `${docKey}${p}${c}`.slice(0, 12);
    };

    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

    // =================================================================
    //  에디터 전용 : 위치/크기 조정 헬퍼
    // =================================================================
    const applyRect = (
      uid: string,
      left: number,
      top: number,
      width: number,
      height: number
    ) => {
      const wPct = clamp01(width / fit.drawW);
      const hPct = clamp01(height / fit.drawH);
      const xPct = clamp01(left / fit.drawW);
      const yPct = clamp01(top / fit.drawH);

      setOverlays(prev =>
        prev.map(o => {
          if (o.uid !== uid) return o;

          // 정사각형 타입 처리
          const wP = isSquareType(o.type) ? Math.min(wPct, hPct) : wPct;
          const hP = isSquareType(o.type) ? Math.min(wPct, hPct) : hPct;

          // 위치 클램프
          const cx = Math.max(0, Math.min(1 - wP, xPct));
          const cy = Math.max(0, Math.min(1 - hP, yPct));

          // ★ 앵커 오프셋도 함께 갱신
          return withUpdatedAnchorOffset({ ...o, wPct: wP, hPct: hP }, cx, cy);
        })
      );
    };

    // ★ 위치만 갱신(정렬/분배용) — 크기 보존
    const applyPos = (uid: string, left: number, top: number) => {
      setOverlays(prev =>
        prev.map(o => {
          if (o.uid !== uid) return o;

          const sW = isSquareType(o.type) ? Math.min(o.wPct, o.hPct) : o.wPct;
          const sH = isSquareType(o.type) ? Math.min(o.wPct, o.hPct) : o.hPct;
          const w = sW * fit.drawW;
          const h = sH * fit.drawH;
          const clampedX = Math.max(0, Math.min(fit.drawW - w, left));
          const clampedY = Math.max(0, Math.min(fit.drawH - h, top));

          // px -> pct
          const xPct = clampedX / fit.drawW;
          const yPct = clampedY / fit.drawH;

          // ★ 앵커 오프셋도 함께 갱신
          return withUpdatedAnchorOffset(o, xPct, yPct);
        })
      );
    };

    // =================================================================
    //  에디터 전용 : overlay 추가/삭제
    // =================================================================
    const addOverlay = (type: OverlayType) => {
      if (readonly) return; // 뷰어에서는 추가 막기
      if (!pdfDoc) return;
      const def: Record<
        OverlayType,
        { wPct: number; hPct: number; value: string }
      > = {
        circleslash: { wPct: 0.06, hPct: 0.06, value: '' },
        textbox: { wPct: 0.32, hPct: 0.12, value: '' },
        checkbox: { wPct: 0.06, hPct: 0.06, value: 'n' },
        calendar: { wPct: 0.26, hPct: 0.09, value: '' },
        signature: { wPct: 0.18, hPct: 0.1, value: '' },
      };

      let { wPct, hPct } = def[type];
      const { value } = def[type];
      if (isSquareType(type)) {
        const s = Math.min(wPct, hPct);
        wPct = s;
        hPct = s;
      }

      const id = nextId(type, currentPage);
      setOverlays(prev => [
        ...prev,
        {
          uid: `${type}-${Date.now()}-${Math.random()}`,
          id,
          type,
          xPct: 0.25,
          yPct: 0.25,
          wPct,
          hPct,
          page: currentPage,
          value,
        },
      ]);
    };

    const clearPage = () => {
      if (readonly) return;
      setOverlays(prev => prev.filter(o => o.page !== currentPage));
    };
    const clearAll = () => setOverlays([]);

    // =================================================================
    //  JSON 저장/로드 (에디터에서 사용)
    // =================================================================
    const buildJson = () => {
      if (!pdfDoc) return null;
      const out: any = {
        creationDate: meta.creationDate,
        user: meta.user,
        department: meta.department,
        pdfInfo: {
          totalPages: numPages,
          canvasWidth: FIXED_W,
          canvasHeight: FIXED_H,
        },
        pages: [] as any[],
      };
      for (let p = 1; p <= numPages; p++) {
        const items = overlays.filter(o => o.page === p);
        out.pages.push({
          page: p,
          pdfPageNo: p,
          width: FIXED_W,
          height: FIXED_H,
          isChange: items.length > 0 ? 'Y' : 'N',
          components: items.map(o => ({
            id: o.id,
            type: o.type,
            x: Math.round(o.xPct * FIXED_W),
            y: Math.round(o.yPct * FIXED_H),
            width: Math.round(o.wPct * FIXED_W),
            height: Math.round(o.hPct * FIXED_H),
            xPct: o.xPct,
            yPct: o.yPct,
            wPct: o.wPct,
            hPct: o.hPct,
            value: o.value ?? '',
            // ❗ 여기서는 anchor 를 빼주면 “좌표 JSON”은 깔끔하게 유지됨
            // anchor: o.anchor ?? null,
          })),
        });
      }
      return out;
    };

    const downloadJson = () => {
      const data = buildJson();
      if (!data) return;
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      saveAs(blob, `template_${new Date().toISOString().slice(0, 10)}.json`);
    };

    const downloadJsonAs = () => {
      const data = buildJson();
      if (!data) return;
      const today = new Date().toISOString().slice(0, 10);
      const defaultBase = `template_${docKey}_${today}`;
      const input = prompt(
        '저장할 파일명을 입력하세요 (확장자 없이 또는 .json 포함):',
        defaultBase
      );
      if (input === null) return;
      const safeBase = input.trim().replace(/[/\\?%*:|"<>]/g, '_');
      const fileName = safeBase.toLowerCase().endsWith('.json')
        ? safeBase
        : `${safeBase}.json`;
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      saveAs(blob, fileName);
    };

    const restoreFromJson = async (jf: File) => {
      try {
        const txt = await jf.text();
        const obj = JSON.parse(txt);
        if (!Array.isArray(obj?.pages)) {
          alert('올바른 JSON 포맷이 아닙니다.');
          return;
        }
        const restored: OverlayItem[] = [];
        obj.pages.forEach((pg: any) => {
          const W: number = pg.width || FIXED_W;
          const H: number = pg.height || FIXED_H;
          (pg.components || []).forEach((c: any) => {
            const xPct = typeof c.xPct === 'number' ? c.xPct : c.x / W;
            const yPct = typeof c.yPct === 'number' ? c.yPct : c.y / H;
            const wPct = typeof c.wPct === 'number' ? c.wPct : c.width / W;
            const hPct = typeof c.hPct === 'number' ? c.hPct : c.height / H;
            restored.push({
              uid: `${c.type}-${Date.now()}-${Math.random()}`,
              id: String(c.id),
              type: c.type as OverlayType,
              xPct: Math.max(0, Math.min(1, xPct)),
              yPct: Math.max(0, Math.min(1, yPct)),
              wPct: Math.max(0.01, Math.min(1, wPct)),
              hPct: Math.max(0.01, Math.min(1, hPct)),
              page: Number(pg.page) || 1,
              value: typeof c.value === 'string' ? c.value : '',
              // anchor 는 별도 JSON에서 복원할 거라 일단 안 넣음
            });
          });
        });
        setOverlays(restored);
        setCurrentPage(1);
        setSelected([]);
      } catch (err) {
        console.error(err);
        alert('JSON 로드 중 오류가 발생했습니다.');
      }
    };

    // =================================================================
    //  🔹 앵커 전용 JSON 저장/로드
    // =================================================================
    const buildAnchorJson = () => {
      const anchors: AnchorRecord[] = overlays
        .filter(ov => ov.anchor && ov.anchor.text)
        .map(ov => {
          const a = ov.anchor!;
          return {
            componentId: ov.id,
            pageHint: a.pageHint,
            text: a.text,
            nth: a.nth,
            offsetXPct: a.offsetXPct ?? 0,
            offsetYPct: a.offsetYPct ?? 0,
            baseXPct: a.baseXPct,
            baseYPct: a.baseYPct,
          };
        });

      return {
        docKey,
        anchors,
      };
    };

    const downloadAnchorJson = () => {
      const data = buildAnchorJson();
      if (!data.anchors || data.anchors.length === 0) {
        alert('저장할 앵커 정보가 없습니다.');
        return;
      }
      const today = new Date().toISOString().slice(0, 10);
      const fileName = `anchors_${docKey}_${today}.json`;
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      saveAs(blob, fileName);
    };

    const restoreAnchorsFromJson = async (f: File) => {
      try {
        const txt = await f.text();
        const obj = JSON.parse(txt);
        if (!Array.isArray(obj?.anchors)) {
          alert('올바른 Anchor JSON 포맷이 아닙니다.');
          return;
        }

        const map = new Map<string, AnchorRecord>();
        (obj.anchors as any[]).forEach(a => {
          if (!a) return;
          if (typeof a.componentId !== 'string') return;
          if (!a.text) return;
          map.set(a.componentId, a as AnchorRecord);
        });

        setOverlays(prev =>
          prev.map(ov => {
            const rec = map.get(ov.id);
            if (!rec) return ov;
            return {
              ...ov,
              anchor: {
                text: rec.text,
                pageHint: rec.pageHint,
                nth: rec.nth,
                offsetXPct: rec.offsetXPct,
                offsetYPct: rec.offsetYPct,
                baseXPct: rec.baseXPct,
                baseYPct: rec.baseYPct,
              },
            };
          })
        );

        alert('Anchor JSON에서 앵커 정보를 복원했습니다.');
      } catch (e) {
        console.error(e);
        alert('Anchor JSON 로드 중 오류가 발생했습니다.');
      }
    };

    // =================================================================
    //  뷰어 전용 : 값 입력 컨트롤 (checkbox, date, 서명 등)
    // =================================================================
    const setCheckbox = (uid: string, checked: boolean) =>
      setOverlays(prev =>
        prev.map(o =>
          o.uid === uid ? { ...o, value: checked ? 'y' : 'n' } : o
        )
      );

    const cycleCircle = (uid: string) =>
      setOverlays(prev =>
        prev.map(o => {
          if (o.uid !== uid) return o;
          const order = ['', '◯', '⌀', 'N/A'];
          const idx = order.indexOf(o.value || '');
          const next = order[(idx + 1 + order.length) % order.length];
          return { ...o, value: next };
        })
      );

    const setText = (uid: string, value: string) =>
      setOverlays(prev => prev.map(o => (o.uid === uid ? { ...o, value } : o)));

    const setDate = (uid: string, value: string) =>
      setOverlays(prev => prev.map(o => (o.uid === uid ? { ...o, value } : o)));

    const setSignature = (uid: string) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = e => {
        const f = (e.currentTarget as HTMLInputElement).files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          setOverlays(prev =>
            prev.map(o =>
              o.uid === uid ? { ...o, value: String(reader.result || '') } : o
            )
          );
        };
        reader.readAsDataURL(f);
      };
      input.click();
    };

    // =================================================================
    //  편집용 마우스 핸들러 (뷰어에서는 readonly 체크로 모두 막는다)
    // =================================================================
    const onInnerMouseDown: React.MouseEventHandler<HTMLDivElement> = e => {
      if (readonly) return;
      if (!innerRef.current) return;
      const r = innerRef.current.getBoundingClientRect();
      const s = scale || 1;
      const x = (e.clientX - r.left) / s;
      const y = (e.clientY - r.top) / s;
      marqueeStartRef.current = { x, y };
      setMarquee({ x, y, w: 0, h: 0 });
      setIsMarquee(true);
      if (!(e.shiftKey || e.ctrlKey || e.metaKey)) setSelected([]);
    };

    const onInnerMouseMove: React.MouseEventHandler<HTMLDivElement> = e => {
      if (readonly) return;
      if (!isMarquee || !marqueeStartRef.current || !innerRef.current) return;
      const r = innerRef.current.getBoundingClientRect();
      const s = scale || 1;
      const x = (e.clientX - r.left) / s;
      const y = (e.clientY - r.top) / s;
      const x0 = Math.min(marqueeStartRef.current.x, x);
      const y0 = Math.min(marqueeStartRef.current.y, y);
      const w = Math.abs(x - marqueeStartRef.current.x);
      const h = Math.abs(y - marqueeStartRef.current.y);
      setMarquee({ x: x0, y: y0, w, h });
    };

    const rectsIntersect = (
      a: { x: number; y: number; w: number; h: number },
      b: { x: number; y: number; w: number; h: number }
    ) =>
      a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

    const onInnerMouseUp: React.MouseEventHandler<HTMLDivElement> = () => {
      if (readonly) return;
      if (!isMarquee) return;
      setIsMarquee(false);
      marqueeStartRef.current = null;
      if (marquee.w < 3 && marquee.h < 3) return;
      const newly = overlays
        .filter(o => o.page === currentPage)
        .filter(o => {
          const r = toPx(o);
          return rectsIntersect({ x: r.x, y: r.y, w: r.w, h: r.h }, marquee);
        })
        .map(o => o.uid);
      setSelected(prev => Array.from(new Set([...prev, ...newly])));
    };

    const onOverlayMouseDown = (e: MouseEvent, uid: string) => {
      if (readonly) return;
      e.stopPropagation();
      setIsMarquee(false);
      marqueeStartRef.current = null;
      setMarquee({ x: 0, y: 0, w: 0, h: 0 });
      const multi =
        (e as MouseEvent).shiftKey ||
        (e as MouseEvent).ctrlKey ||
        (e as MouseEvent).metaKey;
      setSelected(prev => {
        const has = prev.includes(uid);
        return multi
          ? has
            ? prev.filter(id => id !== uid)
            : [...prev, uid]
          : has
            ? prev
            : [uid];
      });
    };

    const onOverlayDragStart = (uid: string, _e: any, d: any) => {
      if (readonly) return;
      const sel = selected.includes(uid) ? selected : [uid];
      const startPxByUid: Record<string, { x: number; y: number }> = {};
      overlays
        .filter(o => o.page === currentPage && sel.includes(o.uid))
        .forEach(o => {
          const { x, y } = toPx(o);
          startPxByUid[o.uid] = { x, y };
        });
      groupDragRef.current = {
        active: true,
        anchorUid: uid,
        startPxByUid,
        startAnchorPx: { x: d.x, y: d.y },
      };
    };

    const onOverlayDrag = (uid: string, _e: any, d: any) => {
      if (readonly) return;
      const st = groupDragRef.current;
      if (!st.active || !st.startAnchorPx) return;
      const dx = d.x - st.startAnchorPx.x;
      const dy = d.y - st.startAnchorPx.y;
      const sel = selected.includes(uid) ? selected : [uid];
      setOverlays(prev =>
        prev.map(o => {
          if (o.page !== currentPage || !sel.includes(o.uid)) return o;
          const start = st.startPxByUid[o.uid] || toPx(o);
          const nx = start.x + dx;
          const ny = start.y + dy;
          const w =
            (isSquareType(o.type) ? Math.min(o.wPct, o.hPct) : o.wPct) *
            fit.drawW;
          const h =
            (isSquareType(o.type) ? Math.min(o.wPct, o.hPct) : o.hPct) *
            fit.drawH;
          const clampedX = Math.max(0, Math.min(fit.drawW - w, nx));
          const clampedY = Math.max(0, Math.min(fit.drawH - h, ny));
          const nextXPct = clampedX / fit.drawW;
          const nextYPct = clampedY / fit.drawH;
          return withUpdatedAnchorOffset(o, nextXPct, nextYPct);
        })
      );
    };

    const onOverlayDragStop = () => {
      if (readonly) return;
      groupDragRef.current = {
        active: false,
        anchorUid: null,
        startPxByUid: {},
        startAnchorPx: null,
      };
    };

    // =================================================================
    //  에디터 전용 : 키보드 단축키
    // =================================================================
    useEffect(() => {
      if (readonly) return; // 뷰어에서는 전부 막기
      const onKey = (e: KeyboardEvent) => {
        const mod = e.ctrlKey || e.metaKey;
        const inPage = overlays.filter(o => o.page === currentPage);
        if (mod && e.key.toLowerCase() === 'c') {
          clipboardRef.current = inPage
            .filter(o => selected.includes(o.uid))
            .map(o => ({ ...o }));
          e.preventDefault();
        }
        if (mod && e.key.toLowerCase() === 'v') {
          const src = clipboardRef.current || [];
          if (src.length === 0) return;
          const offsetPx = 12;
          setOverlays(prev => {
            const created: OverlayItem[] = [];
            src.forEach(s => {
              const r = toPx(s);
              const nx = Math.min(Math.max(0, r.x + offsetPx), fit.drawW - r.w);
              const ny = Math.min(Math.max(0, r.y + offsetPx), fit.drawH - r.h);
              created.push({
                ...s,
                uid: `${s.type}-${Date.now()}-${Math.random()}`,
                id: nextId(s.type, currentPage),
                page: currentPage,
                xPct: nx / fit.drawW,
                yPct: ny / fit.drawH,
              });
            });
            setSelected(created.map(c => c.uid));
            return [...prev, ...created];
          });
          e.preventDefault();
        }
        if (mod && e.key.toLowerCase() === 'd') {
          const src = inPage.filter(o => selected.includes(o.uid));
          if (src.length === 0) return;
          const offsetPx = 12;
          setOverlays(prev => {
            const created: OverlayItem[] = [];
            src.forEach(s => {
              const r = toPx(s);
              const nx = Math.min(Math.max(0, r.x + offsetPx), fit.drawW - r.w);
              const ny = Math.min(Math.max(0, r.y + offsetPx), fit.drawH - r.h);
              created.push({
                ...s,
                uid: `${s.type}-${Date.now()}-${Math.random()}`,
                id: nextId(s.type, currentPage),
                page: currentPage,
                xPct: nx / fit.drawW,
                yPct: ny / fit.drawH,
              });
            });
            setSelected(created.map(c => c.uid));
            return [...prev, ...created];
          });
          e.preventDefault();
        }
        if (mod && e.key.toLowerCase() === 'a') {
          setSelected(inPage.map(o => o.uid));
          e.preventDefault();
        }
        if (e.key === 'Delete' || e.key === 'Backspace') {
          if (selected.length === 0) return;
          setOverlays(prev => prev.filter(o => !selected.includes(o.uid)));
          setSelected([]);
          e.preventDefault();
        }

        // 방향키로 미세 이동 (1px, Shift + 방향키면 5px)
        if (
          !mod &&
          ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
        ) {
          const step = e.shiftKey ? 5 : 1;
          let dx = 0;
          let dy = 0;

          if (e.key === 'ArrowLeft') dx = -step;
          if (e.key === 'ArrowRight') dx = step;
          if (e.key === 'ArrowUp') dy = -step;
          if (e.key === 'ArrowDown') dy = step;

          moveSelectedByPx(dx, dy);
          e.preventDefault();
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [selected, overlays, currentPage, fit, readonly, moveSelectedByPx]);

    // =================================================================
    //  에디터 전용 : 정렬/분배 + 크기 조정
    // =================================================================
    const selectedInPage = () =>
      overlays.filter(o => o.page === currentPage && selected.includes(o.uid));

    const alignLeft = () => {
      if (readonly) return;
      const items = selectedInPage();
      if (items.length < 2) return;
      const minL = Math.min(...items.map(o => toPx(o).x));
      items.forEach(o => {
        const r = toPx(o);
        applyPos(o.uid, minL, r.y);
      });
    };

    const alignRight = () => {
      if (readonly) return;
      const items = selectedInPage();
      if (items.length < 2) return;
      const maxR = Math.max(
        ...items.map(o => {
          const r = toPx(o);
          return r.x + r.w;
        })
      );
      items.forEach(o => {
        const r = toPx(o);
        applyPos(o.uid, maxR - r.w, r.y);
      });
    };

    const alignHCenter = () => {
      if (readonly) return;
      const items = selectedInPage();
      if (items.length < 2) return;
      const minL = Math.min(...items.map(o => toPx(o).x));
      const maxR = Math.max(
        ...items.map(o => {
          const r = toPx(o);
          return r.x + r.w;
        })
      );
      const center = (minL + maxR) / 2;
      items.forEach(o => {
        const r = toPx(o);
        applyPos(o.uid, center - r.w / 2, r.y);
      });
    };

    const alignTop = () => {
      if (readonly) return;
      const items = selectedInPage();
      if (items.length < 2) return;
      const minT = Math.min(...items.map(o => toPx(o).y));
      items.forEach(o => {
        const r = toPx(o);
        applyPos(o.uid, r.x, minT);
      });
    };

    const alignBottom = () => {
      if (readonly) return;
      const items = selectedInPage();
      if (items.length < 2) return;
      const maxB = Math.max(
        ...items.map(o => {
          const r = toPx(o);
          return r.y + r.h;
        })
      );
      items.forEach(o => {
        const r = toPx(o);
        applyPos(o.uid, r.x, maxB - r.h);
      });
    };

    const alignVCenter = () => {
      if (readonly) return;
      const items = selectedInPage();
      if (items.length < 2) return;
      const minT = Math.min(...items.map(o => toPx(o).y));
      const maxB = Math.max(
        ...items.map(o => {
          const r = toPx(o);
          return r.y + r.h;
        })
      );
      const center = (minT + maxB) / 2;
      items.forEach(o => {
        const r = toPx(o);
        applyPos(o.uid, r.x, center - r.h / 2);
      });
    };

    const distributeHorizontally = () => {
      if (readonly) return;
      const items = selectedInPage();
      if (items.length < 3) return;
      const sorted = [...items].sort(
        (a, b) => toPx(a).x + toPx(a).w / 2 - (toPx(b).x + toPx(b).w / 2)
      );
      const centers = sorted.map(o => toPx(o).x + toPx(o).w / 2);
      const minC = centers[0];
      const maxC = centers[centers.length - 1];
      const step = (maxC - minC) / (centers.length - 1);
      sorted.forEach((o, i) => {
        if (i === 0 || i === sorted.length - 1) return;
        const r = toPx(o);
        const cx = minC + step * i;
        applyPos(o.uid, cx - r.w / 2, r.y);
      });
    };

    const distributeVertically = () => {
      if (readonly) return;
      const items = selectedInPage();
      if (items.length < 3) return;
      const sorted = [...items].sort(
        (a, b) => toPx(a).y + toPx(a).h / 2 - (toPx(b).y + toPx(b).h / 2)
      );
      const centers = sorted.map(o => toPx(o).y + toPx(o).h / 2);
      const minC = centers[0];
      const maxC = centers[centers.length - 1];
      const step = (maxC - minC) / (centers.length - 1);
      sorted.forEach((o, i) => {
        if (i === 0 || i === sorted.length - 1) return;
        const r = toPx(o);
        const cy = minC + step * i;
        applyPos(o.uid, r.x, cy - r.h / 2);
      });
    };

    const resizeSelected = (factor: number) => {
      const items = overlays.filter(
        o => o.page === currentPage && selected.includes(o.uid)
      );
      if (items.length === 0) return;

      const minPx = 12;
      const minPctW = minPx / fit.drawW;
      const minPctH = minPx / fit.drawH;

      setOverlays(prev =>
        prev.map(o => {
          if (o.page !== currentPage || !selected.includes(o.uid)) return o;

          if (isSquareType(o.type)) {
            const s = Math.min(o.wPct, o.hPct);
            let newS = Math.max(Math.max(minPctW, minPctH), s * factor);
            newS = Math.min(1, newS);
            const cx = o.xPct + s / 2;
            const cy = o.yPct + s / 2;
            let nx = cx - newS / 2;
            let ny = cy - newS / 2;
            nx = Math.max(0, Math.min(1 - newS, nx));
            ny = Math.max(0, Math.min(1 - newS, ny));
            return { ...o, xPct: nx, yPct: ny, wPct: newS, hPct: newS };
          }

          const r = toPx(o);
          const newW = Math.max(minPx, r.w * factor);
          const newH = Math.max(minPx, r.h * factor);
          let nx = r.x + r.w / 2 - newW / 2;
          let ny = r.y + r.h / 2 - newH / 2;
          nx = Math.max(0, Math.min(fit.drawW - newW, nx));
          ny = Math.max(0, Math.min(fit.drawH - newH, ny));
          const wPct = newW / fit.drawW;
          const hPct = newH / fit.drawH;
          const xPct = nx / fit.drawW;
          const yPct = ny / fit.drawH;
          const next = {
            ...o,
            wPct: isSquareType(o.type) ? Math.min(wPct, hPct) : wPct,
            hPct: isSquareType(o.type) ? Math.min(wPct, hPct) : hPct,
          };
          const clampedX = Math.max(0, Math.min(1 - next.wPct, xPct));
          const clampedY = Math.max(0, Math.min(1 - next.hPct, yPct));
          return withUpdatedAnchorOffset(next, clampedX, clampedY);
        })
      );
    };

    // 문서키 변경 (에디터용)
    const changeDocKey = () => {
      const key = prompt('문서키(4~5자리 영숫자):', docKey) || docKey;
      const v = (key.match(/[A-Za-z0-9]+/g)?.join('') || docKey).slice(0, 5);
      setDocKey(v);
      seqRef.current = {
        circleslash: 1000,
        textbox: 2000,
        checkbox: 3000,
        calendar: 4000,
        signature: 5000,
      };
      alert(`문서키=${v} / 채번 초기화됨`);
    };

    // =================================================================
    //  페이지 이동 (에디터/뷰어 공통) — 뷰어는 논리페이지 길이 기준
    // =================================================================
    const getTotalPagesInternal = () =>
      readonly && Array.isArray(logicalPages) && logicalPages.length > 0
        ? logicalPages.length
        : (pdfDoc?.numPages ?? numPages);

    const goPrevPage = () => {
      setCurrentPage(p => Math.max(1, p - 1));
    };
    const goNextPage = () => {
      const total = getTotalPagesInternal();
      setCurrentPage(p => Math.min(total, p + 1));
    };
    const goToPage = (page: number) => {
      const total = getTotalPagesInternal();
      const p = Math.min(Math.max(1, page), total);
      setCurrentPage(p);
    };

    const getPageInfo = () => ({
      currentPage,
      totalPages: getTotalPagesInternal(),
    });

    // =================================================================
    //  JSON 위치 재조정: 🔹 1) 앵커 자동 생성  🔹 2) 기존 앵커로 재배치
    // =================================================================

    // 1) 현재 PDF + 현재 오버레이를 기준으로 앵커를 자동 생성
    const generateAnchorsForCurrentPdf = async () => {
      if (!pdfDoc) {
        alert('먼저 PDF를 불러온 뒤에 앵커 자동 생성을 실행할 수 있습니다.');
        return;
      }

      const doc = pdfDoc;
      const totalPages = doc.numPages;
      const textCache = new Map<number, PageTextAnchor[]>();

      const loadPageAnchors = async (
        pageNo: number
      ): Promise<PageTextAnchor[]> => {
        const cached = textCache.get(pageNo);
        if (cached) return cached;
        const list = await getPageTextAnchors(pageNo, doc);
        textCache.set(pageNo, list);
        return list;
      };

      const isNumberingOnly = (s: string) => /^\d+(\.\d+)*$/.test(s.trim());

      let hasNewAnchor = false;

      const updated: OverlayItem[] = await Promise.all(
        overlays.map(async ov => {
          // 이미 앵커 있으면 건드리지 않음
          if (ov.anchor && ov.anchor.text) return ov;

          const pageNo = Math.min(Math.max(1, ov.page || 1), totalPages);
          const texts = await loadPageAnchors(pageNo);
          if (!texts || texts.length === 0) return ov;

          // ----- 컴포넌트 박스 기준 (왼쪽 + 세로 중심) -----
          /*const ovW = isSquareType(ov.type)
            ? Math.min(ov.wPct, ov.hPct)
            : ov.wPct;*/
          const ovH = isSquareType(ov.type)
            ? Math.min(ov.wPct, ov.hPct)
            : ov.hPct;

          const leftX = ov.xPct; // 컴포넌트 왼쪽 (가상 세로선)
          const topY = ov.yPct;
          const bottomY = ov.yPct + ovH;
          const centerY = (topY + bottomY) / 2; // 세로 중심

          const anchorPX = leftX;
          const anchorPY = centerY;

          // 1차: 숫자 패턴 + 컴포넌트 왼쪽 근처(조금 오른쪽까지 허용)
          const numericCandidates = texts.filter(
            t => isNumberingOnly(t.text) && t.normX <= leftX + 0.02
          );

          let pool = numericCandidates.length > 0 ? numericCandidates : texts;

          // 2차: 같은 라인(세로로 가까운) 우선
          const sameLine = pool.filter(t => Math.abs(t.normY - centerY) < 0.05);
          if (sameLine.length > 0) {
            pool = sameLine;
          }

          // 3차: 스코어링 (세로 차이를 더 민감하게)
          let best: PageTextAnchor | null = null;
          let bestScore = Infinity;

          for (const t of pool) {
            const dx = anchorPX - t.normX;
            const dy = anchorPY - t.normY;
            const score = (Math.abs(dy) * 3) ** 2 + dx * dx;
            if (score < bestScore) {
              bestScore = score;
              best = t;
            }
          }

          if (!best) return ov;

          // 너무 멀면 버리기
          const MAX_DIST2 = 0.25 * 0.25;
          const ddx = anchorPX - best.normX;
          const ddy = anchorPY - best.normY;
          if (ddx * ddx + ddy * ddy > MAX_DIST2) return ov;

          const { text: bestText, itemIndex: bestIdx, normX, normY } = best;
          const sameText = texts.filter(t => t.text === bestText);
          const nth = sameText.findIndex(t => t.itemIndex === bestIdx) + 1 || 1;

          const baseXPct = normX;
          const baseYPct = normY;
          const offsetXPct = ov.xPct - baseXPct;
          const offsetYPct = ov.yPct - baseYPct;

          hasNewAnchor = true;

          return {
            ...ov,
            anchor: {
              text: bestText,
              pageHint: pageNo,
              nth,
              offsetXPct,
              offsetYPct,
              baseXPct,
              baseYPct,
            },
          } as OverlayItem;
        })
      );

      if (!hasNewAnchor) {
        alert(
          '새로 생성할 앵커가 없습니다. (이미 모든 컴포넌트에 앵커가 있거나, 텍스트를 찾지 못했습니다.)'
        );
        return;
      }

      setOverlays(updated);
      alert(
        'PDF 텍스트를 기준으로 앵커 정보를 자동 생성했습니다.\n이 상태에서 Anchor JSON을 저장해 두면, 서식 개정 시 재사용할 수 있습니다.'
      );
    };

    // 2) 이미 앵커가 있는 컴포넌트를, 현재 PDF 텍스트 기준으로 재배치
    const repositionByExistingAnchors = async () => {
      if (!pdfDoc) {
        alert('먼저 PDF를 불러온 뒤에 위치 재조정을 실행할 수 있습니다.');
        return;
      }

      const doc = pdfDoc;
      const totalPages = doc.numPages;
      const textCache = new Map<number, PageTextAnchor[]>();

      const loadPageAnchors = async (
        pageNo: number
      ): Promise<PageTextAnchor[]> => {
        const cached = textCache.get(pageNo);
        if (cached) return cached;
        const list = await getPageTextAnchors(pageNo, doc);
        textCache.set(pageNo, list);
        return list;
      };

      const adjusted: OverlayItem[] = await Promise.all(
        overlays.map(async ov => {
          const a = ov.anchor;
          if (!a || !a.text) return ov; // 앵커 없는 놈은 건드리지 않음

          const hintPage =
            typeof a.pageHint === 'number' && a.pageHint > 0
              ? Math.min(Math.max(1, a.pageHint), totalPages)
              : Math.min(Math.max(1, ov.page || 1), totalPages);

          const findOnPage = async (
            pageNo: number
          ): Promise<PageTextAnchor | null> => {
            const texts = await loadPageAnchors(pageNo);
            const matches = texts.filter(t => t.text === a.text);
            if (matches.length === 0) return null;

            // baseXPct/baseYPct 가 있으면 그 좌표와 가장 가까운 텍스트 선택
            if (
              typeof a.baseXPct === 'number' &&
              typeof a.baseYPct === 'number'
            ) {
              let best: PageTextAnchor | null = null;
              let bestScore = Infinity;
              for (const t of matches) {
                const dx = t.normX - a.baseXPct!;
                const dy = t.normY - a.baseYPct!;
                const d2 = dx * dx + dy * dy;
                if (d2 < bestScore) {
                  bestScore = d2;
                  best = t;
                }
              }
              return best;
            }

            // (구버전 호환) base 값이 없으면 nth 기준으로 선택
            const idx =
              typeof a.nth === 'number' && a.nth > 0
                ? Math.min(a.nth, matches.length) - 1
                : 0;
            return matches[idx] ?? matches[0] ?? null;
          };

          // 1차: pageHint에서 찾기
          let base = await findOnPage(hintPage);

          // 2차: 못 찾았으면 전체 페이지 스캔
          if (!base) {
            for (let p = 1; p <= totalPages; p++) {
              if (p === hintPage) continue;
              base = await findOnPage(p);
              if (base) break;
            }
          }

          if (!base) {
            console.warn(
              '[PDFWorkspace] anchor text not found in PDF:',
              a.text,
              ov.id
            );
            return ov;
          }

          let nx = base.normX + (a.offsetXPct ?? 0);
          let ny = base.normY + (a.offsetYPct ?? 0);

          // 0~1 범위 클램프 (컨트롤 크기 고려)
          nx = Math.max(0, Math.min(1 - ov.wPct, nx));
          ny = Math.max(0, Math.min(1 - ov.hPct, ny));

          return {
            ...ov,
            xPct: nx,
            yPct: ny,
            page: hintPage,
            anchor: {
              ...a,
              baseXPct: base.normX,
              baseYPct: base.normY,
            },
          } as OverlayItem;
        })
      );

      setOverlays(adjusted);
      alert('기존 앵커 정보를 기준으로 JSON 컴포넌트 위치를 재조정했습니다.');
    };

    // =================================================================
    //  외부 ref 로 메서드 노출
    // =================================================================
    useImperativeHandle(ref, () => ({
      loadPdfFile: (f: File) => {
        setFile(f);
        setOverlays([]);
        setSelected([]);
      },
      restoreFromJson,
      downloadJson,
      downloadJsonAs,
      changeDocKey,
      addOverlay,
      clearPage,
      clearAll,
      alignLeft,
      alignHCenter,
      alignRight,
      alignTop,
      alignVCenter,
      alignBottom,
      distributeHorizontally,
      distributeVertically,
      resizeSelectedPlus: () => resizeSelected(1.1),
      resizeSelectedMinus: () => resizeSelected(0.9),
      goPrevPage,
      goNextPage,
      goToPage,
      getPageInfo,

      // 🔹 앵커 관련
      generateAnchorsForCurrentPdf,
      repositionByExistingAnchors,
      downloadAnchorJson,
      restoreAnchorsFromJson,
    }));

    // =================================================================
    //  렌더링 시 공통 스타일 / 컨텐츠
    // =================================================================
    const renderOverlayContent = (ov: OverlayItem) => {
      // ===== 뷰어 모드 : 실제 입력 컨트롤 =====
      if (readonly) {
        switch (ov.type) {
          case 'textbox':
            return (
              <textarea
                value={ov.value ?? ''}
                onChange={e => {
                  const el = e.currentTarget as HTMLTextAreaElement;
                  const prev = ov.value ?? '';
                  const next = el.value;
                  if (el.scrollHeight > el.clientHeight) {
                    el.value = prev;
                    return;
                  }
                  setText(ov.uid, next);
                }}
                rows={3}
                style={{
                  width: '100%',
                  height: '100%',
                  border: '1px solid #aaa',
                  borderRadius: 0,
                  padding: 0,
                  resize: 'none',
                  overflow: 'hidden',
                  boxSizing: 'border-box',
                  fontSize: 12,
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
                onChange={e => setCheckbox(ov.uid, e.currentTarget.checked)}
                style={{ width: '80%', height: '80%', cursor: 'pointer' }}
              />
            );
          }

          case 'circleslash':
            return (
              <button
                onClick={() => cycleCircle(ov.uid)}
                title="'', ◯, ⌀, N/A 순환"
                style={{ padding: '2px 6px', fontSize: 12, color: '#333' }}
              >
                {ov.value || '공란'}
              </button>
            );

          case 'calendar':
            return (
              <input
                type="date"
                value={ov.value ?? ''}
                onChange={e => setDate(ov.uid, e.currentTarget.value)}
                style={{
                  width: '96%',
                  height: '80%',
                  fontSize: 12,
                  color: '#333',
                }}
              />
            );

          case 'signature':
            return (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: 2,
                  boxSizing: 'border-box',
                }}
              >
                {ov.value?.startsWith('data:image/') ? (
                  <img
                    src={ov.value}
                    alt="서명"
                    style={{
                      maxWidth: '70%',
                      maxHeight: '70%',
                      objectFit: 'contain',
                    }}
                  />
                ) : (
                  <span style={{ fontSize: 11, color: '#666' }}>서명 없음</span>
                )}
                <button
                  type="button"
                  onClick={() => setSignature(ov.uid)}
                  style={{
                    fontSize: 11,
                    padding: '2px 6px',
                    borderRadius: 4,
                    border: '1px solid #ddd',
                    background: '#f9fafb',
                  }}
                >
                  업로드
                </button>
              </div>
            );

          default:
            return <div />;
        }
      }

      // ===== 에디터 모드 : 위치 편집용 더미 뷰 =====
      const base: React.CSSProperties = {
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 14,
        color: '#333',
      };
      switch (ov.type) {
        case 'textbox':
          return (
            <div style={{ ...base, background: 'rgba(255,255,255,0.9)' }}>
              텍스트박스
            </div>
          );
        case 'checkbox':
          return <div style={base}>□</div>;
        case 'circleslash':
          return (
            <div style={{ ...base, padding: 0 }}>
              <svg
                viewBox="0 0 100 100"
                width="100%"
                height="100%"
                preserveAspectRatio="xMidYMid meet"
                style={{ display: 'block' }}
              >
                <g transform="translate(12,12)">
                  <circle
                    cx="38"
                    cy="38"
                    r="32"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                  />
                  <line
                    x1="12"
                    y1="64"
                    x2="64"
                    y2="12"
                    stroke="currentColor"
                    strokeWidth="10"
                    strokeLinecap="round"
                  />
                </g>
              </svg>
            </div>
          );
        case 'calendar':
          return <div style={{ ...base, fontSize: 18 }}>📅</div>;
        case 'signature':
          return <div style={base}>서명</div>;
        default:
          return <div />;
      }
    };

    // =================================================================
    //  실제 렌더
    // =================================================================
    return (
      <div className="w-full flex items-center justify-center">
        {pdfDoc ? (
          <div
            style={{
              position: 'relative',
              width: pageBox.w,
              height: pageBox.h,
              background: '#fff',
              boxShadow: '0 4px 12px rgba(0,0,0,0.18)',
              borderRadius: 8,
              border: '1px solid rgba(148,163,184,0.6)',
            }}
          >
            <canvas
              ref={canvasRef}
              style={{
                width: '100%',
                height: '100%',
                display: 'block',
                borderRadius: 8,
              }}
            />

            {/* 편집/입력 공통 inner 레이어: 페이지 내부 사각형 */}
            <div
              ref={innerRef}
              style={{
                position: 'absolute',
                left: fit.offsetX,
                top: fit.offsetY,
                width: fit.drawW,
                height: fit.drawH,
              }}
              onMouseDown={onInnerMouseDown}
              onMouseMove={onInnerMouseMove}
              onMouseUp={onInnerMouseUp}
            >
              {/* === 오버레이 (에디터: Rnd / 뷰어: 고정 + 입력) === */}
              {isOverlayVisible &&
                overlays
                  .filter(o => o.page === currentPage)
                  .map(ov => {
                    const r = toPx(ov);

                    // ----- 뷰어 모드 : 위치 고정 + 입력 가능 -----
                    if (readonly) {
                      return (
                        <div
                          key={ov.uid}
                          style={{
                            position: 'absolute',
                            left: r.x,
                            top: r.y,
                            width: r.w,
                            height: r.h,
                            pointerEvents: 'auto',
                          }}
                        >
                          {renderOverlayContent(ov)}
                        </div>
                      );
                    }

                    // ----- 에디터 모드 : Rnd 로 위치/크기 편집 -----
                    const isSel = selected.includes(ov.uid);
                    return (
                      <Rnd
                        key={ov.uid}
                        size={{ width: r.w, height: r.h }}
                        position={{ x: r.x, y: r.y }}
                        bounds="parent"
                        scale={scale}
                        lockAspectRatio={isSquareType(ov.type) ? 1 : undefined}
                        minWidth={isSquareType(ov.type) ? 20 : 16}
                        minHeight={
                          ov.type === 'textbox'
                            ? 26
                            : isSquareType(ov.type)
                              ? 20
                              : 16
                        }
                        onMouseDown={e =>
                          onOverlayMouseDown(e as unknown as MouseEvent, ov.uid)
                        }
                        onDragStart={(e, d) => onOverlayDragStart(ov.uid, e, d)}
                        onDrag={(e, d) => onOverlayDrag(ov.uid, e, d)}
                        onDragStop={onOverlayDragStop}
                        onResizeStop={(_e, _dir, el, _delta, pos) =>
                          applyRect(
                            ov.uid,
                            pos.x,
                            pos.y,
                            el.offsetWidth,
                            el.offsetHeight
                          )
                        }
                        style={{
                          border: isSel
                            ? '2px solid #1e90ff'
                            : '1px dashed #d33',
                          background: isSel
                            ? 'rgba(30,144,255,0.12)'
                            : 'rgba(255,0,0,0.06)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                          boxSizing: 'border-box',
                        }}
                      >
                        {renderOverlayContent(ov)}
                      </Rnd>
                    );
                  })}

              {/* === 뷰어 전용 : 가상 페이지 attachments (텍스트/이미지/동영상) === */}
              {readonly &&
                logicalPages &&
                logicalPages.length > 0 &&
                (() => {
                  const lp = logicalPages[currentPage - 1] as any;
                  if (!lp || !Array.isArray(lp.attachments)) return null;

                  const pageW = lp.width || pageBox.w;
                  const pageH = lp.height || pageBox.h;
                  const sx = fit.drawW / pageW;
                  const sy = fit.drawH / pageH;

                  return (
                    <>
                      {lp.attachments.map((a: any, idx: number) => {
                        const left = Math.round((a.x || 0) * sx);
                        const top = Math.round((a.y || 0) * sy);
                        const width = Math.round((a.width || 0) * sx);
                        const height = Math.round((a.height || 0) * sy);

                        if (a.type === 'image') {
                          return (
                            <div
                              key={`att-img-${idx}`}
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
                          return (
                            <div
                              key={`att-video-${idx}`}
                              style={{
                                position: 'absolute',
                                left,
                                top,
                                width,
                                height,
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
                        // text attachment
                        return (
                          <div
                            key={`att-text-${idx}`}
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
                            {a.text || ''}
                          </div>
                        );
                      })}
                    </>
                  );
                })()}

              {/* ✅ 여기부터: 앵커 디버그 마커 */}
              {Object.entries(anchorDebug)
                .filter(([_, info]) => info.page === currentPage)
                .map(([uid, info]) => (
                  <div
                    key={`anchor-debug-${uid}`}
                    title={`${uid} → "${info.text}"`}
                    style={{
                      position: 'absolute',
                      left: info.normX * fit.drawW - 4,
                      top: info.normY * fit.drawH - 4,
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      border: '2px solid magenta',
                      background: 'transparent',
                      pointerEvents: 'none',
                      boxSizing: 'border-box',
                      zIndex: 999,
                    }}
                  />
                ))}

              {/* 편집 모드에서만 나오는 드래그 선택 박스 */}
              {isOverlayVisible && !readonly && isMarquee && (
                <div
                  style={{
                    position: 'absolute',
                    left: marquee.x,
                    top: marquee.y,
                    width: marquee.w,
                    height: marquee.h,
                    border: '1px dashed #1e90ff',
                    background: 'rgba(30,144,255,0.12)',
                    pointerEvents: 'none',
                  }}
                />
              )}
            </div>

            {/* 페이지 표시 */}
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
              {currentPage} / {getTotalPagesInternal() || '?'}
            </div>
          </div>
        ) : (
          <div className="mt-40 text-sm text-slate-400">
            상단의 <b>PDF 불러오기</b> 버튼으로 파일을 선택해 주세요.
          </div>
        )}
      </div>
    );
  }
);

PDFWorkspace.displayName = 'PDFWorkspace';
