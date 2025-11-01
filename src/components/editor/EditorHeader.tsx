import {
  Ban,
  Calendar,
  CheckSquare,
  Circle,
  Code2,
  Database,
  DatabaseZap,
  Eye,
  EyeOff,
  Menu,
  PenTool,
  Type,
  Wifi,
  WifiOff,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  ArrowUp,
  ArrowDown,
  ArrowLeftRight,
  ArrowUpDown,
  Plus,
  Minus,
  Layers,
  Eraser,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { IS_DEV } from '../../constants/config';
import { DIALOG_MESSAGES, LOG_MESSAGES } from '../../constants/dialogMessages';
import { MENU_LABELS } from '../../constants/mainmenu';
import { checkNetworkConnection, useNetworkMonitoring } from '../../utils';
import { ConfirmDialog } from '../common/ConfirmDialog.tsx';
import { InfoDialog } from '../common/InfoDialog.tsx';
import { Button } from '../ui/button.tsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu.tsx';

export type ToolCategory =
  | 'ban'
  | 'textbox'
  | 'checkbox'
  | 'calendar'
  | 'signature'
  | 'circle'
  | null;

interface EditorHeaderProps {
  // 파일/서식
  onImportPDF?: () => void;
  onFormatPDF?: () => void;

  // V1 상단 버튼용 추가 (문서키/복원/JSON저장/다른이름)
  onSetDocumentKey?: () => void;
  onRestoreJSON?: () => void;
  onSaveAsJSON?: () => void;

  // 카테고리/오버레이
  selectedCategory?: ToolCategory;
  onCategorySelect?: (category: ToolCategory) => void;
  isOverlayVisible?: boolean;
  onToggleOverlay?: () => void;

  // 페이지 관련
  totalPages?: number;
  onTogglePageMode?: () => void;
  onResetAllPages?: () => void;
  onResetCurrentPage?: () => void;

  // 저장/복원
  onSaveAllPagesJSON?: () => void;
  onSaveCurrentPageJSON?: () => void;

  // 퍼시스트
  isPersistEnabled?: boolean;
  onTogglePersist?: () => void;

  // ====== V1 편집 콜백 (옵션, 있으면 호출) ======
  onAlignLeft?: () => void;
  onAlignCenterH?: () => void;
  onAlignRight?: () => void;
  onAlignTop?: () => void;
  onAlignCenterV?: () => void;
  onAlignBottom?: () => void;
  onDistributeH?: () => void;
  onDistributeV?: () => void;
  onResizeSelected?: (factor: number) => void;
  onAddOverlay?: (
    type: 'circleslash' | 'textbox' | 'checkbox' | 'calendar' | 'signature'
  ) => void;
  onClearCurrentPage?: () => void;
  onClearAll?: () => void;
}

export function EditorHeader({
  onImportPDF,
  onFormatPDF,
  onSetDocumentKey,
  onRestoreJSON,
  onSaveAsJSON,
  selectedCategory,
  onCategorySelect,
  isOverlayVisible,
  onToggleOverlay,
  totalPages = 37,
  onTogglePageMode,
  onResetAllPages,
  onResetCurrentPage,
  onSaveAllPagesJSON,
  onSaveCurrentPageJSON,
  isPersistEnabled = true,
  onTogglePersist,
  // V1 액션
  onAlignLeft,
  onAlignCenterH,
  onAlignRight,
  onAlignTop,
  onAlignCenterV,
  onAlignBottom,
  onDistributeH,
  onDistributeV,
  onResizeSelected,
  onAddOverlay,
  onClearCurrentPage,
  onClearAll,
}: EditorHeaderProps) {
  // ===== 상태 (V2 로그 유지) =====
  const [showResetAllPagesDialog, setShowResetAllPagesDialog] = useState(false);
  const [showResetCurrentPageDialog, setShowResetCurrentPageDialog] =
    useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [showSaveFormatDialog, setShowSaveFormatDialog] = useState(false);
  const [showProgressDialog, setShowProgressDialog] = useState(false);
  const [progressInfo, setProgressInfo] = useState({
    title: '',
    description: '',
    variant: 'default' as 'default' | 'success' | 'error',
    showLoading: false,
  });

  // 네트워크 상태 (V2 유지)
  const { isOnline, quality } = useNetworkMonitoring();
  const [isNetworkConnected, setIsNetworkConnected] = useState(true);
  const [isCheckingConnection, setIsCheckingConnection] = useState(false);

  useEffect(() => {
    const checkConnection = async () => {
      setIsCheckingConnection(true);
      try {
        const connected = await checkNetworkConnection();
        setIsNetworkConnected(connected);
      } catch (error) {
        setIsNetworkConnected(false);
      } finally {
        setIsCheckingConnection(false);
      }
    };

    checkConnection();
    const interval = setInterval(checkConnection, 30000);
    return () => clearInterval(interval);
  }, []);

  const isNetworkAvailable = isOnline && isNetworkConnected;
  const networkStatusColor = isNetworkAvailable
    ? 'text-green-400'
    : 'text-red-400';
  const networkStatusBg = isNetworkAvailable
    ? 'bg-green-500/20 hover:bg-green-500/30'
    : 'bg-red-500/20 hover:bg-red-500/30 border border-red-400/50';
  const NetworkStatusIcon = isNetworkAvailable ? Wifi : WifiOff;

  const categories = [
    { id: 'ban' as const, icon: Ban, label: MENU_LABELS.CATEGORIES.ban },
    {
      id: 'textbox' as const,
      icon: Type,
      label: MENU_LABELS.CATEGORIES.textbox,
    },
    {
      id: 'checkbox' as const,
      icon: CheckSquare,
      label: MENU_LABELS.CATEGORIES.checkbox,
    },
    {
      id: 'calendar' as const,
      icon: Calendar,
      label: MENU_LABELS.CATEGORIES.calendar,
    },
    {
      id: 'signature' as const,
      icon: PenTool,
      label: MENU_LABELS.CATEGORIES.signature,
    },
    {
      id: 'circle' as const,
      icon: Circle,
      label: MENU_LABELS.CATEGORIES.circle,
    },
  ];

  const handleCategoryClick = (category: {
    id: ToolCategory;
    label: string;
  }) => {
    const isDisabled = totalPages === 0;
    const isSelected = selectedCategory === category.id;
    const newSelection = isSelected ? null : category.id;

    if (isDisabled) {
      console.log('🚫 [EditorHeader] Category 클릭 차단 (비활성화):', {
        카테고리ID: category.id,
        카테고리명: category.label,
        차단사유: '총페이지가 0이므로 비활성화',
        현재총페이지: totalPages,
        시간: new Date().toLocaleTimeString(),
      });
      return;
    }

    console.log('🔧 [EditorHeader] Category 클릭:', {
      카테고리ID: category.id,
      카테고리명: category.label,
      이전선택: selectedCategory,
      새로운선택: newSelection,
      선택해제여부: isSelected,
      활성화상태: !isDisabled,
      현재총페이지: totalPages,
      시간: new Date().toLocaleTimeString(),
    });

    onCategorySelect?.(newSelection);
  };

  // ====== V1 confirm 로깅 복원 (V2 로그는 유지) ======
  const handleResetAllPages = () => setShowResetAllPagesDialog(true);
  const handleConfirmResetAllPages = () => {
    console.log('🔄 [EditorHeader] 전체 페이지 초기화 확인:', {
      실행시간: new Date().toLocaleTimeString(),
      기능: LOG_MESSAGES.RESET_SETTINGS.confirm,
      상태: '실행 완료',
    });
    onResetAllPages?.();
  };
  const handleCancelResetAllPages = () => {
    console.log('🔄 [EditorHeader] 전체 페이지 초기화 취소:', {
      실행시간: new Date().toLocaleTimeString(),
      기능: LOG_MESSAGES.RESET_SETTINGS.cancel,
      상태: '취소 완료',
    });
  };

  const handleConfirmResetCurrentPage = () => {
    console.log('🔄 [EditorHeader] 현재 페이지 초기화 확인:', {
      실행시간: new Date().toLocaleTimeString(),
      기능: '현재 페이지 초기화',
      상태: '실행 완료',
    });
    onResetCurrentPage?.();
  };
  const handleCancelResetCurrentPage = () => {
    console.log('🔄 [EditorHeader] 현재 페이지 초기화 취소:', {
      실행시간: new Date().toLocaleTimeString(),
      기능: '현재 페이지 초기화 취소',
      상태: '취소 완료',
    });
  };

  const handleSaveAllPagesJSON = () => {
    console.log('💾 [EditorHeader] 전체 페이지 JSON 파일 저장 클릭:', {
      실행시간: new Date().toLocaleTimeString(),
      기능: MENU_LABELS.DEV.saveAllPagesJSON,
      상태: '저장 시작',
    });
    onSaveAllPagesJSON?.();
  };
  const handleSaveCurrentPageJSON = () => {
    console.log('💾 [EditorHeader] 현재 페이지 JSON 파일 저장 클릭:', {
      실행시간: new Date().toLocaleTimeString(),
      기능: MENU_LABELS.DEV.saveCurrentPageJSON,
      상태: '저장 시작',
    });
    onSaveCurrentPageJSON?.();
  };

  // Import / Save Format (V2 진행창 + V1 confirm 스타일 유지)
  const handleImportClick = () => setShowImportDialog(true);
  const handleConfirmImport = async () => {
    setProgressInfo({
      title: DIALOG_MESSAGES.IMPORT_PDF.PROGRESS.loading.title,
      description: DIALOG_MESSAGES.IMPORT_PDF.PROGRESS.loading.description,
      variant: 'default',
      showLoading: true,
    });
    setShowProgressDialog(true);

    console.log('📄 [EditorHeader] PDF 원본 불러오기 시작:', {
      실행시간: new Date().toLocaleTimeString(),
      기능: LOG_MESSAGES.IMPORT_PDF.start,
      상태: '시작',
    });

    try {
      await new Promise(r => setTimeout(r, 1500));
      onImportPDF?.();

      setProgressInfo({
        title: DIALOG_MESSAGES.IMPORT_PDF.PROGRESS.success.title,
        description: DIALOG_MESSAGES.IMPORT_PDF.PROGRESS.success.description,
        variant: 'success',
        showLoading: false,
      });
      console.log('✅ [EditorHeader] PDF 원본 불러오기 완료:', {
        실행시간: new Date().toLocaleTimeString(),
        상태: LOG_MESSAGES.IMPORT_PDF.success,
      });
    } catch (error) {
      setProgressInfo({
        title: DIALOG_MESSAGES.IMPORT_PDF.PROGRESS.error.title,
        description: DIALOG_MESSAGES.IMPORT_PDF.PROGRESS.error.description,
        variant: 'error',
        showLoading: false,
      });
      console.error('❌ [EditorHeader] PDF 원본 불러오기 실패:', {
        실행시간: new Date().toLocaleTimeString(),
        상태: LOG_MESSAGES.IMPORT_PDF.error,
        오류: error,
      });
    }
  };
  const handleCancelImport = () => {
    console.log('📄 [EditorHeader] PDF 원본 불러오기 취소:', {
      실행시간: new Date().toLocaleTimeString(),
      상태: LOG_MESSAGES.IMPORT_PDF.cancel,
    });
  };

  const handleSaveFormatClick = () => setShowSaveFormatDialog(true);
  const handleConfirmSaveFormat = async () => {
    setProgressInfo({
      title: DIALOG_MESSAGES.SAVE_FORMAT.PROGRESS.loading.title,
      description: DIALOG_MESSAGES.SAVE_FORMAT.PROGRESS.loading.description,
      variant: 'default',
      showLoading: true,
    });
    setShowProgressDialog(true);

    console.log('💾 [EditorHeader] PDF 원본 서식화 저장 시작:', {
      실행시간: new Date().toLocaleTimeString(),
      기능: LOG_MESSAGES.SAVE_FORMAT.start,
      상태: '시작',
    });

    try {
      await new Promise(r => setTimeout(r, 1500));
      onFormatPDF?.();

      setProgressInfo({
        title: DIALOG_MESSAGES.SAVE_FORMAT.PROGRESS.success.title,
        description: DIALOG_MESSAGES.SAVE_FORMAT.PROGRESS.success.description,
        variant: 'success',
        showLoading: false,
      });
      console.log('✅ [EditorHeader] PDF 원본 서식화 저장 완료:', {
        실행시간: new Date().toLocaleTimeString(),
        상태: LOG_MESSAGES.SAVE_FORMAT.success,
      });
    } catch (error) {
      setProgressInfo({
        title: DIALOG_MESSAGES.SAVE_FORMAT.PROGRESS.error.title,
        description: DIALOG_MESSAGES.SAVE_FORMAT.PROGRESS.error.description,
        variant: 'error',
        showLoading: false,
      });
      console.error('❌ [EditorHeader] PDF 원본 서식화 저장 실패:', {
        실행시간: new Date().toLocaleTimeString(),
        상태: LOG_MESSAGES.SAVE_FORMAT.error,
        오류: error,
      });
    }
  };
  const handleCancelSaveFormat = () => {
    console.log('💾 [EditorHeader] PDF 원본 서식화 저장 취소:', {
      실행시간: new Date().toLocaleTimeString(),
      상태: LOG_MESSAGES.SAVE_FORMAT.cancel,
    });
  };

  // ====== V1 퀵액션 콜백 래퍼 ======
  const call = (name: string, fn?: () => void) => {
    if (!fn) return;
    console.log(`🧭 [EditorHeader] 편집 액션: ${name}`, {
      실행시간: new Date().toLocaleTimeString(),
    });
    fn();
  };
  const callResize = (factor: number) => {
    if (!onResizeSelected) return;
    console.log('🧭 [EditorHeader] 편집 액션: resizeSelected', {
      factor,
      실행시간: new Date().toLocaleTimeString(),
    });
    onResizeSelected(factor);
  };
  const callAdd = (
    t: 'circleslash' | 'textbox' | 'checkbox' | 'calendar' | 'signature'
  ) => {
    if (!onAddOverlay) return;
    console.log('🧭 [EditorHeader] 편집 액션: addOverlay', {
      type: t,
      실행시간: new Date().toLocaleTimeString(),
    });
    onAddOverlay(t);
  };

  return (
    <header className="editor-header h-[60px] border-b border-gray-300 flex items-center justify-between shadow-sm flex-shrink-0 overflow-hidden px-4 relative">
      <div className="flex items-center space-x-4 flex-1">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="text-white hover:bg-white/20 p-2"
            >
              <Menu className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="w-[320px] bg-white border border-gray-200 shadow-lg rounded-lg py-2"
          >
            <DropdownMenuItem
              onClick={handleImportClick}
              className="cursor-pointer hover:bg-gray-50 px-4 py-3 rounded-md mx-1 my-1 transition-colors"
            >
              <span className="text-sm font-medium text-gray-800">
                {MENU_LABELS.MAIN.importPDF}
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={handleResetAllPages}
              className="cursor-pointer hover:bg-gray-50 px-4 py-3 rounded-md mx-1 my-1 transition-colors"
            >
              <span className="text-sm font-medium text-gray-800">
                {MENU_LABELS.MAIN.resetAllPages}
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => setShowResetCurrentPageDialog(true)}
              className="cursor-pointer hover:bg-gray-50 px-4 py-3 rounded-md mx-1 my-1 transition-colors"
            >
              <span className="text-sm font-medium text-gray-800">
                {MENU_LABELS.MAIN.resetCurrentPage}
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={handleSaveFormatClick}
              className="cursor-pointer hover:bg-gray-50 px-4 py-3 rounded-md mx-1 my-1 transition-colors"
            >
              <span className="text-sm font-medium text-gray-800">
                {MENU_LABELS.MAIN.saveFormat}
              </span>
            </DropdownMenuItem>

            {/* ----- 여기부터: 하단 고정 액션 버튼 묶음 ----- */}
            <div className="my-2 mx-2 h-px bg-gray-200" />
            <div className="px-2 pb-2">
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="justify-center"
                  onClick={() => {
                    console.log('🪪 [EditorHeader] 문서키 설정 클릭');
                    onSetDocumentKey?.();
                  }}
                >
                  문서키
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="justify-center"
                  onClick={() => {
                    console.log('♻️ [EditorHeader] JSON 복원 클릭');
                    onRestoreJSON?.();
                  }}
                >
                  복원
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="justify-center"
                  onClick={() => {
                    console.log('💾 [EditorHeader] JSON 저장 클릭');
                    onSaveAsJSON?.();
                  }}
                >
                  JSON 저장
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="justify-center"
                  onClick={() => {
                    console.log('📝 [EditorHeader] 다른이름 저장 클릭');
                    onFormatPDF?.(); // 필요 시 별도 핸들러로 교체 가능
                  }}
                >
                  다른이름
                </Button>
              </div>
            </div>
            {/* ----- 하단 버튼 끝 ----- */}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Tool Categories */}
        <div className="flex items-center space-x-1 ml-6">
          {categories.map(category => {
            const IconComponent = category.icon;
            const isSelected = selectedCategory === category.id;
            const isDisabled = totalPages === 0;
            return (
              <Button
                key={category.id}
                variant="ghost"
                size="sm"
                onClick={() => handleCategoryClick(category)}
                disabled={isDisabled}
                className={`text-white p-2 transition-colors ${
                  isDisabled
                    ? 'opacity-30 cursor-not-allowed hover:bg-transparent'
                    : isSelected
                      ? 'bg-white/20 hover:bg-white/30'
                      : 'hover:bg-white/20'
                }`}
                title={
                  isDisabled
                    ? `${category.label} (비활성화 - ${totalPages}페이지)`
                    : category.label
                }
              >
                <IconComponent className="h-4 w-4" />
              </Button>
            );
          })}
        </div>

        {/* V1 빠른 추가 (옵션) */}
        <div className="hidden md:flex items-center space-x-1 ml-4">
          <Button
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/20 p-2"
            onClick={() => callAdd('circleslash')}
            title="써클앤슬래시 추가"
          >
            <Layers className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/20 p-2"
            onClick={() => callAdd('textbox')}
            title="텍스트박스 추가"
          >
            <Type className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/20 p-2"
            onClick={() => callAdd('checkbox')}
            title="체크박스 추가"
          >
            <CheckSquare className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/20 p-2"
            onClick={() => callAdd('calendar')}
            title="캘린더 추가"
          >
            <Calendar className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/20 p-2"
            onClick={() => callAdd('signature')}
            title="서명 추가"
          >
            <PenTool className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* 중앙 타이틀 */}
      <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2">
        <h1 className="text-white font-medium whitespace-nowrap">주기-3592</h1>
      </div>

      <div className="flex items-center space-x-2 flex-1 justify-end">
        {/* 네트워크 상태 */}
        <Button
          variant="ghost"
          size="sm"
          className={`${networkStatusColor} transition-all duration-300 p-2 ${networkStatusBg} ${!isNetworkAvailable ? 'animate-pulse' : ''}`}
          title={
            isCheckingConnection
              ? '네트워크 연결 확인 중...'
              : isNetworkAvailable
                ? `네트워크 연결됨 (${quality})`
                : '네트워크 연결 끊김'
          }
          disabled={isCheckingConnection}
        >
          {isCheckingConnection ? (
            <div className="h-4 w-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
          ) : (
            <NetworkStatusIcon className="h-4 w-4" />
          )}
        </Button>

        {/* 상태 저장 토글 */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onTogglePersist}
          className={`text-white transition-colors p-2 ${
            isPersistEnabled
              ? 'bg-blue-500/30 hover:bg-blue-500/40 border border-blue-400'
              : 'bg-gray-500/30 hover:bg-gray-500/40 border border-gray-400'
          }`}
          title={
            isPersistEnabled
              ? MENU_LABELS.DEV.statePersistTooltipOn
              : MENU_LABELS.DEV.statePersistTooltipOff
          }
        >
          {isPersistEnabled ? (
            <DatabaseZap className="h-4 w-4" />
          ) : (
            <Database className="h-4 w-4" />
          )}
        </Button>

        {/* 개발용 메뉴 */}
        {IS_DEV && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="text-white hover:bg-white/20 transition-colors p-2"
                title="개발용 메뉴"
              >
                <Code2 className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-72 bg-white border border-gray-200 shadow-lg rounded-lg"
            >
              <DropdownMenuItem
                onClick={handleSaveAllPagesJSON}
                className="cursor-pointer hover:bg-gray-50 px-4 py-3 rounded-md mx-1 my-1 transition-colors"
              >
                <span className="text-sm font-medium text-gray-800">
                  {MENU_LABELS.DEV.saveAllPagesJSON}
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={handleSaveCurrentPageJSON}
                className="cursor-pointer hover:bg-gray-50 px-4 py-3 rounded-md mx-1 my-1 transition-colors"
              >
                <span className="text-sm font-medium text-gray-800">
                  {MENU_LABELS.DEV.saveCurrentPageJSON}
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* 페이지 모드 토글 (DEV) */}
        {IS_DEV && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onTogglePageMode}
            className={`text-white hover:bg-white/20 transition-colors px-3 py-1 ${
              totalPages === 0
                ? 'bg-red-500/30 border border-red-400'
                : 'bg-green-500/30 border border-green-400'
            }`}
            title={`현재: ${totalPages}페이지 (클릭하여 ${totalPages === 0 ? '37페이지로' : '0페이지로'} 전환)`}
          >
            {totalPages === 0 ? '0P' : '37P'}
          </Button>
        )}

        {/* 오버레이 토글 */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggleOverlay}
          className={`text-white hover:bg-white/20 transition-colors ${isOverlayVisible ? 'bg-white/20' : ''}`}
          title={
            isOverlayVisible
              ? MENU_LABELS.OVERLAY.hide
              : MENU_LABELS.OVERLAY.show
          }
        >
          {isOverlayVisible ? (
            <EyeOff className="h-4 w-4 mr-1" />
          ) : (
            <Eye className="h-4 w-4 mr-1" />
          )}
          {MENU_LABELS.OVERLAY.label}
        </Button>

        {/* V1 정렬/분배/크기 & 초기화 퀵패널 */}
        <div className="hidden lg:flex items-center gap-1 ml-2">
          <Button
            variant="ghost"
            size="sm"
            title="좌 정렬"
            className="text-white p-2 hover:bg-white/20"
            onClick={() => call('alignLeft', onAlignLeft)}
          >
            <AlignLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="가로 중앙"
            className="text-white p-2 hover:bg-white/20"
            onClick={() => call('alignHCenter', onAlignCenterH)}
          >
            <AlignCenter className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="우 정렬"
            className="text-white p-2 hover:bg-white/20"
            onClick={() => call('alignRight', onAlignRight)}
          >
            <AlignRight className="h-4 w-4" />
          </Button>
          <span className="w-px h-5 bg-white/30 mx-1" />
          <Button
            variant="ghost"
            size="sm"
            title="상 정렬"
            className="text-white p-2 hover:bg-white/20"
            onClick={() => call('alignTop', onAlignTop)}
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="세로 중앙"
            className="text-white p-2 hover:bg-white/20"
            onClick={() => call('alignVCenter', onAlignCenterV)}
          >
            <AlignJustify className="h-4 w-4 rotate-90" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="하 정렬"
            className="text-white p-2 hover:bg-white/20"
            onClick={() => call('alignBottom', onAlignBottom)}
          >
            <ArrowDown className="h-4 w-4" />
          </Button>
          <span className="w-px h-5 bg-white/30 mx-1" />
          <Button
            variant="ghost"
            size="sm"
            title="가로 간격"
            className="text-white p-2 hover:bg-white/20"
            onClick={() => call('distributeHorizontally', onDistributeH)}
          >
            <ArrowLeftRight className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="세로 간격"
            className="text-white p-2 hover:bg-white/20"
            onClick={() => call('distributeVertically', onDistributeV)}
          >
            <ArrowUpDown className="h-4 w-4" />
          </Button>
          <span className="w-px h-5 bg-white/30 mx-1" />
          <Button
            variant="ghost"
            size="sm"
            title="크게"
            className="text-white p-2 hover:bg-white/20"
            onClick={() => callResize(1.1)}
          >
            <Plus className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="작게"
            className="text-white p-2 hover:bg-white/20"
            onClick={() => callResize(0.9)}
          >
            <Minus className="h-4 w-4" />
          </Button>
          <span className="w-px h-5 bg-white/30 mx-1" />
          <Button
            variant="ghost"
            size="sm"
            title="현재 페이지 초기화"
            className="text-white p-2 hover:bg-white/20"
            onClick={() => call('clearCurrentPage', onClearCurrentPage)}
          >
            <Eraser className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="전체 초기화"
            className="text-white p-2 hover:bg-white/20"
            onClick={() => call('clearAll', onClearAll)}
          >
            <Eraser className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* ===== Dialogs (V1 confirm + V2 진행창 모두 유지) ===== */}
      <ConfirmDialog
        open={showImportDialog}
        onOpenChange={setShowImportDialog}
        title={DIALOG_MESSAGES.IMPORT_PDF.CONFIRM.title}
        description={DIALOG_MESSAGES.IMPORT_PDF.CONFIRM.description}
        confirmText={DIALOG_MESSAGES.IMPORT_PDF.CONFIRM.confirmText}
        cancelText={DIALOG_MESSAGES.IMPORT_PDF.CONFIRM.cancelText}
        onConfirm={handleConfirmImport}
        onCancel={handleCancelImport}
        variant="default"
      />

      <ConfirmDialog
        open={showSaveFormatDialog}
        onOpenChange={setShowSaveFormatDialog}
        title={DIALOG_MESSAGES.SAVE_FORMAT.CONFIRM.title}
        description={DIALOG_MESSAGES.SAVE_FORMAT.CONFIRM.description}
        confirmText={DIALOG_MESSAGES.SAVE_FORMAT.CONFIRM.confirmText}
        cancelText={DIALOG_MESSAGES.SAVE_FORMAT.CONFIRM.cancelText}
        onConfirm={handleConfirmSaveFormat}
        onCancel={handleCancelSaveFormat}
        variant="default"
      />

      <ConfirmDialog
        open={showResetAllPagesDialog}
        onOpenChange={setShowResetAllPagesDialog}
        title={DIALOG_MESSAGES.RESET_SETTINGS.CONFIRM.title}
        description={DIALOG_MESSAGES.RESET_SETTINGS.CONFIRM.description}
        confirmText={DIALOG_MESSAGES.RESET_SETTINGS.CONFIRM.confirmText}
        cancelText={DIALOG_MESSAGES.RESET_SETTINGS.CONFIRM.cancelText}
        onConfirm={handleConfirmResetAllPages}
        onCancel={handleCancelResetAllPages}
        variant="destructive"
      />

      <ConfirmDialog
        open={showResetCurrentPageDialog}
        onOpenChange={setShowResetCurrentPageDialog}
        title="현재 페이지 초기화"
        description="현재 페이지의 모든 서식화 작성 내용이 삭제됩니다. 계속하시겠습니까?"
        confirmText="초기화"
        cancelText="취소"
        onConfirm={handleConfirmResetCurrentPage}
        onCancel={handleCancelResetCurrentPage}
        variant="destructive"
      />

      <InfoDialog
        open={showProgressDialog}
        onOpenChange={setShowProgressDialog}
        title={progressInfo.title}
        description={progressInfo.description}
        variant={progressInfo.variant}
        showLoading={progressInfo.showLoading}
        confirmText={DIALOG_MESSAGES.COMMON.confirm}
      />
    </header>
  );
}
