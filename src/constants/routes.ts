/**
 * 애플리케이션 경로 상수
 * 경로가 늘어나더라도 한 곳에서 관리할 수 있도록 중앙화
 */
export const ROUTES = {
  ROOT: '/',
  HOME: '/home',
  EDITOR: '/e-link/editor',
  VIEWER: '/e-link/viewer',
  API_TEST: '/api-test',
} as const;

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];
