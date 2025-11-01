import { useCallback, useEffect, useRef } from 'react';
import { BaseLayout } from '../components/layout/BaseLayout';
import { EditorHeader } from '../components/editor/EditorHeader';
import type { ToolCategory } from '../components/editor/EditorHeader';
import { EditorFooter } from '../components/editor/EditorFooter';
import { ToolPalette } from '../components/editor/ToolPalette';
import { PDFWorkspace } from '../components/editor/PDFWorkspace';
import { LOG_MESSAGES } from '../constants/dialogMessages';
import { useEditorStore } from '../stores/editorStore';
import { PDF_BOUNDARY } from '../lib/boundaryUtils';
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

  // ====== V1 스타일 파일 입출력 핸들러 (숨김 input) ======
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportPDF = useCallback(() => {
    pdfInputRef.current?.click();
  }, []);

  // PDF 선택 시: 현재는 파일명/페이지수만 스토어에 반영(실제 렌더는 별도)
  const onPdfSelected: React.ChangeEventHandler<HTMLInputElement> = e => {
    const f = e.currentTarget.files?.[0] ?? null;
    e.currentTarget.value = '';
    if (!f) return;

    // V1처럼 "PDF 불러오기" 직후 상태 초기화 성격으로 처리
    resetAllState();
    useEditorStore.setState({
      currentFile: f.name,
      // PDF 실제 페이지 수 파싱은 pdfjs 도입 시 처리. 지금은 기존 값 유지/없으면 37 기본.
      totalPages: totalPages > 0 ? totalPages : 37,
      currentPage: 1,
    });

    console.log('📄 [EditorPage] PDF 선택됨:', {
      name: f.name,
      size: f.size,
      type: f.type,
      총페이지: useEditorStore.getState().totalPages,
    });
  };

  const handleRestoreJSON = useCallback(() => {
    jsonInputRef.current?.click();
  }, []);

  // JSON → 스토어 복원 (V1 buildJson 포맷 호환)
  const onJsonSelected: React.ChangeEventHandler<
    HTMLInputElement
  > = async e => {
    const jf = e.currentTarget.files?.[0] ?? null;
    e.currentTarget.value = '';
    if (!jf) return;

    try {
      const txt = await jf.text();
      const obj = JSON.parse(txt);

      // 예상 포맷: { pdfInfo?:{ totalPages?, canvasWidth?, canvasHeight? }, pages:[{page,width,height,components:[{id,type,x,y,width,height,xPct?,...}]}] }
      const pagesRaw: any[] = Array.isArray(obj?.pages) ? obj.pages : [];
      const total =
        typeof obj?.pdfInfo?.totalPages === 'number'
          ? obj.pdfInfo.totalPages
          : pagesRaw.length || 37;

      // 스토어 PageData로 매핑
      const pagesMapped = pagesRaw.map(pg => {
        const comps = (pg.components ?? []).map((c: any) => {
          // px 우선, pct 있으면 그대로 보관
          const widthBase =
            typeof pg.width === 'number' ? pg.width : PDF_BOUNDARY.width;
          const heightBase =
            typeof pg.height === 'number' ? pg.height : PDF_BOUNDARY.height;

          const width =
            typeof c.width === 'number'
              ? c.width
              : Math.round((c.wPct ?? 0.1) * widthBase);
          const height =
            typeof c.height === 'number'
              ? c.height
              : Math.round((c.hPct ?? 0.05) * heightBase);
          const x =
            typeof c.x === 'number'
              ? c.x
              : Math.round((c.xPct ?? 0.25) * widthBase);
          const y =
            typeof c.y === 'number'
              ? c.y
              : Math.round((c.yPct ?? 0.25) * heightBase);

          return {
            id: String(c.id ?? `${c.type}-${Date.now()}-${Math.random()}`),
            type: String(c.type ?? 'textbox'),
            x,
            y,
            width,
            height,
            content: typeof c.value === 'string' ? c.value : '',
            // percent 보존(있으면)
            xPct: typeof c.xPct === 'number' ? c.xPct : x / widthBase,
            yPct: typeof c.yPct === 'number' ? c.yPct : y / heightBase,
            wPct: typeof c.wPct === 'number' ? c.wPct : width / widthBase,
            hPct: typeof c.hPct === 'number' ? c.hPct : height / heightBase,
          } as any;
        });

        return {
          pageNumber: Number(pg.page) || 1,
          components: comps,
          metadata: {
            lastModified: new Date().toISOString(),
            componentCount: comps.length,
          },
        };
      });

      useEditorStore.setState({
        pages: pagesMapped,
        totalPages: total,
        currentPage: 1,
        currentFile: obj?.pdfInfo?.name ?? 'restored.json',
        isModified: false,
      });

      console.log('✅ [EditorPage] JSON 복원 완료:', {
        pages: pagesMapped.length,
        totalPages: total,
        file: jf.name,
      });
    } catch (err) {
      console.error('❌ [EditorPage] JSON 복원 실패:', err);
      alert('JSON 복원 중 오류가 발생했습니다.');
    }
  };

  // 스토어 → V1 호환 JSON 내보내기
  const handleSaveAsJSON = useCallback((asName?: boolean) => {
    const st = useEditorStore.getState();
    const widthBase = PDF_BOUNDARY.width;
    const heightBase = PDF_BOUNDARY.height;

    const data = {
      creationDate: new Date().toISOString(),
      user: 'editor',
      department: 'PDF-Formatter',
      pdfInfo: {
        totalPages: st.totalPages,
        canvasWidth: widthBase,
        canvasHeight: heightBase,
        name: st.currentFile ?? 'untitled.pdf',
      },
      pages: st.pages.map(pg => ({
        page: pg.pageNumber,
        pdfPageNo: pg.pageNumber,
        width: widthBase,
        height: heightBase,
        isChange: pg.components.length > 0 ? 'Y' : 'N',
        components: pg.components.map((c: any) => ({
          id: c.id,
          type: c.type,
          x: Math.round(c.x ?? (c.xPct ?? 0) * widthBase),
          y: Math.round(c.y ?? (c.yPct ?? 0) * heightBase),
          width: Math.round(c.width ?? (c.wPct ?? 0) * widthBase),
          height: Math.round(c.height ?? (c.hPct ?? 0) * heightBase),
          xPct: typeof c.xPct === 'number' ? c.xPct : (c.x ?? 0) / widthBase,
          yPct: typeof c.yPct === 'number' ? c.yPct : (c.y ?? 0) / heightBase,
          wPct:
            typeof c.wPct === 'number' ? c.wPct : (c.width ?? 0) / widthBase,
          hPct:
            typeof c.hPct === 'number' ? c.hPct : (c.height ?? 0) / heightBase,
          value: typeof c.content === 'string' ? c.content : '',
        })),
      })),
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });

    const makeName = () => {
      const base = `template_${(st.currentFile ?? 'untitled').replace(/\.[^.]+$/, '')}_${new Date()
        .toISOString()
        .slice(0, 10)}`;
      if (!asName) return `${base}.json`;
      const input = prompt(
        '저장할 파일명을 입력하세요 (확장자 없이 또는 .json 포함):',
        base
      );
      if (input === null) return null;
      const safe = input.trim().replace(/[\/\\?%*:|"<>]/g, '_')
      return safe.toLowerCase().endsWith('.json') ? safe : `${safe}.json`;
    };

    const name = makeName();
    if (!name) return;

    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);

    console.log('💾 [EditorPage] JSON 저장 완료:', name);
  }, []);

  const handleSetDocumentKey = useCallback(() => {
    const prev = (window as any).__docKey || 'DOC01';
    const next = prompt('문서키(4~5자리 영숫자):', prev) || prev;
    const safe = (next.match(/[A-Za-z0-9]+/g)?.join('') || prev).slice(0, 5);
    (window as any).__docKey = safe;
    console.log('🔑 [EditorPage] 문서키 설정:', safe);
    alert(`문서키 = ${safe}`);
  }, []);

  // ====== V2 기존 핸들러들 ======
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

    const dataStr = JSON.stringify(exportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pdf-all-pages-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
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

    console.log('💾 [EditorPage]', LOG_MESSAGES.SAVE_JSON.currentPage, {
      데이터: exportData,
      파일크기: JSON.stringify(exportData).length + ' bytes',
      실행시간: new Date().toLocaleTimeString(),
    });

    const dataStr = JSON.stringify(exportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pdf-page-${currentPage}-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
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
    const newTotal = totalPages === 0 ? 37 : 0;
    const newCurrent = totalPages === 0 ? 1 : 0;
    if (newTotal === 0 && selectedCategory) {
      setSelectedCategory(null);
    }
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
    const updated = [...storeState.pages];
    const pageNo = storeState.currentPage;

    const idx = updated.findIndex(p => p.pageNumber === pageNo);
    if (idx !== -1) {
      updated[idx] = {
        pageNumber: pageNo,
        components: [],
        metadata: { lastModified: new Date().toISOString(), componentCount: 0 },
      };
      useEditorStore.setState({ pages: updated });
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

  return (
    <BaseLayout>
      {/* 숨김 input: V1 스타일 파일 입출력 */}
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={onPdfSelected}
      />
      <input
        ref={jsonInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={onJsonSelected}
      />

      <EditorHeader
        onImportPDF={handleImportPDF}
        onFormatPDF={() => handleSaveAsJSON(false)}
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
        // 🔽 V1 퀵버튼용 브릿지
        onSetDocumentKey={handleSetDocumentKey}
        onRestoreJSON={handleRestoreJSON}
        onSaveAsJSON={() => handleSaveAsJSON(false)}
        isPersistEnabled={isPersistEnabled}
        onTogglePersist={handleTogglePersist}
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
