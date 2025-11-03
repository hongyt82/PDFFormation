import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PDFWorkspace } from '../components/editor/PDFWorkspace';
import { EditorHeader } from '../components/editor/EditorHeader';

// V1식: 간단 상태만 로컬로 보유 (zustand 등 불필요)
export type ToolCategory =
  | 'ban'
  | 'textbox'
  | 'checkbox'
  | 'calendar'
  | 'signature'
  | 'circle'
  | null;

export default function EditorPage() {
  const [selectedCategory, setSelectedCategory] = useState<ToolCategory>(null);
  const [selectedTool, setSelectedTool] = useState<string | null>(null);
  const [isOverlayVisible, setIsOverlayVisible] = useState<boolean>(true);

  // 간단하게: PDF 로드 여부 표시만 (V1 느낌)
  const [isPdfLoaded] = useState<boolean>(true);

  // PDFWorkspace 브리지 (window.pdfWorkspaceAPI) 접근 헬퍼
  const api = useMemo(() => (window as any).pdfWorkspaceAPI ?? {}, []);

  // Header 핸들러들
  const handleCategorySelect = useCallback((cat: ToolCategory) => {
    setSelectedCategory(prev => (prev === cat ? null : cat));
    // 도구는 팔레트에서 따로 선택되므로 여기선 변경 없음
  }, []);

  const handleToggleOverlay = useCallback(() => {
    setIsOverlayVisible(v => !v);
  }, []);

  const handleImportPDF = useCallback(() => {
    // 에디터에선 배경 고정 — 브리지 메소드만 호출 로그
    api.openPdf?.();
  }, [api]);

  const handleFormatPDF = useCallback(() => {
    // 단순 브리지: 현재 상태 JSON 저장 (V1 유사)
    api.saveAsJSON?.();
  }, [api]);

  const handleSaveAllPagesJSON = useCallback(() => {
    api.saveAllPagesJSON?.();
  }, [api]);

  const handleSaveCurrentPageJSON = useCallback(() => {
    api.saveCurrentPageJSON?.();
  }, [api]);

  const handleResetAllPages = useCallback(() => {
    // 전체 초기화: 현재 페이지만 지우는 API만 있으므로 간단 안내
    alert('전체 초기화는 추후 확장. 현재는 개별 페이지 초기화만 지원합니다.');
  }, []);

  const handleResetCurrentPage = useCallback(() => {
    api.clearCurrentPage?.();
  }, [api]);

  // V1 브리지 버튼
  const handleSetDocumentKey = useCallback(() => {
    api.setDocumentKey?.();
  }, [api]);

  const handleRestoreJSON = useCallback(() => {
    api.restoreJSON?.();
  }, [api]);

  const handleSaveAsJSON = useCallback(() => {
    api.saveAsJSON?.();
  }, [api]);

  const handleSaveAsJSONAs = useCallback(() => {
    // 별칭 저장은 그냥 saveAsJSON 동일 처리(간소화)
    api.saveAsJSON?.();
  }, [api]);

  // 툴 선택 (간단 팔레트 없이도 헤더 카테고리만으로 생성 트리거 가능)
  useEffect(() => {
    // 선택된 카테고리가 바뀌면 기존 선택 도구는 유지
  }, [selectedCategory]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-900">
      {/* 상단 헤더: 기존 V2 헤더 컴포넌트를 최소 연결 */}
      <EditorHeader
        onImportPDF={handleImportPDF}
        onFormatPDF={handleFormatPDF}
        selectedCategory={selectedCategory}
        onCategorySelect={handleCategorySelect}
        isOverlayVisible={isOverlayVisible}
        onToggleOverlay={handleToggleOverlay}
        totalPages={37}
        onTogglePageMode={() => {}}
        onResetAllPages={handleResetAllPages}
        onResetCurrentPage={handleResetCurrentPage}
        onSaveAllPagesJSON={handleSaveAllPagesJSON}
        onSaveCurrentPageJSON={handleSaveCurrentPageJSON}
        isPersistEnabled={false}
        onTogglePersist={() => {}}
        isPdfLoaded={isPdfLoaded}
        onSetDocumentKey={handleSetDocumentKey}
        onRestoreJSON={handleRestoreJSON}
        onSaveAsJSON={handleSaveAsJSON}
        onSaveAsJSONAs={handleSaveAsJSONAs}
      />

      {/* 본문: PDF 작업 영역 */}
      <div className="flex-1 w-full grid place-items-center p-4">
        <PDFWorkspace
          isOverlayVisible={isOverlayVisible}
          selectedCategory={selectedCategory}
          selectedTool={selectedTool}
        />
      </div>
    </div>
  );
}
