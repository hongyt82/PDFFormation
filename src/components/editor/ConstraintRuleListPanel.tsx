// src/components/editor/ConstraintRuleListPanel.tsx
import React from 'react';
import type { ConstraintDoc } from '../../types/constraints';

interface ConstraintRuleListPanelProps {
  page: number;
  constraintDoc: ConstraintDoc | null;
  onSelectRule: (payload: {
    page: number;
    ruleId: string;
    ids: string[];
  }) => void;
  onClose: () => void;
}

export const ConstraintRuleListPanel: React.FC<
  ConstraintRuleListPanelProps
> = ({ page, constraintDoc, onSelectRule, onClose }) => {
  if (!constraintDoc) return null;

  const pageRule = constraintDoc.pages?.find(p => p.page === page);
  const rules = pageRule?.components || [];

  return (
    <div className="fixed right-4 top-24 w-[260px] max-h-[60vh] bg-slate-900 text-slate-50 border border-slate-700 rounded-xl shadow-xl p-3 flex flex-col gap-2 z-40">
      <div className="flex items-center justify-between mb-1">
        <div className="text-xs font-semibold">Rule 목록 (page {page})</div>
        <button
          type="button"
          className="text-[10px] px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600"
          onClick={onClose}
        >
          닫기
        </button>
      </div>

      {rules.length === 0 ? (
        <div className="text-[11px] text-slate-400">
          이 페이지에는 rule 이 없습니다.
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto space-y-1">
          {rules.map((rule: any) => {
            const isCircleSlash = rule.groupType === 'circleslash';

            return (
              <button
                key={rule.id}
                type="button"
                onClick={() =>
                  onSelectRule({
                    page,
                    ruleId: String(rule.id),
                    ids: isCircleSlash
                      ? []
                      : [
                          String(rule.id),
                          ...((rule.groupby || []) as any[]).map(g =>
                            String(g.id)
                          ),
                        ],
                  })
                }
                className="w-full text-left text-[11px] px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono truncate">{rule.id}</span>
                  <span className="text-[10px] text-slate-400">
                    {isCircleSlash ? 'circleslash' : 'groupby'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
