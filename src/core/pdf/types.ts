// src/core/pdf/types.ts

// PDF 위에 올려지는 오버레이 타입들
export type OverlayType =
  | 'circleslash'
  | 'textbox'
  | 'checkbox'
  | 'calendar'
  | 'signature';

// PDF 위에 올려지는 오버레이 공통 정의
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
