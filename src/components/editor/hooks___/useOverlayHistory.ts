// src/hooks/useOverlayHistory.ts
// -------------------------------------------------------
// ✅ 오버레이 Undo / Redo 전용 공용 훅
//    - EditorWorkspace 에서만 쓰이지만,
//      로직이 꽤 커서 hooks 로 분리
//    - 내부에서는 OverlayItem[] 스냅샷만 관리하고,
//      실제 setOverlays 는 외부에서 주입받음
// -------------------------------------------------------

import { useCallback, useRef } from 'react';
import type { OverlayItem } from '../../../components/editor/EditorWorkspace';

const MAX_HISTORY = 100;

interface UseOverlayHistoryResult {
  // 상태 변경 직전에 스냅샷 하나 쌓기
  pushUndoSnapshot: (snapshot?: OverlayItem[]) => void;

  // 전체 히스토리 초기화 (새 PDF 로드 등)
  clearHistory: () => void;

  // Ctrl+Z
  undo: () => void;

  // Ctrl+Shift+Z / Ctrl+Y
  redo: () => void;

  // 드래그 시작 시, "드래그 이전 상태" 스냅샷 저장
  recordDragSnapshot: () => void;

  // 드래그 종료 시, "드래그 이전 상태"를 undo 스택에 저장
  commitDragSnapshot: () => void;
}

/**
 * 오버레이 Undo / Redo 관리 훅
 *
 * - EditorWorkspace 의 overlays / setOverlays 를 주입받아서
 *   히스토리 스택(undoStack / redoStack)을 관리한다.
 * - 실질적인 상태 변경은 undo / redo 내부에서 setOverlays 로 수행.
 * - pushUndoSnapshot 은 "현재 overlays" 또는 외부에서 넘긴 snapshot 을
 *   undoStack 에만 쌓고, redoStack 은 초기화한다.
 */
export function useOverlayHistory(
  overlays: OverlayItem[],
  setOverlays: React.Dispatch<React.SetStateAction<OverlayItem[]>>
): UseOverlayHistoryResult {
  // undo / redo 스택
  const undoStackRef = useRef<OverlayItem[][]>([]);
  const redoStackRef = useRef<OverlayItem[][]>([]);

  // 드래그 시작 시의 스냅샷 (드래그 완료 후에만 스택에 쌓기)
  const dragSnapshotRef = useRef<OverlayItem[] | null>(null);

  const pushUndoSnapshot = useCallback(
    (snapshot?: OverlayItem[]) => {
      const snap = snapshot ?? overlays.map(o => ({ ...o })); // 현재 상태 전체 복제

      undoStackRef.current.push(snap);
      if (undoStackRef.current.length > MAX_HISTORY) {
        undoStackRef.current.shift();
      }

      // 새로운 undo 스냅이 생기면 redo 는 무효화
      redoStackRef.current = [];
    },
    [overlays]
  );

  const clearHistory = useCallback(() => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    dragSnapshotRef.current = null;
  }, []);

  const undo = useCallback(() => {
    const undoStack = undoStackRef.current;
    const redoStack = redoStackRef.current;

    if (!undoStack.length) return;

    const prevSnap = undoStack.pop()!;
    const currentSnap = overlays.map(o => ({ ...o }));

    // 현재 상태는 redo 로
    redoStack.push(currentSnap);

    // 되돌릴 스냅샷을 그대로 set
    setOverlays(prevSnap.map(o => ({ ...o })));
  }, [overlays, setOverlays]);

  const redo = useCallback(() => {
    const undoStack = undoStackRef.current;
    const redoStack = redoStackRef.current;

    if (!redoStack.length) return;

    const nextSnap = redoStack.pop()!;
    const currentSnap = overlays.map(o => ({ ...o }));

    // 현재 상태는 다시 undo 스택에 쌓기
    undoStack.push(currentSnap);

    setOverlays(nextSnap.map(o => ({ ...o })));
  }, [overlays, setOverlays]);

  const recordDragSnapshot = useCallback(() => {
    // 드래그 시작 시에만 "드래그 이전 상태"를 보관
    dragSnapshotRef.current = overlays.map(o => ({ ...o }));
  }, [overlays]);

  const commitDragSnapshot = useCallback(() => {
    if (!dragSnapshotRef.current) return;

    // 드래그가 실제로 끝났을 때, 그 이전 상태를 undo 스택에 쌓기
    pushUndoSnapshot(dragSnapshotRef.current);
    dragSnapshotRef.current = null;
  }, [pushUndoSnapshot]);

  return {
    pushUndoSnapshot,
    clearHistory,
    undo,
    redo,
    recordDragSnapshot,
    commitDragSnapshot,
  };
}
