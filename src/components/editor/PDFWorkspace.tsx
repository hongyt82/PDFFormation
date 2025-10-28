import {
  useEffect,
  useRef,
  useState,
  forwardRef,
  useImperativeHandle,
} from 'react';
import { MainContainer, PDFContainer } from '../layout/BaseLayout';
import type { ToolCategory } from './EditorHeader';
import { DraggableComponent } from './DraggableComponent';
import { useEditorStore } from '../../stores/editorStore';

// pdf.js
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/pdf';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';

// v2의 tools 타입들 그대로 사용
import { BanToolsManager } from './tools/BanTools';
import type { BanElement } from './tools/BanTools';
import { CircleToolsManager } from './tools/CircleTools';
import type { CircleElement } from './tools/CircleTools';
import { TextToolsManager } from './tools/TextTools';
import type { TextElement } from './tools/TextTools';
import { SignatureToolsManager } from './tools/SignatureTools';
import type { SignatureElement } from './tools/SignatureTools';
import { CheckboxToolsManager } from './tools/CheckboxTools';
import type { CheckboxElement } from './tools/CheckboxTools';
import { CalendarToolsManager } from './tools/CalendarTools';
import type { CalendarElement } from './tools/CalendarTools';

// v1 템플릿 타입 (src/types/index.ts 맨 아래에 추가해 둔 것)
import type {
  V1OverlayItem,
  V1OverlayType,
  V1TemplateDoc,
  V1TemplatePage,
} from '../../types';

interface PDFWorkspaceProps {
  isOverlayVisible?: boolean;
  selectedCategory?: ToolCategory;
  selectedTool?: string;
}

type ComponentElement =
  | BanElement
  | CircleElement
  | TextElement
  | SignatureElement
  | CheckboxElement
  | CalendarElement;

// 고정 뷰프레임 사이즈(v2 규격)
const BOX_W = 520;
const BOX_H = 736;

// 원본 페이지를 BOX_W×BOX_H 안에 맞추는 계산
function aspectFit(innerW: number, innerH: number, boxW = BOX_W, boxH = BOX_H) {
  const s = Math.min(boxW / innerW, boxH / innerH);
  const drawW = innerW * s;
  const drawH = innerH * s;
  return {
    drawW,
    drawH,
    offsetX: (boxW - drawW) / 2,
    offsetY: (boxH - drawH) / 2,
    scale: s,
  };
}

// v2 타입 → v1 오버레이 타입 매핑
function mapV2ToV1Type(v2type: string): V1OverlayType {
  if (v2type.startsWith('text-')) return 'textbox';
  if (v2type.startsWith('checkbox-')) return 'checkbox';
  if (v2type.startsWith('calendar-')) return 'calendar';
  if (v2type.startsWith('signature-')) return 'signature';
  if (v2type.startsWith('ban-') || v2type.startsWith('circle-'))
    return 'circleslash';
  // 기본값
  return 'textbox';
}

// v1 템플릿 JSON 빌드 (간단 버전: 현재 수집된 overlays만 사용)
function buildV1TemplateDoc(
  overlays: V1OverlayItem[],
  totalPages: number,
  pageSizeByPage: Record<number, { w: number; h: number }>
): V1TemplateDoc {
  const pages: V1TemplatePage[] = [];
  for (let i = 1; i <= Math.max(1, totalPages); i++) {
    const base = pageSizeByPage[i] || { w: 720, h: 1020 }; // 원본 페이지 크기 정보가 없으면 기본
    const compsForPage = overlays.filter(o => o.page === i);
    pages.push({
      page: i,
      width: base.w,
      height: base.h,
      isChange: compsForPage.length > 0 ? 'Y' : 'N',
      components: compsForPage.map(o => ({
        ...o,
        // 퍼센트 → 절대값(원본 페이지 기준)도 포함
        x: Math.round(o.xPct * base.w),
        y: Math.round(o.yPct * base.h),
        width: Math.round(o.wPct * base.w),
        height: Math.round(o.hPct * base.h),
      })),
    });
  }

  return {
    creationDate: new Date().toISOString(),
    user: 'editor',
    department: 'default',
    pdfInfo: {
      totalPages: Math.max(1, totalPages),
      canvasWidth: 720,
      canvasHeight: 1020,
    },
    pages,
  };
}

