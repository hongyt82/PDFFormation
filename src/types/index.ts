/**
 * 타입 정의 통합 파일 — V2 구조 유지 + V1 기능 타입 확장
 * 화면 크기 기준은 boundaryUtils.ts의 520x736(px)을 따릅니다.
 */

// ============================================
// 기본 타입
// ============================================

/** PDF 페이지 번호 (1부터 시작) */
export type PageNumber = number;

/** 컴포넌트 고유 ID */
export type ComponentId = string;

// ============================================
// 도구 관련 타입 (카테고리)
// ============================================
export type ToolCategory =
  | 'ban'
  | 'circle'
  | 'textbox'
  | 'signature'
  | 'checkbox'
  | 'calendar'
  | null;

// ============================================
// 카테고리별 도구 타입 (V2 명명 유지 + V1 확장)
// ============================================
export type BanTool = 'ban-circle' | 'ban-square' | 'ban-line' | 'ban-cross';

// V1의 circle-slash 지원을 위해 확장
export type CircleTool =
  | 'circle-empty'
  | 'circle-filled'
  | 'circle-dotted'
  | 'circle-check'
  | 'circle-slash';

export type TextTool =
  | 'text-input'
  | 'text-area'
  | 'text-label'
  // V2 팔레트 확장 대응(볼드/이탤릭/밑줄/정렬 등 옵션명이 다른 구현과의 호환용)
  | 'text-bold'
  | 'text-italic'
  | 'text-underline'
  | 'text-align-left'
  | 'text-align-center'
  | 'text-align-right';

export type SignatureTool =
  | 'signature-line'
  | 'signature-box'
  | 'signature-stamp'
  | 'signature-pen'
  | 'signature-text'
  | 'signature-draw';

export type CheckboxTool =
  | 'checkbox-empty'
  | 'checkbox-checked'
  | 'checkbox-radio'
  | 'checkbox-check' // 팔레트 구현 호환
  | 'checkbox-cross';

export type CalendarTool =
  | 'calendar-datepicker'
  | 'calendar-month'
  | 'calendar-range'
  | 'calendar-full' // 팔레트 구현 호환
  | 'calendar-days' // 팔레트 구현 호환
  | 'calendar-clock'; // 팔레트 구현 호환

/** 모든 도구 타입의 유니온 */
export type Tool =
  | BanTool
  | CircleTool
  | TextTool
  | SignatureTool
  | CheckboxTool
  | CalendarTool;

// ============================================
// 좌표/크기 타입
// ============================================
export interface Position {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}
export interface ComponentPosition extends Position, Size {}

/** 퍼센트 좌표계(Aspect-Fit 내에서의 정규화 값) */
export interface NormalizedRect {
  xPct: number; // 0~1
  yPct: number; // 0~1
  wPct: number; // 0~1
  hPct: number; // 0~1
}

