// src/lib/constraints/constraintsLogic.ts
import type { ConstraintDoc } from '../../types/constraints';

// 개별 expression 평가
export function evaluateConstraintExpression(
  expression: string,
  value: any
): boolean {
  if (expression === 'default') return true;

  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function('value', `return (${expression});`);
    return fn(value);
  } catch (e) {
    console.error('[Constraint] expression 에러:', expression, e);
    return false;
  }
}

// constraints 배열에서 status 하나 결정
export function getStatusFromConstraints(
  constraints: any[] | undefined,
  value: any
): string {
  if (!Array.isArray(constraints) || constraints.length === 0) {
    return 'error';
  }
  for (const c of constraints) {
    if (evaluateConstraintExpression(c.expression, value)) {
      return c.status;
    }
  }
  return 'error';
}

// 특정 page/id 의 rule 찾기
export function findComponentRule(
  constraintDoc: ConstraintDoc | null | undefined,
  page: number,
  id: string
): any | null {
  if (!constraintDoc) return null;
  const pageRule = constraintDoc.pages?.find(p => p.page === page);
  if (!pageRule) return null;
  return (
    pageRule.components?.find(c => String((c as any).id) === String(id)) || null
  );
}

// status 에 따른 하이라이트
export function highlightOverlayStatus(id: string, status: string): void {
  const el = document.getElementById(`overlay-${id}`);
  if (!el) return;

  const color =
    {
      allow: 'transparent',
      warning: 'rgba(255, 215, 0, 0.45)',
      error: 'rgba(255, 0, 0, 0.45)',
    }[status] || 'transparent';

  el.style.backgroundColor = color;
}

// 체크박스가 어떤 그룹에 묶여있는지 찾기
export function getCheckboxGroupIds(
  constraintDoc: ConstraintDoc | null | undefined,
  page: number,
  baseId: string
): string[] {
  if (!constraintDoc?.pages) return [baseId];

  const pageRule = constraintDoc.pages.find(p => p.page === page);
  if (!pageRule?.components) return [baseId];

  const set = new Set<string>();
  set.add(String(baseId));

  for (const rule of pageRule.components) {
    const ids: string[] = [
      String((rule as any).id),
      ...(((rule as any).groupby || []) as { id: string }[]).map(g =>
        String(g.id)
      ),
    ];

    if (ids.includes(String(baseId))) {
      ids.forEach(id => set.add(String(id)));
    }
  }

  return Array.from(set);
}

// ============================================================================
// circleslash 그룹 "트리형 연쇄" N/A 전파
// - changedId가 속한 모든 circleslash rule을 seed로 잡는다 (union).
// - seed rule의 멤버들을 추가하고,
// - 멤버 중 "대표 id(rule.id)"로 존재하는 것이 있으면 그 rule도 계속 확장(BFS).
// ============================================================================
export function getCircleSlashGroupIds(
  constraintDoc: ConstraintDoc | null | undefined,
  changedId: string,
  newValue: string
): string[] {
  if (!constraintDoc?.pages) return [];
  if (newValue !== 'N/A') return [];

  const result = new Set<string>();

  const collect = (node: any) => {
    if (!node?.id) return;
    const id = String(node.id);
    if (result.has(id)) return;

    result.add(id);
    if (Array.isArray(node.children)) {
      node.children.forEach(collect);
    }
  };

  for (const page of constraintDoc.pages) {
    for (const rule of page.components || []) {
      if (rule.groupType !== 'circleslash') continue;

      // 1️⃣ rule 자체가 changedId인 경우
      if (String(rule.id) === String(changedId)) {
        result.add(String(rule.id));
        if (Array.isArray(rule.children)) {
          rule.children.forEach(collect);
        }
        return Array.from(result);
      }

      // 2️⃣ children 트리 안에서 changedId 찾기
      const stack = Array.isArray(rule.children) ? [...rule.children] : [];
      while (stack.length) {
        const cur = stack.pop();
        if (!cur) continue;

        if (String(cur.id) === String(changedId)) {
          collect(cur);
          return Array.from(result);
        }

        if (Array.isArray(cur.children)) {
          stack.push(...cur.children);
        }
      }
    }
  }

  // fallback: 자기 자신만
  return [String(changedId)];
}
