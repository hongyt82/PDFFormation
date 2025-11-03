import React from 'react';

interface ViewerHeaderProps {
  zoomLevel?: number;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onDownload?: () => void;
  onOpenJson?: () => void;
  onOpenPdf?: () => void;
}

export function ViewerHeader({
  zoomLevel = 100,
  onZoomIn,
  onZoomOut,
  onDownload,
  onOpenJson,
  onOpenPdf,
}: ViewerHeaderProps) {
  return (
    <header className="h-12 px-3 flex items-center justify-between bg-slate-800 text-white">
      <div className="flex items-center gap-2">
        <button
          className="px-2 py-1 rounded hover:bg-slate-700"
          onClick={onOpenPdf}
        >
          PDF 열기
        </button>
        <button
          className="px-2 py-1 rounded hover:bg-slate-700"
          onClick={onOpenJson}
        >
          JSON 열기
        </button>
      </div>

      <div className="font-medium">PDF VIEWER</div>

      <div className="flex items-center gap-2">
        <span className="text-sm opacity-80">{zoomLevel}%</span>
        <button
          className="px-2 py-1 rounded hover:bg-slate-700"
          onClick={onZoomOut}
        >
          -
        </button>
        <button
          className="px-2 py-1 rounded hover:bg-slate-700"
          onClick={onZoomIn}
        >
          +
        </button>
        <button
          className="px-2 py-1 rounded hover:bg-slate-700"
          onClick={onDownload}
        >
          값포함 JSON 저장
        </button>
      </div>
    </header>
  );
}
