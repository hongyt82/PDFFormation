import type { ConstraintDoc, ConstraintRule } from './types';

export class RuleManager {
  constructor(private doc: ConstraintDoc) {}

  getPage(page: number) {
    return this.doc.pages.find(p => p.page === page);
  }

  getRule(page: number, id: string): ConstraintRule | null {
    const pageRule = this.getPage(page);
    if (!pageRule) return null;
    return pageRule.components.find(c => String(c.id) === String(id)) || null;
  }

  ensureRule(page: number, id: string): ConstraintRule {
    let pageRule = this.getPage(page);
    if (!pageRule) {
      pageRule = { page, components: [] };
      this.doc.pages.push(pageRule);
    }
    let rule = pageRule.components.find(c => c.id === id);
    if (!rule) {
      rule = { id, groupby: [] };
      pageRule.components.push(rule);
    }
    return rule;
  }

  updateRule(page: number, rule: ConstraintRule) {
    const pageRule = this.getPage(page);
    if (!pageRule) return;
    const idx = pageRule.components.findIndex(c => c.id === rule.id);
    if (idx !== -1) {
      pageRule.components[idx] = rule;
    }
  }
}
