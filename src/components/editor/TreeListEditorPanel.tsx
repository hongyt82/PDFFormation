// src/components/editor/TreeListEditorPanel.tsx
import React, { useMemo, useState } from 'react';
import type { TreeListItem } from '../../types/constraints';

interface Props {
  circleSlashTitles: string[]; // circleslash id 목록
  initialTree?: TreeListItem[];
  onSave: (tree: TreeListItem[]) => void;
  onClose: () => void;
}

interface UiNode {
  id: string;
  title: string;
  children: UiNode[];
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export const TreeListEditorPanel: React.FC<Props> = ({
  circleSlashTitles,
  initialTree,
  onSave,
  onClose,
}) => {
  /**
   * ---------------------------------
   * 1. 초기 트리 구성
   * ---------------------------------
   */
  const initialUiTree: UiNode[] = useMemo(() => {
    const used = new Set<string>();

    const fromTree = (nodes: TreeListItem[] = []): UiNode[] =>
      nodes.map(n => {
        used.add(n.id);
        return {
          id: n.id,
          title: (n.title ?? n.id) as string,
          children: fromTree(n.children ?? []),
        };
      });

    const tree = initialTree ? fromTree(initialTree) : [];

    // 누락된 circleslash → root 자동 추가
    circleSlashTitles.forEach(id => {
      if (!used.has(id)) {
        tree.push({ id, title: id, children: [] });
      }
    });

    return tree;
  }, [circleSlashTitles, initialTree]);

  const isDescendant = (parent: UiNode, childId: string): boolean => {
    return parent.children.some(
      c => c.id === childId || isDescendant(c, childId)
    );
  };

  const [tree, setTree] = useState<UiNode[]>(initialUiTree);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);
  const [draggingIds, setDraggingIds] = useState<string[]>([]);

  /**
   * ---------------------------------
   * 2. 트리 유틸
   * ---------------------------------
   */
  const flatten = (nodes: UiNode[], out: UiNode[] = []): UiNode[] => {
    nodes.forEach(n => {
      out.push(n);
      flatten(n.children, out);
    });
    return out;
  };

  const getDepth = (nodes: UiNode[], id: string, depth = 1): number | null => {
    for (const n of nodes) {
      if (n.id === id) return depth;
      const d = getDepth(n.children, id, depth + 1);
      if (d) return d;
    }
    return null;
  };

  const findNode = (nodes: UiNode[], id: string): UiNode | null => {
    for (const n of nodes) {
      if (n.id === id) return n;
      const c = findNode(n.children, id);
      if (c) return c;
    }
    return null;
  };

  const filterTopLevelSelection = (nodes: UiNode[], selected: string[]) => {
    return selected.filter(id => {
      const node = findNode(nodes, id);
      if (!node) return false;

      return !selected.some(otherId => {
        if (otherId === id) return false;
        const other = findNode(nodes, otherId);
        return other ? isDescendant(other, id) : false;
      });
    });
  };

  // ✅ subtree 전체 제거(복사/잔상 버그 방지)
  const removeMany = (nodes: UiNode[], removeIds: Set<string>): UiNode[] => {
    const walk = (list: UiNode[]): UiNode[] => {
      const result: UiNode[] = [];

      for (const n of list) {
        if (removeIds.has(n.id)) continue;

        result.push({
          ...n,
          children: walk(n.children),
        });
      }

      return result;
    };

    return walk(nodes);
  };

  const insertAsChild = (
    nodes: UiNode[],
    parentId: string,
    childrenToInsert: UiNode[]
  ): UiNode[] =>
    nodes.map(n =>
      n.id === parentId
        ? { ...n, children: [...n.children, ...childrenToInsert] }
        : {
            ...n,
            children: insertAsChild(n.children, parentId, childrenToInsert),
          }
    );

  const wouldExceedDepth = (
    nodes: UiNode[],
    targetId: string,
    movingRoots: UiNode[]
  ): boolean => {
    const targetDepth = getDepth(nodes, targetId);
    if (!targetDepth) return true;

    const maxDepthOf = (n: UiNode): number => {
      if (!n.children.length) return 1;
      return 1 + Math.max(...n.children.map(maxDepthOf));
    };

    const movingMax = movingRoots.length
      ? Math.max(...movingRoots.map(maxDepthOf))
      : 1;

    // targetDepth(=부모 깊이) + movingMax(=서브트리 깊이) - 1 <= 3
    return targetDepth + movingMax > 3;
  };

