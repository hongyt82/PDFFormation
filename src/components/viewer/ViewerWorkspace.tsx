// src/components/viewer/ViewerWorkspace.tsx

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/pdf';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';

import type { TemplatePage, OverlayItem } from '../../types';
import type { ConstraintDoc } from '../../types/constraints';

import {
  getStatusFromConstraints,
  findComponentRule,
  highlightOverlayStatus,
  getCheckboxGroupIds,
} from '../../lib/constraints/constraintsLogic';

import { BASE_PAGE_WIDTH, BASE_PAGE_HEIGHT } from '../../constants/pageSize';

type PageBox = { w: number; h: number };
type RenderTaskType = { promise: Promise<unknown>; cancel: () => void };

// -----------------------------------------------------------------------------
// Props / Handle
// -----------------------------------------------------------------------------

export interface ViewerWorkspaceProps {
  fileUrl?: string;
  overlays?: Record<number, OverlayItem[]>;
  logicalPages?: TemplatePage[];
  currentPage?: number;
  scale?: number;

  constraints?: ConstraintDoc | null;

  onPageInfoChange?: (info: {
    currentPage: number;
    totalPages: number;
  }) => void;

  onOverlaysChange?: (page: number, items: OverlayItem[]) => void;
}

export interface ViewerWorkspaceHandle {
  loadPdfFile: (file: File) => void;
  loadPdfFromUrl?: (url: string) => void;
  goPrevPage: () => void;
  goNextPage: () => void;
  goToPage: (page: number) => void;
  getPageInfo: () => { currentPage: number; totalPages: number };
  getAllCircleSlashItems: () => { id: string; title: string }[];
}

// -----------------------------------------------------------------------------
// 내부 상수/유틸
// -----------------------------------------------------------------------------

const FIXED_W = BASE_PAGE_WIDTH;
const FIXED_H = BASE_PAGE_HEIGHT;

const isSquareType = (t: OverlayItem['type']) =>
  t === 'checkbox' || t === 'circleslash';

function getPageFit(
  viewportW: number,
  viewportH: number,
  BW: number = FIXED_W,
  BH: number = FIXED_H
) {
  const s = Math.min(BW / viewportW, BH / viewportH);
  const drawW = viewportW * s;
  const drawH = viewportH * s;
  return { s, drawW, drawH };
}

// ============================================================================
// ViewerWorkspace
// ============================================================================

export const ViewerWorkspace = forwardRef<
  ViewerWorkspaceHandle,
  ViewerWorkspaceProps
