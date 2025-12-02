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
  return pageRule.components?.find(c => String(c.id) === String(id)) || null;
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
  set.add(baseId);

  for (const rule of pageRule.components) {
    const ids: string[] = [
      String((rule as any).id),
      ...(((rule as any).groupby || []) as any[]).map(g => String(g.id)),
    ];

    if (ids.includes(baseId)) {
      ids.forEach(id => set.add(id));
    }
  }

  return Array.from(set);
}
