import React, { useRef, useState } from 'react';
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

interface PDFWorkspaceProps {
  isOverlayVisible?: boolean;
  selectedCategory?: ToolCategory;
  selectedTool?: string;
}

// 컴포넌트 타입 정의
type ComponentElement =
  | BanElement
  | CircleElement
  | TextElement
  | SignatureElement
  | CheckboxElement
  | CalendarElement;

const PDFWorkspace = React.memo(
  ({
    isOverlayVisible = false,
    selectedCategory,
    selectedTool,
  }: PDFWorkspaceProps) => {
    const renderCount = useRef(0);
    renderCount.current += 1;

    // 오버레이 요소들 상태 관리
    const [components, setComponents] = useState<ComponentElement[]>([]);
    const { currentPage, addComponent, removeComponent } = useEditorStore();

    console.log(`PDFWorkspace 렌더링 횟수: ${renderCount.current}`, {
      selectedCategory,
      selectedTool,
      컴포넌트수: components.length,
      오버레이활성: isOverlayVisible,
    });

    // 도구 선택 시 자동으로 컴포넌트 생성 (좌측 상단 근처)
    React.useEffect(() => {
      if (!isOverlayVisible || !selectedCategory || !selectedTool) return;

      // 기본 생성 위치: 좌측 상단에서 조금 하단 (x: 20, y: 40)
      const defaultX = 20;
      const defaultY = 40;

      let newComponent: ComponentElement | null = null;

      // 카테고리별 컴포넌트 생성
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
        setComponents(prev => [...prev, newComponent as ComponentElement]);
        addComponent(currentPage, newComponent as ComponentElement);
        console.log('✅ [PDFWorkspace] 컴포넌트 자동 생성:', newComponent);
      }
    }, [
      selectedTool,
      selectedCategory,
      isOverlayVisible,
      currentPage,
      addComponent,
    ]);

    // 컴포넌트 삭제 핸들러
    const handleDeleteComponent = (id: string) => {
      setComponents(prev => prev.filter(c => c.id !== id));
      removeComponent(currentPage, id);
      console.log('🗑️ [PDFWorkspace] 컴포넌트 삭제:', id);
    };

    // 컴포넌트 렌더링
    const renderComponent = (component: ComponentElement) => {
      // 타입별로 적절한 렌더링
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
            {/* PDF 배경 - 기본 상태 유지 */}
            <div className="absolute inset-0 bg-white border border-gray-200 shadow-sm">
              {/* 기본 안내 텍스트 */}
              <div className="absolute inset-0 flex items-center justify-center text-center text-gray-400 editor-fade-in pointer-events-none">
                <div>
                  <div className="text-4xl mb-2">PDF</div>
                  <div className="text-4xl mb-4">FORMATTER</div>
                  <div className="text-sm">(A4 595x842p)</div>
                  <div className="text-xs mt-2">고정 크기 (520x736px)</div>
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

          {/* 오버레이 - 컴포넌트들이 여기에 배치됨 */}
          {isOverlayVisible && (
            <div
              className="absolute inset-0 transition-all duration-300 overlay-active"
              style={{
                width: '520px',
                height: '736px',
                borderRadius: '4px',
                pointerEvents: 'auto',
              }}
            >
              {/* 오버레이 상태 표시 */}
              <div className="absolute top-2 left-2 text-xs font-medium text-amber-800 bg-amber-100 px-2 py-1 rounded z-10 pointer-events-none">
                오버레이 활성 ({components.length}개 컴포넌트)
              </div>

              {/* 드래그 가능한 컴포넌트들 */}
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

              {/* 오버레이 사용 안내 */}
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
