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
import { getPageTitle } from './constants/pageTitles';
import { ROUTES } from './constants/routes';
import { useEffect } from 'react';
import { RouteGuard } from './components/common/RouteGuard.tsx';
import { customRouteGuardConfig } from './constants/routeGuardConfig.ts';

/**
 * 동적 타이틀 설정 컴포넌트
 */
function DynamicTitle() {
  const location = useLocation();

  useEffect(() => {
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
        <RouteGuard config={customRouteGuardConfig} />
        <Routes>
          <Route path={ROUTES.ROOT} element={<HomePage />} />
          <Route path={ROUTES.HOME} element={<HomePage />} />
          <Route path={ROUTES.EDITOR} element={<EditorPage />} />
          <Route path={ROUTES.VIEWER} element={<ViewerPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>

        {/* 전역 에러 다이얼로그 */}
        <ErrorDialog />
      </Router>
    </ErrorBoundary>
  );
}
