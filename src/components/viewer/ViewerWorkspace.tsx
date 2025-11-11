/*
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/pdf';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { saveAs } from 'file-saver';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import NotoUrl from '/fonts/NotoSansKR-Regular.ttf?url';

// ===== Types =====
type RenderTaskType = { promise: Promise<unknown>; cancel: () => void };
type OverlayType =
  | 'circleslash'
  | 'textbox'
  | 'checkbox'
  | 'calendar'
  | 'signature';

interface OverlayItem {
  uid: string;
  id: string;
  type: OverlayType;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  page: number; // 논리 페이지 번호 (1-based)
  value: string;
}

type Attachment =
  | {
      type: 'text';
      text: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      type: 'image';
      src: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      type: 'video';
      src: string;
      x: number;
      y: number;
      width: number;
      height: number;
      autoplay?: boolean;
      loop?: boolean;
      muted?: boolean;
      controls?: boolean;
    };

interface LogicalPage {
  page: number;
  width: number;
  height: number;
  isChange?: 'Y' | 'N';
  components?: any[];
  pdfPageNo?: number; // 1-based 실제 PDF 페이지, <=0 또는 생략이면 가상페이지
  attachments?: Attachment[];
}

// ===== Consts =====
const BASE_W = 720;
const BASE_H = 1020;
const isSquareType = (t: OverlayType) =>
  t === 'checkbox' || t === 'circleslash';

// 뷰어/출력 동기화: 텍스트박스 글꼴 크기(px) → PDF(pt)
const TEXTBOX_FONT_PX = 12;
const PX_TO_PT = 0.75; // 1px ≈ 0.75pt

// 공통 테두리(달력/텍스트박스/체크박스) 스타일
const BOX_BORDER_COLOR = rgb(0.6, 0.6, 0.6);
const BOX_BORDER_W = 0.5;

// PDF 페이지를 BASE_W x BASE_H 안에 Aspect-Fit
const getPageFit = (viewportW: number, viewportH: number) => {
  const s = Math.min(BASE_W / viewportW, BASE_H / viewportH);
  const drawW = viewportW * s;
  const drawH = viewportH * s;
  const offsetX = (BASE_W - drawW) / 2;
  const offsetY = (BASE_H - drawH) / 2;
  return { s, drawW, drawH, offsetX, offsetY };
};

export default function ViewerWorkspace() {
  // ===== PDF state =====
  const [file, setFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfNumPages, setPdfNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1); // 논리 페이지 기준
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTaskType | null>(null);

  // ===== meta / overlays / logical pages =====
  const [meta, setMeta] = useState<{
    creationDate: string;
    user: string;
    department: string;
  }>(() => ({ creationDate: '', user: '', department: '' }));
  const [overlays, setOverlays] = useState<OverlayItem[]>([]);
  const [vPages, setVPages] = useState<LogicalPage[] | null>(null); // JSON에 정의된 논리 페이지 배열

  // ===== UI scale (visual only) =====
  const [pageScale, setPageScale] = useState(1);
  const [debugFrame, setDebugFrame] = useState(false);

  // Aspect-Fit 결과를 state로 관리
  const [fit, setFit] = useState({
    drawW: BASE_W,
    drawH: BASE_H,
    offsetX: 0,
    offsetY: 0,
  });

  //  현재 페이지 카드(프레임) 크기: 가로/세로 자동 전환용
  const [pageBox, setPageBox] = useState<{ w: number; h: number }>({
    w: BASE_W,
    h: BASE_H,
  });
  //  페이지별 해상도 기록(JSON 저장 시 사용)
  const [pageBoxByPage, setPageBoxByPage] = useState<
    Record<number, { w: number; h: number }>
  >({});

  const totalPages = vPages && vPages.length > 0 ? vPages.length : pdfNumPages;

  // 헤더/푸터 ref (높이 계산용)
  const headerRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);

  // ====== 전역 스크롤 제거 ======
  useLayoutEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlH = html.style.height;
    const prevBodyH = body.style.height;
    const prevBodyM = body.style.margin;
    const prevBodyOv = body.style.overflow;

    html.style.height = '100%';
    body.style.height = '100%';
    body.style.margin = '0';
    body.style.overflow = 'hidden';

    return () => {
      html.style.height = prevHtmlH;
      body.style.height = prevBodyH;
      body.style.margin = prevBodyM;
      body.style.overflow = prevBodyOv;
    };
  }, []);

  // worker
  useEffect(() => {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerSrc;
  }, []);

  // load pdf
  useEffect(() => {
    if (!file) {
      setPdfDoc(null);
      setPdfNumPages(0);
      setCurrentPage(1);
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const arrayBuffer = reader.result as ArrayBuffer;

      const tryLoad = async (withCMap: boolean) => {
        const loadingTask = (pdfjsLib as any).getDocument(
          withCMap
            ? {
                data: arrayBuffer,
                cMapUrl: '/pdfjs/cmaps/',
                cMapPacked: true,
              }
            : { data: arrayBuffer }
        );
        const doc: PDFDocumentProxy = await loadingTask.promise;
        setPdfDoc(doc);
        setPdfNumPages(doc.numPages);
        setCurrentPage(1);
        // PDF만 새로 연 경우, 이전 JSON 논리페이지/프레임 캐시 리셋
        setVPages(null);
        setPageBoxByPage({});
      };

      try {
        await tryLoad(true);
      } catch (e) {
        console.warn('[ViewerWorkspace] PDF load with CMap failed, retry', e);
        await tryLoad(false);
      }
    };
    reader.readAsArrayBuffer(file);
  }, [file]);

  // render current logical page
  useEffect(() => {
    if (!pdfDoc) return;

    const render = async () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch (e) {
          console.warn('[ViewerWorkspace] cancel render task failed', e);
        }
        renderTaskRef.current = null;
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // ===== 논리/실제 페이지 모드 판정 =====
      const hasVP = Array.isArray(vPages) && vPages.length > 0;
      const lp = hasVP ? vPages![currentPage - 1] : undefined;
      const mappedNo =
        lp && typeof lp.pdfPageNo === 'number' && lp.pdfPageNo > 0
          ? Math.min(Math.max(1, lp.pdfPageNo), pdfNumPages)
          : null;
      const isVirtual = hasVP && !mappedNo;
      const realNo =
        mappedNo ?? Math.min(Math.max(currentPage, 1), pdfDoc.numPages);

      const dpr = window.devicePixelRatio || 1;

      if (!isVirtual) {
        // === 실제 PDF 페이지 렌더 ===
        const page: PDFPageProxy = await pdfDoc.getPage(realNo);
        const viewport = page.getViewport({ scale: 1 });

        const isLandscape = viewport.width > viewport.height;
        const BW = isLandscape ? BASE_H : BASE_W;
        const BH = isLandscape ? BASE_W : BASE_H;
        setPageBox({ w: BW, h: BH });
        setPageBoxByPage(prev => ({
          ...prev,
          [currentPage]: { w: BW, h: BH },
        }));

        const { s, drawW, drawH, offsetX, offsetY } = getPageFit(
          viewport.width,
          viewport.height
        );
        setFit({ drawW, drawH, offsetX, offsetY });

        canvas.style.width = `${BW}px`;
        canvas.style.height = `${BH}px`;
        canvas.width = Math.floor(BW * dpr);
        canvas.height = Math.floor(BH * dpr);

        const task = (page as any).render({
          canvasContext: ctx as any,
          viewport,
          transform: [s * dpr, 0, 0, s * dpr, offsetX * dpr, offsetY * dpr],
        }) as any;
        renderTaskRef.current = task as RenderTaskType;
        try {
          await task.promise;
        } catch (e) {
          console.warn('[ViewerWorkspace] render task failed', e);
        } finally {
          renderTaskRef.current = null;
        }
      } else {
        // === 가상 페이지 렌더 ===
        const W = lp?.width || BASE_W;
        const H = lp?.height || BASE_H;
        const isLandscape = W > H;
        const BW = isLandscape ? BASE_H : BASE_W;
        const BH = isLandscape ? BASE_W : BASE_H;
        setPageBox({ w: BW, h: BH });
        setPageBoxByPage(prev => ({
          ...prev,
          [currentPage]: { w: BW, h: BH },
        }));

        // 가상 페이지는 프레임 전체가 draw 영역
        setFit({ drawW: BW, drawH: BH, offsetX: 0, offsetY: 0 });

        canvas.style.width = `${BW}px`;
        canvas.style.height = `${BH}px`;
        canvas.width = Math.floor(BW * dpr);
        canvas.height = Math.floor(BH * dpr);

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, BW, BH);
        ctx.restore();
      }
    };

    void render();
    const onResize = () => void render();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch (e) {
          console.warn('[ViewerWorkspace] cancel on cleanup failed', e);
        }
        renderTaskRef.current = null;
      }
    };
  }, [pdfDoc, currentPage, vPages, pdfNumPages]);

  // ===== 파일/JSON input =====
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfFileInputRef = useRef<HTMLInputElement | null>(null);
  const triggerOpenPdf = () => pdfFileInputRef.current?.click();
  const triggerOpenJson = () => jsonFileInputRef.current?.click();

  const onPickJson: React.ChangeEventHandler<HTMLInputElement> = async e => {
    const jf = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!jf) return;
    try {
      const txt = await jf.text();
      const obj = JSON.parse(txt);
      if (!Array.isArray(obj?.pages)) {
        alert('올바른 JSON 포맷이 아닙니다.');
        return;
      }

      // 메타 복원
      const creationDate = String(obj.creationDate || '');
      const user = String(obj.user || '');
      const department = String(obj.department || '');
      setMeta({ creationDate, user, department });

      // 논리 페이지 복원
      const lp: LogicalPage[] = (obj.pages as any[]).map((p, i) => ({
        page: Number(p.page) || i + 1,
        width: Number(p.width) || BASE_W,
        height: Number(p.height) || BASE_H,
        isChange: p.isChange === 'Y' ? 'Y' : 'N',
        components: p.components || [],
        pdfPageNo: typeof p.pdfPageNo === 'number' ? p.pdfPageNo : undefined,
        attachments: Array.isArray(p.attachments) ? p.attachments : [],
      }));
      setVPages(lp);
      setCurrentPage(1);

      // 오버레이 복원 (값 포함)
      const restored: OverlayItem[] = [];
      lp.forEach(pg => {
        const W = pg.width || BASE_W;
        const H = pg.height || BASE_H;
        (pg.components || []).forEach((c: any) => {
          const xPct =
            typeof c.xPct === 'number' ? c.xPct : (c.x as number) / W;
          const yPct =
            typeof c.yPct === 'number' ? c.yPct : (c.y as number) / H;
          const wPct =
            typeof c.wPct === 'number'
              ? c.wPct
              : ((c.width as number) || 0) / W;
          const hPct =
            typeof c.hPct === 'number'
              ? c.hPct
              : ((c.height as number) || 0) / H;
          restored.push({
            uid: `${c.type}-${Date.now()}-${Math.random()}`,
            id: String(c.id ?? '') || `${c.type}`,
            type: (c.type as OverlayType) || 'textbox',
            xPct: Math.max(0, Math.min(1, xPct)),
            yPct: Math.max(0, Math.min(1, yPct)),
            wPct: Math.max(0.01, Math.min(1, wPct)),
            hPct: Math.max(0.01, Math.min(1, hPct)),
            page: pg.page,
            value: typeof c.value === 'string' ? c.value : '',
          });
        });
      });
      setOverlays(restored);

      // 프레임 캐시 복원
      const pb: Record<number, { w: number; h: number }> = {};
      lp.forEach(p => {
        pb[p.page] = { w: p.width || BASE_W, h: p.height || BASE_H };
      });
      setPageBoxByPage(pb);
    } catch (err) {
      console.error(err);
      alert('JSON 로드 중 오류가 발생했습니다.');
    }
  };

  // ===== value handlers =====
  const setCheckbox = (uid: string, checked: boolean) =>
    setOverlays(prev =>
      prev.map(o => (o.uid === uid ? { ...o, value: checked ? 'y' : 'n' } : o))
    );

  const cycleCircle = (uid: string) =>
    setOverlays(prev =>
      prev.map(o => {
        if (o.uid !== uid) return o;
        const order = ['', '◯', '⌀', 'N/A'];
        const idx = order.indexOf(o.value);
        return { ...o, value: order[(idx + 1 + order.length) % order.length] };
      })
    );

  const setText = (uid: string, text: string) =>
    setOverlays(prev =>
      prev.map(o => (o.uid === uid ? { ...o, value: text } : o))
    );

  const setDate = (uid: string, date: string) =>
    setOverlays(prev =>
      prev.map(o => (o.uid === uid ? { ...o, value: date } : o))
    );

  const setSignature = (uid: string) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/!*';
    input.onchange = e => {
      const f = (e.currentTarget as HTMLInputElement).files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () =>
        setOverlays(prev =>
          prev.map(o =>
            o.uid === uid ? { ...o, value: String(reader.result || '') } : o
          )
        );
      reader.readAsDataURL(f);
    };
    input.click();
  };

  // ===== JSON 저장 (값 포함, 페이지별 해상도 반영) =====
  const buildFilledJson = () => {
    if (!pdfDoc) return null;
    const now = new Date();
    const z = (n: number) => String(n).padStart(2, '0');
    const creationDate = `${now.getFullYear()}-${z(
      now.getMonth() + 1
    )}-${z(now.getDate())} ${z(now.getHours())}:${z(
      now.getMinutes()
    )}:${z(now.getSeconds())}`;

    const pages: LogicalPage[] =
      vPages && vPages.length > 0
        ? vPages
        : Array.from({ length: pdfNumPages }, (_, i) => ({
            page: i + 1,
            width: pageBoxByPage[i + 1]?.w || BASE_W,
            height: pageBoxByPage[i + 1]?.h || BASE_H,
            pdfPageNo: i + 1,
            attachments: [],
          }));

    const out: any = {
      creationDate,
      user: meta.user,
      department: meta.department,
      pdfInfo: {
        totalPages,
        canvasWidth: BASE_W,
        canvasHeight: BASE_H,
      },
      pages: [] as any[],
    };

    pages.forEach(pg => {
      const PB = pageBoxByPage[pg.page] || {
        w: pg.width || BASE_W,
        h: pg.height || BASE_H,
      };
      const items = overlays.filter(o => o.page === pg.page);
      out.pages.push({
        page: pg.page,
        width: PB.w,
        height: PB.h,
        isChange: items.length > 0 ? 'Y' : 'N',
        pdfPageNo: pg.pdfPageNo ?? -1,
        attachments: pg.attachments || [],
        components: items.map(o => ({
          id: o.id,
          type: o.type,
          x: Math.round(o.xPct * PB.w),
          y: Math.round(o.yPct * PB.h),
          width: Math.round(o.wPct * PB.w),
          height: Math.round(o.hPct * PB.h),
          xPct: o.xPct,
          yPct: o.yPct,
          wPct: o.wPct,
          hPct: o.hPct,
          value: String(o.value || ''),
        })),
      });
    });
    return out;
  };

  const saveJsonWithValues = () => {
    const data = buildFilledJson();
    if (!data) return;
    saveAs(
      new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      }),
      `filled_${new Date().toISOString().slice(0, 10)}.json`
    );
  };

  // ===== PDF 저장 (pct→page coords) =====
  const saveFormattedPDF = async () => {
    if (!pdfDoc || !file) {
      alert('PDF 파일이 로드되지 않았습니다.');
      return;
    }
    const defaultFileName = `formatted_${file.name.replace(
      /\.pdf$/i,
      ''
    )}_${new Date().toISOString().split('T')[0]}`;
    const fileName = prompt(
      '서식화된 PDF 파일명을 입력하세요 (확장자 제외):',
      defaultFileName
    );
    if (!fileName) return;

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDocLib = await PDFDocument.load(arrayBuffer);
      pdfDocLib.registerFontkit(fontkit);

      //  전체 임베드(서브셋 끔)
      let unicodeFont: any | undefined;
      try {
        const res = await fetch(NotoUrl);
        if (!res.ok) throw new Error(`Noto fetch ${res.status}`);
        const bytes = new Uint8Array(await res.arrayBuffer());
        unicodeFont = await pdfDocLib.embedFont(bytes, { subset: false });
      } catch (e) {
        console.warn('Noto 임베드 실패 — pdf-lib 기본 폰트로 진행', e);
      }

      const data = buildFilledJson();
      if (!data) return;

      for (const pg of data.pages as any[]) {
        // 가상 페이지는 PDF에 만들지 않음(요구 시 addPage로 확장 가능)
        const realNo =
          typeof pg.pdfPageNo === 'number' && pg.pdfPageNo > 0
            ? pg.pdfPageNo
            : null;
        if (!realNo) continue;

        const page = pdfDocLib.getPage(realNo - 1);
        const pageW = page.getWidth();
        const pageH = page.getHeight();
        if (debugFrame)
          page.drawRectangle({
            x: 0,
            y: 0,
            width: pageW,
            height: pageH,
            borderColor: rgb(1, 0, 0),
            borderWidth: 1,
          });

        for (const c of pg.components as any[]) {
          const w = c.wPct * pageW;
          const h = c.hPct * pageH;
          const x = c.xPct * pageW;
          const y = pageH - (c.yPct * pageH + h);

          switch (c.type) {
            case 'textbox': {
              page.drawRectangle({
                x,
                y,
                width: w,
                height: h,
                borderColor: BOX_BORDER_COLOR,
                borderWidth: BOX_BORDER_W,
              });
              const txt = String(c.value ?? '');
              if (txt) {
                const size = TEXTBOX_FONT_PX * PX_TO_PT;
                const lineHeight = size * 1.25;
                const padding = 0;
                const maxWidth = Math.max(4, w - padding * 2);

                const wrapWidth = (s: string) =>
                  unicodeFont
                    ? unicodeFont.widthOfTextAtSize(s, size)
                    : s.length * size * 0.6;

                const wrapLines = (text: string) => {
                  const out: string[] = [];
                  const paragraphs = text.replace(/\r\n?/g, '\n').split('\n');
                  for (const p of paragraphs) {
                    if (p === '') {
                      out.push('');
                      continue;
                    }
                    const words = /\s/.test(p) ? p.split(/\s+/) : Array.from(p);
                    let line = '';
                    for (const token of words) {
                      const test = line
                        ? line + (words === (p as any) ? '' : ' ') + token
                        : token;
                      const width = wrapWidth(test);
                      if (width <= maxWidth) {
                        line = test;
                      } else {
                        if (line) out.push(line);
                        if (token.length > 1 && words !== (p as any)) {
                          let chunk = '';
                          for (const ch of token) {
                            const t = chunk + ch;
                            if (wrapWidth(t) <= maxWidth) chunk = t;
                            else {
                              if (chunk) out.push(chunk);
                              chunk = ch;
                            }
                          }
                          line = chunk;
                        } else {
                          line = token;
                        }
                      }
                    }
                    if (line) out.push(line);
                  }
                  return out;
                };

                const lines = wrapLines(txt);
                const totalH = lines.length * lineHeight;
                const baseY = y + (h - totalH) / 2 + (lineHeight - size) * 0.5;
                lines.forEach((line: string, i: number) => {
                  page.drawText(line, {
                    x: x + padding,
                    y: baseY + (lines.length - 1 - i) * lineHeight,
                    size,
                    font: unicodeFont,
                    color: rgb(0, 0, 0),
                  });
                });
              }
              break;
            }

            case 'checkbox': {
              const s = Math.min(w, h);
              const ix = x;
              const iy = y + (h - s);
              page.drawRectangle({
                x: ix,
                y: iy,
                width: s,
                height: s,
                borderColor: BOX_BORDER_COLOR,
                borderWidth: BOX_BORDER_W,
              });
              const checked = String(c.value || '').toLowerCase() === 'y';
              if (checked) {
                const t = Math.max(1, s * 0.16);
                const x1 = ix + s * 0.26;
                const y1 = iy + s * 0.56;
                const x2 = ix + s * 0.46;
                const y2 = iy + s * 0.34;
                const x3 = ix + s * 0.78;
                const y3 = iy + s * 0.7;
                page.drawLine({
                  start: { x: x1, y: y1 },
                  end: { x: x2, y: y2 },
                  thickness: t,
                  color: rgb(0, 0, 0),
                });
                page.drawLine({
                  start: { x: x2, y: y2 },
                  end: { x: x3, y: y3 },
                  thickness: t,
                  color: rgb(0, 0, 0),
                });
              }
              break;
            }

            case 'circleslash': {
              const s = Math.min(w, h);
              const ix = x;
              const iy = y + (h - s);
              const margin = s * 0.14;
              const cx = ix + s / 2;
              const cy = iy + s / 2;
              const r = (s - margin * 2) / 2;
              const v = String(c.value || '').trim();
              if (v === 'N/A') {
                const size = Math.min(18, s * 0.45);
                page.drawText('N/A', {
                  x: cx - size * 1.0,
                  y: cy - size * 0.35,
                  size,
                  font: unicodeFont,
                  color: rgb(0, 0, 0),
                });
                break;
              }
              if (v === '') break;
              const tCircle = Math.max(1, s * 0.09);
              page.drawCircle({
                x: cx,
                y: cy,
                size: r,
                borderColor: rgb(0, 0, 0),
                borderWidth: tCircle,
              });
              if (v === '⌀') {
                const tSlash = Math.max(1, s * 0.12);
                const k = Math.SQRT1_2;
                const px = r * k;
                const py = r * k;
                const xStart = cx + px;
                const yStart = cy + py;
                const xEnd = cx - px;
                const yEnd = cy - py;
                page.drawLine({
                  start: { x: xStart, y: yStart },
                  end: { x: xEnd, y: yEnd },
                  thickness: tSlash,
                  color: rgb(0, 0, 0),
                });
              }
              break;
            }

            case 'calendar': {
              page.drawRectangle({
                x,
                y,
                width: w,
                height: h,
                borderColor: BOX_BORDER_COLOR,
                borderWidth: BOX_BORDER_W,
              });
              const txt = String(c.value || '');
              if (txt) {
                const size = Math.min(12, h * 0.6);
                page.drawText(txt, {
                  x: x + 2,
                  y: y + (h - size) / 2,
                  size,
                  font: unicodeFont,
                  color: rgb(0, 0, 0),
                });
              }
              break;
            }

            case 'signature': {
              page.drawRectangle({
                x,
                y,
                width: w,
                height: h,
                borderColor: BOX_BORDER_COLOR,
                borderWidth: BOX_BORDER_W,
              });
              const val = String(c.value || '');
              if (val.startsWith('data:image/')) {
                const res = await fetch(val);
                const imgBytes = new Uint8Array(await res.arrayBuffer());
                const img = val.startsWith('data:image/png')
                  ? await pdfDocLib.embedPng(imgBytes)
                  : await pdfDocLib.embedJpg(imgBytes);
                const { width: iw, height: ih } = img.size();
                const pad = Math.max(2, Math.min(8, Math.min(w, h) * 0.05));
                const maxW = Math.max(1, w - pad * 2);
                const maxH = Math.max(1, h - pad * 2);
                const sImg = Math.min(maxW / iw, maxH / ih);
                const dw = iw * sImg;
                const dh = ih * sImg;
                const dx = x + (w - dw) / 2;
                const dy = y + (h - dh) / 2;
                page.drawImage(img, {
                  x: dx,
                  y: dy,
                  width: dw,
                  height: dh,
                });
              } else {
                const size = Math.min(12, h * 0.5);
                page.drawText('서명 없음', {
                  x: x + 2,
                  y: y + (h - size) / 2,
                  size,
                  font: unicodeFont,
                  color: rgb(0.2, 0.2, 0.2),
                });
              }
              break;
            }
          }
        }
      }

      const bytes = await pdfDocLib.save();
      saveAs(new Blob([bytes], { type: 'application/pdf' }), `${fileName}.pdf`);
      const json = buildFilledJson();
      if (json)
        saveAs(
          new Blob([JSON.stringify(json, null, 2)], {
            type: 'application/json',
          }),
          `${fileName}_overlays.json`
        );
      alert(
        `서식화된 PDF와 JSON이 저장되었습니다:\n- ${fileName}.pdf\n- ${fileName}_overlays.json`
      );
    } catch (e) {
      console.error(e);
      alert('PDF 서식화 중 오류가 발생했습니다.');
    }
  };

  // ===== 헤더/푸터 높이 기준으로 스케일 계산 =====
  const recalcScale = () => {
    const hH = headerRef.current?.offsetHeight ?? 0;
    const fH = footerRef.current?.offsetHeight ?? 0;
    const verticalPadding = 16 * 2;
    const availableH = window.innerHeight - hH - fH - verticalPadding - 2;
    const availableW = window.innerWidth - 16 * 2;
    const sH = availableH / pageBox.h;
    const sW = availableW / pageBox.w;
    setPageScale(Math.min(1, Math.max(0.1, Math.min(sH, sW))));
  };

  useLayoutEffect(() => {
    recalcScale();
    requestAnimationFrame(recalcScale);
  }, []);

  useEffect(() => {
    const onResize = () => recalcScale();
    window.addEventListener('resize', onResize);

    const ro = new ResizeObserver(() => recalcScale());
    if (headerRef.current) ro.observe(headerRef.current);
    if (footerRef.current) ro.observe(footerRef.current);

    recalcScale();
    requestAnimationFrame(recalcScale);

    return () => {
      window.removeEventListener('resize', onResize);
      ro.disconnect();
    };
  }, [pdfDoc, currentPage, pageBox]);

  // ===== overlay DOM 렌더 =====
  const renderOverlay = (ov: OverlayItem) => {
    switch (ov.type) {
      case 'textbox':
        return (
          <textarea
            value={ov.value}
            onChange={e => {
              const el = e.currentTarget;
              const prev = ov.value;
              const next = el.value;
              if (el.scrollHeight > el.clientHeight) {
                el.value = prev;
                return;
              }
              setText(ov.uid, next);
            }}
            rows={3}
            style={{
              width: '100%',
              height: '100%',
              border: '1px solid #aaa',
              borderRadius: 0,
              padding: 0,
              resize: 'none',
              overflow: 'hidden',
              boxSizing: 'border-box',
              fontSize: `${TEXTBOX_FONT_PX}px`,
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
              setCheckbox(ov.uid, (e.currentTarget as HTMLInputElement).checked)
            }
            style={{ width: '80%', height: '80%', cursor: 'pointer' }}
          />
        );
      }
      case 'circleslash':
        return (
          <button
            onClick={() => cycleCircle(ov.uid)}
            title="'', ◯, ⌀, N/A 순환"
            style={{ padding: '2px 6px' }}
          >
            {ov.value || '공란'}
          </button>
        );
      case 'calendar':
        return (
          <input
            type="date"
            value={ov.value}
            onChange={e =>
              setDate(ov.uid, (e.currentTarget as HTMLInputElement).value)
            }
            style={{ width: '96%', height: '80%' }}
          />
        );
      case 'signature':
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {ov.value?.startsWith('data:image/') ? (
              <img
                src={ov.value}
                alt="서명"
                aria-hidden="true"
                style={{ maxWidth: '70%', maxHeight: '70%' }}
              />
            ) : (
              <span style={{ fontSize: 12, color: '#666' }}>서명 없음</span>
            )}
            <button
              onClick={() => setSignature(ov.uid)}
              style={{ fontSize: 12 }}
              type="button"
            >
              업로드
            </button>
          </div>
        );
      default:
        return <div />;
    }
  };

  const pdfInputAccept = 'application/pdf,.pdf';
  const jsonInputAccept = '.json,application/json';

  // ===== 스타일 =====
  const headerStyle: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    padding: '4px 12px',
    borderBottom: '1px solid #e0e0e0',
    background: '#fafafa',
    minHeight: 40,
    fontSize: 13,
    justifyContent: 'space-between',
  };

  const footerStyle: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    padding: '4px 12px',
    borderTop: '1px solid #e0e0e0',
    background: '#fafafa',
    minHeight: 44,
    gap: 8,
    fontSize: 12,
  };

  const btn: CSSProperties = {
    padding: '4px 8px',
    borderRadius: 4,
    border: '1px solid #ddd',
    background: '#fff',
    fontSize: 12,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  };

  const primaryBtn: CSSProperties = {
    ...btn,
    background: '#2563eb',
    borderColor: '#1d4ed8',
    color: '#fff',
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        background: '#f5f5f5',
      }}
    >
      {/!* 얇은 헤더 (에디터처럼 최소 높이) *!/}
      <div ref={headerRef} style={headerStyle}>
        <div style={{ fontWeight: 500 }}>PDF Viewer</div>
        <div style={{ fontSize: 11, color: '#666' }}>
          페이지: {currentPage} / {totalPages || 0}
        </div>
      </div>

      {/!* 메인 영역 *!/}
      <div
        style={{
          flex: 1,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'flex-start',
          padding: 16,
          overflow: 'hidden',
        }}
      >
        {pdfDoc && (
          <div
            style={{
              width: pageBox.w,
              height: pageBox.h,
              transform: `scale(${pageScale})`,
              transformOrigin: 'top center',
              position: 'relative',
              background: '#fff',
              borderRadius: 8,
              border: '1px solid #e0e0e0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
            }}
          >
            <canvas
              ref={canvasRef}
              style={{
                width: '100%',
                height: '100%',
                display: 'block',
                borderRadius: 8,
              }}
            />

            {/!* 오버레이 (Aspect-Fit 영역 안에서) *!/}
            <div
              style={{
                position: 'absolute',
                left: fit.offsetX,
                top: fit.offsetY,
                width: fit.drawW,
                height: fit.drawH,
              }}
            >
              {overlays
                .filter(o => o.page === currentPage)
                .map(ov => {
                  const w = Math.round(ov.wPct * fit.drawW);
                  const h = Math.round(ov.hPct * fit.drawH);
                  const x = Math.round(ov.xPct * fit.drawW);
                  const y = Math.round(ov.yPct * fit.drawH);
                  const size = isSquareType(ov.type)
                    ? Math.min(w, h)
                    : undefined;
                  return (
                    <div
                      key={ov.uid}
                      style={{
                        position: 'absolute',
                        left: x,
                        top: y,
                        width: size ?? w,
                        height: size ?? h,
                        boxSizing: 'border-box',
                      }}
                    >
                      {renderOverlay(ov)}
                    </div>
                  );
                })}

              {/!* 가상 페이지의 attachments 미리보기 (텍스트 + 이미지 + 비디오) *!/}
              {(() => {
                const lp = vPages?.[currentPage - 1];
                if (!lp?.attachments?.length) return null;
                const sx = fit.drawW / (lp.width || pageBox.w);
                const sy = fit.drawH / (lp.height || pageBox.h);
                return (
                  <>
                    {lp.attachments.map((a, idx) => {
                      const left = Math.round((a.x || 0) * sx);
                      const top = Math.round((a.y || 0) * sy);
                      const width = Math.round((a.width || 0) * sx);
                      const height = Math.round((a.height || 0) * sy);

                      if (a.type === 'image') {
                        return (
                          <div
                            key={`att-${idx}`}
                            style={{
                              position: 'absolute',
                              left,
                              top,
                              width,
                              height,
                            }}
                          >
                            <img
                              src={a.src}
                              alt="attachment"
                              style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'contain',
                                display: 'block',
                              }}
                            />
                          </div>
                        );
                      }

                      if (a.type === 'video') {
                        const v: any = a;
                        return (
                          <div
                            key={`att-${idx}`}
                            style={{
                              position: 'absolute',
                              left,
                              top,
                              width,
                              height,
                            }}
                          >
                            <video
                              src={v.src}
                              width={width}
                              height={height}
                              controls={v.controls ?? true}
                              autoPlay={v.autoplay ?? false}
                              loop={v.loop ?? false}
                              muted={v.muted ?? true}
                              style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'contain',
                                display: 'block',
                                borderRadius: 4,
                              }}
                            />
                          </div>
                        );
                      }

                      return (
                        <div
                          key={`att-${idx}`}
                          style={{
                            position: 'absolute',
                            left,
                            top,
                            width,
                            height,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-start',
                            color: '#333',
                            fontSize: 14,
                          }}
                        >
                          {'text' in a ? a.text : ''}
                        </div>
                      );
                    })}
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </div>

      {/!* 얇은 푸터: 에디터처럼 버튼/네비 하단 배치 *!/}
      <div ref={footerRef} style={footerStyle}>
        <button style={btn} onClick={triggerOpenPdf}>
          PDF 열기
        </button>
        <input
          ref={pdfFileInputRef}
          type="file"
          accept={pdfInputAccept}
          style={{ display: 'none' }}
          onChange={e => {
            const f = e.currentTarget.files?.[0] ?? null;
            (e.currentTarget as HTMLInputElement).value = '';
            setFile(f);
            setOverlays([]);
          }}
        />

        <button style={btn} onClick={triggerOpenJson} disabled={!pdfDoc}>
          서식 불러오기(JSON)
        </button>
        <input
          ref={jsonFileInputRef}
          type="file"
          accept={jsonInputAccept}
          style={{ display: 'none' }}
          onChange={onPickJson}
        />

        <button
          style={primaryBtn}
          onClick={saveJsonWithValues}
          disabled={!pdfDoc || overlays.length === 0}
        >
          값 포함 JSON 저장
        </button>
        <button
          style={btn}
          onClick={saveFormattedPDF}
          disabled={!file || overlays.length === 0}
        >
          PDF 서식 저장
        </button>

        <button
          style={btn}
          onClick={() => setDebugFrame(v => !v)}
          disabled={!pdfDoc}
        >
          {debugFrame ? '디버그 ON' : '디버그 OFF'}
        </button>

        <div
          style={{
            marginLeft: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <button
            style={btn}
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
          >
            ◀
          </button>
          <span style={{ minWidth: 70, textAlign: 'center' }}>
            {currentPage} / {totalPages || 0}
          </span>
          <button
            style={btn}
            onClick={() =>
              setCurrentPage(p => Math.min(totalPages || 1, p + 1))
            }
            disabled={currentPage >= totalPages}
          >
            ▶
          </button>
          <input
            type="range"
            min={1}
            max={Math.max(1, totalPages)}
            value={currentPage}
            onChange={e => setCurrentPage(Number(e.currentTarget.value))}
          />
        </div>
      </div>
    </div>
  );
}
*/
