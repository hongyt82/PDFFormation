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
      ...(((rule as any).groupby || []) as { id: string }[]).map(
        (g: { id: string }) => String(g.id)
      ),
    ];

    if (ids.includes(baseId)) {
      ids.forEach(id => set.add(id));
    }
  }

  return Array.from(set);
}

// ============================================================================
// ★ 신규 추가: circleslash 그룹 전체에 N/A 전파하는 함수
// ============================================================================

/**
 * circleslash 전용 그룹 처리:
 * - 대표 ID가 N/A일 경우, 동일 groupType 그룹 전체를 N/A로 맞춘다.
 * - checkbox 그룹과는 분리해서 동작해야 한다.
 */
export function getCircleSlashGroupIds(
  constraintDoc: ConstraintDoc | null | undefined,
  changedId: string,
  newValue: string
): string[] {
  if (!constraintDoc?.pages) return [];

  // 대표값이 N/A가 아닐 때는 동작 안 함 (A안 규칙)
  if (newValue !== 'N/A') return [];

  // 변경된 id를 포함하는 rule 찾기
  let foundRule: any = null;

  for (const pageRule of constraintDoc.pages) {
    for (const cmpRule of pageRule.components) {
      if (String(cmpRule.id) === String(changedId)) {
        foundRule = cmpRule;
        break;
      }
      if (cmpRule.groupby) {
        const match = (cmpRule.groupby as { id: string }[]).find(
          g => String(g.id) === String(changedId)
        );
        if (match) {
          foundRule = cmpRule;
          break;
        }
      }
    }
    if (foundRule) break;
  }

  if (!foundRule) return [];
  if (foundRule.groupType !== 'circleslash') return [];

  // 그룹 구성원 ID 추출
  const groupIds = [
    String(foundRule.id),
    ...(foundRule.groupby
      ? (foundRule.groupby as { id: string }[]).map(g => String(g.id))
      : []),
  ];

  return Array.from(new Set(groupIds));
}
