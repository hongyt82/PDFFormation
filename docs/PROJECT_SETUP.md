# PDF Formatter - 프로젝트 구성 가이드

> 실제 React 프로젝트를 구성하기 위한 완전한 개발 스펙 가이드

**버전:** 1.2.2  
**최종 업데이트:** 2025-10-01

---

## 📋 목차

1. [기술 스택](#기술-스택)
2. [프로젝트 초기화](#프로젝트-초기화)
3. [의존성 설치](#의존성-설치)
4. [설정 파일](#설정-파일)
5. [폴더 구조 생성](#폴더-구조-생성)
6. [환경 변수](#환경-변수)
7. [빌드 및 배포](#빌드-및-배포)
8. [개발 환경 구성](#개발-환경-구성)
9. [체크리스트](#체크리스트)

---

## 기술 스택

### 핵심 기술

| 카테고리        | 기술         | 버전     | 용도                   |
| --------------- | ------------ | -------- | ---------------------- |
| **프레임워크**  | React        | 19.1.1   | UI 라이브러리          |
| **언어**        | TypeScript   | ^5.6.2   | 타입 안전성            |
| **빌드 도구**   | Vite         | ^6.0.11  | 개발 서버 & 빌드       |
| **라우팅**      | React Router | ^7.1.3   | 클라이언트 라우팅      |
| **상태 관리**   | Zustand      | ^5.0.2   | 전역 상태 관리         |
| **스타일링**    | Tailwind CSS | ^4.0.0   | 유틸리티 CSS           |
| **UI 컴포넌트** | ShadCN/UI    | latest   | 재사용 가능한 컴포넌트 |
| **아이콘**      | Lucide React | ^0.468.0 | SVG 아이콘             |

### 추가 라이브러리

| 라이브러리      | 버전   | 용도                 |
| --------------- | ------ | -------------------- |
| idb-keyval      | ^6.2.1 | IndexedDB 간편 사용  |
| react-draggable | ^4.4.6 | 드래그 기능          |
| clsx            | ^2.1.1 | 조건부 클래스명      |
| tailwind-merge  | ^2.6.0 | Tailwind 클래스 병합 |

---

## 프로젝트 초기화

### 1. Vite 프로젝트 생성

```bash
# npm 사용
npm create vite@latest pdf-formatter -- --template react-ts

# yarn 사용
yarn create vite pdf-formatter --template react-ts

# pnpm 사용
pnpm create vite pdf-formatter --template react-ts
```

### 2. 프로젝트 디렉토리 이동

```bash
cd pdf-formatter
```

### 3. Git 초기화 (선택사항)

```bash
git init
echo "node_modules\ndist\n.env.local\n.DS_Store" > .gitignore
```

---

## 의존성 설치

### package.json 전체 구성

```json
{
  "name": "pdf-formatter",
  "version": "1.2.2",
  "type": "module",
  "private": true,
  "description": "PDF 서식화 작성 에디터 - 드래그 앤 드롭 기반",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "lint": "eslint . --ext ts,tsx --report-unused-disable-directives --max-warnings 0",
    "type-check": "tsc --noEmit"
  },
  "dependencies": {
    "react": "^19.1.1",
    "react-dom": "^19.1.1",
    "react-router-dom": "^7.1.3",
    "zustand": "^5.0.2",
    "idb-keyval": "^6.2.1",
    "react-draggable": "^4.4.6",
    "lucide-react": "^0.468.0",
    "clsx": "^2.1.1",
    "tailwind-merge": "^2.6.0",
    "@radix-ui/react-accordion": "^1.2.2",
    "@radix-ui/react-alert-dialog": "^1.1.4",
    "@radix-ui/react-aspect-ratio": "^1.1.1",
    "@radix-ui/react-avatar": "^1.1.2",
    "@radix-ui/react-checkbox": "^1.1.3",
    "@radix-ui/react-collapsible": "^1.1.2",
    "@radix-ui/react-context-menu": "^2.2.4",
    "@radix-ui/react-dialog": "^1.1.4",
    "@radix-ui/react-dropdown-menu": "^2.1.4",
    "@radix-ui/react-hover-card": "^1.1.4",
    "@radix-ui/react-label": "^2.1.1",
    "@radix-ui/react-menubar": "^1.1.4",
    "@radix-ui/react-navigation-menu": "^1.2.3",
    "@radix-ui/react-popover": "^1.1.4",
    "@radix-ui/react-progress": "^1.1.1",
    "@radix-ui/react-radio-group": "^1.2.2",
    "@radix-ui/react-scroll-area": "^1.2.2",
    "@radix-ui/react-select": "^2.1.4",
    "@radix-ui/react-separator": "^1.1.1",
    "@radix-ui/react-slider": "^1.2.2",
    "@radix-ui/react-slot": "^1.1.1",
    "@radix-ui/react-switch": "^1.1.2",
    "@radix-ui/react-tabs": "^1.1.2",
    "@radix-ui/react-toast": "^1.2.4",
    "@radix-ui/react-toggle": "^1.1.1",
    "@radix-ui/react-toggle-group": "^1.1.1",
    "@radix-ui/react-tooltip": "^1.1.6",
    "recharts": "^2.15.0",
    "sonner": "^1.7.3",
    "vaul": "^1.1.3",
    "class-variance-authority": "^0.7.1",
    "date-fns": "^4.1.0",
    "react-day-picker": "^9.4.4",
    "react-resizable-panels": "^2.1.8",
    "input-otp": "^1.4.1",
    "embla-carousel-react": "^8.5.2"
  },
  "devDependencies": {
    "@types/react": "^19.0.6",
    "@types/react-dom": "^19.0.2",
    "@vitejs/plugin-react": "^4.3.4",
    "typescript": "^5.6.2",
    "vite": "^6.0.11",
    "@tailwindcss/vite": "^4.0.0",
    "tailwindcss": "^4.0.0",
    "autoprefixer": "^10.4.20",
    "eslint": "^9.17.0",
    "@typescript-eslint/eslint-plugin": "^8.19.1",
    "@typescript-eslint/parser": "^8.19.1",
    "eslint-plugin-react-hooks": "^5.1.0",
    "eslint-plugin-react-refresh": "^0.4.16"
  }
}
```

### 의존성 설치 명령어

```bash
# 모든 의존성 한번에 설치
npm install

# 또는 개별 설치
# 1. 핵심 의존성
npm install react@^19.1.1 react-dom@^19.1.1 react-router-dom@^7.1.3

# 2. 상태 관리 & 스토리지
npm install zustand@^5.0.2 idb-keyval@^6.2.1

# 3. 드래그 기능
npm install react-draggable@^4.4.6

# 4. UI 라이브러리
npm install lucide-react@^0.468.0 clsx@^2.1.1 tailwind-merge@^2.6.0

# 5. Radix UI 컴포넌트 (ShadCN 의존성)
npm install @radix-ui/react-dialog @radix-ui/react-dropdown-menu @radix-ui/react-slot
npm install @radix-ui/react-label @radix-ui/react-separator @radix-ui/react-checkbox
npm install @radix-ui/react-tabs @radix-ui/react-switch @radix-ui/react-toast
# ... (필요한 Radix UI 컴포넌트 모두 설치)

# 6. 개발 의존성
npm install -D typescript@^5.6.2 @types/react@^19.0.6 @types/react-dom@^19.0.2
npm install -D vite@^6.0.11 @vitejs/plugin-react@^4.3.4
npm install -D tailwindcss@^4.0.0 @tailwindcss/vite@^4.0.0
npm install -D eslint@^9.17.0 @typescript-eslint/eslint-plugin@^8.19.1
```

---

## 설정 파일

### 1. vite.config.ts

```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
      '@components': path.resolve(__dirname, './components'),
      '@pages': path.resolve(__dirname, './pages'),
      '@stores': path.resolve(__dirname, './stores'),
      '@hooks': path.resolve(__dirname, './hooks'),
      '@lib': path.resolve(__dirname, './lib'),
      '@utils': path.resolve(__dirname, './utils'),
      '@types': path.resolve(__dirname, './types'),
      '@constants': path.resolve(__dirname, './constants'),
      '@styles': path.resolve(__dirname, './styles'),
    },
  },
  server: {
    port: 3000,
    open: true,
    host: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'ui-vendor': ['lucide-react', 'clsx', 'tailwind-merge'],
          'state-vendor': ['zustand', 'idb-keyval'],
          'radix-vendor': [
            '@radix-ui/react-dialog',
            '@radix-ui/react-dropdown-menu',
            '@radix-ui/react-slot',
          ],
        },
      },
    },
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-router-dom',
      'zustand',
      'lucide-react',
    ],
  },
});
```

### 2. tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,

    /* Bundler mode */
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",

    /* Linting */
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,

    /* Path Mapping */
    "baseUrl": ".",
    "paths": {
      "@/*": ["./*"],
      "@components/*": ["./components/*"],
      "@pages/*": ["./pages/*"],
      "@stores/*": ["./stores/*"],
      "@hooks/*": ["./hooks/*"],
      "@lib/*": ["./lib/*"],
      "@utils/*": ["./utils/*"],
      "@types/*": ["./types/*"],
      "@constants/*": ["./constants/*"],
      "@styles/*": ["./styles/*"]
    }
  },
  "include": ["**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules", "dist"]
}
```

### 3. tsconfig.node.json

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2023"],
    "module": "ESNext",
    "skipLibCheck": true,

    /* Bundler mode */
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,

    /* Linting */
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["vite.config.ts"]
}
```

### 4. index.html (루트)

```html
<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/vite.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta
      name="description"
      content="PDF 서식화 작성 에디터 - 드래그 앤 드롭 기반"
    />
    <title>PDF Formatter</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/main.tsx"></script>
  </body>
</html>
```

### 5. main.tsx (루트)

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/globals.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

### 6. .eslintrc.cjs (선택사항)

```javascript
module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react-hooks/recommended',
  ],
  ignorePatterns: ['dist', '.eslintrc.cjs'],
  parser: '@typescript-eslint/parser',
  plugins: ['react-refresh'],
  rules: {
    'react-refresh/only-export-components': [
      'warn',
      { allowConstantExport: true },
    ],
    '@typescript-eslint/no-unused-vars': [
      'warn',
      {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
      },
    ],
    '@typescript-eslint/no-explicit-any': 'warn',
  },
};
```

### 7. .prettierrc (선택사항)

```json
{
  "semi": true,
  "trailingComma": "es5",
  "singleQuote": true,
  "printWidth": 100,
  "tabWidth": 2,
  "useTabs": false,
  "bracketSpacing": true,
  "arrowParens": "always"
}
```

---

## 폴더 구조 생성

### 자동 생성 스크립트

프로젝트 루트에서 실행:

```bash
# Unix/Linux/Mac
mkdir -p components/{common,editor/tools,viewer,layout,ui} \
         pages \
         stores \
         hooks \
         lib \
         utils \
         types \
         constants \
         styles \
         docs \
         guidelines \
         public

# Windows (PowerShell)
New-Item -ItemType Directory -Force -Path components/common, components/editor/tools, components/viewer, components/layout, components/ui, pages, stores, hooks, lib, utils, types, constants, styles, docs, guidelines, public
```

### 전체 폴더 구조

```
pdf-formatter/
├── public/                      # 정적 파일
│   ├── vite.svg
│   └── favicon.ico
│
├── components/                  # React 컴포넌트
│   ├── common/                 # 공통 컴포넌트
│   │   ├── ConfirmDialog.tsx
│   │   ├── ErrorBoundary.tsx
│   │   ├── ErrorDialog.tsx
│   │   └── InfoDialog.tsx
│   │
│   ├── editor/                 # 에디터 컴포넌트
│   │   ├── EditorHeader.tsx
│   │   ├── EditorFooter.tsx
│   │   ├── PDFWorkspace.tsx
│   │   ├── ToolPalette.tsx
│   │   ├── DraggableComponent.tsx
│   │   ├── BoundaryIndicator.tsx
│   │   └── tools/              # 도구별 컴포넌트
│   │       ├── BanTools.tsx
│   │       ├── CircleTools.tsx
│   │       ├── TextTools.tsx
│   │       ├── SignatureTools.tsx
│   │       ├── CheckboxTools.tsx
│   │       ├── CalendarTools.tsx
│   │       └── ToolsManager.tsx
│   │
│   ├── viewer/                 # 뷰어 컴포넌트
│   │   ├── ViewerHeader.tsx
│   │   └── ViewerFooter.tsx
│   │
│   ├── layout/                 # 레이아웃 컴포넌트
│   │   └── BaseLayout.tsx
│   │
│   └── ui/                     # ShadCN UI 컴포넌트 (55개)
│       ├── button.tsx
│       ├── dialog.tsx
│       ├── dropdown-menu.tsx
│       └── ... (기타 컴포넌트)
│
├── pages/                      # 페이지 컴포넌트
│   ├── HomePage.tsx
│   ├── EditorPage.tsx
│   ├── ViewerPage.tsx
│   └── NotFoundPage.tsx
│
├── stores/                     # Zustand 스토어
│   ├── editorStore.ts
│   └── errorStore.ts
│
├── hooks/                      # 커스텀 훅
│   ├── useBoundaryConstraint.ts
│   └── useErrorHandler.ts
│
├── lib/                        # 핵심 라이브러리
│   ├── boundaryUtils.ts
│   └── storage.ts
│
├── utils/                      # 유틸리티
│   ├── helpers.ts
│   ├── logger.ts
│   └── index.ts
│
├── types/                      # 타입 정의
│   └── index.ts
│
├── constants/                  # 상수
│   ├── config.ts
│   ├── mainmenu.ts
│   └── dialogMessages.ts
│
├── styles/                     # 스타일
│   ├── globals.css
│   ├── editor.css
│   └── viewer.css
│
├── docs/                       # 문서
│   ├── PROJECT_SETUP.md        # 현재 파일
│   ├── CODE_STRUCTURE.md
│   ├── BOUNDARY_CONSTRAINT_GUIDE.md
│   ├── ERROR_HANDLING_GUIDE.md
│   ├── STATE_PERSIST_GUIDE.md
│   └── DEPENDENCIES.md
│
├── guidelines/                 # 가이드라인
│   └── Guidelines.md
│
├── App.tsx                     # 메인 앱
├── main.tsx                    # 진입점
├── index.html                  # HTML
├── vite.config.ts              # Vite 설정
├── tsconfig.json               # TS 설정
├── tsconfig.node.json          # TS Node 설정
├── package.json                # 패키지 정보
├── README.md                   # 프로젝트 소개
└── .gitignore                  # Git 제외 파일
```

---

## 환경 변수

### .env.local (로컬 개발용)

```env
# 개발 환경
VITE_APP_ENV=development
VITE_APP_VERSION=1.2.2
VITE_APP_NAME=PDF Formatter

# API 설정 (필요시)
VITE_API_BASE_URL=http://localhost:8080/api
VITE_API_TIMEOUT=30000

# 로깅 설정
VITE_ENABLE_DEBUG_LOG=true
VITE_LOG_LEVEL=debug

# IndexedDB 설정
VITE_INDEXEDDB_NAME=pdf-formatter-db
VITE_INDEXEDDB_VERSION=1

# 기능 플래그
VITE_ENABLE_PERSIST=true
VITE_ENABLE_ERROR_BOUNDARY=true
```

### .env.production (프로덕션용)

```env
# 프로덕션 환경
VITE_APP_ENV=production
VITE_APP_VERSION=1.2.2
VITE_APP_NAME=PDF Formatter

# API 설정
VITE_API_BASE_URL=https://api.example.com
VITE_API_TIMEOUT=10000

# 로깅 설정
VITE_ENABLE_DEBUG_LOG=false
VITE_LOG_LEVEL=error

# IndexedDB 설정
VITE_INDEXEDDB_NAME=pdf-formatter-db
VITE_INDEXEDDB_VERSION=1

# 기능 플래그
VITE_ENABLE_PERSIST=true
VITE_ENABLE_ERROR_BOUNDARY=true
```

### 환경 변수 사용 예시

```typescript
// constants/config.ts에서 사용
export const IS_DEV = import.meta.env.DEV;
export const IS_PROD = import.meta.env.PROD;
export const APP_VERSION = import.meta.env.VITE_APP_VERSION || '1.0.0';
export const ENABLE_DEBUG_LOG =
  import.meta.env.VITE_ENABLE_DEBUG_LOG === 'true';

// 컴포넌트에서 사용
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
```

---

## 빌드 및 배포

### 개발 서버 실행

```bash
# 개발 서버 시작 (http://localhost:3000)
npm run dev

# 특정 포트로 실행
npm run dev -- --port 5000

# 네트워크에 노출
npm run dev -- --host
```

### 프로덕션 빌드

```bash
# 타입 체크
npm run type-check

# 빌드 (dist 폴더 생성)
npm run build

# 빌드 미리보기
npm run preview
```

### 빌드 최적화 옵션

```typescript
// vite.config.ts에 추가
export default defineConfig({
  build: {
    // 청크 크기 경고 제한 (KB)
    chunkSizeWarningLimit: 1000,

    // 최소화 옵션
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true, // 프로덕션에서 console.log 제거
        drop_debugger: true,
      },
    },

    // CSS 코드 스플리팅
    cssCodeSplit: true,

    // 소스맵 생성 (디버깅용)
    sourcemap: true,
  },
});
```

### Docker 배포 (선택사항)

**Dockerfile:**

```dockerfile
# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Production stage
FROM nginx:alpine

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
```

**nginx.conf:**

```nginx
server {
    listen 80;
    server_name localhost;

    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /assets {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    gzip on;
    gzip_types text/css application/javascript application/json;
}
```

**빌드 및 실행:**

```bash
# Docker 이미지 빌드
docker build -t pdf-formatter:1.2.2 .

# 컨테이너 실행
docker run -d -p 8080:80 pdf-formatter:1.2.2
```

---

## 개발 환경 구성

### VS Code 권장 확장

`.vscode/extensions.json`:

```json
{
  "recommendations": [
    "dbaeumer.vscode-eslint",
    "esbenp.prettier-vscode",
    "bradlc.vscode-tailwindcss",
    "ms-vscode.vscode-typescript-next",
    "dsznajder.es7-react-js-snippets",
    "formulahendry.auto-rename-tag",
    "christian-kohler.path-intellisense"
  ]
}
```

### VS Code 설정

`.vscode/settings.json`:

```json
{
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": true
  },
  "typescript.tsdk": "node_modules/typescript/lib",
  "typescript.enablePromptUseWorkspaceTsdk": true,
  "tailwindCSS.experimental.classRegex": [
    ["cn\\(([^)]*)\\)", "['\"`]([^'\"`]*)['\"`]"]
  ],
  "files.associations": {
    "*.css": "tailwindcss"
  }
}
```

### 디버깅 설정

`.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "chrome",
      "request": "launch",
      "name": "Launch Chrome",
      "url": "http://localhost:3000",
      "webRoot": "${workspaceFolder}",
      "sourceMaps": true,
      "sourceMapPathOverrides": {
        "webpack:///./~/*": "${workspaceFolder}/node_modules/*",
        "webpack:///./*": "${workspaceFolder}/*"
      }
    }
  ]
}
```

---

## 체크리스트

### 프로젝트 초기화 체크리스트

- [ ] Node.js 20+ 설치 확인
- [ ] npm/yarn/pnpm 설치 확인
- [ ] Vite 프로젝트 생성
- [ ] Git 초기화 (선택사항)

### 의존성 설치 체크리스트

- [ ] React 19.1.1 설치
- [ ] React Router 7.1.3 설치
- [ ] Zustand 5.0.2 설치
- [ ] Tailwind CSS 4.0 설치
- [ ] ShadCN UI 컴포넌트 설치
- [ ] 기타 필수 라이브러리 설치
- [ ] 개발 의존성 설치

### 설정 파일 체크리스트

- [ ] `vite.config.ts` 생성
- [ ] `tsconfig.json` 생성
- [ ] `tsconfig.node.json` 생성
- [ ] `index.html` 생성
- [ ] `main.tsx` 생성
- [ ] `.eslintrc.cjs` 생성 (선택)
- [ ] `.prettierrc` 생성 (선택)
- [ ] `.env.local` 생성
- [ ] `.gitignore` 생성

### 폴더 구조 체크리스트

- [ ] `components/` 디렉토리 구조 생성
- [ ] `pages/` 디렉토리 생성
- [ ] `stores/` 디렉토리 생성
- [ ] `hooks/` 디렉토리 생성
- [ ] `lib/` 디렉토리 생성
- [ ] `utils/` 디렉토리 생성
- [ ] `types/` 디렉토리 생성
- [ ] `constants/` 디렉토리 생성
- [ ] `styles/` 디렉토리 생성
- [ ] `docs/` 디렉토리 생성
- [ ] `guidelines/` 디렉토리 생성
- [ ] `public/` 디렉토리 생성

### 핵심 파일 생성 체크리스트

- [ ] `App.tsx` 생성 (라우팅 설정)
- [ ] `styles/globals.css` 생성 (Tailwind 설정)
- [ ] `types/index.ts` 생성 (타입 정의)
- [ ] `constants/config.ts` 생성 (설정 상수)
- [ ] `stores/editorStore.ts` 생성 (에디터 상태)
- [ ] `stores/errorStore.ts` 생성 (에러 상태)
- [ ] `utils/helpers.ts` 생성 (헬퍼 함수)
- [ ] `utils/logger.ts` 생성 (로깅 시스템)

### 페이지 컴포넌트 체크리스트

- [ ] `pages/HomePage.tsx` 생성
- [ ] `pages/EditorPage.tsx` 생성
- [ ] `pages/ViewerPage.tsx` 생성
- [ ] `pages/NotFoundPage.tsx` 생성

### ShadCN UI 설치 체크리스트

- [ ] Button 컴포넌트
- [ ] Dialog 컴포넌트
- [ ] DropdownMenu 컴포넌트
- [ ] Separator 컴포넌트
- [ ] Checkbox 컴포넌트
- [ ] Tabs 컴포넌트
- [ ] Switch 컴포넌트
- [ ] Toast 컴포넌트
- [ ] (나머지 필요한 컴포넌트)

### 개발 환경 체크리스트

- [ ] VS Code 확장 설치
- [ ] VS Code 설정 구성
- [ ] ESLint 설정
- [ ] Prettier 설정
- [ ] Tailwind CSS IntelliSense 작동 확인

### 테스트 체크리스트

- [ ] `npm run dev` 정상 실행 확인
- [ ] 브라우저에서 http://localhost:3000 접속
- [ ] 라우팅 작동 확인 (/, /home, /e-link/editor, /e-link/viewer)
- [ ] Tailwind CSS 적용 확인
- [ ] 타입 체크 통과 (`npm run type-check`)
- [ ] 빌드 성공 확인 (`npm run build`)

### 배포 준비 체크리스트

- [ ] 환경 변수 설정 (.env.production)
- [ ] 프로덕션 빌드 테스트
- [ ] 빌드 결과물 확인 (dist/)
- [ ] 성능 최적화 확인
- [ ] SEO 메타 태그 설정
- [ ] 에러 핸들링 검증

---

## 빠른 시작 (TL;DR)

프로젝트를 빠르게 시작하려면:

```bash
# 1. 프로젝트 생성
npm create vite@latest pdf-formatter -- --template react-ts
cd pdf-formatter

# 2. 의존성 설치
npm install

# 3. 추가 패키지 설치
npm install react-router-dom zustand idb-keyval react-draggable
npm install lucide-react clsx tailwind-merge
npm install -D tailwindcss @tailwindcss/vite

# 4. 폴더 구조 생성
mkdir -p components/{common,editor/tools,viewer,layout,ui} \
         pages stores hooks lib utils types constants styles docs guidelines

# 5. 설정 파일 복사
# vite.config.ts, tsconfig.json, styles/globals.css 등 복사

# 6. 개발 서버 실행
npm run dev
```

---

## 추가 리소스

### 공식 문서

- [React 19 문서](https://react.dev/)
- [Vite 문서](https://vite.dev/)
- [TypeScript 문서](https://www.typescriptlang.org/)
- [Tailwind CSS v4 문서](https://tailwindcss.com/)
- [Zustand 문서](https://docs.pmnd.rs/zustand)
- [React Router 문서](https://reactrouter.com/)
- [ShadCN UI 문서](https://ui.shadcn.com/)

### 유용한 도구

- [Lucide Icons](https://lucide.dev/) - 아이콘 검색
- [Tailwind CSS Cheat Sheet](https://tailwindcomponents.com/cheatsheet/)
- [TypeScript Playground](https://www.typescriptlang.org/play)

---

## 문제 해결

### 일반적인 문제

**Q: npm install 실패**

```bash
# 캐시 삭제 후 재시도
rm -rf node_modules package-lock.json
npm cache clean --force
npm install
```

**Q: Tailwind CSS 적용 안 됨**

```bash
# Vite 서버 재시작
# vite.config.ts에 @tailwindcss/vite 플러그인 확인
# globals.css import 확인
```

**Q: 타입 에러 발생**

```bash
# TypeScript 서버 재시작 (VS Code)
# Ctrl+Shift+P > "TypeScript: Restart TS Server"

# 타입 체크
npm run type-check
```

**Q: 빌드 실패**

```bash
# 개발 의존성 확인
npm install -D @types/react @types/react-dom

# node_modules 재설치
rm -rf node_modules
npm install
```

---

**프로젝트 구성 완료 후 개발을 시작하세요!**

질문이나 이슈가 있다면 팀과 공유해주세요.

**문서 버전:** 1.2.2  
**마지막 검증:** 2025-10-01
