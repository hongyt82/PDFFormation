// src/components/editor/ConstraintRuleListPanel.tsx
import React, { useState } from 'react';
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
  const [filterMode, setFilterMode] = useState<'current' | 'all'>('current');

  if (!constraintDoc) return null;

  const isAll = filterMode === 'all';

  // 🔹 보여줄 페이지들 결정 (현재 페이지 or 전체)
  const targetPages = isAll
    ? constraintDoc.pages || []
    : (constraintDoc.pages || []).filter(p => p.page === page);

  // 🔹 플랫한 rule 리스트로 변환
  const flatRules: {
    page: number;
    id: string;
    groupIds: string[];
    constraintsCount: number;
    eventsCount: number;
  }[] = [];

  targetPages.forEach(p => {
    (p.components || []).forEach((rule: any) => {
      const id = String(rule.id);
      const groupIds: string[] = [
        id,
        ...((rule.groupby || []) as any[]).map(g => String(g.id)),
      ];
      flatRules.push({
        page: p.page,
        id,
        groupIds: Array.from(new Set(groupIds)),
        constraintsCount: (rule.constraints || []).length,
        eventsCount: (rule.events || []).length,
      });
    });
  });

  return (
    <div
      className="
        fixed
        right-4
        top-24
        w-[280px]
        max-h-[60vh]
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
      {/* 헤더 + 필터 토글 */}
      <div className="flex items-center justify-between mb-1">
        <div className="flex flex-col">
          <span className="text-xs font-semibold">Rule 목록</span>
          <span className="text-[10px] text-slate-400">
            {isAll ? '전체 페이지' : `현재 페이지: ${page}`}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={`text-[10px] px-2 py-0.5 rounded-l ${
              !isAll
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-700 text-slate-200'
            }`}
            onClick={() => setFilterMode('current')}
          >
            현재
          </button>
          <button
            type="button"
            className={`text-[10px] px-2 py-0.5 rounded-r ${
              isAll
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-700 text-slate-200'
            }`}
            onClick={() => setFilterMode('all')}
          >
            전체
          </button>
          <button
            type="button"
            className="text-[10px] px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 ml-1"
            onClick={onClose}
          >
            닫기
          </button>
        </div>
      </div>

      {flatRules.length === 0 ? (
        <div className="text-[11px] text-slate-400">
          {isAll
            ? '등록된 rule 이 없습니다.'
            : '이 페이지에는 rule 이 없습니다.'}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto mt-1 space-y-1">
          {flatRules.map((r, idx) => (
            <button
              key={`${r.page}-${r.id}-${idx}`}
              type="button"
              onClick={() =>
                onSelectRule({
                  page: r.page,
                  ruleId: r.id,
                  ids: r.groupIds,
                })
              }
              className="
                w-full
                text-left
                text-[11px]
                px-2 py-1.5
                rounded
                bg-slate-800
                hover:bg-slate-700
                border border-slate-700/60
                flex flex-col
                gap-0.5
              "
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] truncate max-w-[140px]">
                  {r.id}
                </span>
                <span className="text-[10px] text-slate-300">
                  p.{r.page} · grp {r.groupIds.length}
                </span>
              </div>
              <div className="text-[10px] text-slate-400">
                constraints: {r.constraintsCount}, events: {r.eventsCount}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
