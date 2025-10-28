import { useCallback, useEffect, useRef } from 'react';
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
  // Zustand Store에서 상태 가져오기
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

  // === PDFWorkspace handle 타입 + ref ===
  type PDFWorkspaceHandle = {
    saveTemplateToFile: () => void;
    loadTemplateFromFile: (file: File) => void;
    importPdfFile: (file: File) => void;
  };
  const wsRef = useRef<PDFWorkspaceHandle | null>(null);

  // 컴포넌트 마운트 시 로그
  useEffect(() => {
    console.log('� [EditorPage] 컴포넌트 마운트:', {
      상태저장활성화: isPersistEnabled,
      현재페이지: currentPage,
      총페이지: totalPages,
      선택된카테고리: selectedCategory,
      오버레이표시: isOverlayVisible,
      시간: new Date().toLocaleTimeString(),
    });
  }, []);

  // 편집기 이벤트 핸들러들 (useCallback으로 메모이제이션)
  const handleImportPDF = useCallback(() => {
    console.log('PDF 가져오기');
    // TODO: PDF 파일 가져오기 로직 (현재는 헤더의 파일 선택 버튼이 wsRef.importPdfFile을 호출)
  }, []);

  const handleFormatPDF = useCallback(() => {
    console.log('PDF 서식화');
    // TODO: PDF 서식화 로직
  }, []);

  const handleCategorySelect = useCallback(
    (category: ToolCategory) => {
      const isDisabled = totalPages === 0;

      if (isDisabled) {
        console.log('� [EditorPage] Category 선택 차단 (비활성화 상태):', {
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

      // 오버레이가 비활성화된 상태에서 카테고리 선택시 오버레이 자동 활성화
      if (category && !isOverlayVisible) {
        console.log('� [EditorPage] 오버레이 자동 활성화 (카테고리 선택):', {
          선택한카테고리: category,
          이전오버레이상태: isOverlayVisible,
          자동활성화: true,
          시간: new Date().toLocaleTimeString(),
        });
        setIsOverlayVisible(true);
      }

      console.log('� [EditorPage] Category 선택 상태 변경:', {
        이전카테고리: selectedCategory,
        새로운카테고리: category,
        오버레이상태: isOverlayVisible,
        변경시간: new Date().toLocaleTimeString(),
        현재페이지: currentPage,
        전체페이지: totalPages,
        활성화상태: !isDisabled,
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
      console.log('� [EditorPage] 도구 선택:', tool);
      setSelectedTool(tool);
      // TODO: 선택된 도구로 작업 시작
    },
    [setSelectedTool]
  );

  const handleToggleOverlay = useCallback(() => {
    setIsOverlayVisible(!isOverlayVisible);
  }, [isOverlayVisible, setIsOverlayVisible]);

  const handlePrevPage = useCallback(() => {
    setCurrentPage(Math.max(1, currentPage - 1));
  }, [currentPage, setCurrentPage]);

  const handleNextPage = useCallback(() => {
    setCurrentPage(Math.min(totalPages, currentPage + 1));
  }, [currentPage, totalPages, setCurrentPage]);

  const handlePageChange = useCallback(
    (page: number) => {
      setCurrentPage(page);
    },
    [setCurrentPage]
  );

  const handleTogglePageMode = useCallback(() => {
    const newTotalPages = totalPages === 0 ? 37 : 0;
    const newCurrentPage = totalPages === 0 ? 1 : 0;

    console.log('� [EditorPage] 페이지 모드 전환:', {
      이전상태: {
        총페이지: totalPages,
        현재페이지: currentPage,
        선택된카테고리: selectedCategory,
      },
      새로운상태: {
        총페이지: newTotalPages,
        현재페이지: newCurrentPage,
        카테고리활성화: newTotalPages > 0,
      },
      전환시간: new Date().toLocaleTimeString(),
    });

    // 페이지가 0으로 변경되면 선택된 카테고리도 해제
    if (newTotalPages === 0 && selectedCategory) {
      console.log('� [EditorPage] 카테고리 선택 해제 (페이지 0으로 전환):', {
        해제된카테고리: selectedCategory,
        해제사유: '총페이지가 0으로 변경되어 자동 해제',
        시간: new Date().toLocaleTimeString(),
      });
      setSelectedCategory(null);
    }

    setTotalPages(newTotalPages);
    setCurrentPage(newCurrentPage);
  }, [
    totalPages,
    currentPage,
    selectedCategory,
    setTotalPages,
    setCurrentPage,
    setSelectedCategory,
  ]);

  const handleResetAllPages = useCallback(() => {
    console.log('� [EditorPage] 전체 페이지 초기화 실행:', {
      이전상태: {
        선택된카테고리: selectedCategory,
        선택된도구: selectedTool,
        현재페이지: currentPage,
        총페이지: totalPages,
        오버레이표시: isOverlayVisible,
      },
      실행시간: new Date().toLocaleTimeString(),
    });

    // Store의 resetAllState 사용
    resetAllState();

    console.log('✅ [EditorPage]', LOG_MESSAGES.RESET_SETTINGS.complete);
  }, [
    selectedCategory,
    selectedTool,
    currentPage,
    totalPages,
    isOverlayVisible,
    resetAllState,
  ]);

  const handleResetCurrentPage = useCallback(() => {
    console.log('� [EditorPage] 현재 페이지 초기화 실행:', {
      현재페이지: currentPage,
      실행시간: new Date().toLocaleTimeString(),
    });

    // 현재 페이지의 컴포넌트만 초기화
    const storeState = useEditorStore.getState();
    const updatedPages = { ...storeState.pages };

    if (updatedPages[currentPage]) {
      updatedPages[currentPage] = {
        pageNumber: currentPage,
        components: [],
        metadata: {
          lastModified: new Date().toISOString(),
          componentCount: 0,
        },
      };

      // 페이지 데이터 업데이트
      useEditorStore.setState({ pages: updatedPages });

      console.log('✅ [EditorPage] 현재 페이지 초기화 완료:', {
        페이지번호: currentPage,
        컴포넌트수: 0,
      });
    }
  }, [currentPage]);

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

    console.log('� [EditorPage]', LOG_MESSAGES.SAVE_JSON.allPages, {
      데이터: exportData,
      파일크기: JSON.stringify(exportData).length + ' bytes',
      실행시간: new Date().toLocaleTimeString(),
    });

    // JSON 파일 다운로드
    const dataStr = JSON.stringify(exportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pdf-all-pages-${new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/:/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    console.log(
      '✅ [EditorPage]',
      LOG_MESSAGES.SAVE_JSON.allPagesComplete,
      link.download
    );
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

    console.log('� [EditorPage]', LOG_MESSAGES.SAVE_JSON.currentPage, {
      데이터: exportData,
      파일크기: JSON.stringify(exportData).length + ' bytes',
      실행시간: new Date().toLocaleTimeString(),
    });

    // JSON 파일 다운로드
    const dataStr = JSON.stringify(exportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pdf-page-${currentPage}-${new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/:/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    console.log(
      '✅ [EditorPage]',
      LOG_MESSAGES.SAVE_JSON.currentPageComplete,
      link.download
    );
  }, [
    selectedCategory,
    selectedTool,
    currentPage,
    totalPages,
    isOverlayVisible,
  ]);

  const handleTogglePersist = useCallback(() => {
    console.log('� [EditorPage] 상태 저장 토글:', {
      이전값: isPersistEnabled,
      새로운값: !isPersistEnabled,
      시간: new Date().toLocaleTimeString(),
    });
    togglePersist();
  }, [isPersistEnabled, togglePersist]);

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
        // ▼▼▼ v1 템플릿/파일 액션 연결
        onSaveTemplate={() => wsRef.current?.saveTemplateToFile?.()}
        onLoadTemplate={f => wsRef.current?.loadTemplateFromFile?.(f)}
        onImportPdf={f => wsRef.current?.importPdfFile?.(f)}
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
          ref={wsRef}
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
