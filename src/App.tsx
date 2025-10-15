import {
  BrowserRouter as Router,
  Routes,
  Route,
  useLocation,
} from 'react-router-dom';
import { EditorPage } from './pages/EditorPage';
import { ViewerPage } from './pages/ViewerPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ErrorDialog } from './components/common/ErrorDialog';
import { globalErrorHandler } from './utils/errorHandler';
import { useEffect } from 'react';

/**
 * 동적 타이틀 설정 컴포넌트
 */
function DynamicTitle() {
  const location = useLocation();

  useEffect(() => {
    const getPageTitle = (pathname: string): string => {
      switch (pathname) {
        case '/e-link/editor':
          return 'PDF Formatter';
        case '/e-link/viewer':
          return 'PDF Viewer';
        case '/home':
          return 'Home';
        case '/':
          return 'PDF System';
        default:
          return 'PDF System';
      }
    };

    const title = getPageTitle(location.pathname);
    document.title = title;
  }, [location.pathname]);

  return null;
}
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
        <DynamicTitle />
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
