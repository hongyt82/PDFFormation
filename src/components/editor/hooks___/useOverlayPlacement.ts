// src/hooks/useOverlayPlacement.ts
// -------------------------------------------------------
// ✅ 오버레이 추가 / 배치 / 페이지 간 이동 전용 훅
//    - addOverlay / clearPage / clearAll
//    - shiftBelowAndNext (아래줄 & 이후 페이지 전체 이동)
//    - autoDetectGlyphCheckboxes (글리프 기반 체크박스 자동 배치)
// -------------------------------------------------------

import { useCallback } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/pdf';

import type {
  OverlayItem,
  OverlayType,
} from '../../../components/editor/EditorWorkspace';
import { detectGlyphBoxesInPdf } from '../../../lib/pdfGlyphBoxDetector';
import { BASE_PAGE_WIDTH, BASE_PAGE_HEIGHT } from '../../../constants/pageSize';

const FIXED_W = BASE_PAGE_WIDTH;
const FIXED_H = BASE_PAGE_HEIGHT;

interface UseOverlayPlacementParams {
  pdfDoc: PDFDocumentProxy | null;

  overlays: OverlayItem[];
  setOverlays: React.Dispatch<React.SetStateAction<OverlayItem[]>>;

  currentPage: number;

  // 전체 페이지 수 (실제 PDF 페이지 수)
  getTotalPages: () => number;

  // 페이지별 렌더링 박스 크기 (w, h)
  getPageSize: (page?: number) => { w: number; h: number };

  // ID 채번 함수 (기존 EditorWorkspace.nextId 그대로 전달)
  nextId: (type: OverlayType, page: number) => string;

  // Undo 스냅샷 쌓기 (useOverlayHistory 에서 제공)
  pushUndoSnapshot: (snapshot?: OverlayItem[]) => void;

  // 현재 페이지에서 선택된 오버레이들 (shiftBelowAndNext 에서 기준 anchor 잡을 때 사용)
  getSelectedInPage: () => OverlayItem[];
}

interface UseOverlayPlacementResult {
  addOverlay: (type: OverlayType) => void;
  clearPage: () => void;
  clearAll: () => void;
  shiftBelowAndNext: (dxPct: number, dyPct: number) => void;
  autoDetectGlyphCheckboxes: () => Promise<void>;
}

/**
 * 오버레이 추가 / 페이지 단위 초기화 / 아래줄 & 이후 페이지 전체 이동 /
 * 글리프 기반 체크박스 자동 배치 로직을 모은 훅
 */
