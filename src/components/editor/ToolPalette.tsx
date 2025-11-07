import React from 'react';
import type { ToolCategory } from './EditorHeader.tsx';
import type { OverlayType } from './PDFWorkspace';
import { Button } from '../ui/button.tsx';
import { MENU_LABELS } from '../../constants/mainmenu';

interface ToolPaletteProps {
  selectedCategory?: ToolCategory | null;
  selectedTool?: string | null;
  onToolSelect?: (tool: string) => void;
  onAddOverlay?: (tool: OverlayType) => void;
  isOverlayVisible?: boolean;
}

// null 제거한 카테고리 타입 (Record 키에서는 null 사용 불가)
type NonNullToolCategory = Exclude<ToolCategory, null>;

// 카테고리 → 빠른 추가 버튼 정의 (현재는 v1 기준 5개만 사용)
const QUICK_TOOL_BY_CATEGORY: Partial<
  Record<NonNullToolCategory, { overlay: OverlayType; label: string }>
> = {
  ban: { overlay: 'circleslash', label: '써클앤슬래시' },
  textbox: { overlay: 'textbox', label: '텍스트박스' },
  checkbox: { overlay: 'checkbox', label: '체크박스' },
  calendar: { overlay: 'calendar', label: '캘린더' },
  signature: { overlay: 'signature', label: '서명' },
  // circle 은 현재 사용하지 않음
};

const ToolPalette = React.memo(
  ({
    selectedCategory,
    selectedTool,
    onToolSelect,
    onAddOverlay,
    isOverlayVisible = true,
  }: ToolPaletteProps) => {
    // 카테고리가 선택되지 않았으면 팔레트 자체 노출 X
    if (!selectedCategory) return null;

    const config =
      QUICK_TOOL_BY_CATEGORY[selectedCategory as NonNullToolCategory];

    // 이 카테고리에 대한 퀵 버튼 정의가 없으면 렌더 X
    if (!config) return null;

    const disabled = !isOverlayVisible;

    const handleClick = () => {
      if (disabled) return;
      onToolSelect?.(config.overlay);
      onAddOverlay?.(config.overlay);
      console.log('[ToolPalette] add overlay:', config.overlay);
    };

    const isActive = selectedTool === config.overlay;

    return (
      <div
        className="bg-white border-r border-gray-200 shadow-sm flex-shrink-0"
        style={{ width: '200px', height: 'calc(100vh - 120px)' }}
      >
        <div className="p-3 h-full overflow-y-auto custom-scrollbar">
          {/* 오버레이 모드 OFF 경고 (v2 스타일 유지) */}
          {!isOverlayVisible && (
            <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
              <div className="font-medium mb-1">
                {MENU_LABELS.TOOLS_MESSAGES.overlayDisabledTitle}
              </div>
              <div>{MENU_LABELS.TOOLS_MESSAGES.overlayDisabledDescription}</div>
            </div>
          )}

          {/* 카테고리별 버튼 1개 */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={handleClick}
            className={`w-full px-3 py-2 h-auto text-sm rounded-md border
              ${
                disabled
                  ? 'bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed'
                  : 'bg-white border-gray-300 text-gray-800 hover:bg-blue-50 hover:border-blue-300'
              }
              ${isActive ? 'bg-blue-500 text-white border-blue-500' : ''}
            `}
          >
            {config.label}
          </Button>
        </div>
      </div>
    );
  }
);

ToolPalette.displayName = 'ToolPalette';

export { ToolPalette };
