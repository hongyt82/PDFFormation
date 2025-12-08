import React from 'react';
import type { ToolCategory } from './EditorHeader.tsx';
// import type { OverlayType } from '../workspace/PDFWorkspace.tsx';
import type { OverlayType } from '../../components/editor/EditorWorkspace';
import { Button } from '../ui/button.tsx';
import { MENU_LABELS } from '../../constants/mainmenu';

interface ToolPaletteProps {
  selectedCategory?: ToolCategory | null;
  selectedTool?: string | null; // 🔹 이제 "툴 id" 기준으로 씀
  onToolSelect?: (tool: string) => void; //   (예: 'calendar_default', 'calendar_datetime')
  onAddOverlay?: (tool: OverlayType) => void;
  isOverlayVisible?: boolean;
}

// null 제거한 카테고리 타입 (Record 키에서는 null 사용 불가)
type NonNullToolCategory = Exclude<ToolCategory, null>;

// 🔹 툴 정보 타입
type ToolConfig = {
  id: string; // 이걸 selectedTool 에 저장해서 active 표시용으로 사용
  overlay: OverlayType;
  label: string;
};

// 🔹 카테고리 → 퀵 추가 버튼들
//    이제 배열로 바꿔서 한 카테고리에 여러 버튼 가능
const QUICK_TOOL_BY_CATEGORY: Partial<
  Record<NonNullToolCategory, ToolConfig[]>
> = {
  ban: [{ id: 'ban_default', overlay: 'circleslash', label: '써클앤슬래시' }],
  textbox: [{ id: 'textbox_default', overlay: 'textbox', label: '텍스트박스' }],
  checkbox: [
    { id: 'checkbox_default', overlay: 'checkbox', label: '체크박스' },
  ],
  calendar: [
    { id: 'calendar_default', overlay: 'calendar', label: '캘린더' },
    // 🔹 여기 추가: 같은 overlayType('calendar')를 쓰는 두 번째 버튼
    { id: 'calendar_datetime', overlay: 'calendar', label: '날짜시간' },
  ],
  signature: [{ id: 'signature_default', overlay: 'signature', label: '서명' }],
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

    const configs =
      QUICK_TOOL_BY_CATEGORY[selectedCategory as NonNullToolCategory];

    // 이 카테고리에 대한 퀵 버튼 정의가 없으면 렌더 X
    if (!configs || configs.length === 0) return null;

    const disabled = !isOverlayVisible;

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

          {/* 카테고리별 버튼 여러 개 */}
          <div className="flex flex-col gap-2">
            {configs.map(config => {
              const isActive = selectedTool === config.id;

              const handleClick = () => {
                if (disabled) return;
                // 선택된 툴 id 저장 (스타일용)
                onToolSelect?.(config.id);
                // 실제 오버레이 타입은 여기서 전달
                onAddOverlay?.(config.overlay);
                console.log(
                  '[ToolPalette] add overlay:',
                  config.overlay,
                  config.id
                );
              };

              return (
                <Button
                  key={config.id}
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
              );
            })}
          </div>
        </div>
      </div>
    );
  }
);

ToolPalette.displayName = 'ToolPalette';

export { ToolPalette };
