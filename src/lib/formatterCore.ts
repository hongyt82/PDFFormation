// src/lib/formatterCore.ts

/**
 * V1 기대 네이밍을 그대로 유지한 공용 유틸 (단일 파일)
 * - V2에 있던 boundary 유틸 + V1에서 쓰던 좌표/박스/ID 헬퍼 통합
 */

export const FRAME_W = 520 as const;
export const FRAME_H = 736 as const;

export const PDF_BOUNDARY = {
  width: FRAME_W,
  height: FRAME_H,
  minX: 0,
  minY: 0,
} as const;

export type Size = { width: number; height: number };
export type Pos = { x: number; y: number };
export type Rect = Pos & Size;

/** 사각형이 프레임을 벗어났는지 */
export function isOutOfBounds(rect: Rect, box: Size = PDF_BOUNDARY): boolean {
  return (
    rect.x < 0 ||
    rect.y < 0 ||
    rect.x + rect.width > box.width ||
    rect.y + rect.height > box.height
  );
}

/** 위치만 경계 내로 강제 */
export function constrainToBoundary(
  rect: Rect,
  box: Size = PDF_BOUNDARY
): {
  x: number;
  y: number;
  isConstrained: boolean;
  constrainedX: boolean;
  constrainedY: boolean;
} {
  const { x, y, width, height } = rect;
  let nx = x;
  let ny = y;
  let cx = false;
  let cy = false;

  if (nx < 0) {
    nx = 0;
    cx = true;
  }
  if (ny < 0) {
    ny = 0;
    cy = true;
  }
  if (nx + width > box.width) {
    nx = box.width - width;
    cx = true;
  }
  if (ny + height > box.height) {
    ny = box.height - height;
    cy = true;
  }

  return {
    x: Math.max(0, Math.min(nx, box.width - width)),
    y: Math.max(0, Math.min(ny, box.height - height)),
    isConstrained: cx || cy || nx !== x || ny !== y,
    constrainedX: cx || nx !== x,
    constrainedY: cy || ny !== y,
  };
}

/** 사이즈(리사이즈)만 경계 내로 강제 */
export function clampSizeToBox(
  pos: Pos,
  size: Size,
  box: Size = PDF_BOUNDARY,
  min: Size = { width: 20, height: 20 }
): Size & { isConstrained: boolean } {
  let w = size.width;
  let h = size.height;
  let constrained = false;

  if (pos.x + w > box.width) {
    w = box.width - pos.x;
    constrained = true;
  }
  if (pos.y + h > box.height) {
    h = box.height - pos.y;
    constrained = true;
  }

  w = Math.max(min.width, w);
  h = Math.max(min.height, h);

  return { width: w, height: h, isConstrained: constrained };
}

/** 위치+사이즈 모두 경계 내로 */
export function clampRectToBox(
  rect: Rect,
  box: Size = PDF_BOUNDARY,
  min: Size = { width: 20, height: 20 }
): Rect & {
  isConstrained: boolean;
  constrainedX: boolean;
  constrainedY: boolean;
} {
  const pos = constrainToBoundary(rect, box);
  const size = clampSizeToBox({ x: pos.x, y: pos.y }, rect, box, min);
  return {
    x: pos.x,
    y: pos.y,
    width: size.width,
    height: size.height,
    isConstrained: pos.isConstrained || size.isConstrained,
    constrainedX: pos.constrainedX,
    constrainedY: pos.constrainedY,
  };
}

/** 드래그 델타를 경계 내에서만 유효하게 조정 */
export function adjustDragDelta(
  current: Rect,
  dx: number,
  dy: number,
  box: Size = PDF_BOUNDARY
): { deltaX: number; deltaY: number } {
  const nx = current.x + dx;
  const ny = current.y + dy;
  const clipped = constrainToBoundary(
    { x: nx, y: ny, width: current.width, height: current.height },
    box
  );
  return { deltaX: clipped.x - current.x, deltaY: clipped.y - current.y };
}

