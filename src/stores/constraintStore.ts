// src/stores/constraintStore.ts
import { useState } from 'react';
import type {
  ConstraintDoc,
  ConstraintPageRule,
  ConstraintComponentRule,
} from '../types/constraints';

// constraint.json 을 에디터에서 편집하기 위한 기본 상태/함수 모음
export function useConstraintStore() {
  const [constraintDoc, setConstraintDoc] = useState<ConstraintDoc>({
    docId: 'W2345A', // 임시 기본값, 나중에 실제 문서 ID 로 맞추면 됨
    pages: [],
  });

  // 특정 페이지 규칙을 가져오되 없으면 새로 만든다
  const ensurePageRule = (page: number): ConstraintPageRule => {
    const existing = constraintDoc.pages.find(p => p.page === page);
    if (existing) return existing;

    const newPage: ConstraintPageRule = { page, components: [] };
    const next: ConstraintDoc = {
      ...constraintDoc,
      pages: [...constraintDoc.pages, newPage],
    };
    setConstraintDoc(next);
    return newPage;
  };

  // 특정 컴포넌트 규칙을 가져오되 없으면 새로 만든다
  const ensureComponentRule = (
    page: number,
    id: string
  ): ConstraintComponentRule => {
    const pageRule = ensurePageRule(page);
    const existing = pageRule.components.find(c => c.id === id);
    if (existing) return existing;

    const newComp: ConstraintComponentRule = { id };
    const updatedPage: ConstraintPageRule = {
      ...pageRule,
      components: [...pageRule.components, newComp],
    };

    const nextPages = constraintDoc.pages.map(p =>
      p.page === page ? updatedPage : p
    );
    const nextDoc: ConstraintDoc = { ...constraintDoc, pages: nextPages };
    setConstraintDoc(nextDoc);
    return newComp;
  };

  // 체크박스 여러 개를 라디오 그룹처럼 묶는 예시
  const setRadioGroup = (page: number, groupIds: string[]) => {
    if (groupIds.length === 0) return;

    // 첫 번째를 대표 아이디로 보고 groupby 에 나머지를 넣는다
    const [representative, ...rest] = groupIds;

    const pageRule = ensurePageRule(page);
    const others = pageRule.components.filter(c => c.id !== representative);
    const repRule: ConstraintComponentRule = {
      ...ensureComponentRule(page, representative),
      groupby: rest,
      behavior: 'radio',
    };

    const updatedPage: ConstraintPageRule = {
      ...pageRule,
      components: [...others, repRule],
    };

    const nextDoc: ConstraintDoc = {
      ...constraintDoc,
      pages: constraintDoc.pages.map(p => (p.page === page ? updatedPage : p)),
    };
    setConstraintDoc(nextDoc);
  };

  return {
    constraintDoc,
    setConstraintDoc,
    ensurePageRule,
    ensureComponentRule,
    setRadioGroup,
  };
}
