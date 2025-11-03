import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FRAME_W, FRAME_H, clampRectToBox } from '../../lib/formatterCore';

type Props = {
  id: string;
  initialX: number;
  initialY: number;
  initialWidth: number;
  initialHeight: number;
  onDelete: () => void;
  onPositionChange: (x: number, y: number) => void;
  onSizeChange: (w: number, h: number) => void;
  resizable?: boolean;
  /** V1 잔존 시그니처 호환: 없어도 되도록 optional */
  pageNumber?: number;
  children?: React.ReactNode;
};

export const DraggableComponent: React.FC<Props> = ({
  id,
  initialX,
  initialY,
  initialWidth,
  initialHeight,
  onDelete,
  onPositionChange,
  onSizeChange,
  resizable = true,
  children,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [x, setX] = useState(initialX);
  const [y, setY] = useState(initialY);
  const [w, setW] = useState(initialWidth);
  const [h, setH] = useState(initialHeight);
  const draggingRef = useRef(false);
  const resizingRef = useRef<null | 'se'>(null);
  const startRef = useRef<{
    mx: number;
    my: number;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  /** drag start */
  const onMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).dataset?.resize === 'se') {
        // 리사이즈 시작
        resizingRef.current = 'se';
      } else {
        draggingRef.current = true;
      }
      startRef.current = { mx: e.clientX, my: e.clientY, x, y, w, h };
      e.stopPropagation();
      e.preventDefault();
    },
    [x, y, w, h]
  );

  /** global move */
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!startRef.current) return;
      const dx = e.clientX - startRef.current.mx;
      const dy = e.clientY - startRef.current.my;

      if (resizingRef.current) {
        // resize (오른쪽-아래 고정)
        const nx = startRef.current.x;
        const ny = startRef.current.y;
        const nw = startRef.current.w + dx;
        const nh = startRef.current.h + dy;
        const bounded = clampRectToBox(
          { x: nx, y: ny, width: nw, height: nh },
          { width: FRAME_W, height: FRAME_H }
        );
        setW(bounded.width);
        setH(bounded.height);
      } else if (draggingRef.current) {
        // drag
        const nx = startRef.current.x + dx;
        const ny = startRef.current.y + dy;
        const bounded = clampRectToBox(
          { x: nx, y: ny, width: w, height: h },
          { width: FRAME_W, height: FRAME_H }
        );
        setX(bounded.x);
        setY(bounded.y);
      }
    };
    const onUp = () => {
      if (draggingRef.current) {
        draggingRef.current = false;
        onPositionChange(x, y);
      }
      if (resizingRef.current) {
        resizingRef.current = null;
        onSizeChange(w, h);
      }
      startRef.current = null;
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [x, y, w, h, onPositionChange, onSizeChange]);

  return (
    <div
      ref={ref}
      onMouseDown={onMouseDown}
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        height: h,
        cursor: 'move',
        boxSizing: 'border-box',
        border: '1px solid #3b82f6',
        background: 'rgba(59,130,246,0.06)',
        borderRadius: 4,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 2,
      }}
    >
      {/* 내용 */}
      <div style={{ width: '100%', height: '100%' }}>{children}</div>

      {/* 삭제 버튼 */}
      <button
        onClick={e => {
          e.stopPropagation();
          onDelete();
        }}
        title="삭제"
        style={{
          position: 'absolute',
          right: -8,
          top: -8,
          width: 18,
          height: 18,
          borderRadius: 9,
          background: '#ef4444',
          color: 'white',
          fontSize: 10,
          border: 'none',
          cursor: 'pointer',
        }}
      >
        ×
      </button>

      {/* 리사이즈 핸들 */}
      {resizable && (
        <div
          data-resize="se"
          style={{
            position: 'absolute',
            right: -4,
            bottom: -4,
            width: 8,
            height: 8,
            background: '#3b82f6',
            borderRadius: 2,
            cursor: 'nwse-resize',
          }}
        />
      )}
    </div>
  );
};
