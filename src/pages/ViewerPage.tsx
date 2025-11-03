import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ViewerHeader } from '../components/viewer/ViewerHeader';

// 에디터와 동일한 프레임
const FRAME_W = 520;
const FRAME_H = 736;

type OverlayType =
  | 'circleslash'
  | 'textbox'
  | 'checkbox'
  | 'calendar'
  | 'signature';

interface OverlayItem {
  id: string;
  type: OverlayType;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  value?: string;
  // px 캐시 (렌더 편의)
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

interface LogicalPage {
  page: number;
  width: number;
  height: number;
  isChange?: 'Y' | 'N';
  pdfPageNo?: number;
  components?: OverlayItem[];
}

function toPxX(pct: number, base = FRAME_W) {
  return Math.round(pct * base);
}
function toPxY(pct: number, base = FRAME_H) {
  return Math.round(pct * base);
}
const isSquare = (t: OverlayType) => t === 'checkbox' || t === 'circleslash';

export default function ViewerPage() {
  const [zoom, setZoom] = useState(100);
  const [pages, setPages] = useState<LogicalPage[]>([]);
  const [page, setPage] = useState(1);

  // JSON 로드
  const handleOpenJson = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json';
    input.onchange = async e => {
      const f = (e.currentTarget as HTMLInputElement).files?.[0];
      if (!f) return;
      const txt = await f.text();
      try {
        const obj = JSON.parse(txt);
        const next: LogicalPage[] = (obj.pages || []).map(
          (p: any, i: number) => {
            const width = Number(p.width) || FRAME_W;
            const height = Number(p.height) || FRAME_H;
            const comps = Array.isArray(p.components) ? p.components : [];
            // px 캐시 주입
            const mapped = comps.map((c: any) => ({
              id: String(
                c.id ?? `ov-${i}-${Math.random().toString(36).slice(2, 8)}`
              ),
              type: (c.type as OverlayType) || 'textbox',
              xPct: Number(c.xPct ?? c.x / width) || 0,
              yPct: Number(c.yPct ?? c.y / height) || 0,
              wPct: Number(c.wPct ?? c.width / width) || 0.1,
              hPct: Number(c.hPct ?? c.height / height) || 0.05,
              value: typeof c.value === 'string' ? c.value : '',
              x: toPxX(Number(c.xPct ?? c.x / width) || 0),
              y: toPxY(Number(c.yPct ?? c.y / height) || 0),
              width: toPxX(Number(c.wPct ?? c.width / width) || 0.1),
              height: toPxY(Number(c.hPct ?? c.height / height) || 0.05),
            }));
            return {
              page: Number(p.page) || i + 1,
              width,
              height,
              isChange: mapped.length > 0 ? 'Y' : 'N',
              pdfPageNo: typeof p.pdfPageNo === 'number' ? p.pdfPageNo : -1,
              components: mapped,
            };
          }
        );
        setPages(next);
        setPage(1);
      } catch {
        alert('JSON 파싱 실패');
      }
    };
    input.click();
  };

  // PDF 열기 버튼(자리표시자)
  const handleOpenPdf = () => {
    alert('간소 뷰어: pdf.js 미연결. JSON으로 값 미리보기를 지원합니다.');
  };

  // 값포함 JSON 저장
  const handleSave = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          { creationDate: new Date().toISOString(), pages },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `viewer_filled_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const current = pages.find(p => p.page === page);
  const overlays = current?.components ?? [];

  const renderOverlay = (ov: OverlayItem) => {
    const w = ov.width ?? toPxX(ov.wPct);
    const h = ov.height ?? toPxY(ov.hPct);
    const x = ov.x ?? toPxX(ov.xPct);
    const y = ov.y ?? toPxY(ov.yPct);
    const size = isSquare(ov.type) ? Math.min(w, h) : undefined;

    switch (ov.type) {
      case 'textbox':
        return (
          <div
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: size ?? w,
              height: size ?? h,
              border: '1px solid #aaa',
              boxSizing: 'border-box',
              fontSize: 12,
              lineHeight: 1.25,
              padding: 2,
              overflow: 'hidden',
              background: '#fff',
            }}
          >
            {(ov.value ?? '').split('\n').map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        );
      case 'checkbox': {
        const checked = (ov.value ?? '').toLowerCase() === 'y';
        return (
          <div
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: size ?? w,
              height: size ?? h,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid #aaa',
              background: '#fff',
            }}
          >
            {checked ? '✔' : ''}
          </div>
        );
      }
      case 'circleslash': {
        const label = ov.value || '';
        return (
          <div style={{ position: 'absolute', left: x, top: y }}>
            <button style={{ padding: '2px 6px', fontSize: 12 }} disabled>
              {label || '공란'}
            </button>
          </div>
        );
      }
      case 'calendar':
        return (
          <div
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: size ?? w,
              height: size ?? h,
              display: 'flex',
              alignItems: 'center',
              padding: 4,
              border: '1px solid #aaa',
              background: '#fff',
              fontSize: 12,
            }}
          >
            {ov.value || 'YYYY-MM-DD'}
          </div>
        );
      case 'signature':
        return (
          <div
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: size ?? w,
              height: size ?? h,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {ov.value?.startsWith('data:image/') ? (
              <img
                src={ov.value}
                alt="signature"
                style={{ maxWidth: '70%', maxHeight: '70%' }}
              />
            ) : (
              <span style={{ fontSize: 12, color: '#666' }}>서명 없음</span>
            )}
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-900">
      <ViewerHeader
        zoomLevel={zoom}
        onZoomIn={() => setZoom(z => Math.min(z + 25, 400))}
        onZoomOut={() => setZoom(z => Math.max(z - 25, 25))}
        onDownload={handleSave}
        onOpenJson={handleOpenJson}
        onOpenPdf={handleOpenPdf}
      />

      <div className="flex-1 w-full grid place-items-center p-4">
        <div
          className="relative bg-white border border-gray-200 shadow-sm rounded"
          style={{
            width: FRAME_W,
            height: FRAME_H,
            transform: `scale(${zoom / 100})`,
            transformOrigin: 'top center',
          }}
        >
          {/* 배경(간단) */}
          <div className="absolute inset-0" />

          {/* 오버레이 렌더 */}
          <div className="absolute inset-0">
            {overlays.map(ov => (
              <React.Fragment key={ov.id}>{renderOverlay(ov)}</React.Fragment>
            ))}
          </div>

          {/* 힌트 */}
          {!pages.length && (
            <div className="absolute inset-0 flex items-center justify-center text-gray-500">
              <div className="bg-white/85 px-4 py-3 rounded-lg border border-gray-200 shadow-sm text-center">
                <div className="text-sm font-medium">
                  JSON을 열어 미리보기를 시작하세요
                </div>
                <div className="text-xs mt-1">
                  (pdf.js 미연결 — 값 포함 미리보기만 지원)
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 간단 페이지 네비게이션 */}
      {pages.length > 0 && (
        <div className="h-12 flex items-center justify-center gap-2 text-white">
          <button
            className="px-3 py-1 rounded bg-slate-700 hover:bg-slate-600"
            onClick={() => setPage(p => Math.max(1, p - 1))}
          >
            ◀
          </button>
          <span className="text-sm">
            {page} / {pages.length}
          </span>
          <button
            className="px-3 py-1 rounded bg-slate-700 hover:bg-slate-600"
            onClick={() => setPage(p => Math.min(pages.length, p + 1))}
          >
            ▶
          </button>
        </div>
      )}
    </div>
  );
}
