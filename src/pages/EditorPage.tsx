import { useCallback, useLayoutEffect, useRef, useState } from 'react';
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
import { PDF_BOUNDARY } from '../lib/boundaryUtils';
import '../styles/editor.css';

// V1 과 동일한 A4 비율 기준
const DESIGN_RATIO = PDF_BOUNDARY.height / PDF_BOUNDARY.width; // 736/520
const BASE_W = 720;
const BASE_H = Math.round(BASE_W * DESIGN_RATIO);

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

  // Header / Footer / Center 높이 측정용
  const headerRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const centerRef = useRef<HTMLDivElement | null>(null);

  // PDFWorkspace 외부 스케일
  const [pageScale, setPageScale] = useState(1);

  // PDFWorkspace가 알려주는 현재 페이지/총 페이지
  const [pageInfo, setPageInfo] = useState<{ current: number; total: number }>({
    current: 1,
    total: 0,
  });

  // ===== 스케일 계산 (V1 방식) =====
  const recalcScale = useCallback(() => {
    const headerH = headerRef.current?.offsetHeight ?? 0;
    const footerH = footerRef.current?.offsetHeight ?? 0;
    const centerW = centerRef.current?.offsetWidth ?? window.innerWidth;

    const verticalPadding = 24; // 위아래 여유 (py-3 * 2 = 24)
    const horizontalPadding = 32; // 좌우 여유

    const availableH = window.innerHeight - headerH - footerH - verticalPadding;
    const availableW = centerW - horizontalPadding;

    const sH = availableH / BASE_H;
    const sW = availableW / BASE_W;

    // 최소 0.1배 ~ 최대 1배 (V1 과 비슷하게)
    const s = Math.min(1, Math.max(0.1, Math.min(sH, sW)));
    setPageScale(s);
  }, []);

  useLayoutEffect(() => {
    recalcScale();

    const onResize = () => recalcScale();
    window.addEventListener('resize', onResize);

    const ro = new ResizeObserver(() => recalcScale());
    if (headerRef.current) ro.observe(headerRef.current);
    if (footerRef.current) ro.observe(footerRef.current);
    if (centerRef.current) ro.observe(centerRef.current);

    // 첫 프레임 한번 더
    requestAnimationFrame(() => recalcScale());

    return () => {
      window.removeEventListener('resize', onResize);
      ro.disconnect();
    };
  }, [recalcScale]);

  // ===== 카테고리 선택 =====
  const handleCategorySelect = useCallback(
    (category: ToolCategory | null) => {
      const totalPages = pageInfo.total;
      const currentPage = pageInfo.current;
      const isDisabled = totalPages === 0;

      if (isDisabled) {
        console.log('🚫 [EditorPage] Category 선택 차단 (총 페이지 0)', {
          category,
        });
        return;
      }

      if (category && !isOverlayVisible) {
        setIsOverlayVisible(true);
      }

      setSelectedCategory(category);
      console.log('📝 [EditorPage] Category 선택 변경', {
        previous: selectedCategory,
        next: category,
        currentPage,
        totalPages,
      });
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
      setCurrentPage(currentPage);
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
      {/* 헤더 높이 측정용 wrapper */}
      <div ref={headerRef}>
        <EditorHeader
          selectedCategory={selectedCategory}
          onCategorySelect={handleCategorySelect}
          isOverlayVisible={isOverlayVisible}
          onToggleOverlay={handleToggleOverlay}
          totalPages={pageInfo.total}
          isPersistEnabled={isPersistEnabled}
          onTogglePersist={handleTogglePersist}
          onSaveTemplate={() => wsRef.current?.downloadJson()}
          onSaveTemplateAs={() => wsRef.current?.downloadJsonAs()}
          onLoadTemplate={file => {
            wsRef.current?.restoreFromJson(file);
            if (!isOverlayVisible) {
              setIsOverlayVisible(true);
            }
          }}
          onImportPdf={file => {
            console.log('📄 [EditorPage] importPdf from header', file.name);
            wsRef.current?.loadPdfFile(file);
          }}
          // 🔹 앵커 JSON <-> PDFWorkspace 연결
          onSaveAnchorJson={() => wsRef.current?.downloadAnchorJson()}
          onLoadAnchorJson={file => wsRef.current?.restoreAnchorsFromJson(file)}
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
          onGenerateAnchors={async () => {
            if (!wsRef.current) return;
            await wsRef.current.generateAnchorsForCurrentPdf();
          }}
          onRepositionByAnchors={async () => {
            if (!wsRef.current) return;
            await wsRef.current.repositionByExistingAnchors();
          }}
        />
      </div>

      {/* 가운데 영역 (툴팔레트 + PDFWorkspace, 세로 스크롤 제거) */}
      <div ref={centerRef} className="flex flex-1 overflow-hidden bg-slate-100">
        <ToolPalette
          selectedCategory={selectedCategory}
          onToolSelect={handleToolSelect}
          onAddOverlay={(tool: OverlayType) => wsRef.current?.addOverlay(tool)}
          isOverlayVisible={isOverlayVisible}
        />

        {/* V1 처럼 scale 적용, 세로 스크롤 X */}
        <div className="flex flex-1 justify-center items-start overflow-hidden py-3">
          <div
            style={{
              width: BASE_W,
              height: BASE_H,
              transform: `scale(${pageScale})`,
              transformOrigin: 'top center',
            }}
          >
            <PDFWorkspace
              ref={wsRef}
              readonly={false}
              isOverlayVisible={isOverlayVisible}
              selectedCategory={selectedCategory ?? null}
              selectedTool={selectedTool ?? undefined}
              onPageInfoChange={handlePageInfoChange}
              scale={pageScale}
            />
          </div>
        </div>
      </div>

      {/* Footer 높이 측정용 wrapper */}
      <div ref={footerRef}>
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
      </div>
    </BaseLayout>
  );
}
