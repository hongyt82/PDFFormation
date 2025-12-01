import type { ConstraintDoc } from './types';

export function getGroupIds(
  doc: ConstraintDoc,
  page: number,
  id: string
): string[] {
  const pageRule = doc.pages.find(p => p.page === page);
  if (!pageRule) return [];

  for (const rule of pageRule.components) {
    const ids = [
      String(rule.id),
      ...(rule.groupby || []).map(g => String(g.id)),
    ];
    if (ids.includes(id)) return Array.from(new Set(ids));
  }
  return [];
}
