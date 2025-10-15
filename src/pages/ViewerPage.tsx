import { useState } from 'react';
import {
  BaseLayout,
  MainContainer,
  PDFContainer,
} from '../components/layout/BaseLayout';
import { ViewerHeader } from '../components/viewer/ViewerHeader';
import { ViewerFooter } from '../components/viewer/ViewerFooter';
import '../styles/viewer.css';

export function ViewerPage() {
  const [currentFile] = useState<string | null>(null);
  const [currentPage] = useState(1);
  const [totalPages] = useState(1);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [fileSize] = useState<string | undefined>(undefined);

  // 뷰어 이벤트 핸들러들
  const handleZoomIn = () => {
    setZoomLevel(prev => Math.min(prev + 25, 500));
    console.log('확대');
  };

  const handleZoomOut = () => {
    setZoomLevel(prev => Math.max(prev - 25, 25));
    console.log('축소');
  };

  const handleRotate = () => {
    console.log('회전');
  };

  const handleDownload = () => {
    console.log('다운로드');
  };

  const handleSearch = () => {
    console.log('검색');
  };

  return (
    <BaseLayout>
      <ViewerHeader
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onRotate={handleRotate}
        onDownload={handleDownload}
        onSearch={handleSearch}
        zoomLevel={zoomLevel}
      />

      <MainContainer>
        <PDFContainer>
          <div className="text-center text-gray-600 viewer-slide-in">
            <div className="text-4xl mb-2">PDF</div>
            <div className="text-4xl mb-4">VIEWER</div>
            <div className="text-sm">(A4 595x842p)</div>
            <div className="text-xs mt-2">고정 크기 (520x736px)</div>
            <div className="text-xs mt-1 text-green-600">줌: {zoomLevel}%</div>
          </div>
        </PDFContainer>
      </MainContainer>

      <ViewerFooter
        currentFile={currentFile}
        currentPage={currentPage}
        totalPages={totalPages}
        fileSize={fileSize}
      />
    </BaseLayout>
  );
}
