// src/pages/ViewerPage.tsx
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useEffect,
} from 'react';
import { BaseLayout } from '../components/layout/BaseLayout';
import { ViewerHeader } from '../components/viewer/ViewerHeader';
import { ViewerFooter } from '../components/viewer/ViewerFooter';
import {
  ViewerWorkspace,
  type ViewerWorkspaceHandle,
} from '../components/viewer/ViewerWorkspace';
import type { ConstraintDoc } from '../types/constraints';
import { PDF_BOUNDARY } from '../lib/boundaryUtils';
import type { TemplateDoc, OverlayItem } from '../types';
import { BASE_PAGE_WIDTH } from '../constants/pageSize';

import { saveAs } from 'file-saver';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import NotoUrl from '/fonts/NotoSansKR-Regular.ttf?url';
import { getHttpClient } from '../lib/http';

const BASE_W = BASE_PAGE_WIDTH;
const BASE_H = Math.round((PDF_BOUNDARY.height / PDF_BOUNDARY.width) * BASE_W);

// Viewer에서 지원하는 컴포넌트 타입만 허용
const SUPPORTED_TYPES = [
  'textbox',
  'checkbox',
  'circleslash',
  'calendar',
  'signature',
] as const;

type SupportedType = (typeof SUPPORTED_TYPES)[number];

// 텍스트박스 폰트/테두리 설정
const TEXTBOX_FONT_PX = 12;
const PX_TO_PT = 0.75; // 1px ≈ 0.75pt
const BOX_BORDER_COLOR = rgb(0.6, 0.6, 0.6);
const BOX_BORDER_W = 0.5;

