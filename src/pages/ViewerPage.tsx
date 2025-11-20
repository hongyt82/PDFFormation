// src/pages/ViewerPage.tsx
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { BaseLayout } from '../components/layout/BaseLayout';
import { ViewerHeader } from '../components/viewer/ViewerHeader';
import { ViewerFooter } from '../components/viewer/ViewerFooter';
import {
  PDFWorkspace,
  type PDFWorkspaceHandle,
} from '../components/editor/PDFWorkspace';
import { PDF_BOUNDARY } from '../lib/boundaryUtils';
import type { TemplateDoc, OverlayItem } from '../types';
import { BASE_PAGE_WIDTH } from '../constants/pageSize';

const BASE_W = BASE_PAGE_WIDTH;
const BASE_H = Math.round((PDF_BOUNDARY.height / PDF_BOUNDARY.width) * BASE_W);

export function ViewerPage() {
  const [currentFile, setCurrentFile] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<string | undefined>();
  const [fileUrl, setFileUrl] = useState<string>('/sample_pdf/sample-1mb.pdf');

  const [zoomLevel, setZoomLevel] = useState(100);
  const [pageScale, setPageScale] = useState(1);

  const [vPages, setVPages] = useState<TemplateDoc['pages']>([]);
  const [overlaysByPage, setOverlaysByPage] = useState<
    Record<number, OverlayItem[]>
  >({});

  // PDFWorkspace의 현재 페이지/총 페이지를 받아서 Footer에 보여줄 용도
  const [pageInfo, setPageInfo] = useState({ currentPage: 1, totalPages: 0 });

  const wsRef = useRef<PDFWorkspaceHandle | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const centerRef = useRef<HTMLDivElement | null>(null);

  // const totalPages = pageInfo.totalPages;

  // 👉 에디터에서 쓰던 것과 동일한 스케일 계산 로직
  const recalcScale = useCallback(() => {
    const headerH = headerRef.current?.offsetHeight ?? 0;
    const footerH = footerRef.current?.offsetHeight ?? 0;
    const centerW = centerRef.current?.offsetWidth ?? window.innerWidth;

    const verticalPadding = 24;
    const horizontalPadding = 32;

    const availableH = window.innerHeight - headerH - footerH - verticalPadding;
    const availableW = centerW - horizontalPadding;

    const sH = availableH / BASE_H;
    const sW = availableW / BASE_W;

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

    // 첫 프레임 한 번 더 보정
    requestAnimationFrame(() => recalcScale());

    return () => {
      window.removeEventListener('resize', onResize);
      ro.disconnect();
    };
  }, [recalcScale]);

  // 줌
  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 10, 100));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 10, 25));

  // 페이지 이동은 PDFWorkspace의 핸들을 통해 수행
  const handlePrevPage = () => wsRef.current?.goPrevPage();
  const handleNextPage = () => wsRef.current?.goNextPage();
  const handlePageChange = (target: number) => wsRef.current?.goToPage(target);

  return (
    <BaseLayout>
      <div ref={headerRef}>
        <ViewerHeader
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          zoomLevel={zoomLevel}
          onRotate={() => console.log('rotate')}
          onDownload={() => console.log('download')}
          onSearch={() => console.log('search')}
          onPickPdf={f => {
            setCurrentFile(f.name);
            setFileSize(`${(f.size / 1024 / 1024).toFixed(2)} MB`);
            setFileUrl(URL.createObjectURL(f));
          }}
          onPickJson={async f => {
            try {
              const json = JSON.parse(await f.text()) as TemplateDoc;
              setVPages(json.pages || []);
              const map: Record<number, OverlayItem[]> = {};
              (json.pages || []).forEach(pg => {
                const W = pg.width || BASE_W;
                const H = pg.height || BASE_H;
                (pg.components || []).forEach((c, i) => {
                  const xPct =
                    typeof c.xPct === 'number' ? c.xPct : (c.x ?? 0) / W;
                  const yPct =
                    typeof c.yPct === 'number' ? c.yPct : (c.y ?? 0) / H;
                  const wPct =
                    typeof c.wPct === 'number' ? c.wPct : (c.width ?? 0) / W;
                  const hPct =
                    typeof c.hPct === 'number' ? c.hPct : (c.height ?? 0) / H;
                  (map[pg.page] ||= []).push({
                    uid: `${c.type}-${Date.now()}-${Math.random()}`,
                    id: String(c.id ?? `${pg.page}-${i}`),
                    type: c.type ?? 'textbox',
                    page: pg.page,
                    xPct,
                    yPct,
                    wPct,
                    hPct,
                    value: c.value || '',
                  });
                });
              });
              setOverlaysByPage(map);
            } catch (e) {
              console.error('[ViewerPage] JSON 로드 실패', e);
            }
          }}
        />
      </div>

      <div ref={centerRef} className="flex flex-1 overflow-hidden bg-slate-100">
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
              readonly
              scale={pageScale}
              fileUrl={fileUrl}
              overlays={overlaysByPage}
              logicalPages={vPages}
              onPageInfoChange={info => setPageInfo(info)}
            />
          </div>
        </div>
      </div>

      <div ref={footerRef}>
        <ViewerFooter
          currentFile={currentFile}
          fileSize={fileSize}
          currentPage={pageInfo.currentPage}
          totalPages={pageInfo.totalPages}
          onPrevPage={handlePrevPage}
          onNextPage={handleNextPage}
          onPageChange={handlePageChange}
        />
      </div>
    </BaseLayout>
  );
}
