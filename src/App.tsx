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
import { RouteGuard } from './components/common/RouteGuard';
import { customRouteGuardConfig } from './constants/routeGuardConfig';
import { globalErrorHandler } from './utils/errorHandler';
import { getPageTitle } from './constants/pageTitles';
import {
    APP_MODE,
    getCurrentOrigin,
    getExternalPublicUrl,
    getProxyDotDoEnabled,
    IS_DEV,
    getEffectiveApiBaseUrl,
    APP_MODE_DETAIL_INFO,
} from './constants/config';
import { ROUTES } from './constants/routes';
import { useEffect } from 'react';
import { ApiTestPage } from './pages/ApiTestPage';
import LodashTestPage from './pages/LodashTestPage';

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
        // Show current MAIN_URL for verification
        // eslint-disable-next-line no-console
        console.log(
            '[env] ORIGIN =',
            getCurrentOrigin(),
            'MODE =',
            APP_MODE,
            'OUT_MAIN =',
            getExternalPublicUrl(),
            'PROXY_DOT_DO =',
            getProxyDotDoEnabled(),
            'API_EFFECTIVE =',
            getEffectiveApiBaseUrl(),
            'IS_DEV=',
            IS_DEV,
            'APP_MODE_DETAIL_INFO=',
            APP_MODE_DETAIL_INFO
        );
    }, []);

    return (
        <ErrorBoundary>
            <Router>
                <DynamicTitle />
                <RouteGuard config={customRouteGuardConfig} />
                <Routes>
                    <Route path={ROUTES.ROOT} element={<HomePage />} />
                    {IS_DEV && <Route path={ROUTES.HOME} element={<HomePage />} />}
                    <Route path={ROUTES.EDITOR} element={<EditorPage />} />
                    <Route path={ROUTES.VIEWER} element={<ViewerPage />} />
                    {IS_DEV && <Route path={ROUTES.API_TEST} element={<ApiTestPage />} />}
                    {IS_DEV && <Route path={ROUTES.LODASH_TEST} element={<LodashTestPage />} />}
                    <Route path="*" element={<NotFoundPage />} />
                </Routes>

                {/* 전역 에러 다이얼로그 */}
                <ErrorDialog />
            </Router>
        </ErrorBoundary>
    );
}
