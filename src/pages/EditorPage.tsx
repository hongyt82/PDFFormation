// src/pages/EditorPage.tsx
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
import { useConstraintStore } from '../stores/constraintStore';
import { saveAs } from 'file-saver';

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

  // constraint.json 편집용 상태
  const {
    constraintDoc,
    setConstraintDoc,
    ensureComponentRule,
    setRadioGroup,
  } = useConstraintStore();

  // 현재 constraint 편집 대상 (페이지, 컴포넌트 id)
  const [constraintSelection, setConstraintSelection] = useState<{
    page: number;
    primaryId: string; // 대표 id (rule.id 로 쓰일 것)
    ids: string[]; // 선택된 전체 id
  } | null>(null);

  // 편집 텍스트 (JSON 형태)
  const [constraintEditorText, setConstraintEditorText] = useState('');

  const wsRef = useRef<PDFWorkspaceHandle | null>(null);

  // Header / Footer / Center 높이 측정용
  const headerRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const centerRef = useRef<HTMLDivElement | null>(null);

  // 줌 레벨(%) & 실제 페이지 스케일
  const [zoomLevel, setZoomLevel] = useState(100);
  const [pageScale, setPageScale] = useState(1);

  // PDFWorkspace가 알려주는 현재 페이지/총 페이지
  const [pageInfo, setPageInfo] = useState<{ current: number; total: number }>({
    current: 1,
    total: 0,
  });

  // ===== 스케일 계산 (V1 방식 + 줌 반영) =====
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

    // 기본 스케일 (0.1배 ~ 1배)
    const base = Math.min(1, Math.max(0.1, Math.min(sH, sW)));
    const zoomFactor = zoomLevel / 100;

    setPageScale(base * zoomFactor);
  }, [zoomLevel]);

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

  // ===== 줌 컨트롤 =====
  const handleZoomIn = useCallback(
    () => setZoomLevel(prev => Math.min(prev + 10, 200)),
    []
  );
  const handleZoomOut = useCallback(
    () => setZoomLevel(prev => Math.max(prev - 10, 25)),
    []
  );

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

  const handleSaveConstraintJson = () => {
    if (!constraintDoc || !constraintDoc.pages.length) {
      alert('저장할 제약 조건 데이터가 없습니다.');
      return;
    }

    const baseName =
      (currentFile?.replace(/\.[^/.]+$/, '') || 'constraints') + '_rules';

    const blob = new Blob([JSON.stringify(constraintDoc, null, 2)], {
      type: 'application/json',
    });

    saveAs(blob, `${baseName}.constraints.json`);
  };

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
  const handleAutoDetectGlyphCheckboxes = useCallback(() => {
    wsRef.current?.autoDetectGlyphCheckboxes?.();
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
          // 정렬/간격/크기/초기화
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
          // 자동 체크박스 감지
          onAutoDetectGlyphCheckboxes={handleAutoDetectGlyphCheckboxes}
          // 줌 컨트롤
          zoomLevel={zoomLevel}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onSaveConstraintJson={handleSaveConstraintJson}
        />
      </div>

      {/* 가운데 영역: min-h-0 + zoom>=110일 때만 overflow-auto */}
      <div
        ref={centerRef}
        className={`flex flex-1 bg-slate-100 ${
          zoomLevel >= 110 ? 'overflow-auto' : 'overflow-hidden'
        }`}
      >
        <ToolPalette
          selectedCategory={selectedCategory}
          onToolSelect={handleToolSelect}
          onAddOverlay={(tool: OverlayType) => wsRef.current?.addOverlay(tool)}
          isOverlayVisible={isOverlayVisible}
        />

        {/* PDF 영역: 확대 시 스크롤 대응 */}
        <div className="flex flex-1 justify-center items-start py-3">
          {/* 이 div 크기만큼 스크롤 생김 */}
          <div
            style={{
              width: BASE_W * pageScale,
              height: BASE_H * pageScale,
            }}
          >
            {/* 실제 PDF 페이지는 scale 로 축소/확대 */}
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
                onOpenConstraintEditor={({ page, overlays }) => {
                  if (!overlays.length) return;

                  const primary = overlays[0]; // 대표 컴포넌트 하나
                  const ids = overlays.map(o => o.id);

                  // 대표 id 기준으로 rule 확보/생성
                  const rule = ensureComponentRule(page, primary.id);

                  setConstraintSelection({
                    page,
                    primaryId: primary.id,
                    ids,
                  });

                  setConstraintEditorText(JSON.stringify(rule, null, 2));
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* constraint 편집 패널 (오버레이 우클릭 시 표시) */}
      {constraintSelection && (
        <div
          className="
          fixed
          right-4
          bottom-24
          w-[420px]
          max-h-[60vh]
          bg-slate-900
          text-slate-50
          border border-slate-700
          rounded-xl
          shadow-xl
          p-3
          flex
          flex-col
          gap-2
          z-40
        "
        >
          <div className="flex items-center justify-between mb-1">
            <div className="text-xs text-slate-200">
              <div>페이지: {constraintSelection.page}</div>
              <div>
                대표 ID: {constraintSelection.primaryId}
                <br />
                선택된 ID들: {constraintSelection.ids.join(', ')}
              </div>
            </div>
            <button
              type="button"
              className="text-xs px-2 py-1 rounded bg-slate-700 hover:bg-slate-600"
              onClick={() => setConstraintSelection(null)}
            >
              닫기
            </button>
          </div>

          <div className="text-[11px] text-slate-300">
            이 컴포넌트에 대한 constraint 규칙(JSON)을 편집할 수 있습니다.
          </div>

          <textarea
            className="
            w-full
            flex-1
            text-xs
            font-mono
            bg-slate-950
            border border-slate-600
            rounded
            p-2
            outline-none
            resize-none
          "
            style={{ minHeight: '180px' }}
            value={constraintEditorText}
            onChange={e => setConstraintEditorText(e.currentTarget.value)}
          />

          <div className="flex items-center justify-between mt-1">
            <div className="text-[11px] text-slate-400">
              형식: id, groupby, constraints, events 등을 포함하는 규칙 객체
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="text-xs px-3 py-1 rounded bg-slate-700 hover:bg-slate-600"
                onClick={() => {
                  if (!constraintSelection) return;
                  try {
                    const parsed = JSON.parse(
                      constraintEditorText || '{}'
                    ) as any;

                    const { page, primaryId } = constraintSelection;

                    // ★ id 는 대표 ID 하나만
                    parsed.id = primaryId;

                    const pageNo = page;
                    setConstraintDoc(prev => {
                      const pages = [...prev.pages];
                      const pageIndex = pages.findIndex(p => p.page === pageNo);

                      if (pageIndex === -1) {
                        // 페이지가 없으면 새로 추가
                        pages.push({
                          page: pageNo,
                          components: [parsed],
                        });
                      } else {
                        const pageRule = pages[pageIndex];
                        const comps = [...pageRule.components];
                        const compIndex = comps.findIndex(
                          c => c.id === parsed.id
                        );

                        if (compIndex === -1) {
                          comps.push(parsed);
                        } else {
                          comps[compIndex] = parsed;
                        }

                        pages[pageIndex] = {
                          ...pageRule,
                          components: comps,
                        };
                      }

                      return {
                        ...prev,
                        pages,
                      };
                    });

                    alert('constraint가 저장되었습니다.');
                  } catch (err) {
                    console.error(err);
                    alert(
                      'JSON 파싱에 실패했습니다. 형식을 다시 확인해 주세요.'
                    );
                  }
                }}
              >
                되돌리기
              </button>
              <button
                type="button"
                className="text-xs px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500"
                onClick={() => {
                  if (!constraintSelection) return;
                  try {
                    const parsed = JSON.parse(
                      constraintEditorText || '{}'
                    ) as any;

                    // id 는 현재 컴포넌트 id 로 강제 고정
                    parsed.id = constraintSelection.ids;
                    const pageNo = constraintSelection.page;

                    setConstraintDoc(prev => {
                      const pages = [...prev.pages];
                      const pageIndex = pages.findIndex(p => p.page === pageNo);

                      if (pageIndex === -1) {
                        // 페이지가 없으면 새로 추가
                        pages.push({
                          page: pageNo,
                          components: [parsed],
                        });
                      } else {
                        const pageRule = pages[pageIndex];
                        const comps = [...pageRule.components];
                        const compIndex = comps.findIndex(
                          c => c.id === parsed.id
                        );
                        if (compIndex === -1) {
                          comps.push(parsed);
                        } else {
                          comps[compIndex] = parsed;
                        }
                        pages[pageIndex] = {
                          ...pageRule,
                          components: comps,
                        };
                      }

                      return {
                        ...prev,
                        pages,
                      };
                    });

                    alert('constraint가 저장되었습니다.');
                  } catch (err) {
                    console.error(err);
                    alert(
                      'JSON 파싱에 실패했습니다. 형식을 다시 확인해 주세요.'
                    );
                  }
                }}
              >
                저장
              </button>
            </div>
          </div>
        </div>
      )}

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