export function useOverlayPlacement(
  params: UseOverlayPlacementParams
): UseOverlayPlacementResult {
  const {
    pdfDoc,
    setOverlays,
    currentPage,
    getTotalPages,
    nextId,
    pushUndoSnapshot,
    getSelectedInPage,
  } = params;

  // -----------------------------------------------------
  // 오버레이 추가
  // -----------------------------------------------------
  const addOverlay = useCallback(
    (type: OverlayType) => {
      if (!pdfDoc) return;

      pushUndoSnapshot();

      const def: Record<
        OverlayType,
        { wPct: number; hPct: number; value: string }
      > = {
        circleslash: { wPct: 0.04, hPct: 0.04, value: '' },
        textbox: { wPct: 0.32, hPct: 0.12, value: '' },
        checkbox: { wPct: 0.02, hPct: 0.02, value: 'n' },
        calendar: { wPct: 0.26, hPct: 0.09, value: '' },
        signature: { wPct: 0.18, hPct: 0.1, value: '' },
      };

      let { wPct, hPct } = def[type];
      const { value } = def[type];

      // 정사각형 계열(checkbox, circleslash)은 비율 고정
      if (type === 'checkbox' || type === 'circleslash') {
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
    },
    [pdfDoc, currentPage, nextId, pushUndoSnapshot, setOverlays]
  );

  // -----------------------------------------------------
  // 현재 페이지 / 전체 오버레이 초기화
  // -----------------------------------------------------
  const clearPage = useCallback(() => {
    pushUndoSnapshot();
    setOverlays(prev => prev.filter(o => o.page !== currentPage));
  }, [currentPage, pushUndoSnapshot, setOverlays]);

  const clearAll = useCallback(() => {
    pushUndoSnapshot();
    setOverlays([]);
  }, [pushUndoSnapshot, setOverlays]);

  // -----------------------------------------------------
  // 아래줄 및 이후 페이지 전체 이동
  //  - dxPct, dyPct: 페이지 기준 비율(0~1) 단위의 이동량
  //  - EditorWorkspace 에서:
  //      Ctrl + 방향키 → shiftBelowAndNext 로 호출
  //      드래그 cascade 모드에서도 사용
  // -----------------------------------------------------
  const shiftBelowAndNext = useCallback(
    (deltaXPct: number, deltaYPct: number) => {
      const selected = getSelectedInPage();
      if (selected.length === 0) return;

      const anchorY = Math.min(...selected.map(o => o.yPct));
      const totalPages = getTotalPages();

      setOverlays(prev =>
        prev.map(o => {
          const isOnCurrentAndBelow =
            o.page === currentPage && o.yPct >= anchorY;
          const isOnLaterPage = o.page > currentPage;

          if (!isOnCurrentAndBelow && !isOnLaterPage) return o;

          let x = o.xPct + deltaXPct;
          const maxX = 1 - o.wPct;
          x = Math.max(0, Math.min(maxX, x));

          let y = o.yPct + deltaYPct;
          let page = o.page;

          if (deltaYPct > 0) {
            // 아래로 내려갈 때: 페이지 넘김
            while (y + o.hPct > 1 && page < totalPages) {
              y -= 1;
              page += 1;
            }
          } else if (deltaYPct < 0) {
            // 위로 올라갈 때: 이전 페이지로
            while (y < 0 && page > 1) {
              y += 1;
              page -= 1;
            }
          }

          const maxY = 1 - o.hPct;
          y = Math.max(0, Math.min(maxY, y));

          return { ...o, page, xPct: x, yPct: y };
        })
      );
    },
    [currentPage, getSelectedInPage, getTotalPages, setOverlays]
  );

  // -----------------------------------------------------
  // 글리프 기반 체크박스 자동 감지
  // -----------------------------------------------------
  const autoDetectGlyphCheckboxes = useCallback(async () => {
    if (!pdfDoc) return;

    const boxes = await detectGlyphBoxesInPdf(pdfDoc, {
      targetChars: ['□', '☐'],
      inflatePx: 2,
      minGlyphHeightPx: 6,
      baseWidth: FIXED_W,
      baseHeight: FIXED_H,
    });

    if (boxes.length === 0) {
      console.log('[useOverlayPlacement] glyph 기반 체크박스 감지 결과 없음');
      return;
    }

    pushUndoSnapshot();

    setOverlays(prev => {
      const next = [...prev];
      const epsilon = 0.002;

      for (const b of boxes) {
        // 동일 위치에 이미 checkbox 가 있으면 skip
        const exists = next.some(
          o =>
            o.page === b.page &&
            o.type === 'checkbox' &&
            Math.abs(o.xPct - b.xPct) < epsilon &&
            Math.abs(o.yPct - b.yPct) < epsilon
        );
        if (exists) continue;

        const newW = b.wPct;
        const newH = b.hPct;
        const cx = b.xPct + b.wPct / 2;
        const cy = b.yPct + b.hPct / 2;

        // 매우 작은 경우 약간 위/왼쪽으로 보정
        let adjX = 0;
        let adjY = 0;

        if (b.hPct < 0.015) {
          adjX = -0.003;
          adjY = -0.0035;
        }

        let x = cx - newW / 2 + adjX;
        let y = cy - newH / 2 + adjY;

        const maxX = 1 - newW;
        const maxY = 1 - newH;

        x = Math.max(0, Math.min(maxX, x));
        y = Math.max(0, Math.min(maxY, y));

        next.push({
          uid: `checkbox-${Date.now()}-${Math.random()}`,
          id: nextId('checkbox', b.page),
          type: 'checkbox',
          page: b.page,
          xPct: x,
          yPct: y,
          wPct: newW,
          hPct: newH,
          value: 'n',
        });
      }

      return next;
    });
  }, [pdfDoc, nextId, pushUndoSnapshot, setOverlays]);

  return {
    addOverlay,
    clearPage,
    clearAll,
    shiftBelowAndNext,
    autoDetectGlyphCheckboxes,
  };
}
