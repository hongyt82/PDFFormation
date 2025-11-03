import React, { useEffect, useRef, useState } from 'react';
import { DraggableComponent } from './DraggableComponent';

// =============================================================
// PDFWorkspace — V1 기능을 V2 화면에 이식한 최소 브리지 버전
// - 외부 유틸 의존 최소화 (필요 유틸은 파일 내부에 내장)
// - 상태 저장소(zustand) 필수 의존 제거 (내부 상태로 동작)
// - EditorPage와의 브릿지: window.pdfWorkspaceAPI 제공
// - 고정 프레임: 520 x 736 (A4 비율)
// =============================================================

// ===== 프레임/경계 상수 =====
const FRAME_W = 520;
const FRAME_H = 736;

// ===== 타입 =====
export type ToolCategory =
  | 'ban'
  | 'textbox'
  | 'checkbox'
  | 'calendar'
  | 'signature'
  | 'circle'
  | null;

// V1 호환 오버레이 타입(간소화)
type OverlayType =
  | 'circleslash'
  | 'textbox'
  | 'checkbox'
  | 'calendar'
  | 'signature';

interface OverlayItem {
  id: string;
  type: OverlayType;
  x: number;
  y: number;
  width: number;
  height: number;
  page: number; // 1-based
  value?: string;
}

// 내부 상태 딕셔너리 타입 별칭(추론 오작동 방지)
type OverlayDict = Record<number, OverlayItem[]>;

// ===== 내장 유틸 =====
const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
const toPctX = (x: number, base = FRAME_W) => (x / base) * 100;
const toPctY = (y: number, base = FRAME_H) => (y / base) * 100;
const toPxX = (pct: number, base = FRAME_W) => (pct / 100) * base;
const toPxY = (pct: number, base = FRAME_H) => (pct / 100) * base;
const isSquareType = (t: OverlayType) =>
  t === 'checkbox' || t === 'circleslash';

