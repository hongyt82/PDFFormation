import { useCallback, useEffect } from 'react';
import { BaseLayout } from '../components/layout/BaseLayout';
import { EditorHeader } from '../components/editor/EditorHeader';
import type { ToolCategory } from '../components/editor/EditorHeader';
import { EditorFooter } from '../components/editor/EditorFooter';
import { ToolPalette } from '../components/editor/ToolPalette';
import { PDFWorkspace } from '../components/editor/PDFWorkspace';
import { LOG_MESSAGES } from '../constants/dialogMessages';
import { useEditorStore } from '../stores/editorStore';
import '../styles/editor.css';

export function EditorPage() {
  const {
    selectedCategory,
    selectedTool,
    isOverlayVisible,
    currentPage,
    totalPages,
    currentFile,
    isModified,
    wordCount,
    pageCount,
    isPersistEnabled,
    setSelectedCategory,
    setSelectedTool,
    setIsOverlayVisible,
    setCurrentPage,
    setTotalPages,
    resetAllState,
    togglePersist,
  } = useEditorStore();

  useEffect(() => {
    console.log('🚀 [EditorPage] 컴포넌트 마운트:', {
      상태저장활성화: isPersistEnabled,
      현재페이지: currentPage,
      총페이지: totalPages,
      선택된카테고리: selectedCategory,
      오버레이표시: isOverlayVisible,
      시간: new Date().toLocaleTimeString(),
    });
  }, []);

  const getAPI = () => (window as any).pdfWorkspaceAPI || {};

  const handleImportPDF = useCallback(() => getAPI().openPdf?.(), []);
  const handleFormatPDF = useCallback(() => getAPI().saveAsJSON?.(), []);

  const handleSaveAllPagesJSON = useCallback(() => {
    const storeState = useEditorStore.getState();
    const exportData = {
      타입: 'PDF 전체 컴포넌트 페이지 정보',
      설정정보: {
        선택된카테고리: selectedCategory,
        선택된도구: selectedTool,
        현재페이지: currentPage,
        총페이지: totalPages,
        오버레이표시: isOverlayVisible,
        현재파일: currentFile,
        수정여부: isModified,
        단어수: wordCount,
        페이지수: pageCount,
        상태저장활성화: isPersistEnabled,
      },
      전체페이지데이터: {
        설명: '전체 37페이지의 컴포넌트 정보',
        페이지범위: `1-${totalPages}`,
        페이지목록: storeState.pages,
      },
      메타데이터: {
        생성일시: new Date().toISOString(),
        버전: '1.0.0',
        앱: 'PDF Formatter',
        storeMetadata: storeState.metadata,
      },
    };

    console.log('💾 [EditorPage]', LOG_MESSAGES.SAVE_JSON.allPages, {
      데이터: exportData,
      파일크기: JSON.stringify(exportData).length + ' bytes',
      실행시간: new Date().toLocaleTimeString(),
    });

    const api = getAPI();
    if (api.saveAllPagesJSON) {
      api.saveAllPagesJSON();
      console.log('✅ [EditorPage]', LOG_MESSAGES.SAVE_JSON.allPagesComplete);
      return;
    }

    const dataStr = JSON.stringify(exportData, null, 2);
    const url = URL.createObjectURL(
      new Blob([dataStr], { type: 'application/json' })
    );
    const link = Object.assign(document.createElement('a'), {
      href: url,
      download: `pdf-all-pages-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`,
    });
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [
    selectedCategory,
    selectedTool,
    currentPage,
    totalPages,
    isOverlayVisible,
    currentFile,
    isModified,
    wordCount,
    pageCount,
    isPersistEnabled,
  ]);

  const handleSaveCurrentPageJSON = useCallback(() => {
    const exportData = {
      타입: 'PDF 현재 컴포넌트 페이지 정보',
      현재페이지정보: {
        페이지번호: currentPage,
        총페이지: totalPages,
        선택된카테고리: selectedCategory,
        선택된도구: selectedTool,
        오버레이표시: isOverlayVisible,
      },
      페이지컴포넌트: {
        설명: `${currentPage}페이지의 컴포넌트 정보`,
        데이터: '현재 페이지의 컴포넌트 데이터가 여기에 포함됩니다',
      },
      메타데이터: {
        생성일시: new Date().toISOString(),
        버전: '1.0.0',
        앱: 'PDF Formatter',
      },
    };

    console.log('💾 [EditorPage]', LOG_MESSAGES.SAVE_JSON.currentPage, {
      데이터: exportData,
      파일크기: JSON.stringify(exportData).length + ' bytes',
      실행시간: new Date().toLocaleTimeString(),
    });

    const api = getAPI();
    if (api.saveCurrentPageJSON) {
      api.saveCurrentPageJSON();
      console.log(
        '✅ [EditorPage]',
        LOG_MESSAGES.SAVE_JSON.currentPageComplete
      );
      return;
    }

    const dataStr = JSON.stringify(exportData, null, 2);
    const url = URL.createObjectURL(
      new Blob([dataStr], { type: 'application/json' })
    );
    const link = Object.assign(document.createElement('a'), {
      href: url,
      download: `pdf-page-${currentPage}-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`,
    });
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [
    selectedCategory,
    selectedTool,
    currentPage,
    totalPages,
    isOverlayVisible,
  ]);

  // Header 상호작용
  const handleCategorySelect = useCallback(
    (category: ToolCategory) => {
      const disabled = totalPages === 0;
      if (disabled) {
        console.log('🚫 [EditorPage] Category 선택 차단 (비활성화 상태):', {
          시도한카테고리: category,
          차단사유: '총페이지가 0이므로 카테고리 선택 불가',
          현재상태: {
            선택된카테고리: selectedCategory,
            현재페이지: currentPage,
            전체페이지: totalPages,
          },
          시간: new Date().toLocaleTimeString(),
        });
        return;
      }
      if (category && !isOverlayVisible) {
        console.log('🔄 [EditorPage] 오버레이 자동 활성화 (카테고리 선택):', {
          선택한카테고리: category,
          이전오버레이상태: isOverlayVisible,
          자동활성화: true,
          시간: new Date().toLocaleTimeString(),
        });
        setIsOverlayVisible(true);
      }
      console.log('📝 [EditorPage] Category 선택 상태 변경:', {
        이전카테고리: selectedCategory,
        새로운카테고리: category,
        오버레이상태: isOverlayVisible,
        변경시간: new Date().toLocaleTimeString(),
        현재페이지: currentPage,
        전체페이지: totalPages,
        활성화상태: !disabled,
      });
      setSelectedCategory(category);
    },
    [
      selectedCategory,
      currentPage,
      totalPages,
      isOverlayVisible,
      setSelectedCategory,
      setIsOverlayVisible,
    ]
  );

  const handleToolSelect = useCallback(
    (tool: string) => {
      console.log('🔧 [EditorPage] 도구 선택:', tool);
      setSelectedTool(tool);
    },
    [setSelectedTool]
  );

  const handleToggleOverlay = useCallback(
    () => setIsOverlayVisible(!isOverlayVisible),
    [isOverlayVisible, setIsOverlayVisible]
  );

  const handlePrevPage = useCallback(
    () => setCurrentPage(Math.max(1, currentPage - 1)),
    [currentPage, setCurrentPage]
  );
  const handleNextPage = useCallback(
    () => setCurrentPage(Math.min(totalPages, currentPage + 1)),
    [currentPage, totalPages, setCurrentPage]
  );
  const handlePageChange = useCallback(
    (page: number) => setCurrentPage(page),
    [setCurrentPage]
  );

  const handleTogglePageMode = useCallback(() => {
    const newTotal = totalPages === 0 ? 37 : 0;
    const newCurrent = totalPages === 0 ? 1 : 0;
    if (newTotal === 0 && selectedCategory) setSelectedCategory(null);
    setTotalPages(newTotal);
    setCurrentPage(newCurrent);
  }, [
    totalPages,
    selectedCategory,
    setTotalPages,
    setCurrentPage,
    setSelectedCategory,
  ]);

  const handleResetAllPages = useCallback(() => {
    resetAllState();
    console.log('✅ [EditorPage]', LOG_MESSAGES.RESET_SETTINGS.complete);
  }, [resetAllState]);

  const handleResetCurrentPage = useCallback(() => {
    const storeState = useEditorStore.getState();
    const updated = { ...storeState.pages };
    const pageNo = storeState.currentPage;
    if (updated[pageNo]) {
      updated[pageNo] = {
        pageNumber: pageNo,
        components: [],
        metadata: { lastModified: new Date().toISOString(), componentCount: 0 },
      } as any;
      useEditorStore.setState({ pages: updated as any });
      console.log('✅ [EditorPage] 현재 페이지 초기화 완료:', {
        페이지번호: pageNo,
        컴포넌트수: 0,
      });
    }
  }, []);

  const handleTogglePersist = useCallback(() => {
    console.log('🔀 [EditorPage] 상태 저장 토글:', {
      이전값: isPersistEnabled,
      새로운값: !isPersistEnabled,
      시간: new Date().toLocaleTimeString(),
    });
    togglePersist();
  }, [isPersistEnabled, togglePersist]);

  // (옵션) V1 정렬/분배/리사이즈 API – EditorHeader가 콜백을 요청할 때만 사용
  const api = getAPI();
  const handleAlignLeft = useCallback(() => api.alignLeft?.(), [api]);
  const handleAlignCenterH = useCallback(() => api.alignCenterH?.(), [api]);
  const handleAlignRight = useCallback(() => api.alignRight?.(), [api]);
  const handleAlignTop = useCallback(() => api.alignTop?.(), [api]);
  const handleAlignCenterV = useCallback(() => api.alignMiddleV?.(), [api]); // 이름만 맞춤
  const handleAlignBottom = useCallback(() => api.alignBottom?.(), [api]);
  const handleDistributeH = useCallback(() => api.distributeH?.(), [api]);
  const handleDistributeV = useCallback(() => api.distributeV?.(), [api]);
  const handleResizeSelected = useCallback(
    (factor: number) => api.resizeBy?.(factor),
    [api]
  ); // 통합

  return (
    <BaseLayout>
      <EditorHeader
        onImportPDF={handleImportPDF}
        onFormatPDF={handleFormatPDF}
        selectedCategory={selectedCategory}
        onCategorySelect={handleCategorySelect}
        isOverlayVisible={isOverlayVisible}
        onToggleOverlay={handleToggleOverlay}
        totalPages={totalPages}
        onTogglePageMode={handleTogglePageMode}
        onResetAllPages={handleResetAllPages}
        onResetCurrentPage={handleResetCurrentPage}
        onSaveAllPagesJSON={handleSaveAllPagesJSON}
        onSaveCurrentPageJSON={handleSaveCurrentPageJSON}
        isPersistEnabled={isPersistEnabled}
        onTogglePersist={handleTogglePersist}
        // V1 액션(필요 시만 동작)
        onAlignLeft={handleAlignLeft}
        onAlignCenterH={handleAlignCenterH}
        onAlignRight={handleAlignRight}
        onAlignTop={handleAlignTop}
        onAlignCenterV={handleAlignCenterV}
        onAlignBottom={handleAlignBottom}
        onDistributeH={handleDistributeH}
        onDistributeV={handleDistributeV}
        onResizeSelected={handleResizeSelected}
      />

      <div
        className="flex overflow-hidden"
        style={{ height: 'calc(100vh - 120px)' }}
      >
        <ToolPalette
          selectedCategory={selectedCategory}
          onToolSelect={handleToolSelect}
          isOverlayVisible={isOverlayVisible}
        />
        <PDFWorkspace
          isOverlayVisible={isOverlayVisible}
          selectedCategory={selectedCategory}
          selectedTool={selectedTool ?? undefined}
        />
      </div>

      <EditorFooter
        currentFile={currentFile}
        wordCount={wordCount}
        pageCount={pageCount}
        isModified={isModified}
        currentPage={currentPage}
        totalPages={totalPages}
        onPrevPage={handlePrevPage}
        onNextPage={handleNextPage}
        onPageChange={handlePageChange}
      />
    </BaseLayout>
  );
}
