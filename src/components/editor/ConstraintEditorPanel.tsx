import React, { useEffect, useState } from 'react';
import { Rnd } from 'react-rnd';

interface ConstraintSelection {
  page: number;
  primaryId: string;
  ids: string[];
  mode?: 'rule' | 'page';
}

interface ConstraintEditorPanelProps {
  selection: ConstraintSelection;
  text: string;
  onChangeText: (value: string) => void;
  onClose: () => void;
  onRevert: () => void;
  onSave: () => void;
  onAppendSelectedIds: () => void;
  onDelete?: () => void;
}

export const ConstraintEditorPanel: React.FC<ConstraintEditorPanelProps> = ({
  selection,
  text,
  onChangeText,
  onClose,
  onRevert,
  onSave,
  onAppendSelectedIds,
  onDelete,
}) => {
  const { page, primaryId, ids, mode = 'rule' } = selection;

  const [size, setSize] = useState({ width: 460, height: 480 });
  const [position, setPosition] = useState({ x: 0, y: 0 });

  // circleslash 전용 editor buffer (viewer / groupby 와 완전 분리)
  const [circleSlashBuffer, setCircleSlashBuffer] = useState<string[]>([]);

  useEffect(() => {
    const margin = 24;
    setPosition({
      x: Math.max(margin, window.innerWidth - size.width - margin),
      y: Math.max(80, window.innerHeight - size.height - 140),
    });
  }, []);

  const parseRule = (): any | null => {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  };

  const ruleObj = parseRule();
  const isCircleSlash = ruleObj?.groupType === 'circleslash';

  const childrenIds: string[] = Array.isArray(ruleObj?.children)
    ? ruleObj.children.map((c: any) => String(c.id))
    : [];

  const applyChildren = (next: string[]) => {
    if (!ruleObj || ruleObj.groupType !== 'circleslash') return;
    ruleObj.children = next.map(id => ({ id }));
    onChangeText(JSON.stringify(ruleObj, null, 2));
  };

  const addChildren = () => {
    if (!ruleObj || ruleObj.groupType !== 'circleslash') return;

    const merged = new Set<string>([
      ...childrenIds,
      ...circleSlashBuffer.filter(id => id !== ruleObj.id),
    ]);

    applyChildren(Array.from(merged));
    setCircleSlashBuffer([]);
  };

  const removeChild = (id: string) => {
    applyChildren(childrenIds.filter(x => x !== id));
  };

  const title =
    mode === 'page'
      ? `페이지 전체 Rule 편집 (page ${page})`
      : `Rule 편집 (page ${page}, id: ${primaryId})`;

  return (
    <Rnd
      size={size}
      position={position}
      onDragStop={(_, d) => setPosition({ x: d.x, y: d.y })}
      onResizeStop={(_, __, ref, ___, pos) => {
        setSize({ width: ref.offsetWidth, height: ref.offsetHeight });
        setPosition({ x: pos.x, y: pos.y });
      }}
      minWidth={380}
      minHeight={300}
      bounds="window"
      dragHandleClassName="cep-drag-handle"
      style={{ position: 'fixed', zIndex: 50 }}
    >
      <div className="w-full h-full bg-slate-900 text-slate-50 border border-slate-700 rounded-xl shadow-2xl flex flex-col">
        {/* Header */}
        <div className="cep-drag-handle px-3 py-2 flex justify-between border-b border-slate-700">
          <div>
            <div className="text-xs font-semibold">{title}</div>
            <div className="text-[10px] text-slate-400">
              선택된 컴포넌트: {ids.length}개
            </div>
          </div>
          <div className="flex gap-1">
            {mode === 'rule' && onDelete && (
              <button
                className="text-[10px] px-2 py-0.5 rounded bg-rose-700"
                onClick={onDelete}
              >
                삭제
              </button>
            )}
            <button
              className="text-[10px] px-2 py-0.5 rounded bg-slate-700"
              onClick={onRevert}
            >
              되돌리기
            </button>
            <button
              className="text-[10px] px-2 py-0.5 rounded bg-emerald-600"
              onClick={onSave}
            >
              저장
            </button>
            <button
              className="text-[11px] px-2 py-0.5 rounded bg-slate-800"
              onClick={onClose}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 p-2 flex flex-col gap-2 overflow-hidden">
          {/* groupby 유지 */}
          <div className="text-[11px]">
            <div>
              대표 ID: <b>{primaryId}</b>
            </div>
            <div className="flex gap-2 mt-2">
              <button
                className="px-2 py-0.5 bg-slate-800 rounded text-[11px]"
                onClick={onAppendSelectedIds}
              >
                선택 추가(groupby)
              </button>
            </div>
          </div>

          {/* circleslash children editor */}
          {isCircleSlash && (
            <div className="border border-slate-700 rounded p-2 text-[11px] space-y-2">
              <div className="font-semibold text-indigo-300">
                circleslash children
              </div>

              {/* existing children */}
              <div className="flex flex-wrap gap-1">
                {childrenIds.length > 0 ? (
                  childrenIds.map(id => (
                    <span
                      key={id}
                      className="flex items-center gap-1 px-2 py-[2px] bg-slate-800 rounded-full font-mono"
                    >
                      {id}
                      <button
                        className="text-rose-400"
                        onClick={() => removeChild(id)}
                      >
                        −
                      </button>
                    </span>
                  ))
                ) : (
                  <span className="text-slate-500">children 없음</span>
                )}
              </div>

              {/* editor buffer */}
              <div className="flex gap-1">
                <input
                  className="flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-0.5 font-mono text-[11px]"
                  placeholder="ID 입력 후 Enter"
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      const v = e.currentTarget.value.trim();
                      if (v && !circleSlashBuffer.includes(v)) {
                        setCircleSlashBuffer(b => [...b, v]);
                      }
                      e.currentTarget.value = '';
                    }
                  }}
                />
                <button
                  className="px-2 py-0.5 rounded bg-indigo-700 text-[11px]"
                  onClick={addChildren}
                  disabled={circleSlashBuffer.length === 0}
                >
                  ➕ 추가
                </button>
              </div>

              <div className="flex flex-wrap gap-1">
                {circleSlashBuffer.map(id => (
                  <span
                    key={id}
                    className="px-2 py-[2px] bg-indigo-900/40 rounded-full font-mono"
                  >
                    {id}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* JSON */}
          <textarea
            className="flex-1 bg-slate-950 text-xs font-mono border border-slate-700 rounded p-2"
            value={text}
            onChange={e => onChangeText(e.target.value)}
            onKeyDown={e => e.stopPropagation()}
          />
        </div>
      </div>
    </Rnd>
  );
};
