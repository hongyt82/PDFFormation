// src/hooks/useOverlaySelection.ts
// [추출] EditorWorkspace 에 있던 선택/마퀴(selection + marquee) 로직을 분리한 훅

import { useRef, useState } from 'react';

export interface OverlayLike {
  uid: string;
  page: number;
}

export interface MarqueeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface UseOverlaySelectionParams<T extends OverlayLike> {
  overlays: T[];
  currentPage: number;
  // 화면 좌표계(px)로 바꿔주는 함수 (EditorWorkspace 의 toPx 그대로 사용)
  toPx: (ov: T) => { x: number; y: number; w: number; h: number };
  // zoom/scale (없으면 1)
  scale?: number;
}

export function useOverlaySelection<T extends OverlayLike>({
  overlays,
  currentPage,
  toPx,
  scale = 1,
}: UseOverlaySelectionParams<T>) {
  // ✅ 선택/마퀴 관련 상태들 (기존 EditorWorkspace)
  const [selected, setSelected] = useState<string[]>([]);
  const [isMarquee, setIsMarquee] = useState(false);
  const [marquee, setMarquee] = useState<MarqueeRect>({
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  });
  const marqueeStartRef = useRef<{ x: number; y: number } | null>(null);

  const rectsIntersect = (
    a: { x: number; y: number; w: number; h: number },
    b: { x: number; y: number; w: number; h: number }
  ) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  // 내부 빈 영역 클릭 → 드래그 마퀴 시작
  const onInnerMouseDown: React.MouseEventHandler<HTMLDivElement> = e => {
    const target = e.currentTarget;
    const r = target.getBoundingClientRect();
    const s = scale || 1;
    const x = (e.clientX - r.left) / s;
    const y = (e.clientY - r.top) / s;

    marqueeStartRef.current = { x, y };
    setMarquee({ x, y, w: 0, h: 0 });
    setIsMarquee(true);

    if (!(e.shiftKey || e.ctrlKey || e.metaKey)) {
      // 단일 선택 모드
      setSelected([]);
    }
  };

  const onInnerMouseMove: React.MouseEventHandler<HTMLDivElement> = e => {
    if (!isMarquee || !marqueeStartRef.current) return;

    const target = e.currentTarget;
    const r = target.getBoundingClientRect();
    const s = scale || 1;
    const x = (e.clientX - r.left) / s;
    const y = (e.clientY - r.top) / s;

    const x0 = Math.min(marqueeStartRef.current.x, x);
    const y0 = Math.min(marqueeStartRef.current.y, y);
    const w = Math.abs(x - marqueeStartRef.current.x);
    const h = Math.abs(y - marqueeStartRef.current.y);

    setMarquee({ x: x0, y: y0, w, h });
  };

  const onInnerMouseUp: React.MouseEventHandler<HTMLDivElement> = () => {
    if (!isMarquee) return;
    setIsMarquee(false);
    const start = marqueeStartRef.current;
    marqueeStartRef.current = null;

    if (!start) return;
    if (marquee.w < 3 && marquee.h < 3) return;

    const newly = overlays
      .filter(o => o.page === currentPage)
      .filter(o => {
        const r = toPx(o);
        return rectsIntersect({ x: r.x, y: r.y, w: r.w, h: r.h }, marquee);
      })
      .map(o => o.uid);

    if (!newly.length) return;

    setSelected(prev => Array.from(new Set([...prev, ...newly])));
  };

  // 개별 오버레이 클릭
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

  return {
    // 상태
    selected,
    setSelected,
    isMarquee,
    marquee,
    // 이벤트 핸들러
    onInnerMouseDown,
    onInnerMouseMove,
    onInnerMouseUp,
    onOverlayMouseDown,
  };
}