  /**
   * ---------------------------------
   * 3. Drag & Drop (다중 선택)
   * ---------------------------------
   */
  const handleDrop = (targetId: string) => {
    if (draggingIds.length === 0) return;
    if (draggingIds.includes(targetId)) return;

    // 부모-자식 중복 선택 제거
    const topLevelIds = filterTopLevelSelection(tree, draggingIds);

    const movingNodes: UiNode[] = topLevelIds
      .map(id => findNode(tree, id))
      .filter(Boolean)
      .map(n => clone(n!));

    // ✅ depth 3 제한(이동 후 기준)
    if (wouldExceedDepth(tree, targetId, movingNodes)) {
      alert('최대 3단계까지만 허용됩니다.');
      return;
    }

    const removeSet = new Set(topLevelIds);

    let next = removeMany(tree, removeSet);
    next = insertAsChild(next, targetId, movingNodes);

    setTree(next);
    setDraggingIds([]);
    setSelectedIds([]);
  };

  /**
   * ---------------------------------
   * 4. 저장
   * ---------------------------------
   */
  const buildResult = (nodes: UiNode[]): TreeListItem[] =>
    nodes.map(n => ({
      id: n.id,
      title: n.title,
      children: buildResult(n.children),
    }));

  /**
   * ---------------------------------
   * 5. 렌더
   * ---------------------------------
   */
  const renderNode = (node: UiNode, depth = 0) => {
    const isSelected = selectedIds.includes(node.id);

    return (
      <div key={node.id}>
        <div
          draggable
          onDragStart={() =>
            setDraggingIds(isSelected ? selectedIds : [node.id])
          }
          onDragOver={e => e.preventDefault()}
          onDrop={() => handleDrop(node.id)}
          onClick={e => {
            if (e.shiftKey && lastSelectedId) {
              const flat = flatten(tree);
              const a = flat.findIndex(n => n.id === lastSelectedId);
              const b = flat.findIndex(n => n.id === node.id);
              if (a >= 0 && b >= 0) {
                const range = flat
                  .slice(Math.min(a, b), Math.max(a, b) + 1)
                  .map(n => n.id);
                setSelectedIds(range);
              }
            } else if (e.ctrlKey || e.metaKey) {
              setSelectedIds(prev =>
                prev.includes(node.id)
                  ? prev.filter(id => id !== node.id)
                  : [...prev, node.id]
              );
              setLastSelectedId(node.id);
            } else {
              setSelectedIds([node.id]);
              setLastSelectedId(node.id);
            }
          }}
          style={{
            marginLeft: depth * 20,
            padding: '6px 8px',
            borderRadius: 4,
            cursor: 'grab',
            background: isSelected ? '#e0e7ff' : 'transparent',
            userSelect: 'none',
          }}
        >
          <span style={{ fontWeight: 500 }}>{node.title}</span>
          <span style={{ marginLeft: 6, fontSize: 11, color: '#6b7280' }}>
            ({node.id})
          </span>
        </div>

        {node.children.map(c => renderNode(c, depth + 1))}
      </div>
    );
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.45)',
        zIndex: 1000,
      }}
    >
      <div
        style={{
          width: 520,
          height: '80vh',
          margin: '40px auto',
          background: '#fff',
          borderRadius: 8,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{ padding: 12, fontWeight: 600 }}>
          ⌀ CircleSlash Tree Editor
        </div>

        <div style={{ flex: 1, overflow: 'auto', padding: 12 }}>
          {tree.map(n => renderNode(n))}
        </div>

        <div
          style={{
            padding: 12,
            borderTop: '1px solid #e5e7eb',
            textAlign: 'right',
          }}
        >
          <button onClick={onClose}>취소</button>
          <button
            style={{ marginLeft: 8 }}
            onClick={() => {
              onSave(buildResult(tree));
              onClose();
            }}
          >
            저장
          </button>
        </div>
      </div>
    </div>
  );
};
