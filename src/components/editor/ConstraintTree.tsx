// src/components/editor/ConstraintTree.tsx
import React from 'react';

export type ConstraintTreeNode = {
  id: string;
  title?: string;
  children?: ConstraintTreeNode[];
};

interface ConstraintTreeProps {
  tree: ConstraintTreeNode;
  onSelect: (ids: string[]) => void;
  onAddChild?: (parentId: string) => void;
}

const collectIds = (node: ConstraintTreeNode, acc: Set<string>) => {
  acc.add(node.id);
  node.children?.forEach(c => collectIds(c, acc));
};

const TreeNodeView: React.FC<{
  node: ConstraintTreeNode;
  depth: number;
  onSelect: (ids: string[]) => void;
  onAddChild?: (parentId: string) => void;
}> = ({ node, depth, onSelect, onAddChild }) => {
  const ids = new Set<string>();
  collectIds(node, ids);

  return (
    <div style={{ marginLeft: depth * 12 }} className="space-y-1">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onSelect(Array.from(ids))}
          className="
            flex-1
            text-left
            text-[11px]
            px-2 py-1
            rounded
            bg-slate-800
            hover:bg-slate-700
            border border-slate-700/60
            font-mono
          "
        >
          {node.id}
        </button>

        {onAddChild && (
          <button
            type="button"
            onClick={() => onAddChild(node.id)}
            className="
              text-[10px]
              px-1.5 py-0.5
              rounded
              bg-slate-700
              hover:bg-slate-600
              text-slate-200
            "
            title="자식 추가"
          >
            +
          </button>
        )}
      </div>

      {node.children?.map(child => (
        <TreeNodeView
          key={child.id}
          node={child}
          depth={depth + 1}
          onSelect={onSelect}
          onAddChild={onAddChild}
        />
      ))}
    </div>
  );
};

export const ConstraintTree: React.FC<ConstraintTreeProps> = ({
  tree,
  onSelect,
  onAddChild,
}) => {
  return (
    <div className="space-y-1">
      <TreeNodeView
        node={tree}
        depth={0}
        onSelect={onSelect}
        onAddChild={onAddChild}
      />
    </div>
  );
};
