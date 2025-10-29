import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MainContainer, PDFContainer } from '../layout/BaseLayout.tsx';
import type { ToolCategory } from './EditorHeader.tsx';
import { DraggableComponent } from './DraggableComponent.tsx';
import { useEditorStore } from '../../stores/editorStore';
import { BanToolsManager } from './tools/BanTools.tsx';
import type { BanElement } from './tools/BanTools.tsx';
import { CircleToolsManager } from './tools/CircleTools.tsx';
import type { CircleElement } from './tools/CircleTools.tsx';
import { TextToolsManager } from './tools/TextTools.tsx';
import type { TextElement } from './tools/TextTools.tsx';
import { SignatureToolsManager } from './tools/SignatureTools.tsx';
import type { SignatureElement } from './tools/SignatureTools.tsx';
import { CheckboxToolsManager } from './tools/CheckboxTools.tsx';
import type { CheckboxElement } from './tools/CheckboxTools.tsx';
import { CalendarToolsManager } from './tools/CalendarTools.tsx';
import type { CalendarElement } from './tools/CalendarTools.tsx';
import { PDF_BOUNDARY } from '../../lib/boundaryUtils.ts'; // ✅ constrainToBoundary 제거

interface PDFWorkspaceProps {
  isOverlayVisible?: boolean;
  selectedCategory?: ToolCategory;
  selectedTool?: string;
  pageOrientation?: 'portrait' | 'landscape';
}

type ComponentElement =
  | BanElement
  | CircleElement
  | TextElement
  | SignatureElement
  | CheckboxElement
  | CalendarElement;

const toPct = (val: number, base: number) =>
  base === 0 ? 0 : (val / base) * 100;
const toPx = (pct: number, base: number) => (pct / 100) * base;

// ✅ 로컬 경계 클램프(시그니처 충돌 회피)
function clampToBoundary(
  box: { x: number; y: number; width: number; height: number },
  boundaryW: number,
  boundaryH: number
) {
  const width = Math.min(box.width, boundaryW);
  const height = Math.min(box.height, boundaryH);
  const x = Math.min(Math.max(0, box.x), boundaryW - width);
  const y = Math.min(Math.max(0, box.y), boundaryH - height);
  return { x, y, width, height };
}