// ============================================
// 경계 제한 관련 (interface만 — 구현은 boundaryUtils.ts)
// ============================================
export interface BoundaryConfig {
  width: number;
  height: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
export interface BoundaryConstraintResult {
  x: number;
  y: number;
  isConstrained: boolean;
  constrainedX: boolean;
  constrainedY: boolean;
}
export interface BoundaryProximity {
  nearLeft: boolean;
  nearRight: boolean;
  nearTop: boolean;
  nearBottom: boolean;
}
export interface BoundaryState extends BoundaryProximity {
  isNearBoundary: boolean;
}

// ============================================
// 컴포넌트 요소 타입 (V2 기본 + V1 값/정규좌표 확장)
// ============================================
export interface BaseComponent
  extends ComponentPosition,
    Partial<NormalizedRect> {
  id: ComponentId;
  type: string;
  /** 1-based 논리 페이지 (가상 페이지 포함) */
  pageNumber?: PageNumber;
  createdAt?: string;
}

// ---- Ban ----
export interface BanElement extends BaseComponent {
  type: 'ban-circle' | 'ban-square' | 'ban-line' | 'ban-cross';
  color?: string;
  strokeWidth?: number;
}

// ---- Circle (V1 circle-slash 지원) ----
export interface CircleElement extends BaseComponent {
  type:
    | 'circle-empty'
    | 'circle-filled'
    | 'circle-dotted'
    | 'circle-check'
    | 'circle-slash';
  color?: string;
  fillColor?: string;
  strokeWidth?: number;
  /** V1 원형/슬래시의 상태 표현: '', '◯', '⌀', 'N/A' */
  value?: '' | '◯' | '⌀' | 'N/A';
}

// ---- Text ----
export interface TextElement extends BaseComponent {
  type:
    | 'text-input'
    | 'text-area'
    | 'text-label'
    | 'text-bold'
    | 'text-italic'
    | 'text-underline'
    | 'text-align-left'
    | 'text-align-center'
    | 'text-align-right';
  content?: string; // V1: value
  fontSize?: number; // px 기준 (뷰어 12px 고정 권장)
  fontFamily?: string;
  color?: string;
}

// ---- Signature ----
export interface SignatureElement extends BaseComponent {
  type:
    | 'signature-line'
    | 'signature-box'
    | 'signature-stamp'
    | 'signature-pen'
    | 'signature-text'
    | 'signature-draw';
  /** dataURL 또는 텍스트(서명 없음 표시용) */
  signatureData?: string;
}

// ---- Checkbox ----
export interface CheckboxElement extends BaseComponent {
  type:
    | 'checkbox-empty'
    | 'checkbox-checked'
    | 'checkbox-radio'
    | 'checkbox-check'
    | 'checkbox-cross';
  /** V1 호환: 'y' / 'n' */
  checked?: boolean;
  valueYN?: 'y' | 'n';
}

// ---- Calendar ----
export interface CalendarElement extends BaseComponent {
  type:
    | 'calendar-datepicker'
    | 'calendar-month'
    | 'calendar-range'
    | 'calendar-full'
    | 'calendar-days'
    | 'calendar-clock';
  selectedDate?: string; // YYYY-MM-DD
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
}

/** 모든 컴포넌트 타입 */
export type ComponentElement =
  | BanElement
  | CircleElement
  | TextElement
  | SignatureElement
  | CheckboxElement
  | CalendarElement;

// ============================================
// 페이지/JSON 스키마 (V1 뷰어/가상페이지 호환)
// ============================================
export type Attachment =
  | {
      type: 'text';
      text: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      type: 'image';
      src: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      type: 'video';
      src: string;
      x: number;
      y: number;
      width: number;
      height: number;
      autoplay?: boolean;
      loop?: boolean;
      muted?: boolean;
      controls?: boolean;
    };

export interface LogicalPage {
  /** 1-based 논리 페이지 (가상 페이지 포함) */
  page: number;
  /** 프레임 기준 크기(px) — 가로/세로 전환 시 520x736 또는 736x520 저장 */
  width: number;
  height: number;
  /** 실제 PDF 페이지 번호(1-based). 없거나 <=0이면 가상 페이지 */
  pdfPageNo?: number;
  /** 에디터/뷰어에서 변경 여부 */
  isChange?: 'Y' | 'N';
  /** 컴포넌트 목록(JSON I/O용) */
  components?: Array<
    (ComponentElement & Partial<NormalizedRect>) & {
      // JSON 호환을 위해 px 좌표 중복 저장
      x?: number;
      y?: number;
      width?: number;
      height?: number;
      // V1 value 필드 호환
      value?: any;
    }
  >;
  /** V1 가상페이지 첨부물(텍스트/이미지/비디오) */
  attachments?: Attachment[];
}

export interface PdfInfoMeta {
  totalPages: number; // 논리 페이지 수
  canvasWidth: number; // 기준 520
  canvasHeight: number; // 기준 736
}

export interface DocumentJson {
  creationDate: string;
  user?: string;
  department?: string;
  pdfInfo: PdfInfoMeta;
  pages: LogicalPage[];
}

// ============================================
// 에디터 전역 상태 (Zustand용 — V2 구조 유지)
// ============================================
export interface EditorState {
  selectedCategory: ToolCategory;
  selectedTool: string | null;
  isOverlayVisible: boolean;
  currentPage: PageNumber;
  totalPages: number;
  pages: Record<
    PageNumber,
    {
      pageNumber: PageNumber;
      components: ComponentElement[];
      metadata?: Record<string, any>;
    }
  >; // V2 pagesMap 호환
  currentFile: string | null;
  isModified: boolean;
  wordCount: number;
  pageCount: number;
  isPersistEnabled: boolean;
  metadata: { lastSaved?: string; version: string; [key: string]: any };
}

// ============================================
// 에러/다이얼로그/드래그 유틸 타입 (기존 유지)
// ============================================
export type ErrorType =
  | 'http'
  | 'runtime'
  | 'validation'
  | 'network'
  | 'unknown';
export type HttpStatusCode = 400 | 401 | 403 | 404 | 500 | 502 | 503;
export interface ErrorInfo {
  id: string;
  type: ErrorType;
  message: string;
  statusCode?: HttpStatusCode;
  details?: any;
  timestamp: string;
  stack?: string;
}
export interface ErrorState {
  currentError: ErrorInfo | null;
  errorHistory: ErrorInfo[];
}

export interface ConfirmDialogConfig {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}
export interface InfoDialogConfig {
  isOpen: boolean;
  title: string;
  message: string;
  closeText?: string;
  onClose?: () => void;
}

export interface DragStartInfo {
  x: number;
  y: number;
  timestamp: number;
}
export interface DragOptions {
  enableSnap?: boolean;
  snapGridSize?: number;
  enableLogging?: boolean;
  minWidth?: number;
  minHeight?: number;
  constrainToBoundary?: boolean;
}

// ============================================
// 유틸리티 타입
// ============================================
export type PartialUpdate<T> = Partial<T>;
export type RequiredFields<T, K extends keyof T> = T & Required<Pick<T, K>>;
export type DeepReadonly<T> = {
  readonly [P in keyof T]: T[P] extends object ? DeepReadonly<T[P]> : T[P];
};
