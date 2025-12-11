// src/components/editor/hooks/useOverlayAlignAndResize.ts
import type { OverlayItem } from '../EditorWorkspace';

interface AlignParams {
  overlays: OverlayItem[];
  currentPage: number;
  selected: string[];
  setOverlays: React.Dispatch<React.SetStateAction<OverlayItem[]>>;
  getPageSize: (page?: number) => { w: number; h: number };
  toPx: (ov: OverlayItem) => { x: number; y: number; w: number; h: number };
  applyPos: (uid: string, left: number, top: number) => void;
  pushUndoSnapshot: (snapshot?: OverlayItem[]) => void;
}

const isSquareType = (t: OverlayItem['type']) =>
  t === 'checkbox' || t === 'circleslash';

export function useOverlayAlignAndResize({
  overlays,
  currentPage,
  selected,
  setOverlays,
  getPageSize,
  toPx,
  applyPos,
  pushUndoSnapshot,
}: AlignParams) {
  const selectedInPage = () =>
    overlays.filter(o => o.page === currentPage && selected.includes(o.uid));

  const resizeSelected = (factor: number) => {
    const items = overlays.filter(
      o => o.page === currentPage && selected.includes(o.uid)
    );
    if (items.length === 0) return;
    pushUndoSnapshot();

    const minPx = 14;

    setOverlays(prev =>
      prev.map(o => {
        if (o.page !== currentPage || !selected.includes(o.uid)) return o;
        const PB = getPageSize(o.page);

        if (isSquareType(o.type)) {
          const s = Math.min(o.wPct, o.hPct);
          let newS = s * factor;
          const minBase = minPx / Math.min(PB.w, PB.h);
          newS = Math.max(minBase, newS);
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
        let newW = r.w * factor;
        let newH = r.h * factor;

        newW = Math.max(minPx, newW);
        newH = Math.max(minPx, newH);

        let nx = r.x + r.w / 2 - newW / 2;
        let ny = r.y + r.h / 2 - newH / 2;

        nx = Math.max(0, Math.min(PB.w - newW, nx));
        ny = Math.max(0, Math.min(PB.h - newH, ny));

        const wPct = newW / PB.w;
        const hPct = newH / PB.h;
        const xPct = nx / PB.w;
        const yPct = ny / PB.h;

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

  const alignLeft = () => {
    const items = selectedInPage();
    if (items.length < 2) return;
    pushUndoSnapshot();
    const minL = Math.min(...items.map(o => toPx(o).x));
    items.forEach(o => {
      const r = toPx(o);
      applyPos(o.uid, minL, r.y);
    });
  };

  const alignRight = () => {
    const items = selectedInPage();
    if (items.length < 2) return;
    pushUndoSnapshot();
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
    pushUndoSnapshot();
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
    pushUndoSnapshot();
    const minT = Math.min(...items.map(o => toPx(o).y));
    items.forEach(o => {
      const r = toPx(o);
      applyPos(o.uid, r.x, minT);
    });
  };

  const alignBottom = () => {
    const items = selectedInPage();
    if (items.length < 2) return;
    pushUndoSnapshot();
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
    pushUndoSnapshot();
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
    pushUndoSnapshot();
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
    pushUndoSnapshot();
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

  return {
    alignLeft,
    alignRight,
    alignTop,
    alignBottom,
    alignHCenter,
    alignVCenter,
    distributeHorizontally,
    distributeVertically,
    resizeSelectedPlus: () => resizeSelected(1.1),
    resizeSelectedMinus: () => resizeSelected(0.9),
  };
}
