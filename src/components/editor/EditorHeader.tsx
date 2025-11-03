// src/components/editor/EditorHeader.tsx
import React from 'react';

type Props = {
  onSelectTool: (cat: string, tool: string | null) => void;
  isOverlayVisible: boolean;
  toggleOverlay: () => void;
};

export const EditorHeader: React.FC<Props> = ({
  onSelectTool,
  isOverlayVisible,
  toggleOverlay,
}) => {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: '#f9fafb',
        borderBottom: '1px solid #ddd',
        padding: '8px 12px',
      }}
    >
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={() => onSelectTool('circle', 'circleslash')}>
          원형
        </button>
        <button onClick={() => onSelectTool('textbox', 'textbox')}>
          텍스트
        </button>
        <button onClick={() => onSelectTool('checkbox', 'checkbox')}>
          체크박스
        </button>
        <button onClick={() => onSelectTool('calendar', 'calendar')}>
          날짜
        </button>
        <button onClick={() => onSelectTool('signature', 'signature')}>
          서명
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={toggleOverlay}>
          {isOverlayVisible ? '오버레이 숨기기' : '오버레이 표시'}
        </button>
        <button
          onClick={() => (window as any).pdfWorkspaceAPI?.saveAsJSON?.()}
          style={{ color: '#2563eb' }}
        >
          저장(JSON)
        </button>
        <button
          onClick={() => (window as any).pdfWorkspaceAPI?.restoreJSON?.()}
          style={{ color: '#059669' }}
        >
          불러오기
        </button>
      </div>
    </div>
  );
};

export default EditorHeader;
