import { useCallback, useRef, useState } from 'react';
import { BaseLayout } from '../components/layout/BaseLayout';
import { EditorHeader } from '../components/editor/EditorHeader';
import type { ToolCategory } from '../components/editor/EditorHeader';
import { EditorFooter } from '../components/editor/EditorFooter';
import { ToolPalette } from '../components/editor/ToolPalette';
import {
  PDFWorkspace,
  type PDFWorkspaceHandle,
  type OverlayType,
} from '../components/editor/PDFWorkspace';
import { useEditorStore } from '../stores/editorStore';
import '../styles/editor.css';

export function EditorPage() {
  const {
    selectedCategory,
    selectedTool,
    isOverlayVisible,
    currentFile,
    isModified,
    wordCount,
    pageCount,
    isPersistEnabled,
    setSelectedCategory,
    setSelectedTool,
    setIsOverlayVisible,
    setCurrentPage,
    togglePersist,
  } = useEditorStore();

  const wsRef = useRef<PDFWorkspaceHandle | null>(null);

  // PDFWorkspace가 알려주는 현재 페이지/총 페이지를 위한 로컬 상태
  const [pageInfo, setPageInfo] = useState<{ current: number; total: number }>({
    current: 1,
    total: 0,
  });

  // ===== 카테고리 선택 (v2 오버레이 자동 활성화 로직 포함) =====
  const handleCategorySelect = useCallback(
    (category: ToolCategory | null) => {
      const totalPages = pageInfo.total;
      const currentPage = pageInfo.current;
      const isDisabled = totalPages === 0;

      // PDF가 아직 로드되지 않은 경우 카테고리 선택 막기
      if (isDisabled) {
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

      // 오버레이가 비활성화된 상태에서 카테고리 선택 시 자동 활성화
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
        활성화상태: !isDisabled,
      });

      setSelectedCategory(category);
    },
    [
      pageInfo,
      selectedCategory,
      isOverlayVisible,
      setSelectedCategory,
      setIsOverlayVisible,
    ]
  );

  const handleToolSelect = useCallback(
    (tool: string) => {
      setSelectedTool(tool);
    },
    [setSelectedTool]
  );

  const handleToggleOverlay = useCallback(() => {
    setIsOverlayVisible(!isOverlayVisible);
  }, [isOverlayVisible, setIsOverlayVisible]);

  const handleTogglePersist = useCallback(() => {
    togglePersist();
  }, [togglePersist]);

  // PDFWorkspace → EditorPage 로 페이지 정보 전달
  const handlePageInfoChange = useCallback(
    ({
      currentPage,
      totalPages,
    }: {
      currentPage: number;
      totalPages: number;
    }) => {
      setPageInfo({ current: currentPage, total: totalPages });
      setCurrentPage(currentPage); // store에도 현재 페이지만 동기화
      // totalPages를 store에 저장하고 싶으면 useEditorStore에 setTotalPages 추가 후 여기서 호출
    },
    [setCurrentPage]
  );

  // ===== 정렬/간격/크기/초기화 → PDFWorkspaceHandle 연결 =====
  const handleAlignLeft = useCallback(() => {
    wsRef.current?.alignLeft();
  }, []);

  const handleAlignHCenter = useCallback(() => {
    wsRef.current?.alignHCenter();
  }, []);

  const handleAlignRight = useCallback(() => {
    wsRef.current?.alignRight();
  }, []);

  const handleAlignTop = useCallback(() => {
    wsRef.current?.alignTop();
  }, []);

  const handleAlignVCenter = useCallback(() => {
    wsRef.current?.alignVCenter();
  }, []);

  const handleAlignBottom = useCallback(() => {
    wsRef.current?.alignBottom();
  }, []);

  const handleDistributeHorizontally = useCallback(() => {
    wsRef.current?.distributeHorizontally();
  }, []);

  const handleDistributeVertically = useCallback(() => {
    wsRef.current?.distributeVertically();
  }, []);

  const handleResizePlus = useCallback(() => {
    wsRef.current?.resizeSelectedPlus();
  }, []);

  const handleResizeMinus = useCallback(() => {
    wsRef.current?.resizeSelectedMinus();
  }, []);

  const handleClearPage = useCallback(() => {
    wsRef.current?.clearPage();
  }, []);

  const handleClearAll = useCallback(() => {
    wsRef.current?.clearAll();
  }, []);

  // ===== 페이지 이동 (Footer → PDFWorkspace) =====
  const handlePrevPage = useCallback(() => {
    wsRef.current?.goPrevPage();
  }, []);

  const handleNextPage = useCallback(() => {
    wsRef.current?.goNextPage();
  }, []);

  const handlePageChange = useCallback((page: number) => {
    wsRef.current?.goToPage(page);
  }, []);

  return (
    <BaseLayout>
      <EditorHeader
        selectedCategory={selectedCategory}
        onCategorySelect={handleCategorySelect}
        isOverlayVisible={isOverlayVisible}
        onToggleOverlay={handleToggleOverlay}
        totalPages={pageInfo.total}
        isPersistEnabled={isPersistEnabled}
        onTogglePersist={handleTogglePersist}
        // v1 로직에 맞게, PDFWorkspaceHandle 메서드와 매핑
        onSaveTemplate={() => wsRef.current?.downloadJson()}
        onSaveTemplateAs={() => wsRef.current?.downloadJsonAs()}
        onLoadTemplate={file => {
          wsRef.current?.restoreFromJson(file);
          // JSON 불러왔는데 오버레이 꺼져 있으면 자동으로 켜기
          if (!isOverlayVisible) {
            setIsOverlayVisible(true);
          }
        }}
        onImportPdf={file => {
          console.log('📄 [EditorPage] importPdf from header', file.name);
          wsRef.current?.loadPdfFile(file);
        }}
        // 정렬 / 간격 / 크기 / 초기화 버튼 연결
        onAlignLeft={handleAlignLeft}
        onAlignHCenter={handleAlignHCenter}
        onAlignRight={handleAlignRight}
        onAlignTop={handleAlignTop}
        onAlignVCenter={handleAlignVCenter}
        onAlignBottom={handleAlignBottom}
        onDistributeHorizontally={handleDistributeHorizontally}
        onDistributeVertically={handleDistributeVertically}
        onResizePlus={handleResizePlus}
        onResizeMinus={handleResizeMinus}
        onClearPage={handleClearPage}
        onClearAll={handleClearAll}
      />

      <div
        className="flex overflow-hidden"
        style={{ height: 'calc(100vh - 120px)' }}
      >
        <ToolPalette
          selectedCategory={selectedCategory}
          selectedTool={selectedTool ?? null}
          onToolSelect={handleToolSelect}
          onAddOverlay={(tool: OverlayType) => wsRef.current?.addOverlay(tool)}
          isOverlayVisible={isOverlayVisible}
        />

        <PDFWorkspace
          ref={wsRef}
          isOverlayVisible={isOverlayVisible}
          selectedCategory={selectedCategory ?? null}
          selectedTool={selectedTool ?? undefined}
          onPageInfoChange={handlePageInfoChange}
        />
      </div>

      <EditorFooter
        currentFile={currentFile}
        wordCount={wordCount}
        pageCount={pageCount}
        isModified={isModified}
        currentPage={pageInfo.current}
        totalPages={pageInfo.total}
        onPrevPage={handlePrevPage}
        onNextPage={handleNextPage}
        onPageChange={handlePageChange}
      />
    </BaseLayout>
  );
}
