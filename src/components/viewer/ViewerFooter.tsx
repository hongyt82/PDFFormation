interface ViewerFooterProps {
  currentFile?: string | null;
  currentPage?: number;
  totalPages?: number;
  fileSize?: string;
}

export function ViewerFooter({
  currentFile,
  currentPage = 1,
  totalPages = 1,
  fileSize,
}: ViewerFooterProps) {
  return (
    <div
      className="viewer-footer flex items-center justify-between px-6"
      style={{ height: '60px' }}
    >
      <div className="flex items-center space-x-4">
        <p className="text-sm">
          {currentFile ? `파일: ${currentFile}` : '파일 없음'}
        </p>
        {fileSize && <p className="text-sm">크기: {fileSize}</p>}
      </div>

      <div className="flex items-center space-x-4">
        <p className="text-sm">
          페이지: {currentPage} / {totalPages}
        </p>
      </div>
    </div>
  );
}
