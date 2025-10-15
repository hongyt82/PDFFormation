import React from 'react';
import type { ToolCategory } from './EditorHeader.tsx';
import { Button } from '../ui/button.tsx';
import { MENU_LABELS } from '../../constants/mainmenu';

interface ToolPaletteProps {
  selectedCategory: ToolCategory;
  onToolSelect?: (tool: string) => void;
  isOverlayVisible?: boolean;
}

const toolsByCategory = {
  ban: [
    { id: 'ban-circle', label: MENU_LABELS.TOOLS_BAN.banCircle },
    { id: 'ban-square', label: MENU_LABELS.TOOLS_BAN.banSquare },
    { id: 'ban-line', label: MENU_LABELS.TOOLS_BAN.banLine },
    { id: 'ban-cross', label: MENU_LABELS.TOOLS_BAN.banCross },
  ],
  textbox: [
    { id: 'text-input', label: MENU_LABELS.TOOLS_TEXTBOX.textInput },
    { id: 'text-bold', label: MENU_LABELS.TOOLS_TEXTBOX.textBold },
    { id: 'text-italic', label: MENU_LABELS.TOOLS_TEXTBOX.textItalic },
    { id: 'text-underline', label: MENU_LABELS.TOOLS_TEXTBOX.textUnderline },
    { id: 'text-align-left', label: MENU_LABELS.TOOLS_TEXTBOX.textAlignLeft },
    {
      id: 'text-align-center',
      label: MENU_LABELS.TOOLS_TEXTBOX.textAlignCenter,
    },
    { id: 'text-align-right', label: MENU_LABELS.TOOLS_TEXTBOX.textAlignRight },
    { id: 'text-edit', label: MENU_LABELS.TOOLS_TEXTBOX.textEdit },
  ],
  checkbox: [
    { id: 'checkbox-empty', label: MENU_LABELS.TOOLS_CHECKBOX.checkboxEmpty },
    {
      id: 'checkbox-checked',
      label: MENU_LABELS.TOOLS_CHECKBOX.checkboxChecked,
    },
    { id: 'checkbox-check', label: MENU_LABELS.TOOLS_CHECKBOX.checkboxCheck },
    { id: 'checkbox-cross', label: MENU_LABELS.TOOLS_CHECKBOX.checkboxCross },
  ],
  calendar: [
    { id: 'calendar-full', label: MENU_LABELS.TOOLS_CALENDAR.calendarFull },
    { id: 'calendar-days', label: MENU_LABELS.TOOLS_CALENDAR.calendarDays },
    { id: 'calendar-clock', label: MENU_LABELS.TOOLS_CALENDAR.calendarClock },
    { id: 'calendar-range', label: MENU_LABELS.TOOLS_CALENDAR.calendarRange },
  ],
  signature: [
    { id: 'signature-pen', label: MENU_LABELS.TOOLS_SIGNATURE.signaturePen },
    { id: 'signature-text', label: MENU_LABELS.TOOLS_SIGNATURE.signatureText },
    { id: 'signature-draw', label: MENU_LABELS.TOOLS_SIGNATURE.signatureDraw },
    {
      id: 'signature-stamp',
      label: MENU_LABELS.TOOLS_SIGNATURE.signatureStamp,
    },
  ],
  circle: [
    { id: 'circle-outline', label: MENU_LABELS.TOOLS_CIRCLE.circleOutline },
    { id: 'circle-filled', label: MENU_LABELS.TOOLS_CIRCLE.circleFilled },
    { id: 'circle-dot', label: MENU_LABELS.TOOLS_CIRCLE.circleDot },
    { id: 'circle-ring', label: MENU_LABELS.TOOLS_CIRCLE.circleRing },
  ],
};

const ToolPalette = React.memo(
  ({
    selectedCategory,
    onToolSelect,
    isOverlayVisible = false,
  }: ToolPaletteProps) => {
    if (!selectedCategory) return null;

    const tools = toolsByCategory[selectedCategory] || [];

    return (
      <div
        className="bg-white border-r border-gray-200 shadow-sm flex-shrink-0"
        style={{ width: '200px', height: 'calc(100vh - 120px)' }}
      >
        <div className="p-3 h-full overflow-y-auto custom-scrollbar">
          {/* 오버레이 상태 안내 */}
          {!isOverlayVisible && (
            <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <div className="text-xs font-medium text-amber-800 mb-1">
                {MENU_LABELS.TOOLS_MESSAGES.overlayDisabledTitle}
              </div>
              <div className="text-xs text-amber-700">
                {MENU_LABELS.TOOLS_MESSAGES.overlayDisabledDescription}
              </div>
            </div>
          )}

          <div className="space-y-2">
            {tools.map(tool => {
              const isDisabled = !isOverlayVisible;

              return (
                <Button
                  key={tool.id}
                  variant="outline"
                  size="sm"
                  onClick={() => !isDisabled && onToolSelect?.(tool.id)}
                  disabled={isDisabled}
                  className={`w-full flex items-center justify-start p-3 h-auto transition-all duration-200 rounded-lg shadow-sm ${
                    isDisabled
                      ? 'opacity-50 cursor-not-allowed bg-gray-50 border-gray-200'
                      : 'hover:bg-blue-50 hover:border-blue-200 border-gray-200 hover:shadow-md'
                  }`}
                  title={
                    isDisabled
                      ? `${tool.label} ${MENU_LABELS.TOOLS_MESSAGES.overlayRequiredTooltip}`
                      : tool.label
                  }
                >
                  <span className="text-sm font-medium text-gray-800 truncate">
                    {tool.label}
                  </span>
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
