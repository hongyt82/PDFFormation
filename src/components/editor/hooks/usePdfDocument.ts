// src/hooks/usePdfDocument.ts
// [추출] EditorWorkspace 에 있던 PDF 상태 + 로딩 + 렌더링 로직을 분리한 훅

import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/pdf';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';

import { BASE_PAGE_WIDTH, BASE_PAGE_HEIGHT } from '../../../constants/pageSize';

type RenderTaskType = { promise: Promise<unknown>; cancel: () => void };

const FIXED_W = BASE_PAGE_WIDTH;
const FIXED_H = BASE_PAGE_HEIGHT;

// 페이지를 고정 박스(FIXED_W x FIXED_H)에 균일 스케일로 맞추기
function getPageFit(
  viewportW: number,
  viewportH: number,
  BW: number = FIXED_W,
  BH: number = FIXED_H
) {
  const s = Math.min(BW / viewportW, BH / viewportH);
  const drawW = viewportW * s;
  const drawH = viewportH * s;
  return { s, drawW, drawH };
}

export function usePdfDocument() {
  // ✅ PDF 관련 상태/렌더링 로직 (기존 EditorWorkspace 에 있던 부분)
  const [file, setFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTaskType | null>(null);

  const [pageBox, setPageBox] = useState<{ w: number; h: number }>({
    w: FIXED_W,
    h: FIXED_H,
  });
  const [pageBoxByPage, setPageBoxByPage] = useState<
    Record<number, { w: number; h: number }>
  >({});

  // PDF worker 설정
  useEffect(() => {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerSrc;
  }, []);

  // File → PDFDocument 로딩
  useEffect(() => {
    if (!file) {
      setPdfDoc(null);
      setNumPages(0);
      setCurrentPage(1);
      setPageBox({ w: FIXED_W, h: FIXED_H });
      setPageBoxByPage({});
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const arrayBuffer = reader.result as ArrayBuffer;
      const makeData = () => new Uint8Array(arrayBuffer);

      const tryLoad = async (withCMap: boolean) => {
        const data = makeData();
        const loadingTask = (pdfjsLib as any).getDocument(
          withCMap
            ? {
                data,
                cMapUrl: '/pdfjs/cmaps/',
                cMapPacked: true,
              }
            : { data }
        );
        const doc: PDFDocumentProxy = await loadingTask.promise;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setCurrentPage(1);
        setPageBoxByPage({});
      };

      try {
        await tryLoad(true);
      } catch (e) {
        console.warn('[usePdfDocument] load with CMap failed, retry', e);
        try {
          await tryLoad(false);
        } catch (e2) {
          console.error('[usePdfDocument] load failed completely', e2);
        }
      }
    };

    reader.readAsArrayBuffer(file);
  }, [file]);

  // 현재 페이지 렌더링
  useEffect(() => {
    if (!pdfDoc) return;

    const render = async () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch (e) {
          console.warn('[usePdfDocument] cancel renderTask failed', e);
        }
        renderTaskRef.current = null;
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const pageNo = Math.min(Math.max(currentPage, 1), pdfDoc.numPages || 1);
      const page: PDFPageProxy = await pdfDoc.getPage(pageNo);
      const viewport = page.getViewport({ scale: 1 });

      const isLandscape = viewport.width > viewport.height;
      const BW = isLandscape ? FIXED_H : FIXED_W;
      const BH = isLandscape ? FIXED_W : FIXED_H;

      const { s, drawW, drawH } = getPageFit(
        viewport.width,
        viewport.height,
        BW,
        BH
      );

      setPageBox({ w: drawW, h: drawH });
      setPageBoxByPage(prev => ({
        ...prev,
        [pageNo]: { w: drawW, h: drawH },
      }));

      const dpr = window.devicePixelRatio || 1;
      canvas.style.width = `${drawW}px`;
      canvas.style.height = `${drawH}px`;
      canvas.width = Math.floor(drawW * dpr);
      canvas.height = Math.floor(drawH * dpr);

      const task = (page as any).render({
        canvasContext: ctx as any,
        viewport,
        transform: [s * dpr, 0, 0, s * dpr, 0, 0],
      }) as any;

      renderTaskRef.current = task as RenderTaskType;
      try {
        await task.promise;
      } catch (e) {
        console.warn('[usePdfDocument] render task error (ignored)', e);
      } finally {
        renderTaskRef.current = null;
      }
    };

    void render();

    return () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch (e) {
          console.warn('[usePdfDocument] cancel on cleanup failed', e);
        }
        renderTaskRef.current = null;
      }
    };
  }, [pdfDoc, currentPage]);

  const getTotalPages = () => pdfDoc?.numPages ?? numPages;

  const getPageSize = (page?: number) => {
    const p = page ?? currentPage;
    return pageBoxByPage[p] || pageBox;
  };

  const loadPdfFile = (f: File | null) => {
    setFile(f);
  };

  return {
    // 상태
    pdfDoc,
    numPages,
    currentPage,
    setCurrentPage,
    canvasRef,
    pageBox,
    pageBoxByPage,
    // 유틸
    getTotalPages,
    getPageSize,
    // 외부에서 호출하는 진입점
    loadPdfFile,
  };
}