export function ViewerPage() {
  const [currentFile, setCurrentFile] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<string | undefined>();
  const [fileUrl, setFileUrl] = useState<string | null>(null);

  // 실제 업로드된 PDF 파일 (PDF 저장할 때 필요)
  const [pdfFile, setPdfFile] = useState<File | null>(null);

  // 줌 / 스케일
  const [zoomLevel, setZoomLevel] = useState(100);
  const [pageScale, setPageScale] = useState(1);

  const [vPages, setVPages] = useState<TemplateDoc['pages']>([]);
  const [overlaysByPage, setOverlaysByPage] = useState<
    Record<number, OverlayItem[]>
  >({});

  // JSON 전체 (값 포함 JSON 저장할 때 필요)
  const [templateDoc, setTemplateDoc] = useState<TemplateDoc | null>(null);

  // PDFWorkspace에서 알려주는 현재/총 페이지
  const [pageInfo, setPageInfo] = useState({ currentPage: 1, totalPages: 0 });

  const wsRef = useRef<ViewerWorkspaceHandle | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const centerRef = useRef<HTMLDivElement | null>(null);

  // ===== 페이지 스케일 계산 (에디터와 동일) =====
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

  const [constraintDoc, setConstraintDoc] = useState<ConstraintDoc | null>(
    null
  );

  // ===============================
  // ViewerPage – DB 로딩 + Rule 공용 처리
  // ===============================

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pdfId = params.get('pdfId');
    if (!pdfId) return;

    const httpClient = getHttpClient();

    (async () => {
      // 1. 템플릿 버전 목록 조회
      const versionsRes = await httpClient.get(
        `/pdf/${pdfId}/template/versions`
      );

      const versions = versionsRes.data?.data?.versions ?? [];
      if (!versions.length) {
        console.error('[Viewer][DB] versions empty');
        return;
      }

      // active 판별
      const active = versions.find((v: any) => {
        const flag = v.isActive ?? v.active ?? v.is_active;
        return (
          flag === true ||
          flag === 'Y' ||
          flag === 'y' ||
          flag === 1 ||
          flag === '1' ||
          flag === 'true'
        );
      });

      const picked = active ?? versions[versions.length - 1];
      if (!picked?.version) {
        console.error('[Viewer][DB] picked.version missing');
        return;
      }

      console.log('[Viewer][DB] picked version =', picked.version);

      // 2. 템플릿 상세 조회
      const detailRes = await httpClient.get(
        `/pdf/${pdfId}/template/version/${picked.version}`
      );

      const d = detailRes.data?.data ?? detailRes.data;

      // 3. template 가공
      const templateJson = d?.template
        ? {
          ...(d.template.doc || {}),
          pages: d.template.pages || [],
        }
        : null;

      const ruleJson = d?.rule ?? null;

      console.log('[DB][ViewerPage] ruleJson =', ruleJson);
      console.log('[DB][ViewerPage] treelist =', ruleJson?.treelist);

      // 4. PDF 다운로드
      try {
        const downloadRes = await httpClient.get(`/pdf/${pdfId}/download`, {
          responseType: 'blob',
        });

        const blob: Blob = downloadRes.data;
        const file = new File([blob], `pdf-${pdfId}.pdf`, {
          type: 'application/pdf',
        });

        const objectUrl = URL.createObjectURL(blob);

        setPdfFile(file);
        setCurrentFile(file.name);
        setFileSize(`${(file.size / 1024 / 1024).toFixed(2)} MB`);
        setFileUrl(objectUrl);

        console.log('[Viewer][PDF] blob loaded:', blob.size);
      } catch (e) {
        console.error('[Viewer][PDF] download failed', e);
        return;
      }

      // 5. template 반영
      if (templateJson) {
        const json = templateJson as TemplateDoc;
        setTemplateDoc(json);
        setVPages(json.pages || []);

        const map: Record<number, OverlayItem[]> = {};
        (json.pages || []).forEach(pg => {
          const W = pg.width || BASE_W;
          const H = pg.height || BASE_H;

          (pg.components || []).forEach((c, i) => {
            if (!SUPPORTED_TYPES.includes(c.type as any)) return;

            const xPct = typeof c.xPct === 'number' ? c.xPct : (c.x ?? 0) / W;
            const yPct = typeof c.yPct === 'number' ? c.yPct : (c.y ?? 0) / H;
            const wPct =
              typeof c.wPct === 'number' ? c.wPct : (c.width ?? 0) / W;
            const hPct =
              typeof c.hPct === 'number' ? c.hPct : (c.height ?? 0) / H;

            (map[pg.page] ||= []).push({
              uid: `${c.type}-${Date.now()}-${Math.random()}`,
              id: String(c.id ?? `${pg.page}-${i}`),
              type: c.type as any,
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
      }

      // 6. rule 반영 (파일/DB 공용)
      if (ruleJson) {
        applyRuleJsonObject(ruleJson);
      }
    })().catch(err => {
      console.error('[Viewer][DB] load failed', err);
    });
  }, []);

  // ===============================
  // Rule 적용 (파일 / DB 공용)
  // ===============================

  const applyRuleJsonObject = (obj: any) => {
    // 템플릿 JSON 차단
    if (obj?.pages?.[0]?.components?.[0]?.type) {
      console.error('[Rule] template json detected');
      return;
    }

    if (!obj || !Array.isArray(obj.pages)) {
      console.error('[Rule] invalid rule json');
      return;
    }

    if (!obj.docId) obj.docId = 'UNKNOWN';

    console.log('[Rule] apply', {
      pages: obj.pages.length,
      treelist: obj.treelist?.length,
    });

    setConstraintDoc(obj);
  };

  // ===============================
  // Rule JSON 파일 불러오기
  // ===============================

  const handlePickConstraintJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const obj = JSON.parse(String(reader.result || ''));
        applyRuleJsonObject(obj);
      } catch (e) {
        console.error('[Rule] parse failed', e);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  /*const handlePickConstraintJson = (file: File) => {
    const reader = new FileReader();

    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const obj = JSON.parse(text);

        // ① 템플릿 JSON처럼 보이는 경우 차단
        if (obj?.pages?.[0]?.components?.[0]?.type) {
          alert(
            '이 JSON은 "템플릿 JSON"으로 보입니다.\nRule JSON만 불러올 수 있습니다.'
          );
          return;
        }

        // ② 기본 구조 검사
        if (!obj || !Array.isArray(obj.pages)) {
          alert('올바른 Rule JSON 형식이 아닙니다.\n(pages 배열이 없습니다)');
          return;
        }

        if (!obj.docId) obj.docId = 'UNKNOWN';

        setConstraintDoc(obj);
        alert('Rule JSON이 성공적으로 로드되었습니다.');
      } catch (err) {
        console.error(err);
        alert('Rule JSON 파싱 실패');
      }
    };

    reader.readAsText(file, 'utf-8');
  };*/

  useLayoutEffect(() => {
    recalcScale();

    const onResize = () => recalcScale();
    window.addEventListener('resize', onResize);

    const ro = new ResizeObserver(() => recalcScale());
    if (headerRef.current) ro.observe(headerRef.current);
    if (footerRef.current) ro.observe(footerRef.current);
    if (centerRef.current) ro.observe(centerRef.current);

    requestAnimationFrame(() => recalcScale());

    return () => {
      window.removeEventListener('resize', onResize);
      ro.disconnect();
    };
  }, [recalcScale]);

  // ===== 줌 컨트롤 (25% ~ 200%) =====
  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 10, 200));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 10, 25));

  // ===== 페이지 이동 (Footer → ViewerWorkspace 핸들 호출) =====
  const handlePrevPage = () => wsRef.current?.goPrevPage();
  const handleNextPage = () => wsRef.current?.goNextPage();
  const handlePageChange = (target: number) => wsRef.current?.goToPage(target);

  // ==========================
  //   값 포함 JSON 구성
  // ==========================
  const buildFilledJson = () => {
    if (!templateDoc) return null;

    const base: any = { ...templateDoc };

    const pages = (templateDoc.pages || []).map(pg => {
      const W = pg.width || BASE_W;
      const H = pg.height || BASE_H;
      const items = overlaysByPage[pg.page] || [];

      const components = items.map(o => ({
        id: o.id,
        type: o.type,
        x: Math.round(o.xPct * W),
        y: Math.round(o.yPct * H),
        width: Math.round(o.wPct * W),
        height: Math.round(o.hPct * H),
        xPct: o.xPct,
        yPct: o.yPct,
        wPct: o.wPct,
        hPct: o.hPct,
        value: o.value ?? '',
      }));

      return {
        ...pg,
        width: W,
        height: H,
        isChange: components.length > 0 ? 'Y' : 'N',
        components,
      };
    });

    base.pages = pages;

    const now = new Date();
    const z = (n: number) => String(n).padStart(2, '0');
    const nowStr = `${now.getFullYear()}-${z(
      now.getMonth() + 1
    )}-${z(now.getDate())} ${z(now.getHours())}:${z(
      now.getMinutes()
    )}:${z(now.getSeconds())}`;

    base.updateDate = nowStr;
    if (!base.createDate) {
      base.createDate = nowStr;
    }

    return base as TemplateDoc;
  };

  // ==========================
  //   값 포함 JSON 저장
  // ==========================
  const handleSaveJsonWithValues = () => {
    const data = buildFilledJson();
    if (!data) {
      alert('JSON 템플릿이 없습니다. 먼저 JSON을 불러와 주세요.');
      return;
    }

    const baseName =
      (currentFile?.replace(/\.[^/.]+$/, '') || 'filled_template') +
      '_with_values';
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    saveAs(blob, `${baseName}.json`);
  };

  // ==========================
  //   서식화된 PDF 저장
  // ==========================
  const handleSavePdf = async () => {
    if (!pdfFile) {
      alert('PDF 파일이 로드되지 않았습니다. 먼저 PDF를 불러와 주세요.');
      return;
    }
    const data = buildFilledJson();
    if (!data) {
      alert(
        'JSON 템플릿이 없습니다. JSON을 불러오고 값을 입력한 후 다시 시도해 주세요.'
      );
      return;
    }

    const defaultBase =
      currentFile?.replace(/\.[^/.]+$/, '') || 'formatted_pdf';
    const fileName =
      window.prompt(
        '서식화된 PDF 파일명을 입력하세요 (확장자 제외):',
        defaultBase
      ) || '';
    if (!fileName.trim()) return;

    try {
      const arrayBuffer = await pdfFile.arrayBuffer();
      const pdfDocLib = await PDFDocument.load(arrayBuffer);
      pdfDocLib.registerFontkit(fontkit);

      // 한글 포함 폰트 임베드
      let unicodeFont: any | undefined;
      try {
        const res = await fetch(NotoUrl);
        if (!res.ok) throw new Error(`Noto fetch ${res.status}`);
        const bytes = new Uint8Array(await res.arrayBuffer());
        unicodeFont = await pdfDocLib.embedFont(bytes, { subset: false });
      } catch (e) {
        console.warn(
          'NotoSansKR 임베드 실패 — pdf-lib 기본 폰트로 진행합니다.',
          e
        );
      }

      // 각 페이지별 컴포넌트 그리기
      for (const pg of data.pages as any[]) {
        const realNo =
          typeof pg.pdfPageNo === 'number' && pg.pdfPageNo > 0
            ? pg.pdfPageNo
            : null;
        if (!realNo) continue; // 가상 페이지는 스킵

        const page = pdfDocLib.getPage(realNo - 1);
        const pageW = page.getWidth();
        const pageH = page.getHeight();

        for (const c of pg.components as any[]) {
          const w = c.wPct * pageW;
          const h = c.hPct * pageH;
          const x = c.xPct * pageW;
          const y = pageH - (c.yPct * pageH + h); // PDF 좌표계 변환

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
              if (!txt) break;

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
                  const hasSpace = /\s/.test(p);
                  const tokens = hasSpace ? p.split(/\s+/) : Array.from(p);
                  let line = '';

                  for (const token of tokens) {
                    const sep = hasSpace && line ? ' ' : '';
                    const test = line + sep + token;
                    const width = wrapWidth(test);

                    if (width <= maxWidth) {
                      line = test;
                    } else {
                      if (line) out.push(line);

                      if (hasSpace && token.length > 1) {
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
              const baseY =
                y + (h - totalH) / 2 + ((lineHeight - size) * 0.5 || 0);

              lines.forEach((line, i) => {
                page.drawText(line, {
                  x: x + padding,
                  y: baseY + (lines.length - 1 - i) * lineHeight,
                  size,
                  font: unicodeFont,
                  color: rgb(0, 0, 0),
                });
              });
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
                const x1 = ix + s * 0.26,
                  y1 = iy + s * 0.56;
                const x2 = ix + s * 0.46,
                  y2 = iy + s * 0.34;
                const x3 = ix + s * 0.78,
                  y3 = iy + s * 0.7;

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

                const capR = t / 2;
                page.drawCircle({
                  x: x1,
                  y: y1,
                  size: capR,
                  color: rgb(0, 0, 0),
                });
                page.drawCircle({
                  x: x2,
                  y: y2,
                  size: capR,
                  color: rgb(0, 0, 0),
                });
                page.drawCircle({
                  x: x3,
                  y: y3,
                  size: capR,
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
              if (v === '') break;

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
                const xStart = cx + px,
                  yStart = cy + py;
                const xEnd = cx - px,
                  yEnd = cy - py;

                page.drawLine({
                  start: { x: xStart, y: yStart },
                  end: { x: xEnd, y: yEnd },
                  thickness: tSlash,
                  color: rgb(0, 0, 0),
                });

                const capR = tSlash / 2;
                page.drawCircle({
                  x: xStart,
                  y: yStart,
                  size: capR,
                  color: rgb(0, 0, 0),
                });
                page.drawCircle({
                  x: xEnd,
                  y: yEnd,
                  size: capR,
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
      const safeBytes = new Uint8Array(bytes); // ArrayBuffer 기반으로 복사
      saveAs(
        new Blob([safeBytes], { type: 'application/pdf' }),
        `${fileName}.pdf`
      );

      const jsonBlob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      saveAs(jsonBlob, `${fileName}_overlays.json`);

      alert(
        `서식화된 PDF와 JSON이 저장되었습니다:\n- ${fileName}.pdf\n- ${fileName}_overlays.json`
      );
    } catch (e) {
      console.error(e);
      alert('PDF 서식화 중 오류가 발생했습니다.');
    }
  };

  return (
    <BaseLayout>
      <div ref={headerRef}>
        <ViewerHeader
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          zoomLevel={zoomLevel}
          onRotate={() => {
            /* 필요 없으면 ViewerHeader.tsx에서 버튼 주석 처리 */
          }}
          onSearch={() => {
            /* 필요 없으면 주석 처리 */
          }}
          onDownload={() => {
            /* 필요하면 여기 구현 */
          }}
          onPickPdf={f => {
            setPdfFile(f);
            setCurrentFile(f.name);
            setFileSize(`${(f.size / 1024 / 1024).toFixed(2)} MB`);
            setFileUrl(URL.createObjectURL(f));

            // 새 PDF → 이전 JSON/오버레이 초기화
            setTemplateDoc(null);
            setVPages([]);
            setOverlaysByPage({});
          }}
          onPickJson={async f => {
            try {
              const json = JSON.parse(await f.text()) as TemplateDoc;
              setTemplateDoc(json);
              setVPages(json.pages || []);

              const map: Record<number, OverlayItem[]> = {};
              (json.pages || []).forEach(pg => {
                const W = pg.width || BASE_W;
                const H = pg.height || BASE_H;

                (pg.components || []).forEach((c, i) => {
                  // 지원하지 않는 type은 스킵 (예: satisfactionbox, 기타 사용자 정의 타입 등)
                  if (!SUPPORTED_TYPES.includes(c.type as SupportedType)) {
                    console.warn(
                      '[ViewerPage] unsupported component type, skip:',
                      c.type,
                      c
                    );
                    return;
                  }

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
                    type: c.type as SupportedType,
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
              alert('JSON 템플릿을 불러오는 중 오류가 발생했습니다.');
            }
          }}
          onPickConstraintJson={handlePickConstraintJson}
          onSaveJsonWithValues={handleSaveJsonWithValues}
          onSavePdf={handleSavePdf}
        />
      </div>

      {/* ⚠️ 여기: centerRef에 min-h-0, 내부에 zoom>100일 때만 overflow-auto */}
      <div
        ref={centerRef}
        className={`flex flex-1 bg-slate-100 ${
          zoomLevel >= 110 ? 'overflow-auto' : 'overflow-hidden'
        }`}
      >
        <div className="flex flex-1 justify-center items-start py-3">
          {/* 🔹 여기부터 래퍼 2단계 구조로 변경 */}
          <div
            style={{
              width: BASE_W * pageScale,
              height: BASE_H * pageScale,
            }}
          >
            <div
              style={{
                width: BASE_W,
                height: BASE_H,
                transform: `scale(${pageScale})`,
                transformOrigin: 'top center',
              }}
            >
              <ViewerWorkspace
                ref={wsRef}
                scale={pageScale}
                fileUrl={fileUrl ?? undefined}
                overlays={overlaysByPage}
                logicalPages={vPages}
                onPageInfoChange={info => setPageInfo(info)}
                // ★ 뷰어에서 값 바뀔 때 overlaysByPage 갱신
                onOverlaysChange={(page, items) =>
                  setOverlaysByPage(prev => ({
                    ...prev,
                    [page]: items,
                  }))
                }
                constraints={constraintDoc}
              />
            </div>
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
