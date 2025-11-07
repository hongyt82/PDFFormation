// src/components/editor/PDFWorkspace.tsx
import React, {
  useState,
  useEffect,
  useRef,
  useImperativeHandle,
  forwardRef,
} from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/pdf';
import { Rnd } from 'react-rnd';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { saveAs } from 'file-saver';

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
  page: number; // 1-based
  value?: string;
}

type RenderTaskType = { promise: Promise<unknown>; cancel: () => void };

// 논리상의 기본 페이지 크기 (디자인 기준)
const FIXED_W = 720;
const FIXED_H = 1020;

const isSquareType = (t: OverlayType) =>
  t === 'checkbox' || t === 'circleslash';

// 페이지를 BW x BH 박스 안에 균일 스케일로 맞춤
function getPageFit(
  viewportW: number,
  viewportH: number,
  BW = FIXED_W,
  BH = FIXED_H
) {
  const s = Math.min(BW / viewportW, BH / viewportH);
  const drawW = viewportW * s;
  const drawH = viewportH * s;
  const offsetX = (BW - drawW) / 2;
  const offsetY = (BH - drawH) / 2;
  return { s, drawW, drawH, offsetX, offsetY };
}

// 가로/세로에 맞는 기본 페이지 박스 크기 헬퍼 (논리 크기)
const BOX_FOR = (isLandscape: boolean) =>
  isLandscape ? { w: FIXED_H, h: FIXED_W } : { w: FIXED_W, h: FIXED_H };

export interface PDFWorkspaceProps {
  onPageInfoChange?: (info: {
    currentPage: number;
    totalPages: number;
  }) => void;
  isOverlayVisible?: boolean;
  selectedCategory?: string | null;
  selectedTool?: string;
}

export interface PDFWorkspaceHandle {
  // 파일/JSON
  loadPdfFile: (file: File) => void;
  restoreFromJson: (file: File) => Promise<void>;
  downloadJson: () => void;
  downloadJsonAs: () => void;
  changeDocKey: () => void;

  // 컴포넌트 조작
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

  // 페이지 이동 (Footer 연동용)
  goPrevPage: () => void;
  goNextPage: () => void;
  goToPage: (page: number) => void;
  getPageInfo: () => { currentPage: number; totalPages: number };
}

