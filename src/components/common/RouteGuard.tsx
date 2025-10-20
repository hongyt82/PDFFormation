import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../constants/routes.ts';
import { IS_DEV } from '../../constants/config.ts';
/**
 * 경로 변경 인터셉터 설정
 */
export interface RouteGuardConfig {
  /** 경로 변경 전 실행할 함수 */
  onBeforeRouteChange?: (
    from: string,
    to: string
  ) => boolean | Promise<boolean>;
  /** 경로 변경 후 실행할 함수 */
  onAfterRouteChange?: (from: string, to: string) => void | Promise<void>;
  /** 특정 경로에 대한 가드 설정 */
  guards?: {
    [path: string]: {
      /** 접근 권한 체크 함수 */
      canAccess?: (from: string, to: string) => boolean | Promise<boolean>;
      /** 리다이렉트 경로 (접근 불가 시) */
      redirectTo?: string;
      /** 접근 불가 시 실행할 함수 */
      onAccessDenied?: (from: string, to: string) => void;
    };
  };
  /** 디버그 모드 */
  debug?: boolean;
}

/**
 * RouteGuard 컴포넌트
 * 경로 변경을 중간에서 가로채서 제어 로직을 실행
 */
export function RouteGuard({ config }: { config: RouteGuardConfig }) {
  const location = useLocation();
  const navigate = useNavigate();
  const previousPathRef = useRef<string>(location.pathname);
  const isNavigatingRef = useRef<boolean>(false);

  useEffect(() => {
    const currentPath = location.pathname;
    const previousPath = previousPathRef.current;

    // 같은 경로면 무시
    if (currentPath === previousPath) return;

    // 이미 네비게이션 중이면 무시
    if (isNavigatingRef.current) return;

    const handleRouteChange = async () => {
      try {
        isNavigatingRef.current = true;

        if (config.debug) {
          console.log('🛡️ [RouteGuard] 경로 변경 감지:', {
            from: previousPath,
            to: currentPath,
            timestamp: new Date().toISOString(),
          });
        }

        // 1. 경로 변경 전 로직 실행
        if (config.onBeforeRouteChange) {
          const canProceed = await config.onBeforeRouteChange(
            previousPath,
            currentPath
          );
          if (canProceed === false) {
            if (config.debug) {
              console.log('🚫 [RouteGuard] 경로 변경 차단:', {
                from: previousPath,
                to: currentPath,
              });
            }
            // 이전 경로로 되돌리기
            navigate(previousPath, { replace: true });
            return;
          }
        }

        // 2. 특정 경로 가드 체크
        if (config.guards && config.guards[currentPath]) {
          const guard = config.guards[currentPath];

          if (guard.canAccess) {
            const hasAccess = await guard.canAccess(previousPath, currentPath);
            if (!hasAccess) {
              if (config.debug) {
                console.log('🚫 [RouteGuard] 접근 권한 없음:', {
                  from: previousPath,
                  to: currentPath,
                });
              }

              // 접근 불가 시 실행할 함수
              if (guard.onAccessDenied) {
                guard.onAccessDenied(previousPath, currentPath);
              }

              // 리다이렉트 또는 이전 경로로 되돌리기
              if (guard.redirectTo) {
                navigate(guard.redirectTo, { replace: true });
              } else {
                navigate(previousPath, { replace: true });
              }
              return;
            }
          }
        }

        // 3. 경로 변경 후 로직 실행
        if (config.onAfterRouteChange) {
          await config.onAfterRouteChange(previousPath, currentPath);
        }

        if (config.debug) {
          console.log('✅ [RouteGuard] 경로 변경 완료:', {
            from: previousPath,
            to: currentPath,
          });
        }
      } catch (error) {
        console.error('❌ [RouteGuard] 경로 변경 중 오류:', error);
        // 오류 발생 시 이전 경로로 되돌리기
        navigate(previousPath, { replace: true });
      } finally {
        isNavigatingRef.current = false;
        previousPathRef.current = currentPath;
      }
    };

    handleRouteChange();
  }, [location.pathname, navigate, config]);

  return null;
}

/**
 * RouteGuard 훅
 * 컴포넌트에서 직접 사용할 수 있는 훅
 */
export function useRouteGuard(config: RouteGuardConfig) {
  const navigate = useNavigate();

  const guardRoute = async (from: string, to: string) => {
    if (config.onBeforeRouteChange) {
      const canProceed = await config.onBeforeRouteChange(from, to);
      if (canProceed === false) {
        return false;
      }
    }

    if (config.guards && config.guards[to]) {
      const guard = config.guards[to];
      if (guard.canAccess) {
        const hasAccess = await guard.canAccess(from, to);
        if (!hasAccess) {
          if (guard.redirectTo) {
            navigate(guard.redirectTo);
          }
          return false;
        }
      }
    }

    if (config.onAfterRouteChange) {
      await config.onAfterRouteChange(from, to);
    }

    return true;
  };

  return { guardRoute };
}

/**
 * 기본 RouteGuard 설정
 */
export const defaultRouteGuardConfig: RouteGuardConfig = {
  debug: IS_DEV,
  onBeforeRouteChange: (from, to) => {
    console.log('🔄 [RouteGuard] 경로 변경 시작:', { from, to });
    return true;
  },
  onAfterRouteChange: (from, to) => {
    console.log('✅ [RouteGuard] 경로 변경 완료:', { from, to });
  },
  guards: {
    [ROUTES.EDITOR]: {
      canAccess: (from, to) => {
        // 예: 로그인 상태 체크, 권한 체크 등
        console.log('🔒 [RouteGuard] 편집기 접근 권한 체크:', { from, to });
        return true;
      },
      onAccessDenied: (from, to) => {
        console.log('🚫 [RouteGuard] 편집기 접근 거부:', { from, to });
      },
    },
    [ROUTES.VIEWER]: {
      canAccess: (from, to) => {
        console.log('🔒 [RouteGuard] 뷰어 접근 권한 체크:', { from, to });
        return true;
      },
    },
  },
};
