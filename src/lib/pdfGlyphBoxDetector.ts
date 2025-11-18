// src/lib/pdfGlyphBoxDetector.ts
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/pdf';

export interface DetectedBox {
  page: number; // 1-based
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

export interface GlyphDetectOptions {
  /** 찾을 글자 목록 (기본: WHITE SQUARE, BALLOT BOX) */
  targetChars?: string[];
  /** 글리프 박스에 더해줄 여백(px, viewport 기준) */
  inflatePx?: number;
  /** 최소 글자 높이(px) – 너무 작은 잡음을 제거 */
  minGlyphHeightPx?: number;
}

function getItemBoxInViewport(item: any, viewport: any, inflatePx: number) {
  // item.transform 은 텍스트 매트릭스, viewport.transform 과 합성해서 PAGE 좌표로 변환
  const Util = (pdfjsLib as any).Util;
  const m = Util.transform(viewport.transform, item.transform); // [a,b,c,d,e,f]
  const a = m[0],
    b = m[1],
    c = m[2],
    d = m[3],
    e = m[4],
    f = m[5];

  // 텍스트 상자의 폭/높이 근사
  const glyphH = Math.hypot(c, d);
  const glyphW = Math.hypot(a, b) || glyphH;

  // 좌상단 기준 박스 (baseline 에서 위로 높이만큼 올려줌)
  const x = e;
  const yTop = f - glyphH;

  // inflate 적용
  const xInfl = x - inflatePx;
  const yInfl = yTop - inflatePx;
  const wInfl = glyphW + inflatePx * 2;
  const hInfl = glyphH + inflatePx * 2;

  const xPct = xInfl / viewport.width;
  const yPct = yInfl / viewport.height;
  const wPct = wInfl / viewport.width;
  const hPct = hInfl / viewport.height;

  return { xPct, yPct, wPct, hPct, glyphH };
}

/** 단일 페이지에서 목표 글리프(□ 등) 위치를 박스로 검출 */
async function detectGlyphBoxesOnPage(
  page: PDFPageProxy,
  pageNo: number,
  options: GlyphDetectOptions
): Promise<DetectedBox[]> {
  const {
    targetChars = ['□', '☐'],
    inflatePx = 2,
    minGlyphHeightPx = 6,
  } = options;

  const viewport = page.getViewport({ scale: 1 });

  // 타입 에러 나는 옵션은 빼고 기본 getTextContent 만 사용
  const content = await page.getTextContent();
  const items: any[] = (content as any).items || [];

  const boxes: DetectedBox[] = [];
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

  for (const it of items) {
    const str: string = it.str ?? '';
    if (!str) continue;

    for (const ch of targetChars) {
      const idx = str.indexOf(ch);
      if (idx === -1) continue;

      const { xPct, yPct, wPct, hPct, glyphH } = getItemBoxInViewport(
        it,
        viewport,
        inflatePx
      );

      if (glyphH >= minGlyphHeightPx) {
        boxes.push({
          page: pageNo,
          xPct: clamp01(xPct),
          yPct: clamp01(yPct),
          wPct: Math.max(0.002, clamp01(wPct)),
          hPct: Math.max(0.002, clamp01(hPct)),
        });
      }

      // 한 item 에서 같은 문자 반복은 거의 없으니 한 번만 처리
      break;
    }
  }

  return boxes;
}

/** 전체 PDF에서 목표 글리프(□ 등) 박스 검출 */
export async function detectGlyphBoxesInPdf(
  pdfDoc: PDFDocumentProxy,
  options: GlyphDetectOptions = {}
): Promise<DetectedBox[]> {
  const out: DetectedBox[] = [];
  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const boxes = await detectGlyphBoxesOnPage(page, p, options);
    out.push(...boxes);
  }
  return out;
}