export const PDFWorkspace = forwardRef<PDFWorkspaceHandle, PDFWorkspaceProps>(
  ({ onPageInfoChange, isOverlayVisible = true }, ref) => {
    // PDF state
    const [file, setFile] = useState<File | null>(null);
    const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
    const [numPages, setNumPages] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const renderTaskRef = useRef<RenderTaskType | null>(null);

    // 🔹 작업 영역(에디터 가운데 영역) DOM
    const outerRef = useRef<HTMLDivElement | null>(null);

    // 페이지 박스(논리 크기, 가로/세로 전환용)
    const [pageBox, setPageBox] = useState({ w: FIXED_W, h: FIXED_H });
    const [pageBoxByPage, setPageBoxByPage] = useState<
      Record<number, { w: number; h: number }>
    >({});

    // 🔹 화면에 맞추기 위한 스케일 (transform: scale)
    const [pageScale, setPageScale] = useState(1);

    // Aspect-Fit 결과 — 페이지 내부에 실제 그리는 영역
    const [fit, setFit] = useState({
      drawW: FIXED_W,
      drawH: FIXED_H,
      offsetX: 0,
      offsetY: 0,
    });

    // overlays / meta / id seq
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

    // selection / marquee
    const innerRef = useRef<HTMLDivElement | null>(null);
    const [selected, setSelected] = useState<string[]>([]);
    const [isMarquee, setIsMarquee] = useState(false);
    const [marquee, setMarquee] = useState({ x: 0, y: 0, w: 0, h: 0 });
    const marqueeStartRef = useRef<{ x: number; y: number } | null>(null);

    // group drag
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

    // ========================
    // 화면 크기에 맞게 pageScale 계산 (스크롤 없이 맞추기)
    // ========================
    const recalcScale = () => {
      if (!outerRef.current) return;
      const rect = outerRef.current.getBoundingClientRect();

      // 안쪽 여백 조금 빼주기
      const margin = 32;
      const availW = Math.max(200, rect.width - margin);
      const availH = Math.max(200, rect.height - margin);

      // 현재 페이지 논리 크기 기준으로 스케일 계산
      const sW = availW / pageBox.w;
      const sH = availH / pageBox.h;
      const s = Math.min(sW, sH);

      // 너무 작거나 너무 크지 않게 클램프 (0.1 ~ 1)
      const clamped = Math.min(1, Math.max(0.1, s || 1));
      setPageScale(clamped);
    };

    // pageBox 바뀔 때마다 재계산
    useEffect(() => {
      recalcScale();
    }, [pageBox.w, pageBox.h]);

    // 창 리사이즈 시 재계산
    useEffect(() => {
      const onResize = () => recalcScale();
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }, [pageBox.w, pageBox.h]);

    // worker 설정
    useEffect(() => {
      (pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerSrc;
    }, []);

    // PDF 로드
    useEffect(() => {
      if (!file) {
        setPdfDoc(null);
        setNumPages(0);
        setCurrentPage(1);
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
        } catch {
          await tryLoad(false);
        }
      };

      reader.readAsArrayBuffer(file);
    }, [file]);

    // 페이지 방향 미리 스캔 → 페이지별 논리 박스 크기 저장
    useEffect(() => {
      if (!pdfDoc || numPages <= 0) return;

      let cancelled = false;
      (async () => {
        const map: Record<number, { w: number; h: number }> = {};
        for (let p = 1; p <= numPages; p++) {
          try {
            const page = await pdfDoc.getPage(p);
            const vp = page.getViewport({ scale: 1 });
            const isLandscape = vp.width > vp.height;
            map[p] = BOX_FOR(isLandscape);
          } catch {
            map[p] = { w: FIXED_W, h: FIXED_H };
          }
        }
        if (!cancelled) {
          setPageBoxByPage(map);
          const cur = map[currentPage];
          if (cur) setPageBox(cur);
        }
      })();

      return () => {
        cancelled = true;
      };
    }, [pdfDoc, numPages, currentPage]);

    // 현재 페이지 렌더링 (Aspect-Fit + DPR, 논리 박스 기준)
    useEffect(() => {
      if (!pdfDoc) return;

      const render = async () => {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore
          }
          renderTaskRef.current = null;
        }

        const pageNum = Math.min(Math.max(currentPage, 1), pdfDoc.numPages);
        const page: PDFPageProxy = await pdfDoc.getPage(pageNum);
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const viewport = page.getViewport({ scale: 1 });

        // 방향에 따른 논리 박스 크기 (이미 pageBoxByPage에 들어있지만 한번 더 보정)
        const isLandscape = viewport.width > viewport.height;
        const BW = isLandscape ? FIXED_H : FIXED_W;
        const BH = isLandscape ? FIXED_W : FIXED_H;

        setPageBox({ w: BW, h: BH });
        setPageBoxByPage(prev => ({ ...prev, [pageNum]: { w: BW, h: BH } }));

        // 논리 박스(BW,BH) 안에 페이지 맞추기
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
        } catch {
          // ignore
        } finally {
          renderTaskRef.current = null;
        }
      };

      void render();

      return () => {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore
          }
          renderTaskRef.current = null;
        }
      };
    }, [pdfDoc, currentPage]);

    // 상위(Page)에 현재 페이지/총 페이지 전달
    useEffect(() => {
      onPageInfoChange?.({ currentPage, totalPages: numPages });
    }, [currentPage, numPages, onPageInfoChange]);

    // utils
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

    // pct↔px (inner layer 기준)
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

    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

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
        prev.map(o =>
          o.uid === uid
            ? {
                ...o,
                xPct: Math.max(0, Math.min(1 - wPct, xPct)),
                yPct: Math.max(0, Math.min(1 - hPct, yPct)),
                wPct: isSquareType(o.type) ? Math.min(wPct, hPct) : wPct,
                hPct: isSquareType(o.type) ? Math.min(wPct, hPct) : hPct,
              }
            : o
        )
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
          return {
            ...o,
            xPct: clampedX / fit.drawW,
            yPct: clampedY / fit.drawH,
          };
        })
      );
    };

    // add overlay (툴바에서 호출)
    const addOverlay = (type: OverlayType) => {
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

    // clear
    const clearPage = () =>
      setOverlays(prev => prev.filter(o => o.page !== currentPage));
    const clearAll = () => setOverlays([]);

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
        const PB = pageBoxByPage[p] || { w: FIXED_W, h: FIXED_H };
        out.pages.push({
          page: p,
          pdfPageNo: p,
          width: PB.w,
          height: PB.h,
          isChange: items.length > 0 ? 'Y' : 'N',
          components: items.map(o => ({
            id: o.id,
            type: o.type,
            x: Math.round(o.xPct * PB.w),
            y: Math.round(o.yPct * PB.h),
            width: Math.round(o.wPct * PB.w),
            height: Math.round(o.hPct * PB.h),
            xPct: o.xPct,
            yPct: o.yPct,
            wPct: o.wPct,
            hPct: o.hPct,
            value: o.value ?? '',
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

    // JSON 복원
    const restoreFromJson = async (jf: File) => {
      try {
        const txt = await jf.text();
        const obj = JSON.parse(txt);
        if (!Array.isArray(obj?.pages)) {
          alert('올바른 JSON 포맷이 아닙니다.');
          return;
        }
        const restored: OverlayItem[] = [];
        const pbp: Record<number, { w: number; h: number }> = {};
        obj.pages.forEach((pg: any) => {
          const W: number = pg.width || FIXED_W;
          const H: number = pg.height || FIXED_H;
          if (typeof pg.page === 'number' && pg.page >= 1) {
            pbp[pg.page] = { w: W, h: H };
          }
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
            });
          });
        });
        setOverlays(restored);
        setCurrentPage(1);
        setSelected([]);
        setPageBoxByPage(pbp);
        if (pbp[1]) setPageBox(pbp[1]);
      } catch (err) {
        console.error(err);
        alert('JSON 로드 중 오류가 발생했습니다.');
      }
    };

    // marquee (inner layer 기준)
    const onInnerMouseDown: React.MouseEventHandler<HTMLDivElement> = e => {
      if (!innerRef.current) return;
      const r = innerRef.current.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      marqueeStartRef.current = { x, y };
      setMarquee({ x, y, w: 0, h: 0 });
      setIsMarquee(true);
      if (!(e.shiftKey || e.ctrlKey || e.metaKey)) setSelected([]);
    };

    const onInnerMouseMove: React.MouseEventHandler<HTMLDivElement> = e => {
      if (!isMarquee || !marqueeStartRef.current || !innerRef.current) return;
      const r = innerRef.current.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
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

    // Rnd select/drag/resize
    const onOverlayMouseDown = (e: MouseEvent, uid: string) => {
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
          return {
            ...o,
            xPct: clampedX / fit.drawW,
            yPct: clampedY / fit.drawH,
          };
        })
      );
    };

    const onOverlayDragStop = () => {
      groupDragRef.current = {
        active: false,
        anchorUid: null,
        startPxByUid: {},
        startAnchorPx: null,
      };
    };

    // clipboard & shortcuts
    useEffect(() => {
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
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [selected, overlays, currentPage, fit]);

    // alignment/distribute (inner px → 위치만 갱신)
    const selectedInPage = () =>
      overlays.filter(o => o.page === currentPage && selected.includes(o.uid));

    const alignLeft = () => {
      const items = selectedInPage();
      if (items.length < 2) return;
      const minL = Math.min(...items.map(o => toPx(o).x));
      items.forEach(o => {
        const r = toPx(o);
        applyPos(o.uid, minL, r.y);
      });
    };

    const alignRight = () => {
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
      const items = selectedInPage();
      if (items.length < 2) return;
      const minT = Math.min(...items.map(o => toPx(o).y));
      items.forEach(o => {
        const r = toPx(o);
        applyPos(o.uid, r.x, minT);
      });
    };

    const alignBottom = () => {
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

    // 크기 조정(선택 항목에 일괄 적용)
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
          return {
            ...o,
            xPct: Math.max(0, Math.min(1 - wPct, xPct)),
            yPct: Math.max(0, Math.min(1 - hPct, yPct)),
            wPct,
            hPct,
          };
        })
      );
    };

    // 문서키 변경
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

    // 페이지 이동 (Footer에서 호출)
    const goPrevPage = () => {
      setCurrentPage(p => Math.max(1, p - 1));
    };
    const goNextPage = () => {
      if (!pdfDoc) return;
      setCurrentPage(p => Math.min(pdfDoc.numPages, p + 1));
    };
    const goToPage = (page: number) => {
      if (!pdfDoc) return;
      const p = Math.min(Math.max(1, page), pdfDoc.numPages);
      setCurrentPage(p);
    };

    const getPageInfo = () => ({ currentPage, totalPages: numPages });

    // ref로 외부에 노출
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
    }));

    // styles (로컬 전용)
    const renderOverlayContent = (ov: OverlayItem) => {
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
        case 'circleslash': {
          return (
            <div style={{ ...base, padding: 0, color: '#333' }}>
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
        }
        case 'calendar':
          return <div style={{ ...base, fontSize: 18 }}>📅</div>;
        case 'signature':
          return <div style={base}>서명</div>;
        default:
          return <div />;
      }
    };

    // ===== 렌더 =====
    return (
      <div
        ref={outerRef}
        className="w-full h-full flex justify-center items-start overflow-hidden py-4"
      >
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
              transform: `scale(${pageScale})`,
              transformOrigin: 'top center',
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

            {/* 편집 inner 레이어: 페이지 내부 사각형 */}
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
              {isOverlayVisible &&
                overlays
                  .filter(o => o.page === currentPage)
                  .map(ov => {
                    const r = toPx(ov);
                    const isSel = selected.includes(ov.uid);
                    return (
                      <Rnd
                        key={ov.uid}
                        size={{ width: r.w, height: r.h }}
                        position={{ x: r.x, y: r.y }}
                        bounds="parent"
                        scale={pageScale}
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

              {isOverlayVisible && isMarquee && (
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
              {currentPage} / {numPages || '?'}
            </div>
          </div>
        ) : (
          <div className="mt-16 text-sm text-slate-300">
            상단에서 PDF를 먼저 불러와 주세요.
          </div>
        )}
      </div>
    );
  }
);

PDFWorkspace.displayName = 'PDFWorkspace';