const PDFWorkspace = React.memo(
  ({
    isOverlayVisible = false,
    selectedCategory,
    selectedTool,
    pageOrientation = 'portrait',
  }: PDFWorkspaceProps) => {
    const renderCount = useRef(0);
    renderCount.current += 1;

    const isLandscape = pageOrientation === 'landscape';
    const { viewW, viewH } = useMemo(
      () =>
        isLandscape
          ? { viewW: PDF_BOUNDARY.height, viewH: PDF_BOUNDARY.width } // 736x520
          : { viewW: PDF_BOUNDARY.width, viewH: PDF_BOUNDARY.height }, // 520x736
      [isLandscape]
    );

    const [components, setComponents] = useState<ComponentElement[]>([]);
    const { currentPage, pages, addComponent } = useEditorStore();

    console.log(`PDFWorkspace 렌더링 횟수: ${renderCount.current}`, {
      selectedCategory,
      selectedTool,
      컴포넌트수: components.length,
      오버레이활성: isOverlayVisible,
    });

    // 스토어 → 로컬
    useEffect(() => {
      const pageData = pages[currentPage];
      if (!pageData) {
        setComponents([]);
        return;
      }

      const mapped = pageData.components.map((c: any) => {
        const hasPct =
          typeof c.xPct === 'number' &&
          typeof c.yPct === 'number' &&
          typeof c.wPct === 'number' &&
          typeof c.hPct === 'number';

        const widthBase = viewW;
        const heightBase = viewH;

        const x = hasPct ? toPx(c.xPct, widthBase) : (c.x ?? 0);
        const y = hasPct ? toPx(c.yPct, heightBase) : (c.y ?? 0);
        const width = hasPct ? toPx(c.wPct, widthBase) : (c.width ?? 40);
        const height = hasPct ? toPx(c.hPct, heightBase) : (c.height ?? 24);

        const bounded = clampToBoundary(
          { x, y, width, height },
          widthBase,
          heightBase
        );
        return { ...c, ...bounded } as ComponentElement;
      });

      setComponents(mapped);
    }, [pages, currentPage, viewW, viewH]);

    // 퍼센트 저장(생성 시 1회)
    const saveAsPct = (comp: any) => {
      const payload = {
        ...comp,
        pageNumber: currentPage,
        xPct: toPct(comp.x, viewW),
        yPct: toPct(comp.y, viewH),
        wPct: toPct(comp.width, viewW),
        hPct: toPct(comp.height, viewH),
      };
      // V1/V2 혼용 대비: store에 해당 필드를 추가 저장하려면 addComponent가 그대로 comp를 저장하므로
      // 여기서는 로그만 남김 (store 내부의 세부 저장 포맷은 변경하지 않음)
      console.log('📝 [PDFWorkspace] 퍼센트 스냅샷 저장(로그용):', payload);
    };

    // 도구 선택 → 컴포넌트 생성
    useEffect(() => {
      if (!isOverlayVisible || !selectedCategory || !selectedTool) return;

      const defaultX = 20;
      const defaultY = 40;
      let newComponent: ComponentElement | null = null;

      switch (selectedCategory) {
        case 'ban':
          if (selectedTool === 'ban-circle')
            newComponent = BanToolsManager.createBanCircle(
              defaultX,
              defaultY,
              40
            );
          else if (selectedTool === 'ban-square')
            newComponent = BanToolsManager.createBanSquare(
              defaultX,
              defaultY,
              40,
              40
            );
          else if (selectedTool === 'ban-line')
            newComponent = BanToolsManager.createBanLine(
              defaultX,
              defaultY,
              60
            );
          else if (selectedTool === 'ban-cross')
            newComponent = BanToolsManager.createBanCross(
              defaultX,
              defaultY,
              30
            );
          break;

        case 'circle':
          if (selectedTool === 'circle-outline')
            newComponent = CircleToolsManager.createCircleOutline(
              defaultX,
              defaultY,
              40
            );
          else if (selectedTool === 'circle-filled')
            newComponent = CircleToolsManager.createCircleFilled(
              defaultX,
              defaultY,
              40
            );
          else if (selectedTool === 'circle-dot')
            newComponent = CircleToolsManager.createCircleDot(
              defaultX,
              defaultY,
              8
            );
          else if (selectedTool === 'circle-ring')
            newComponent = CircleToolsManager.createCircleRing(
              defaultX,
              defaultY,
              25
            );
          break;

        case 'textbox':
          if (selectedTool === 'text-input')
            newComponent = TextToolsManager.createTextInput(defaultX, defaultY);
          else if (selectedTool === 'text-bold')
            newComponent = TextToolsManager.createBoldText(defaultX, defaultY);
          else if (selectedTool === 'text-italic')
            newComponent = TextToolsManager.createItalicText(
              defaultX,
              defaultY
            );
          else if (selectedTool === 'text-underline')
            newComponent = TextToolsManager.createUnderlineText(
              defaultX,
              defaultY
            );
          else if (selectedTool === 'text-align-left')
            newComponent = TextToolsManager.createLeftAlignText(
              defaultX,
              defaultY
            );
          else if (selectedTool === 'text-align-center')
            newComponent = TextToolsManager.createCenterAlignText(
              defaultX,
              defaultY
            );
          else if (selectedTool === 'text-align-right')
            newComponent = TextToolsManager.createRightAlignText(
              defaultX,
              defaultY
            );
          break;

        case 'signature':
          if (selectedTool === 'signature-pen')
            newComponent = SignatureToolsManager.createPenSignature(
              defaultX,
              defaultY
            );
          else if (selectedTool === 'signature-text')
            newComponent = SignatureToolsManager.createTextSignature(
              defaultX,
              defaultY
            );
          else if (selectedTool === 'signature-draw')
            newComponent = SignatureToolsManager.createDrawSignature(
              defaultX,
              defaultY
            );
          else if (selectedTool === 'signature-stamp')
            newComponent = SignatureToolsManager.createStampSignature(
              defaultX,
              defaultY
            );
          break;

        case 'checkbox':
          if (selectedTool === 'checkbox-empty')
            newComponent = CheckboxToolsManager.createEmptyCheckbox(
              defaultX,
              defaultY,
              24
            );
          else if (selectedTool === 'checkbox-checked')
            newComponent = CheckboxToolsManager.createCheckedCheckbox(
              defaultX,
              defaultY,
              24
            );
          else if (selectedTool === 'checkbox-check')
            newComponent = CheckboxToolsManager.createCheckMark(
              defaultX,
              defaultY,
              16
            );
          else if (selectedTool === 'checkbox-cross')
            newComponent = CheckboxToolsManager.createCrossMark(
              defaultX,
              defaultY,
              16
            );
          break;

        case 'calendar':
          if (selectedTool === 'calendar-full')
            newComponent = CalendarToolsManager.createFullCalendar(
              defaultX,
              defaultY
            );
          else if (selectedTool === 'calendar-days')
            newComponent = CalendarToolsManager.createDatePicker(
              defaultX,
              defaultY
            );
          else if (selectedTool === 'calendar-range')
            newComponent = CalendarToolsManager.createDateRange(
              defaultX,
              defaultY
            );
          else if (selectedTool === 'calendar-clock')
            newComponent = CalendarToolsManager.createTimePicker(
              defaultX,
              defaultY
            );
          break;
      }

      if (newComponent) {
        const bounded = clampToBoundary(
          {
            x: (newComponent as any).x,
            y: (newComponent as any).y,
            width: (newComponent as any).width,
            height: (newComponent as any).height,
          },
          viewW,
          viewH
        );
        const normalized = { ...newComponent, ...bounded } as ComponentElement;

        setComponents(prev => [...prev, normalized]);
        addComponent(currentPage, normalized as any);
        saveAsPct(normalized);

        console.log('✅ [PDFWorkspace] 컴포넌트 자동 생성:', normalized);
      }
    }, [
      selectedTool,
      selectedCategory,
      isOverlayVisible,
      currentPage,
      addComponent,
      viewW,
      viewH,
    ]);

    // 렌더링
    const renderComponent = (component: ComponentElement) => {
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
          return CircleToolsManager.renderCircleElement(
            component as CircleElement
          );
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
    };

    return (
      <MainContainer>
        <div className="relative">
          <PDFContainer>
            <div className="absolute inset-0 bg-white border border-gray-200 shadow-sm">
              <div className="absolute inset-0 flex items-center justify-center text-center text-gray-400 editor-fade-in pointer-events-none">
                <div>
                  <div className="text-4xl mb-2">PDF</div>
                  <div className="text-4xl mb-4">FORMATTER</div>
                  <div className="text-sm">(A4 595x842p)</div>
                  <div className="text-xs mt-2">
                    고정 크기 ({isLandscape ? '736x520px' : '520x736px'})
                  </div>
                  <div className="text-xs mt-1 text-green-600">
                    렌더링: {renderCount.current}회
                  </div>
                  {selectedCategory && selectedTool && isOverlayVisible && (
                    <div className="text-xs mt-3 text-blue-600">
                      오버레이: {selectedCategory} &gt; {selectedTool} 도구 활성
                    </div>
                  )}
                  {selectedCategory && selectedTool && !isOverlayVisible && (
                    <div className="text-xs mt-3 text-orange-600">
                      오버레이를 활성화해주세요
                    </div>
                  )}
                </div>
              </div>
            </div>
          </PDFContainer>

          {isOverlayVisible && (
            <div
              className="absolute inset-0 transition-all duration-300 overlay-active"
              style={{
                width: `${viewW}px`,
                height: `${viewH}px`,
                borderRadius: '4px',
                pointerEvents: 'auto',
              }}
            >
              <div className="absolute top-2 left-2 text-xs font-medium text-amber-800 bg-amber-100 px-2 py-1 rounded z-10 pointer-events-none">
                오버레이 활성 ({components.length}개 컴포넌트)
              </div>

              {components.map(component => (
                <DraggableComponent
                  key={component.id}
                  id={component.id}
                  initialX={(component as any).x}
                  initialY={(component as any).y}
                  initialWidth={(component as any).width}
                  initialHeight={(component as any).height}
                  pageNumber={currentPage}
                  onDelete={() =>
                    setComponents(prev =>
                      prev.filter(c => c.id !== component.id)
                    )
                  }
                  resizable={false}
                >
                  {renderComponent(component)}
                </DraggableComponent>
              ))}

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
export { PDFWorkspace };