function clampRectToBox(r: {
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  const x = clamp(r.x, 0, FRAME_W - r.width);
  const y = clamp(r.y, 0, FRAME_H - r.height);
  return { ...r, x, y };
}

function clampSizeToBox(x: number, y: number, width: number, height: number) {
  return {
    width: clamp(width, 10, FRAME_W - x),
    height: clamp(height, 10, FRAME_H - y),
  };
}

function centerRect(cx: number, cy: number, width: number, height: number) {
  return clampRectToBox({
    x: cx - width / 2,
    y: cy - height / 2,
    width,
    height,
  });
}

function nextId(prefix = 'ov') {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function downloadJSON(obj: any, filename: string) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], {
    type: 'application/json',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ===== 컴포넌트 =====
interface PDFWorkspaceProps {
  isOverlayVisible?: boolean;
  selectedCategory?: ToolCategory;
  selectedTool?: string | null;
}

export const PDFWorkspace: React.FC<PDFWorkspaceProps> = ({
  isOverlayVisible = false,
  selectedCategory = null,
  selectedTool = null,
}) => {
  // 페이지(간단히 1페이지부터 시작 — 필요 시 API로 변경)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(37);

  // 오버레이 상태 (페이지별 보관)
  const [overlays, setOverlays] = useState<OverlayDict>(() => ({ 1: [] }));

  // 중복 생성 방지용 트리거 키
  const lastCreateKeyRef = useRef<string>('');

  // 표시용 메모
  const overlayCount = (overlays[currentPage] || []).length;

  // ===== 컴포넌트 생성 팩토리 =====
  const createByTool = (
    toolCat: ToolCategory,
    tool: string | null
  ): OverlayItem | null => {
    const baseX = 20;
    const baseY = 40;

    switch (toolCat) {
      case 'circle':
        return {
          id: nextId('circle'),
          type: 'circleslash', // 최소 구현: V1에서 자주 쓰는 circleslash를 대표로 사용
          x: baseX,
          y: baseY,
          width: 24,
          height: 24,
          page: currentPage,
          value: '',
        };
      case 'textbox':
        return {
          id: nextId('text'),
          type: 'textbox',
          x: baseX,
          y: baseY,
          width: 160,
          height: 24,
          page: currentPage,
          value: '',
        };
      case 'checkbox':
        return {
          id: nextId('check'),
          type: 'checkbox',
          x: baseX,
          y: baseY,
          width: 18,
          height: 18,
          page: currentPage,
          value: 'n',
        };
      case 'calendar':
        return {
          id: nextId('cal'),
          type: 'calendar',
          x: baseX,
          y: baseY,
          width: 120,
          height: 22,
          page: currentPage,
          value: '',
        };
      case 'signature':
        return {
          id: nextId('sign'),
          type: 'signature',
          x: baseX,
          y: baseY,
          width: 180,
          height: 40,
          page: currentPage,
          value: '',
        };
      case 'ban':
      default:
        return null;
    }
  };

  // ===== 선택된 도구 변경 시 자동 생성 (1회 트리거)
  useEffect(() => {
    if (!isOverlayVisible || !selectedCategory || !selectedTool) return;
    const key = `${selectedCategory}:${selectedTool}:${currentPage}`;
    if (lastCreateKeyRef.current === key) return;

    const newComp = createByTool(selectedCategory, selectedTool);
    if (!newComp) return;

    // 경계 보정
    const bounded = clampRectToBox(newComp);

    setOverlays(
      prev =>
        ({
          ...prev,
          [currentPage]: [...(prev[currentPage] || []), bounded],
        }) as OverlayDict
    );

    lastCreateKeyRef.current = key;
  }, [isOverlayVisible, selectedCategory, selectedTool, currentPage]);

  // ===== 렌더러 =====
  const renderOverlayEl = (ov: OverlayItem) => {
    switch (ov.type) {
      case 'textbox':
        return (
          <textarea
            value={ov.value || ''}
            onChange={e => updateValue(ov.id, e.currentTarget.value)}
            rows={2}
            style={{
              width: '100%',
              height: '100%',
              boxSizing: 'border-box',
              border: '1px solid #aaa',
              padding: 0,
              resize: 'none',
              fontSize: 12,
              lineHeight: 1.25,
            }}
          />
        );
      case 'checkbox': {
        const checked = (ov.value || '').toLowerCase() === 'y';
        return (
          <input
            type="checkbox"
            checked={checked}
            onChange={e =>
              updateValue(ov.id, e.currentTarget.checked ? 'y' : 'n')
            }
            style={{ width: '80%', height: '80%', cursor: 'pointer' }}
          />
        );
      }
      case 'circleslash': {
        const order = ['', '◯', '⌀', 'N/A'];
        const label = ov.value || '공란';
        return (
          <button
            onClick={() => {
              const idx = order.indexOf(ov.value || '');
              const next = order[(idx + 1 + order.length) % order.length];
              updateValue(ov.id, next);
            }}
            title="'', ◯, ⌀, N/A 순환"
            style={{ padding: '2px 6px', fontSize: 12 }}
          >
            {label}
          </button>
        );
      }
      case 'calendar':
        return (
          <input
            type="date"
            value={ov.value || ''}
            onChange={e => updateValue(ov.id, e.currentTarget.value)}
            style={{ width: '96%', height: '80%' }}
          />
        );
      case 'signature':
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {ov.value?.startsWith('data:image/') ? (
              <img
                src={ov.value}
                alt="signature"
                style={{ maxWidth: '70%', maxHeight: '70%' }}
              />
            ) : (
              <span style={{ fontSize: 12, color: '#666' }}>서명 없음</span>
            )}
            <button
              onClick={() => pickSignature(ov.id)}
              style={{ fontSize: 12 }}
            >
              업로드
            </button>
          </div>
        );
      default:
        return <div />;
    }
  };

  // ===== 값 변경/업로드 =====
  const updateValue = (id: string, value: string) => {
    setOverlays(
      prev =>
        ({
          ...prev,
          [currentPage]: (prev[currentPage] || []).map(o =>
            o.id === id ? { ...o, value } : o
          ),
        }) as OverlayDict
    );
  };

  const pickSignature = (id: string) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = e => {
      const f = (e.currentTarget as HTMLInputElement).files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => updateValue(id, String(reader.result || ''));
      reader.readAsDataURL(f);
    };
    input.click();
  };

  // ===== 삭제/이동/리사이즈 콜백 =====
  const handleDelete = (id: string) => {
    setOverlays(
      prev =>
        ({
          ...prev,
          [currentPage]: (prev[currentPage] || []).filter(o => o.id !== id),
        }) as OverlayDict
    );
  };

  const handleMove = (id: string, x: number, y: number) => {
    setOverlays(
      prev =>
        ({
          ...prev,
          [currentPage]: (prev[currentPage] || []).map(o =>
            o.id === id ? clampRectToBox({ ...o, x, y }) : o
          ),
        }) as OverlayDict
    );
  };

  const handleResize = (id: string, width: number, height: number) => {
    setOverlays(
      prev =>
        ({
          ...prev,
          [currentPage]: (prev[currentPage] || []).map(o =>
            o.id === id
              ? { ...o, ...clampSizeToBox(o.x, o.y, width, height) }
              : o
          ),
        }) as OverlayDict
    );
  };

  // ===== JSON 입출력 (V1 호환) =====
  type LogicalPage = {
    page: number;
    width: number;
    height: number;
    isChange?: 'Y' | 'N';
    pdfPageNo?: number;
    components?: Array<{
      id: string;
      type: OverlayType;
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      value?: string;
      x?: number;
      y?: number;
      width?: number;
      height?: number;
    }>;
  };

  const buildJSON = () => {
    const pages: LogicalPage[] = Array.from({ length: totalPages }, (_, i) => {
      const p = i + 1;
      const comps = overlays[p] || [];
      return {
        page: p,
        width: FRAME_W,
        height: FRAME_H,
        isChange: comps.length > 0 ? 'Y' : 'N',
        pdfPageNo: p, // 단순 맵핑 (필요 시 별도 매핑)
        components: comps.map(c => ({
          id: c.id,
          type: c.type,
          xPct: toPctX(c.x),
          yPct: toPctY(c.y),
          wPct: toPctX(c.width),
          hPct: toPctY(c.height),
          value: c.value || '',
          x: c.x,
          y: c.y,
          width: c.width,
          height: c.height,
        })),
      };
    });

    return {
      creationDate: new Date().toISOString(),
      pages,
    };
  };

  const restoreJSON = (obj: any) => {
    if (!obj || !Array.isArray(obj.pages)) return;
    const next: OverlayDict = {};
    obj.pages.forEach((pg: any, idx: number) => {
      const pageNo = Number(pg.page) || idx + 1;
      const arr: OverlayItem[] = [];
      (pg.components || []).forEach((c: any) => {
        const x = typeof c.xPct === 'number' ? toPxX(c.xPct) : c.x || 0;
        const y = typeof c.yPct === 'number' ? toPxY(c.yPct) : c.y || 0;
        const width =
          typeof c.wPct === 'number' ? toPxX(c.wPct) : c.width || 24;
        const height =
          typeof c.hPct === 'number' ? toPxY(c.hPct) : c.height || 24;
        const bounded = clampRectToBox({ x, y, width, height });
        arr.push({
          id: String(c.id || nextId('ov')),
          type: (c.type as OverlayType) || 'textbox',
          page: pageNo,
          value: typeof c.value === 'string' ? c.value : '',
          ...bounded,
        });
      });
      next[pageNo] = arr;
    });
    setOverlays(next);
    setTotalPages(obj.pages.length || totalPages);
    setCurrentPage(1);
  };

  // ===== EditorPage와 연결할 브리지 API =====
  useEffect(() => {
    (window as any).pdfWorkspaceAPI = {
      // 파일 열기 (V1 호환 자리표시자)
      openPdf: () =>
        console.log('[PDFWorkspace] openPdf(): 편집 화면에서는 배경 고정'),
      // JSON 내보내기
      saveAsJSON: () =>
        downloadJSON(
          buildJSON(),
          `formatter_${new Date().toISOString().slice(0, 10)}.json`
        ),
      saveAllPagesJSON: () =>
        downloadJSON(
          buildJSON(),
          `all_pages_${new Date().toISOString().slice(0, 10)}.json`
        ),
      saveCurrentPageJSON: () => {
        const full = buildJSON();
        full.pages = full.pages.filter(
          (p: LogicalPage) => p.page === currentPage
        );
        downloadJSON(
          full,
          `page_${currentPage}_${new Date().toISOString().slice(0, 10)}.json`
        );
      },
      restoreJSON: () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'application/json';
        input.onchange = async e => {
          const f = (e.currentTarget as HTMLInputElement).files?.[0];
          if (!f) return;
          const txt = await f.text();
          try {
            restoreJSON(JSON.parse(txt));
          } catch {
            alert('JSON 파싱 실패');
          }
        };
        input.click();
      },
      setDocumentKey: () =>
        console.log('[PDFWorkspace] 문서키(Set) — 브리지 자리표시자'),
      // 페이지 제어
      setPage: (p: number) =>
        setCurrentPage(clamp(Math.floor(p || 1), 1, totalPages)),
      setTotalPages: (n: number) =>
        setTotalPages(clamp(Math.floor(n || 1), 1, 999)),
      clearCurrentPage: () =>
        setOverlays(prev => ({ ...prev, [currentPage]: [] }) as OverlayDict),
      getStateJSON: () => buildJSON(),
      setStateJSON: (obj: any) => restoreJSON(obj),
    };
  }, [currentPage, totalPages, overlays]);

  // ===== UI =====
  const pageOverlays = overlays[currentPage] || [];

  return (
    <div className="relative" style={{ width: FRAME_W, height: FRAME_H }}>
      {/* PDF 배경 (고정) */}
      <div className="absolute inset-0 bg-white border border-gray-200 shadow-sm rounded" />

      {/* 안내 타이틀 */}
      <div className="absolute inset-0 flex items-center justify-center text-center text-gray-400 pointer-events-none">
        <div>
          <div className="text-4xl mb-2">PDF</div>
          <div className="text-4xl mb-1">FORMATTER</div>
          <div className="text-xs">고정 크기 (520×736)</div>
          <div className="text-xs mt-1">
            페이지 {currentPage} / {totalPages}
          </div>
          {isOverlayVisible ? (
            <div className="text-xs mt-2 text-blue-600">
              오버레이: 활성 • {overlayCount}개
            </div>
          ) : (
            <div className="text-xs mt-2 text-orange-600">오버레이 꺼짐</div>
          )}
        </div>
      </div>

      {/* 오버레이 레이어 */}
      {isOverlayVisible && (
        <div className="absolute inset-0" style={{ pointerEvents: 'auto' }}>
          {/* 배치된 요소 */}
          {pageOverlays.map(ov => {
            const size = isSquareType(ov.type)
              ? Math.min(ov.width, ov.height)
              : undefined;
            return (
              <DraggableComponent
                key={ov.id}
                id={ov.id}
                initialX={ov.x}
                initialY={ov.y}
                initialWidth={size ?? ov.width}
                initialHeight={size ?? ov.height}
                onDelete={() => handleDelete(ov.id)}
                onPositionChange={(x, y) => handleMove(ov.id, x, y)}
                onSizeChange={(w, h) => handleResize(ov.id, w, h)}
                resizable={true}
              >
                {renderOverlayEl(ov)}
              </DraggableComponent>
            );
          })}

          {/* 힌트 */}
          {pageOverlays.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-center pointer-events-none">
              <div className="bg-white/90 backdrop-blur-sm px-4 py-3 rounded-lg border border-amber-200 shadow-lg">
                <div className="text-sm font-medium text-amber-800 mb-1">
                  오버레이 모드
                </div>
                <div className="text-xs text-amber-700">
                  헤더에서 도구를 선택하면 좌측 상단에 요소가 생성됩니다
                </div>
                <div className="text-xs text-amber-600 mt-1">
                  드래그로 이동 • 크기조절 가능 • 휴지통 아이콘으로 삭제
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

PDFWorkspace.displayName = 'PDFWorkspace';

export default PDFWorkspace;
