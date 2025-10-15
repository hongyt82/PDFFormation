import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { EditorPage } from './pages/EditorPage';
import { ViewerPage } from './pages/ViewerPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ErrorDialog } from './components/common/ErrorDialog';
import { globalErrorHandler } from './utils/errorHandler';
import { useEffect } from 'react';

/**
 * Entry
 * @constructor
 */
export default function App() {
  // 전역 에러 핸들러 초기화
  useEffect(() => {
    globalErrorHandler.init();
  }, []);

  return (
    <ErrorBoundary>
      <Router>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/home" element={<HomePage />} />
          <Route path="/e-link/editor" element={<EditorPage />} />
          <Route path="/e-link/viewer" element={<ViewerPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>

        {/* 전역 에러 다이얼로그 */}
        <ErrorDialog />
      </Router>
    </ErrorBoundary>
  );
}