const PDFWorkspace = forwardRef<any, PDFWorkspaceProps>(
  (
    {
      isOverlayVisible = false,
      selectedCategory,
      selectedTool,
    }: PDFWorkspaceProps,
    ref
  ) => {
    const renderCount = useRef(0);
    renderCount.current += 1;

    const { currentPage, addComponent, removeComponent } = useEditorStore();

    // 오버레이 상태(v2 타입 유지)
    const [components, setComponents] = useState<ComponentElement[]>([]);

    // ===== v1용 수집 상태 =====
    const [v1Overlays, setV1Overlays] = useState<V1OverlayItem[]>([]);
    const [pageSizeByPage, setPageSizeByPage] = useState<
      Record<number, { w: number; h: number }>
    >({});

    // ===== v1 기능 이식: pdf.js로 PDF 렌더 =====
    useEffect(() => {
      (pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerSrc;
    }, []);

    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
    const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
    const [numPages, setNumPages] = useState(0);
    const [fit, setFit] = useState({
      drawW: BOX_W,
      drawH: BOX_H,
      offsetX: 0,
      offsetY: 0,
      scale: 1,
    });
    const [fileUrl, setFileUrl] = useState<string | null>(null);

    // 1) PDF 로드 (샘플 파일 or 파일 교체)
    useEffect(() => {
      let mounted = true;
      const url = fileUrl ?? '/sample_pdf/sample-1mb.pdf';
      (async () => {
        try {
          const task = (pdfjsLib as any).getDocument(url);
          const doc: PDFDocumentProxy = await task.promise;
          if (!mounted) return;
          setPdfDoc(doc);
          setNumPages(doc.numPages);
        } catch (err) {
          console.error('[PDFWorkspace] PDF load error', err);
        }
      })();
      return () => {
        mounted = false;
      };
    }, [fileUrl]);

    // 2) 현재 페이지 렌더
    useEffect(() => {
      if (!pdfDoc) return;
      const pageNum = Math.min(Math.max(currentPage || 1, 1), pdfDoc.numPages);

      const render = async () => {
        try {
          renderTaskRef.current?.cancel();
        } catch {
          /* noop */
        }
        renderTaskRef.current = null;

        const page: PDFPageProxy = await pdfDoc.getPage(pageNum);
        const vp = page.getViewport({ scale: 1 });

        // 원본 페이지 크기 저장 (템플릿 변환 시 필요)
        setPageSizeByPage(prev => ({
          ...prev,
          [pageNum]: { w: Math.round(vp.width), h: Math.round(vp.height) },
        }));

        const fitBox = aspectFit(vp.width, vp.height);
        setFit(fitBox);

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.style.width = `${BOX_W}px`;
        canvas.style.height = `${BOX_H}px`;
        canvas.width = Math.floor(BOX_W * dpr);
        canvas.height = Math.floor(BOX_H * dpr);

        const scale = fitBox.drawW / vp.width;
        const transform: [number, number, number, number, number, number] = [
          scale * dpr,
          0,
          0,
          scale * dpr,
          fitBox.offsetX * dpr,
          fitBox.offsetY * dpr,
        ];

        const task: any = (page as any).render({
          canvasContext: ctx,
          viewport: vp,
          transform,
        });
        renderTaskRef.current = task;
        try {
          await task.promise;
        } catch {
          /* noop */
        } finally {
          renderTaskRef.current = null;
        }
      };

      void render();
      const onResize = () => void render();
      window.addEventListener('resize', onResize);
      return () => {
        window.removeEventListener('resize', onResize);
        try {
          renderTaskRef.current?.cancel();
        } catch {
          /* noop */
        }
      };
    }, [pdfDoc, currentPage]);

    // ===== v2 원래 동작: 도구 선택 시 컴포넌트 생성 + v1 오버레이도 기록 =====
    useEffect(() => {
      if (!isOverlayVisible || !selectedCategory || !selectedTool) return;

      const page = currentPage || 1;
      const defaultX = 20;
      const defaultY = 40;

      let newComponent: ComponentElement | null = null;

      switch (selectedCategory) {
        case 'ban':
          switch (selectedTool) {
            case 'ban-circle':
              newComponent = BanToolsManager.createBanCircle(
                defaultX,
                defaultY,
                40
              );
              break;
            case 'ban-square':
              newComponent = BanToolsManager.createBanSquare(
                defaultX,
                defaultY,
                40,
                40
              );
              break;
            case 'ban-line':
              newComponent = BanToolsManager.createBanLine(
                defaultX,
                defaultY,
                60
              );
              break;
            case 'ban-cross':
              newComponent = BanToolsManager.createBanCross(
                defaultX,
                defaultY,
                30
              );
              break;
          }
          break;

        case 'circle':
          switch (selectedTool) {
            case 'circle-outline':
              newComponent = CircleToolsManager.createCircleOutline(
                defaultX,
                defaultY,
                40
              );
              break;
            case 'circle-filled':
              newComponent = CircleToolsManager.createCircleFilled(
                defaultX,
                defaultY,
                40
              );
              break;
            case 'circle-dot':
              newComponent = CircleToolsManager.createCircleDot(
                defaultX,
                defaultY,
                8
              );
              break;
            case 'circle-ring':
              newComponent = CircleToolsManager.createCircleRing(
                defaultX,
                defaultY,
                25
              );
              break;
          }
          break;

        case 'textbox':
          switch (selectedTool) {
            case 'text-input':
              newComponent = TextToolsManager.createTextInput(
                defaultX,
                defaultY
              );
              break;
            case 'text-bold':
              newComponent = TextToolsManager.createBoldText(
                defaultX,
                defaultY
              );
              break;
            case 'text-italic':
              newComponent = TextToolsManager.createItalicText(
                defaultX,
                defaultY
              );
              break;
            case 'text-underline':
              newComponent = TextToolsManager.createUnderlineText(
                defaultX,
                defaultY
              );
              break;
            case 'text-align-left':
              newComponent = TextToolsManager.createLeftAlignText(
                defaultX,
                defaultY
              );
              break;
            case 'text-align-center':
              newComponent = TextToolsManager.createCenterAlignText(
                defaultX,
                defaultY
              );
              break;
            case 'text-align-right':
              newComponent = TextToolsManager.createRightAlignText(
                defaultX,
                defaultY
              );
              break;
          }
          break;

        case 'signature':
          switch (selectedTool) {
            case 'signature-pen':
              newComponent = SignatureToolsManager.createPenSignature(
                defaultX,
                defaultY
              );
              break;
            case 'signature-text':
              newComponent = SignatureToolsManager.createTextSignature(
                defaultX,
                defaultY
              );
              break;
            case 'signature-draw':
              newComponent = SignatureToolsManager.createDrawSignature(
                defaultX,
                defaultY
              );
              break;
            case 'signature-stamp':
              newComponent = SignatureToolsManager.createStampSignature(
                defaultX,
                defaultY
              );
              break;
          }
          break;

        case 'checkbox':
          switch (selectedTool) {
            case 'checkbox-empty':
              newComponent = CheckboxToolsManager.createEmptyCheckbox(
                defaultX,
                defaultY,
                24
              );
              break;
            case 'checkbox-checked':
              newComponent = CheckboxToolsManager.createCheckedCheckbox(
                defaultX,
                defaultY,
                24
              );
              break;
            case 'checkbox-check':
              newComponent = CheckboxToolsManager.createCheckMark(
                defaultX,
                defaultY,
                16
              );
              break;
            case 'checkbox-cross':
              newComponent = CheckboxToolsManager.createCrossMark(
                defaultX,
                defaultY,
                16
              );
              break;
          }
          break;

        case 'calendar':
          switch (selectedTool) {
            case 'calendar-full':
              newComponent = CalendarToolsManager.createFullCalendar(
                defaultX,
                defaultY
              );
              break;
            case 'calendar-days':
              newComponent = CalendarToolsManager.createDatePicker(
                defaultX,
                defaultY
              );
              break;
            case 'calendar-range':
              newComponent = CalendarToolsManager.createDateRange(
                defaultX,
                defaultY
              );
              break;
            case 'calendar-clock':
              newComponent = CalendarToolsManager.createTimePicker(
                defaultX,
                defaultY
              );
              break;
          }
          break;
      }

      if (newComponent) {
        // v2 화면 요소 추가
        setComponents(prev => [...prev, newComponent as ComponentElement]);
        addComponent(currentPage, newComponent as ComponentElement);

        // v1 오버레이로도 기록 (퍼센트 좌표)
        const v1type = mapV2ToV1Type(newComponent.type);
        const x = newComponent.x ?? defaultX;
        const y = newComponent.y ?? defaultY;
        const w = newComponent.width ?? 40;
        const h = newComponent.height ?? 40;

        const xPct = fit.drawW ? x / fit.drawW : 0;
        const yPct = fit.drawH ? y / fit.drawH : 0;
        const wPct = fit.drawW ? w / fit.drawW : 0;
        const hPct = fit.drawH ? h / fit.drawH : 0;

        setV1Overlays(prev => [
          ...prev,
          {
            uid: `${v1type}-${Date.now()}-${Math.random()}`,
            id: String(newComponent.id),
            type: v1type,
            page,
            xPct,
            yPct,
            wPct,
            hPct,
            value: '',
          },
        ]);
      }
    }, [
      selectedTool,
      selectedCategory,
      isOverlayVisible,
      currentPage,
      addComponent,
      fit.drawW,
      fit.drawH,
    ]);

    // 삭제 핸들러 (v2 유지 + v1에도 반영)
    const handleDeleteComponent = (id: string) => {
      setComponents(prev => prev.filter(c => c.id !== id));
      removeComponent(currentPage, id);
      setV1Overlays(prev => prev.filter(o => o.id !== String(id)));
    };

    // ====== 외부로 노출될 메서드 (EditorPage에서 wsRef로 호출) ======
    const saveTemplateToFile = () => {
      const total = numPages || 1;
      const json = buildV1TemplateDoc(v1Overlays, total, pageSizeByPage);
      const dataStr = JSON.stringify(json, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `template-${new Date()
        .toISOString()
        .slice(0, 19)
        .replace(/:/g, '-')}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      console.log('� [PDFWorkspace] 템플릿 저장 완료:', a.download);
    };

    const loadTemplateFromFile = async (file: File) => {
      try {
        const txt = await file.text();
        const json = JSON.parse(txt) as V1TemplateDoc;

        // 간단 복원: 현재 페이지의 overlay 컨테이너 좌표계(퍼센트)를 사용
        const overlays: V1OverlayItem[] = [];
        const sizeMap: Record<number, { w: number; h: number }> = {
          ...pageSizeByPage,
        };

        json.pages.forEach(pg => {
          const W = pg.width || 720;
          const H = pg.height || 1020;
          sizeMap[pg.page] = { w: W, h: H };
          (pg.components || []).forEach(c => {
            const xPct =
              typeof (c as any).xPct === 'number' ? (c as any).xPct : c.x / W;
            const yPct =
              typeof (c as any).yPct === 'number' ? (c as any).yPct : c.y / H;
            const wPct =
              typeof (c as any).wPct === 'number'
                ? (c as any).wPct
                : c.width / W;
            const hPct =
              typeof (c as any).hPct === 'number'
                ? (c as any).hPct
                : c.height / H;

            overlays.push({
              uid: `${c.type}-${Date.now()}-${Math.random()}`,
              id: String(c.id ?? overlays.length + 1),
              type: c.type as V1OverlayType,
              page: pg.page,
              xPct,
              yPct,
              wPct,
              hPct,
              value: (c as any).value ?? '',
            });
          });
        });

        setV1Overlays(overlays);
        setPageSizeByPage(sizeMap);

        console.log('� [PDFWorkspace] 템플릿 불러오기 완료:', {
          pages: json.pages.length,
          overlays: overlays.length,
        });
      } catch (e) {
        console.error('❌ [PDFWorkspace] 템플릿 불러오기 실패', e);
      }
    };

    const importPdfFile = (file: File) => {
      const url = URL.createObjectURL(file);
      setFileUrl(url);
      console.log('� [PDFWorkspace] PDF 파일 교체 로드:', file.name);
    };

    useImperativeHandle(ref, () => ({
      saveTemplateToFile,
      loadTemplateFromFile,
      importPdfFile,
    }));

    // 렌더
    return (
      <MainContainer>
        <div className="relative" style={{ width: BOX_W, height: BOX_H }}>
          {/* PDF 배경: v1 렌더 적용 */}
          <PDFContainer>
            <canvas
              ref={canvasRef}
              style={{ width: BOX_W, height: BOX_H, display: 'block' }}
            />
          </PDFContainer>

          {/* 페이지 표시 */}
          <div
            style={{
              position: 'absolute',
              left: 8,
              top: 8,
              fontSize: 11,
              color: '#2563eb',
              background: 'rgba(59,130,246,.08)',
              padding: '2px 6px',
              borderRadius: 6,
            }}
          >
            page{' '}
            {Math.min(Math.max(currentPage || 1, 1), Math.max(1, numPages))} /{' '}
            {numPages || '?'}
          </div>

          {/* 오버레이: v2 기존 구조 그대로 */}
          {isOverlayVisible && (
            <div
              className="absolute transition-all duration-300 overlay-active"
              style={{
                left: fit.offsetX,
                top: fit.offsetY,
                width: fit.drawW,
                height: fit.drawH,
                borderRadius: 4,
                pointerEvents: 'auto',
                outline: '1px dashed #ddd',
              }}
            >
              {/* 상태 안내 */}
              <div className="absolute top-2 left-2 text-xs font-medium text-amber-800 bg-amber-100 px-2 py-1 rounded z-10 pointer-events-none">
                오버레이 활성 ({components.length}개 컴포넌트)
              </div>

              {/* 드래그 가능한 컴포넌트 */}
              {components.map(component => (
                <DraggableComponent
                  key={component.id}
                  id={component.id}
                  initialX={component.x}
                  initialY={component.y}
                  initialWidth={component.width}
                  initialHeight={component.height}
                  pageNumber={currentPage}
                  onDelete={() => handleDeleteComponent(component.id)}
                  resizable={false}
                >
                  {renderComponent(component)}
                </DraggableComponent>
              ))}

              {/* 오버레이 안내 */}
              {components.length === 0 && !selectedCategory && (
                <div className="absolute inset-0 flex items-center justify-center text-center pointer-events-none">
                  <div className="bg-white/90 backdrop-blur-sm px-4 py-3 rounded-lg border border-amber-200 shadow-lg">
                    <div className="text-sm font-medium text-amber-800 mb-1">
                      오버레이 모드
                    </div>
                    <div className="text-xs text-amber-700">
                      헤더에서 도구를 선택하면 좌측 상단에 컴포넌트가 생성됩니다
                    </div>
                    <div className="text-xs text-amber-600 mt-1">
                      드래그하여 원하는 위치로 이동할 수 있습니다
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </MainContainer>
    );
  }
);

PDFWorkspace.displayName = 'PDFWorkspace';

// 타입별 렌더 (v2 유지)
function renderComponent(component: ComponentElement) {
  switch (component.type) {
    case 'ban-circle':
    case 'ban-square':
    case 'ban-line':
    case 'ban-cross':
      return BanToolsManager.renderBanElement(component as BanElement);

    case 'circle-outline':
    case 'circle-filled':
    case 'circle-dot':
    case 'circle-ring':
      return CircleToolsManager.renderCircleElement(component as CircleElement);

    case 'text-input':
    case 'text-bold':
    case 'text-italic':
    case 'text-underline':
    case 'text-align-left':
    case 'text-align-center':
    case 'text-align-right':
      return TextToolsManager.renderTextElement(component as TextElement);

    case 'signature-pen':
    case 'signature-text':
    case 'signature-draw':
    case 'signature-stamp':
      return SignatureToolsManager.renderSignatureElement(
        component as SignatureElement
      );

    case 'checkbox-empty':
    case 'checkbox-checked':
    case 'checkbox-check':
    case 'checkbox-cross':
      return CheckboxToolsManager.renderCheckboxElement(
        component as CheckboxElement
      );

    case 'calendar-full':
    case 'calendar-days':
    case 'calendar-clock':
    case 'calendar-range':
      return CalendarToolsManager.renderCalendarElement(
        component as CalendarElement
      );

    default:
      return <div>Unknown Component</div>;
  }
}

export { PDFWorkspace };
