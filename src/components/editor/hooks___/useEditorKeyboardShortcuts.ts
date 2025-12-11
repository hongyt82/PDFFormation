// src/components/editor/hooks/useEditorKeyboardShortcuts.ts
import { useEffect, useRef } from 'react';
import type { OverlayItem, OverlayType } from '../EditorWorkspace';

interface KeyboardParams {
  overlays: OverlayItem[];
  currentPage: number;
  selected: string[];
  setOverlays: React.Dispatch<React.SetStateAction<OverlayItem[]>>;
  setSelected: React.Dispatch<React.SetStateAction<string[]>>;
  getPageSize: (page?: number) => { w: number; h: number };
  toPx: (ov: OverlayItem) => { x: number; y: number; w: number; h: number };
  shiftBelowAndNext: (dxPct: number, dyPct: number) => void;
  undo: () => void;
  redo: () => void;
  pushUndoSnapshot: (snapshot?: OverlayItem[]) => void;
  nextId: (type: OverlayType, page: number) => string;
}

export function useEditorKeyboardShortcuts({
  overlays,
  currentPage,
  selected,
  setOverlays,
  setSelected,
  getPageSize,
  toPx,
  shiftBelowAndNext,
  undo,
  redo,
  pushUndoSnapshot,
  nextId,
}: KeyboardParams) {
  const clipboardRef = useRef<OverlayItem[] | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }

      const hasCtrl = e.ctrlKey || e.metaKey;
      const hasShift = e.shiftKey;
      const hasAlt = e.altKey;

      const inPage = overlays.filter(o => o.page === currentPage);

      // Undo / Redo
      if (hasCtrl && !hasShift && e.key.toLowerCase() === 'z') {
        undo();
        e.preventDefault();
        return;
      }
      if (hasCtrl && hasShift && e.key.toLowerCase() === 'z') {
        redo();
        e.preventDefault();
        return;
      }
      if (hasCtrl && e.key.toLowerCase() === 'y') {
        redo();
        e.preventDefault();
        return;
      }

      // Copy
      if (hasCtrl && e.key.toLowerCase() === 'c') {
        clipboardRef.current = inPage
          .filter(o => selected.includes(o.uid))
          .map(o => ({ ...o }));
        e.preventDefault();
        return;
      }

      // Paste
      if (hasCtrl && e.key.toLowerCase() === 'v') {
        const src = clipboardRef.current || [];
        if (src.length === 0) return;

        pushUndoSnapshot();

        const offsetPx = 12;
        setOverlays(prev => {
          const created: OverlayItem[] = [];
          const PB = getPageSize(currentPage);
          src.forEach(s => {
            const r = toPx(s);
            const nx = Math.min(Math.max(0, r.x + offsetPx), PB.w - r.w);
            const ny = Math.min(Math.max(0, r.y + offsetPx), PB.h - r.h);
            created.push({
              ...s,
              uid: `${s.type}-${Date.now()}-${Math.random()}`,
              id: nextId(s.type, currentPage),
              page: currentPage,
              xPct: nx / PB.w,
              yPct: ny / PB.h,
            });
          });
          setSelected(created.map(c => c.uid));
          return [...prev, ...created];
        });
        e.preventDefault();
        return;
      }

      // Duplicate
      if (hasCtrl && e.key.toLowerCase() === 'd') {
        const src = inPage.filter(o => selected.includes(o.uid));
        if (src.length === 0) return;

        pushUndoSnapshot();

        const offsetPx = 12;
        setOverlays(prev => {
          const created: OverlayItem[] = [];
          const PB = getPageSize(currentPage);
          src.forEach(s => {
            const r = toPx(s);
            const nx = Math.min(Math.max(0, r.x + offsetPx), PB.w - r.w);
            const ny = Math.min(Math.max(0, r.y + offsetPx), PB.h - r.h);
            created.push({
              ...s,
              uid: `${s.type}-${Date.now()}-${Math.random()}`,
              id: nextId(s.type, currentPage),
              page: currentPage,
              xPct: nx / PB.w,
              yPct: ny / PB.h,
            });
          });
          setSelected(created.map(c => c.uid));
          return [...prev, ...created];
        });
        e.preventDefault();
        return;
      }

      // Select All
      if (hasCtrl && e.key.toLowerCase() === 'a') {
        setSelected(inPage.map(o => o.uid));
        e.preventDefault();
        return;
      }

      // Delete
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selected.length === 0) return;
        pushUndoSnapshot();
        setOverlays(prev => prev.filter(o => !selected.includes(o.uid)));
        setSelected([]);
        e.preventDefault();
        return;
      }

      const isArrowKey =
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight';
      if (!isArrowKey) return;

      const hasSelectedInPage = overlays.some(
        o => o.page === currentPage && selected.includes(o.uid)
      );
      if (!hasSelectedInPage) return;

      // 단일 이동 (Ctrl 없음)
      if (!hasCtrl) {
        const baseStep = 0.005;
        const altStep = 0.001;
        let step = baseStep;

        if (hasAlt && hasShift) step = altStep * 0.5;
        else if (hasAlt) step = altStep;
        else if (hasShift) step = baseStep * 0.25;

        pushUndoSnapshot();

        setOverlays(prev =>
          prev.map(o => {
            if (o.page !== currentPage || !selected.includes(o.uid)) return o;

            let x = o.xPct;
            let y = o.yPct;

            if (e.key === 'ArrowLeft') x -= step;
            if (e.key === 'ArrowRight') x += step;
            if (e.key === 'ArrowUp') y -= step;
            if (e.key === 'ArrowDown') y += step;

            const maxX = 1 - o.wPct;
            const maxY = 1 - o.hPct;
            x = Math.max(0, Math.min(maxX, x));
            y = Math.max(0, Math.min(maxY, y));

            return { ...o, xPct: x, yPct: y };
          })
        );

        e.preventDefault();
        return;
      }

      // Ctrl + 방향키 → 아래줄 + 이후 페이지 전체 이동
      const coarseStep = 0.02;
      const mediumStep = 0.005;
      const ultraFineStep = 0.001;

      let globalStep = coarseStep;
      if (hasShift && hasAlt) globalStep = ultraFineStep;
      else if (hasShift) globalStep = mediumStep;

      let dx = 0;
      let dy = 0;
      if (e.key === 'ArrowDown') dy = globalStep;
      if (e.key === 'ArrowUp') dy = -globalStep;
      if (e.key === 'ArrowRight') dx = globalStep;
      if (e.key === 'ArrowLeft') dx = -globalStep;

      if (dx !== 0 || dy !== 0) {
        pushUndoSnapshot();
        shiftBelowAndNext(dx, dy);
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    overlays,
    currentPage,
    selected,
    setOverlays,
    setSelected,
    getPageSize,
    toPx,
    shiftBelowAndNext,
    undo,
    redo,
    pushUndoSnapshot,
    nextId,
  ]);
}