>((props, ref) => {
  const {
    fileUrl,
    overlays: overlaysByPage,
    logicalPages,
    constraints: constraintDoc,
    onPageInfoChange,
    onOverlaysChange,
    currentPage: externalPage,
  } = props;

  // ---------------------------------------------------------------------------
  // PDF 상태
  // ---------------------------------------------------------------------------
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(() => externalPage ?? 1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTaskType | null>(null);

  const [pageBox, setPageBox] = useState<PageBox>({
    w: FIXED_W,
    h: FIXED_H,
  });
  const [pageBoxByPage, setPageBoxByPage] = useState<Record<number, PageBox>>(
    {}
  );

  // 현재 페이지용 overlay state
  const [overlays, setOverlays] = useState<OverlayItem[]>([]);
  const pendingSyncRef = useRef<OverlayItem[] | null>(null);

  // treelist id → overlay id[] 매핑
  const treelistToOverlayIdsRef = useRef<Map<string, string[]>>(new Map());
  const childrenMapRef = useRef<Map<string, string[]>>(new Map());

  // ---------------------------------------------------------------------------
  // PDF 로드 공통 함수 (ref / prop 공용)
  // ---------------------------------------------------------------------------
  const loadPdfFromArrayBuffer = async (arrayBuffer: ArrayBuffer) => {
    const makeData = () => {
      const copy = arrayBuffer.slice(0);
      return new Uint8Array(copy);
    };

    const tryLoad = async (withCMap: boolean) => {
      const data = makeData();
      const loadingTask = (pdfjsLib as any).getDocument(
        withCMap
          ? {
              data,
              cMapUrl: '/pdfjs/cmaps/',
              cMapPacked: true,
            }
          : { data }
      );
      const doc: PDFDocumentProxy = await loadingTask.promise;
      setPdfDoc(doc);
      setNumPages(doc.numPages);
      setCurrentPage(1);
      setPageBoxByPage({});
    };

    try {
      await tryLoad(true);
    } catch {
      await tryLoad(false);
    }
  };

  const loadPdfFromUrl = async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) {
      console.error('[ViewerWorkspace] loadPdfFromUrl failed:', url);
      return;
    }
    const arrayBuffer = await res.arrayBuffer();
    await loadPdfFromArrayBuffer(arrayBuffer);
  };

  const loadPdfFile = async (file: File) => {
    const arrayBuffer = await file.arrayBuffer();
    await loadPdfFromArrayBuffer(arrayBuffer);
  };

  /**
   * ✅ (핵심) treelistId(rule.id) -> overlayId(o.id) 매핑 구축
   * - circleslash만이 아니라, 하위가 textbox/checkbox여도 같이 전파될 수 있게 전체 overlay를 매핑
   * - 여기서 rule.id가 안 나오면 findComponentRule()가 o.id 기준으로 rule을 못 찾는 상태
   */
  useEffect(() => {
    treelistToOverlayIdsRef.current.clear();

    if (!constraintDoc || !overlaysByPage) return;

    Object.values(overlaysByPage).forEach(list => {
      list.forEach(o => {
        const treelistId = String(o.id);
        const arr = treelistToOverlayIdsRef.current.get(treelistId) ?? [];
        arr.push(String(o.id));
        treelistToOverlayIdsRef.current.set(treelistId, arr);
      });
    });

    console.log(
      '[map] treelist → overlay',
      Array.from(treelistToOverlayIdsRef.current.entries())
    );
  }, [constraintDoc, overlaysByPage]);

  const collectDescendants = (id: string, set: Set<string>) => {
    const children = childrenMapRef.current.get(id) ?? [];
    children.forEach(cid => {
      if (set.has(cid)) return;
      set.add(cid);
      collectDescendants(cid, set);
    });
  };

  // ---------------------------------------------------------------------------
  // worker 설정
  // ---------------------------------------------------------------------------
  useEffect(() => {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerSrc;
  }, []);

  // 외부 currentPage 반영
  useEffect(() => {
    if (typeof externalPage === 'number') {
      setCurrentPage(externalPage);
    }
  }, [externalPage]);

  const getTotalPagesInternal = () =>
    Array.isArray(logicalPages) && logicalPages.length > 0
      ? logicalPages.length
      : (pdfDoc?.numPages ?? numPages);

  const getPageSize = (page?: number): PageBox => {
    const p = page ?? currentPage;
    return pageBoxByPage[p] || pageBox;
  };

  // ---------------------------------------------------------------------------
  // PDF 로드 (fileUrl 기준)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!fileUrl) return;

    const loadFromUrl = async () => {
      try {
        const res = await fetch(fileUrl);
        const arrayBuffer = await res.arrayBuffer();

        // pdfjs 가 읽는 동안 detach 되는 문제를 피하기 위해 복사본 사용
        const makeData = () => {
          const copy = arrayBuffer.slice(0);
          return new Uint8Array(copy);
        };

        const tryLoad = async (withCMap: boolean) => {
          const data = makeData();
          const loadingTask = (pdfjsLib as any).getDocument(
            withCMap
              ? {
                  data,
                  cMapUrl: '/pdfjs/cmaps/',
                  cMapPacked: true,
                }
              : { data }
          );
          const doc: PDFDocumentProxy = await loadingTask.promise;
          setPdfDoc(doc);
          setNumPages(doc.numPages);
          setCurrentPage(1);
          setPageBoxByPage({});
        };

        try {
          await tryLoad(true);
        } catch (e1) {
          console.warn(
            '[ViewerWorkspace] load from url with CMap failed, retry without CMap',
            e1
          );
          try {
            await tryLoad(false);
          } catch (e2) {
            console.error(
              '[ViewerWorkspace] load from url failed completely',
              e2
            );
          }
        }
      } catch (err) {
        console.error('[ViewerWorkspace] fetch fileUrl failed', err);
      }
    };

    void loadFromUrl();
  }, [fileUrl]);

  // ---------------------------------------------------------------------------
  // 현재 페이지 PDF 렌더링 (실제/가상 페이지)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!pdfDoc) return;

    const render = async () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch (e) {
          console.warn('[ViewerWorkspace] cancel renderTask failed', e);
        }
        renderTaskRef.current = null;
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const hasLogical = Array.isArray(logicalPages) && logicalPages.length > 0;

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
        const page: PDFPageProxy = await pdfDoc.getPage(realPageNo);
        const viewport = page.getViewport({ scale: 1 });
        const isLandscape = viewport.width > viewport.height;
        const BW = isLandscape ? FIXED_H : FIXED_W;
        const BH = isLandscape ? FIXED_W : FIXED_H;

        const { s, drawW, drawH } = getPageFit(
          viewport.width,
          viewport.height,
          BW,
          BH
        );

        setPageBox({ w: drawW, h: drawH });
        setPageBoxByPage(prev => ({
          ...prev,
          [currentPage]: { w: drawW, h: drawH },
        }));

        const dpr = window.devicePixelRatio || 1;
        canvas.style.width = `${drawW}px`;
        canvas.style.height = `${drawH}px`;
        canvas.width = Math.floor(drawW * dpr);
        canvas.height = Math.floor(drawH * dpr);

        const task = (page as any).render({
          canvasContext: ctx as any,
          viewport,
          transform: [s * dpr, 0, 0, s * dpr, 0, 0],
        }) as any;

        renderTaskRef.current = task as RenderTaskType;
        try {
          await task.promise;
        } catch (e) {
          console.warn('[ViewerWorkspace] render task error (ignored)', e);
        } finally {
          renderTaskRef.current = null;
        }
      } else {
        // 가상 페이지 (논리 페이지만 있고 실제 PDF 페이지 없음)
        const W = (lp as any)?.width || FIXED_W;
        const H = (lp as any)?.height || FIXED_H;
        const isLandscape = W > H;
        const BW = isLandscape ? FIXED_H : FIXED_W;
        const BH = isLandscape ? FIXED_W : FIXED_H;

        setPageBox({ w: BW, h: BH });
        setPageBoxByPage(prev => ({
          ...prev,
          [currentPage]: { w: BW, h: BH },
        }));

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
          console.warn('[ViewerWorkspace] cancel on cleanup failed', e);
        }
        renderTaskRef.current = null;
      }
    };
  }, [pdfDoc, currentPage, logicalPages]);

  // ---------------------------------------------------------------------------
  // 상위로 페이지 정보 전달
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const total = getTotalPagesInternal();
    onPageInfoChange?.({ currentPage, totalPages: total });
  }, [currentPage, numPages, logicalPages, onPageInfoChange]);

  // ---------------------------------------------------------------------------
  // 상위에서 내려준 overlaysByPage → 현재 페이지 overlays 로 반영
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!overlaysByPage) return;
    const list = overlaysByPage[currentPage] ?? [];
    setOverlays(list.map(o => ({ ...o })));
  }, [overlaysByPage, currentPage]);

  // ---------------------------------------------------------------------------
  // 내부 state 변경 → 상위 onOverlaysChange 로 sync
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!onOverlaysChange) return;
    const data = pendingSyncRef.current;
    if (!data) return;

    const pageItems = data.filter(o => o.page === currentPage);
    onOverlaysChange(
      currentPage,
      pageItems.map(o => ({ ...o }))
    );
    pendingSyncRef.current = null;
  }, [overlays, currentPage, onOverlaysChange]);

  const updateOverlaysReadonly = (
    updater: (prev: OverlayItem[]) => OverlayItem[]
  ) => {
    setOverlays(prev => {
      const next = updater(prev);
      pendingSyncRef.current = next;
      return next;
    });
  };

  // ---------------------------------------------------------------------------
  // treelist → parent / children map (Viewer 초기화)
  // ---------------------------------------------------------------------------
  const parentMapRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    childrenMapRef.current.clear();
    parentMapRef.current.clear();

    if (!constraintDoc?.treelist) {
      console.warn('[ViewerWorkspace] treelist not found');
      return;
    }

    const walk = (node: any) => {
      const pid = String(node.id);

      if (Array.isArray(node.children)) {
        node.children.forEach((child: any) => {
          const cid = String(child.id);

          // parentMap
          parentMapRef.current.set(cid, pid);

          // childrenMap
          const arr = childrenMapRef.current.get(pid) ?? [];
          arr.push(cid);
          childrenMapRef.current.set(pid, arr);

          walk(child);
        });
      }
    };

    constraintDoc.treelist.forEach(walk);

    console.log('[treelist ids]', Array.from(childrenMapRef.current.keys()));
  }, [constraintDoc]);

  // ---------------------------------------------------------------------------
  // Rule 엔진 연동
  // ---------------------------------------------------------------------------
  const applyConstraintsForOverlay = (uid: string, rawValue: string) => {
    if (!constraintDoc) return;

    const ov = overlays.find(o => o.uid === uid);
    if (!ov) return;

    const rule = findComponentRule(constraintDoc, ov.page, ov.id);
    if (!rule || !Array.isArray((rule as any).constraints)) return;

    const status = getStatusFromConstraints(
      (rule as any).constraints,
      rawValue
    );

    highlightOverlayStatus(ov.id, status);

    const events = (rule as any).events;
    if (!Array.isArray(events)) return;

    events.forEach((ev: any) => {
      if (ev.onStatus !== status) return;
      const targetValue = String(ev.targetValue ?? '');

      updateOverlaysReadonly(prev =>
        prev.map(o => {
          if (o.page === ov.page && o.id === ev.targetId) {
            let val = String(ev.targetValue ?? '');
            if (o.type === 'checkbox') {
              if (val === '1') val = 'y';
              if (val === '0') val = 'n';
            }
            return { ...o, value: val };
          }
          return o;
        })
      );

      const targetRule = findComponentRule(constraintDoc, ov.page, ev.targetId);
      if (targetRule && Array.isArray((targetRule as any).constraints)) {
        const targetStatus = getStatusFromConstraints(
          (targetRule as any).constraints,
          targetValue
        );
        highlightOverlayStatus(ev.targetId, targetStatus);
      }
    });
  };

  // ---------------------------------------------------------------------------
  // 값 입력용 핸들러들
  // ---------------------------------------------------------------------------
  const setCheckbox = (uid: string, checked: boolean) => {
    const value = checked ? 'y' : 'n';

    updateOverlaysReadonly(prev => {
      let next = prev.map(o => (o.uid === uid ? { ...o, value } : o));
      const target = prev.find(o => o.uid === uid);

      // checkbox group (단일 선택)
      if (
        value === 'y' &&
        target &&
        target.type === 'checkbox' &&
        constraintDoc
      ) {
        const groupIds = getCheckboxGroupIds(
          constraintDoc,
          target.page,
          target.id
        );

        if (groupIds.length > 1) {
          next = next.map(o => {
            if (
              o.page === target.page &&
              o.type === 'checkbox' &&
              groupIds.includes(o.id) &&
              o.uid !== uid
            ) {
              return { ...o, value: 'n' };
            }
            return o;
          });
        }
      }
      return next;
    });

    applyConstraintsForOverlay(uid, value);
  };

  const cycleCircle = (uid: string) => {
    let nextValue = '';

    updateOverlaysReadonly(prev => {
      // 1) 클릭된 circleslash 값 순환
      const updated = prev.map(o => {
        if (o.uid !== uid) return o;
        const order = ['', '◯', '⌀', 'N/A'];
        const idx = order.indexOf(o.value || '');
        nextValue = order[(idx + 1) % order.length];
        return { ...o, value: nextValue };
      });

      // 2) N/A가 아니면 종료
      if (!constraintDoc || nextValue !== 'N/A') return updated;

      // 3) 대상 overlay
      const target = prev.find(o => o.uid === uid);
      if (!target) return updated;

      // 4) overlay -> treelist id (rule.id)
      const rootTreelistId = String(target.id);

      // 5) treelist descendant 수집
      const affectedTreelistIds = new Set<string>();
      collectDescendants(rootTreelistId, affectedTreelistIds);
      affectedTreelistIds.add(rootTreelistId);

      // 6) treelist -> overlay ids
      const affectedOverlayIds = new Set<string>();
      affectedTreelistIds.forEach(tid => {
        const oids = treelistToOverlayIdsRef.current.get(tid) ?? [];
        oids.forEach(oid => affectedOverlayIds.add(String(oid)));
      });

      // 7) 현재 페이지 반영
      const patchedCurrent = updated.map(o =>
        affectedOverlayIds.has(String(o.id)) ? { ...o, value: 'N/A' } : o
      );

      // 8) 다른 페이지 반영
      if (overlaysByPage && onOverlaysChange) {
        Object.entries(overlaysByPage).forEach(([pageStr, list]) => {
          const pageNum = Number(pageStr);
          if (!Array.isArray(list)) return;

          const patched = list.map(o =>
            affectedOverlayIds.has(String(o.id)) ? { ...o, value: 'N/A' } : o
          );

          const changed = list.some((o, i) => o.value !== patched[i].value);
          if (changed) onOverlaysChange(pageNum, patched);
        });
      }

      console.log('clicked overlay id', target.id);
      console.log('treelist children', childrenMapRef.current.get(target.id));
      console.log(
        'mapped overlays',
        treelistToOverlayIdsRef.current.get(target.id)
      );

      return patchedCurrent;
    });

    if (nextValue !== '') {
      applyConstraintsForOverlay(uid, nextValue);
    }
  };

  const setText = (uid: string, value: string) => {
    updateOverlaysReadonly(prev =>
      prev.map(o => (o.uid === uid ? { ...o, value } : o))
    );
    applyConstraintsForOverlay(uid, value);
  };

  const setDate = (uid: string, value: string) => {
    updateOverlaysReadonly(prev =>
      prev.map(o => (o.uid === uid ? { ...o, value } : o))
    );
    applyConstraintsForOverlay(uid, value);
  };

  const setSignature = (uid: string) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = e => {
      const f = (e.currentTarget as HTMLInputElement).files?.[0];
      if (!f) return;

      const reader = new FileReader();
      reader.onload = () => {
        updateOverlaysReadonly(prev =>
          prev.map(o =>
            o.uid === uid ? { ...o, value: String(reader.result || '') } : o
          )
        );
      };
      reader.readAsDataURL(f);
    };
    input.click();
  };

  // ---------------------------------------------------------------------------
  // Overlay → px (원본 유지)
  // ---------------------------------------------------------------------------
  const toPx = (ov: OverlayItem) => {
    const { w: PW, h: PH } = getPageSize(ov.page);
    const w = ov.wPct * PW;
    const h = ov.hPct * PH;
    const x = ov.xPct * PW;
    const y = ov.yPct * PH;
    if (isSquareType(ov.type)) {
      const s = Math.min(w, h);
      return { x, y, w: s, h: s };
    }
    return { x, y, w, h };
  };

  // ---------------------------------------------------------------------------
  // ref 노출
  // ---------------------------------------------------------------------------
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

  useImperativeHandle(ref, () => ({
    goPrevPage,
    goNextPage,
    goToPage,
    getPageInfo,

    loadPdfFromUrl,
    loadPdfFile,

    getAllCircleSlashItems: () =>
      overlays
        .filter(o => o.type === 'circleslash')
        .map(o => ({
          id: o.id,
          title: '',
        })),
  }));

  // ---------------------------------------------------------------------------
  // 뷰어용 오버레이 렌더링
  // ---------------------------------------------------------------------------
  const renderOverlayContent = (ov: OverlayItem) => {
    switch (ov.type) {
      case 'textbox':
        return (
          <textarea
            value={ov.value ?? ''}
            onChange={e => setText(ov.uid, e.currentTarget.value)}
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
            style={{ width: '100%', height: '100%', cursor: 'pointer' }}
          />
        );
      }
      case 'circleslash': {
        const v = ov.value || '공란';
        let size = '160%';
        if (v === '◯' || v === '⌀') size = '200%';
        if (v === '공란' || v === 'N/A') size = '130%';
        return (
          <button
            onClick={() => cycleCircle(ov.uid)}
            title="'', ◯, ⌀, N/A 순환"
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 0,
              margin: 0,
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              lineHeight: 1,
              whiteSpace: 'nowrap',
              fontSize: size,
            }}
          >
            {v}
          </button>
        );
      }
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
  };

  // ---------------------------------------------------------------------------
  // 렌더
  // ---------------------------------------------------------------------------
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
          {/* PDF 캔버스 */}
          <canvas
            ref={canvasRef}
            style={{
              width: '100%',
              height: '100%',
              display: 'block',
              borderRadius: 8,
            }}
          />

          {/* 오버레이 */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: pageBox.w,
              height: pageBox.h,
            }}
          >
            {overlays
              .filter(o => o.page === currentPage)
              .map(ov => {
                const r = toPx(ov);
                return (
                  <div
                    key={ov.uid}
                    id={`overlay-${ov.id}`}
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
              })}

            {/* attachments (논리페이지 기준) */}
            {logicalPages &&
              logicalPages.length > 0 &&
              (() => {
                const lp = logicalPages[currentPage - 1] as any;
                if (!lp || !Array.isArray(lp.attachments)) return null;

                const pageW = lp.width || pageBox.w;
                const pageH = lp.height || pageBox.h;
                const sx = pageBox.w / pageW;
                const sy = pageBox.h / pageH;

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
          상단에서 <b>PDF 파일</b>과 <b>JSON 템플릿</b>을 불러와 주세요.
        </div>
      )}
    </div>
  );
});

ViewerWorkspace.displayName = 'ViewerWorkspace';
