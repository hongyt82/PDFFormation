// src/components/editor/ConstraintEditorPanel.tsx
import React from 'react';

type ConstraintSelection = {
  page: number;
  primaryId: string; // 대표 id (rule.id 로 쓸 것)
  ids: string[]; // 선택된 전체 id (groupby 등에 활용 예정)
};

interface ConstraintEditorPanelProps {
  selection: ConstraintSelection | null;
  text: string;
  onChangeText: (value: string) => void;
  onClose: () => void;
  onRevert: () => void; // 되돌리기(메모리의 rule 다시 불러오기)
  onSave: () => void; // 현재 textarea 내용을 constraintDoc에 저장
  onAppendSelectedIds?: () => void; // "선택 추가" 버튼
}

export const ConstraintEditorPanel: React.FC<ConstraintEditorPanelProps> = ({
  selection,
  text,
  onChangeText,
  onClose,
  onRevert,
  onSave,
  onAppendSelectedIds,
}) => {
  if (!selection) return null;

  return (
    <div
      className="
        fixed
        right-4
        bottom-24
        w-[470px]
        max-h-[75vh]
        overflow-y-auto
        bg-slate-900
        text-slate-50
        border border-slate-700
        rounded-xl
        shadow-xl
        p-3
        flex
        flex-col
        gap-2
        z-40
      "
    >
      <div className="flex items-center justify-between mb-1">
        <div className="text-xs text-slate-200">
          <div>페이지: {selection.page}</div>
          <div>
            대표 ID: {selection.primaryId}
            <br />
            선택된 ID들: {selection.ids.join(', ')}
          </div>
        </div>
        <button
          type="button"
          className="text-xs px-2 py-1 rounded bg-slate-700 hover:bg-slate-600"
          onClick={onClose}
        >
          닫기
        </button>
      </div>

      <div className="text-[11px] text-slate-300">
        이 컴포넌트에 대한 constraint 규칙(JSON)을 편집할 수 있습니다.
      </div>

      <textarea
        className="
          w-full
          flex-1
          text-xs
          font-mono
          bg-slate-950
          border border-slate-600
          rounded
          p-2
          outline-none
          resize-none
        "
        style={{ minHeight: '480px' }}
        value={text}
        onChange={e => onChangeText(e.currentTarget.value)}
        onKeyDown={e => e.stopPropagation()}
        onClick={e => e.stopPropagation()}
      />

      <div className="flex items-center justify-between mt-1">
        <div className="text-[11px] text-slate-400">
          형식: id, groupby, constraints, events 등을 포함하는 규칙 객체
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="text-xs px-3 py-1 rounded bg-slate-700 hover:bg-slate-600"
            onClick={onRevert}
          >
            되돌리기
          </button>
          <button
            type="button"
            className="text-xs px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500"
            onClick={onSave}
          >
            저장
          </button>
          <button
            type="button"
            className="text-xs px-3 py-1 rounded bg-slate-700 hover:bg-slate-600"
            onClick={onAppendSelectedIds}
          >
            선택 추가
          </button>
        </div>
      </div>
    </div>
  );
};