/** 경계 근접 감지 */
export function isNearBoundary(
  rect: Rect,
  threshold = 10,
  box: Size = PDF_BOUNDARY
) {
  return {
    nearLeft: rect.x <= threshold,
    nearRight: rect.x + rect.width >= box.width - threshold,
    nearTop: rect.y <= threshold,
    nearBottom: rect.y + rect.height >= box.height - threshold,
  };
}

/** 가운데 배치 Rect 계산 */
export function centerRect(
  width: number,
  height: number,
  boxW = FRAME_W,
  boxH = FRAME_H
): Rect {
  return {
    x: Math.round((boxW - width) / 2),
    y: Math.round((boxH - height) / 2),
    width,
    height,
  };
}

/** aspect-fit 박스 계산 */
export function aspectFitBox(
  contentW: number,
  contentH: number,
  boxW = FRAME_W,
  boxH = FRAME_H
): {
  scale: number;
  drawW: number;
  drawH: number;
  offsetX: number;
  offsetY: number;
} {
  const s = Math.min(boxW / contentW, boxH / contentH);
  const drawW = contentW * s;
  const drawH = contentH * s;
  const offsetX = (boxW - drawW) / 2;
  const offsetY = (boxH - drawH) / 2;
  return { scale: s, drawW, drawH, offsetX, offsetY };
}

/** 0~1 퍼센트 <-> px 변환 (V1 네이밍 유지) */
export function pct2pxX(pct: number, base = FRAME_W) {
  return Math.round(pct * base);
}
export function pct2pxY(pct: number, base = FRAME_H) {
  return Math.round(pct * base);
}
export function px2pctX(px: number, base = FRAME_W) {
  return base === 0 ? 0 : px / base;
}
export function px2pctY(px: number, base = FRAME_H) {
  return base === 0 ? 0 : px / base;
}

/** 정규화 클램프 */
export function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

/** 정사각형 도구 여부 */
export function isSquareType(t: string) {
  return t === 'checkbox' || t === 'circleslash';
}

/** ID 채번 (V1 규칙 호환: docKey-page-seq) */
let __seq = 0;
export function nextId(docKey = 'DOC', page = 1) {
  __seq = (__seq + 1) % 10000;
  const p = String(page).padStart(2, '0');
  const s = String(__seq).padStart(4, '0');
  return `${docKey}-${p}-${s}`;
}

/* ---------- 여기부터: V1에서 기대하던 추가 헬퍼들 보강 ---------- */

/** 복수 컴포넌트의 경계 박스 계산 */
export function calculateBoundingBox(rects: Rect[]): Rect | null {
  if (!rects || rects.length === 0) return null;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  rects.forEach(r => {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  });
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** 마우스 좌표를 PDF 내부 좌표로 (프레임 절대 좌표) */
export function convertMouseToPdfCoordinate(
  mouseX: number,
  mouseY: number,
  containerRect: DOMRect
): { x: number; y: number; isInsideBoundary: boolean } {
  const x = mouseX - containerRect.left;
  const y = mouseY - containerRect.top;
  const isInsideBoundary = x >= 0 && x <= FRAME_W && y >= 0 && y <= FRAME_H;
  return { x, y, isInsideBoundary };
}

/** 해당 위치/크기로 배치 가능한지 */
export function canPlaceComponent(
  x: number,
  y: number,
  width: number,
  height: number
) {
  return x >= 0 && y >= 0 && x + width <= FRAME_W && y + height <= FRAME_H;
}

/** 컴포넌트가 프레임의 몇 % 차지하는지 (면적) */
export function calculateBoundaryUsage(rect: Rect): number {
  const total = FRAME_W * FRAME_H;
  const area = rect.width * rect.height;
  return (area / total) * 100;
}

/** 경계 보정 로그(디버깅용) */
export function logBoundaryConstraint(
  id: string,
  before: Rect,
  after: {
    x: number;
    y: number;
    isConstrained: boolean;
    constrainedX: boolean;
    constrainedY: boolean;
  }
) {
  if (after.isConstrained) {
    // eslint-disable-next-line no-console
    console.warn(`[Boundary] ${id} constrained`, {
      before: { x: before.x, y: before.y },
      after: { x: after.x, y: after.y },
      constrainedX: after.constrainedX,
      constrainedY: after.constrainedY,
    });
  }
}
