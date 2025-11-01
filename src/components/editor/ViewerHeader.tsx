import { useEffect, useState } from 'react';
import {
  Menu,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  Search,
  Wifi,
  WifiOff,
  Code2,
} from 'lucide-react';
import { Button } from '../ui/button.tsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu.tsx';
import { useNetworkMonitoring, checkNetworkConnection } from '../../utils';
import { IS_DEV } from '../../constants/config';
import { DIALOG_MESSAGES } from '../../constants/dialogMessages';
import { ConfirmDialog } from '../common/ConfirmDialog.tsx';
import { InfoDialog } from '../common/InfoDialog.tsx';

interface ViewerHeaderProps {
  zoomLevel?: number;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onRotate?: () => void;
  onDownload?: () => void; // JSON(with values) 저장 등
  onSearch?: () => void;
  // 파일 오픈(선택)
  onOpenPdf?: () => void;
  onOpenJson?: () => void;
}

export function ViewerHeader({
  zoomLevel = 100,
  onZoomIn,
  onZoomOut,
  onRotate,
  onDownload,
  onSearch,
  onOpenPdf,
  onOpenJson,
}: ViewerHeaderProps) {
  // 네트워크 상태 (V2 스타일 유지)
  const { isOnline, quality } = useNetworkMonitoring();
  const [isNetworkConnected, setIsNetworkConnected] = useState(true);
  const [isCheckingConnection, setIsCheckingConnection] = useState(false);

  useEffect(() => {
    const check = async () => {
      setIsCheckingConnection(true);
      try {
        setIsNetworkConnected(await checkNetworkConnection());
      } catch {
        setIsNetworkConnected(false);
      } finally {
        setIsCheckingConnection(false);
      }
    };
    check();
    const intv = setInterval(check, 30000);
    return () => clearInterval(intv);
  }, []);

  const isNetworkAvailable = isOnline && isNetworkConnected;
  const networkStatusColor = isNetworkAvailable
    ? 'text-green-400'
    : 'text-red-400';
  const networkStatusBg = isNetworkAvailable
    ? 'bg-green-500/20 hover:bg-green-500/30'
    : 'bg-red-500/20 hover:bg-red-500/30 border border-red-400/50';
  const NetworkStatusIcon = isNetworkAvailable ? Wifi : WifiOff;

  // 진행/확인 다이얼로그 (다운로드 전 확인 등, V2 룩앤필 유지)
  const [showConfirmDownload, setShowConfirmDownload] = useState(false);
  const [showProgress, setShowProgress] = useState(false);
  const [progressInfo, setProgressInfo] = useState({
    title: '',
    description: '',
    variant: 'default' as 'default' | 'success' | 'error',
    showLoading: false,
  });

  const handleDownload = async () => {
    setShowConfirmDownload(false);
    setProgressInfo({
      title: '내보내는 중…',
      description: '값이 포함된 JSON을 준비하고 있어요',
      variant: 'default',
      showLoading: true,
    });
    setShowProgress(true);

    try {
      await new Promise(r => setTimeout(r, 600));
      onDownload?.();
      setProgressInfo({
        title: '저장 완료',
        description: 'JSON(with values) 저장을 완료했어요',
        variant: 'success',
        showLoading: false,
      });
      console.log('✅ [ViewerHeader] 다운로드 완료');
    } catch (e) {
      setProgressInfo({
        title: '실패',
        description: '다운로드 중 오류가 발생했어요',
        variant: 'error',
        showLoading: false,
      });
      console.error('❌ [ViewerHeader] 다운로드 실패', e);
    }
  };

  return (
    <header className="viewer-header h-[60px] border-b border-gray-300 flex items-center justify-between shadow-sm flex-shrink-0 overflow-hidden px-4">
      <div className="flex items-center gap-2">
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
            className="w-72 bg-white border border-gray-200 shadow-lg rounded-lg"
          >
            <DropdownMenuItem
              onClick={onOpenPdf}
              className="cursor-pointer hover:bg-gray-50 px-4 py-3 rounded-md mx-1 my-1"
            >
              <span className="text-sm font-medium text-gray-800">
                PDF 열기
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={onOpenJson}
              className="cursor-pointer hover:bg-gray-50 px-4 py-3 rounded-md mx-1 my-1"
            >
              <span className="text-sm font-medium text-gray-800">
                JSON 열기
              </span>
            </DropdownMenuItem>
            {IS_DEV && (
              <DropdownMenuItem
                onClick={() => setShowConfirmDownload(true)}
                className="cursor-pointer hover:bg-gray-50 px-4 py-3 rounded-md mx-1 my-1"
              >
                <span className="text-sm font-medium text-gray-800">
                  값 포함 JSON 저장
                </span>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* 좌측 툴 */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onZoomOut}
          className="text-white hover:bg-white/20 p-2"
          title="축소"
        >
          <ZoomOut className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onZoomIn}
          className="text-white hover:bg-white/20 p-2"
          title="확대"
        >
          <ZoomIn className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onRotate}
          className="text-white hover:bg-white/20 p-2"
          title="회전"
        >
          <RotateCcw className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowConfirmDownload(true)}
          className="text-white hover:bg-white/20 p-2"
          title="다운로드(JSON)"
        >
          <Download className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onSearch}
          className="text-white hover:bg-white/20 p-2"
          title="검색"
        >
          <Search className="h-4 w-4" />
        </Button>

        {/* 현재 배율 표시 */}
        <div className="text-white/80 text-xs ml-2 select-none">
          {zoomLevel}%
        </div>
      </div>

      {/* 중앙 타이틀 */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <h1 className="text-white font-medium whitespace-nowrap">PDF VIEWER</h1>
      </div>

      <div className="flex items-center gap-2">
        {/* 네트워크 */}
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

        {IS_DEV && (
          <Button
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/20 p-2"
            title="개발용"
          >
            <Code2 className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* 확인/진행 다이얼로그 (V2 룩 유지) */}
      <ConfirmDialog
        open={showConfirmDownload}
        onOpenChange={setShowConfirmDownload}
        title="JSON 내보내기"
        description="현재 입력값을 포함하여 JSON으로 저장합니다. 진행할까요?"
        confirmText={DIALOG_MESSAGES.COMMON.confirm}
        cancelText={DIALOG_MESSAGES.COMMON.cancel}
        onConfirm={handleDownload}
        onCancel={() => console.log('🛑 [ViewerHeader] 다운로드 취소')}
        variant="default"
      />

      <InfoDialog
        open={showProgress}
        onOpenChange={setShowProgress}
        title={progressInfo.title}
        description={progressInfo.description}
        variant={progressInfo.variant}
        showLoading={progressInfo.showLoading}
        confirmText={DIALOG_MESSAGES.COMMON.confirm}
      />
    </header>
  );
}
