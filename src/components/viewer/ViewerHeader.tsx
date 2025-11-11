import { ZoomIn, ZoomOut, RotateCw, Download, Search } from 'lucide-react';
import { Button } from '../ui/button.tsx';

interface ViewerHeaderProps {
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onRotate?: () => void;
  onDownload?: () => void;
  onSearch?: () => void;
  zoomLevel?: number;
}

export function ViewerHeader({
  onZoomIn,
  onZoomOut,
  onRotate,
  onDownload,
  onSearch,
  zoomLevel = 100,
}: ViewerHeaderProps) {
  return (
    <div
      className="viewer-header flex items-center justify-between px-6"
      style={{
        height: '60px',
        // ✅ 뷰어 전용 상단 색 (초록 그라데이션) – CSS 안 건드리고 여기서 고정
        background: 'linear-gradient(90deg, #00b894, #00cec9)',
        color: '#ffffff',
      }}
    >
      <div className="flex items-center gap-3">
        <h1 className="text-sm font-semibold">PDF Viewer</h1>
      </div>

      <div className="viewer-controls flex items-center space-x-2 bg-white/10 px-4 py-2 rounded-lg">
        <Button
          onClick={onZoomOut}
          variant="ghost"
          size="sm"
          className="viewer-control-btn"
          title="축소"
        >
          <ZoomOut className="h-4 w-4" />
        </Button>

        <span className="text-xs text-white px-2 min-w-[60px] text-center">
          {zoomLevel}%
        </span>

        <Button
          onClick={onZoomIn}
          variant="ghost"
          size="sm"
          className="viewer-control-btn"
          title="확대"
        >
          <ZoomIn className="h-4 w-4" />
        </Button>

        <div className="w-px h-6 bg-white/20 mx-2" />

        {/* 나머지 버튼은 일단 V2 스타일 유지, 기능은 선택적으로 */}
        <Button
          onClick={onRotate}
          variant="ghost"
          size="sm"
          className="viewer-control-btn"
          title="회전"
        >
          <RotateCw className="h-4 w-4" />
        </Button>

        <Button
          onClick={onSearch}
          variant="ghost"
          size="sm"
          className="viewer-control-btn"
          title="검색"
        >
          <Search className="h-4 w-4" />
        </Button>

        <Button
          onClick={onDownload}
          variant="ghost"
          size="sm"
          className="viewer-control-btn"
          title="다운로드"
        >
          <Download className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
