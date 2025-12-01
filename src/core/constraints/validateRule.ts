import type { ConstraintRule } from './types';

export function validateRule(rule: ConstraintRule): string[] {
  const errors: string[] = [];

  if (!rule.id) errors.push('id 누락됨');

  if (rule.groupby && !Array.isArray(rule.groupby)) {
    errors.push('groupby 형식 오류');
  }

  return errors;
}
