# PDF Formatter Application

React 19.1.1 기반의 고정 레이아웃 PDF 뷰어 및 에디터 애플리케이션입니다.

## 🚀 주요 기능

### 📄 PDF Editor
- **고정 레이아웃**: 헤더(60px), 메인, 푸터(60px) 완전 고정 구조
- **A4 비율 유지**: PDF 페이지 520x736px 고정 크기
- **도구 팔레트**: 좌측 200px 고정 폭 사이드바
- **6가지 카테고리**: 금지, 텍스트박스, 체크박스, 캘린더, 서명, 원형
- **오버레이 시스템**: 카테고리 선택 시 자동 활성화
- **페이지 네비게이션**: 푸터에서 페이지 이동 및 관리

### 💾 상태 관리
- **Zustand + IndexedDB**: 완전한 상태 저장/복원 시스템
- **자동 저장**: 작업 내용 실시간 저장
- **토글 기능**: 상태 저장 ON/OFF 전환

### 🚨 에러 핸들링
- **통합 에러 다이얼로그**: 일관된 UI로 모든 에러 표시
- **자동 감지**: 400대/500대 HTTP 에러, React 런타임 에러
- **404 페이지**: 존재하지 않는 라우트 자동 처리
- **전역 상태 관리**: Zustand 기반 에러 상태 관리

### 📐 경계 제한
- **드래그 앤 드롭 방식**: 도구 선택 시 좌측 상단에 컴포넌트 자동 생성
- **강제 경계 제한**: 컴포넌트가 절대로 PDF 페이지 영역(520x736px)을 벗어날 수 없음
- **실시간 경고**: 경계 근처에서 빨간색 경고선 + 메시지 표시
- **이중 안전장치**: 드래그 중 다중 경계 체크로 완벽한 제한
- **그리드 스냅**: 5px 단위 정렬 지원

## 📁 프로젝트 구조

```
├── App.tsx                     # 메인 애플리케이션 + ErrorBoundary
├── components/
│   ├── common/
│   │   ├── ConfirmDialog.tsx        # 확인 다이얼로그
│   │   ├── InfoDialog.tsx           # 정보 다이얼로그
│   │   ├── ErrorDialog.tsx          # 에러 다이얼로그
│   │   └── ErrorBoundary.tsx        # React Error Boundary
│   ├── editor/
│   │   ├── BoundaryIndicator.tsx    # 경계 시각적 인디케이터 ⭐ NEW
│   │   ├── DraggableComponent.tsx   # 드래그 가능 컴포넌트 래퍼 ⭐ NEW
│   │   └── ...                      # 기타 에디터 컴포넌트
│   ├── viewer/                      # PDF 뷰어 컴포넌트
│   └── ui/                          # shadcn/ui 컴포넌트
├── stores/
│   ├── editorStore.ts               # 에디터 상태 관리 (경계 제한 통합)
│   └── errorStore.ts                # 에러 상태 관리
├── hooks/
│   ├── useErrorHandler.ts           # 에러 핸들링 훅
│   └── useBoundaryConstraint.ts     # 경계 제한 훅 ⭐ NEW
├── pages/
│   ├── HomePage.tsx
│   ├── EditorPage.tsx
│   ├── ViewerPage.tsx
│   └── NotFoundPage.tsx             # 404 페이지
├── constants/
│   ├── mainmenu.ts                  # 메뉴 라벨
│   └── dialogMessages.ts            # 다이얼로그 메시지
├── lib/
│   ├── storage.ts                   # IndexedDB 유틸리티
│   └── boundaryUtils.ts             # 경계 제한 유틸리티 ⭐ NEW
└── docs/
    ├── STATE_PERSIST_GUIDE.md       # 상태 저장 가이드
    ├── ERROR_HANDLING_GUIDE.md      # 에러 핸들링 가이드
    └── BOUNDARY_CONSTRAINT_GUIDE.md # 경계 제한 가이드 ⭐ NEW
```

## 🎯 라우팅

| 경로 | 페이지 | 설명 |
|------|--------|------|
| `/` | HomePage | 홈 페이지 |
| `/home` | HomePage | 홈 페이지 (별칭) |
| `/e-link/editor` | EditorPage | PDF 에디터 |
| `/e-link/viewer` | ViewerPage | PDF 뷰어 |
| `*` (기타) | NotFoundPage | 404 페이지 |

## 🛠️ 기술 스택

- **React 19.1.1**: UI 프레임워크
- **TypeScript**: 타입 안정성
- **Tailwind CSS v4**: 스타일링
- **Zustand**: 상태 관리
- **React Router**: 라우팅
- **shadcn/ui**: UI 컴포넌트
- **Lucide React**: 아이콘
- **IndexedDB**: 클라이언트 저장소

## 📖 사용 가이드

### 에러 핸들링 시스템 사용법

#### 1. API 요청 에러 처리

```typescript
import { useErrorHandler } from './hooks/useErrorHandler';

function MyComponent() {
  const { handleFetchError } = useErrorHandler();

  const fetchData = async () => {
    const response = await fetch('/api/data');
    
    if (!response.ok) {
      await handleFetchError(response);
      return;
    }

    const data = await response.json();
    // 데이터 처리...
  };
}
```

#### 2. 비동기 함수 자동 에러 처리

```typescript
import { useErrorHandler } from './hooks/useErrorHandler';

function MyComponent() {
  const { wrapAsync } = useErrorHandler();

  const fetchData = wrapAsync(async () => {
    const response = await fetch('/api/data');
    return response.json();
  }, '데이터를 불러오는 중 오류가 발생했습니다.');
}
```

#### 3. 수동 에러 표시

```typescript
import { useErrorStore } from './stores/errorStore';

function MyComponent() {
  const { showError } = useErrorStore();

  const handleAction = () => {
    if (someCondition) {
      showError(
        'client-error',
        '잘못된 입력입니다.',
        '상세 정보...'
      );
    }
  };
}
```

### 에러 타입

| 타입 | 설명 | 동작 |
|------|------|------|
| `not-found` | 404 에러 | 홈으로 이동 |
| `client-error` | 400대 에러 | 다이얼로그 닫기 |
| `server-error` | 500대 에러 | 다이얼로그 닫기 |
| `network-error` | 네트워크 에러 | 다이얼로그 닫기 |
| `runtime-error` | 런타임 에러 | 페이지 새로고침 |
| `general-error` | 일반 에러 | 다이얼로그 닫기 |

## 📚 상세 문서

### 🚀 시작하기
- [🛠️ 프로젝트 구성 가이드](/docs/PROJECT_SETUP.md) ⭐ **필독**
  - 프로젝트 초기화 완전 가이드
  - 의존성 설치 (package.json 전체)
  - 설정 파일 (vite.config.ts, tsconfig.json)
  - 폴더 구조 생성 스크립트
  - 환경 변수 설정
  - 빌드 & 배포 가이드
  - 체크리스트 (30개+)

- [🔒 오프라인 배포 가이드](/docs/OFFLINE_DEPLOYMENT.md) 🏢 **폐쇄망 필수**
  - 외부 네트워크 없는 완전 오프라인 배포
  - 의존성 완전 번들링 (node_modules)
  - 정적 자원 완전 내재화 (폰트, 이미지)
  - 에어갭 환경 패키징 방법
  - USB/DVD 전송 및 설치
  - 오프라인 검증 스크립트
  - 보안 설정 (HTTPS, 권한)

### 📖 아키텍처 & 구조
- [📁 코드 구조 및 아키텍처 가이드](/docs/CODE_STRUCTURE.md)
  - 전체 디렉토리 구조 설명
  - 아키텍처 레이어 구조
  - 데이터 플로우
  - 코딩 컨벤션
  - 유지보수 가이드

### 🔧 기능별 가이드
- [📐 경계 제한 시스템](/docs/BOUNDARY_CONSTRAINT_GUIDE.md)
- [⚠️ 에러 핸들링 시스템](/docs/ERROR_HANDLING_GUIDE.md)
- [💾 상태 저장 시스템](/docs/STATE_PERSIST_GUIDE.md)
- [📦 의존성 관리](/docs/DEPENDENCIES.md)

## 🎨 레이아웃 구조

```
┌─────────────────────────────────────────────────────────────┐
│  [☰] [🚫] [T] [☑] [📅] [✍] [⭕]  주기-3592  [💾] [</>] [37P] [👁]  │  ← 헤더 (60px)
├─────────────────────────────────────────────────────────────┤
│ ┌──────┬──────────────────────────────────────────────┐     │
│ │      │                                              │     │
│ │ Tool │          PDF Page (520x736px)               │     │
│ │Palette│              A4 비율 유지                    │     │  ← 메인 영역
│ │200px │                                              │     │
│ │      │                                              │     │
│ └──────┴──────────────────────────────────────────────┘     │
├─────────────────────────────────────────────────────────────┤
│             [◀] 1 / 37 [▶]  [페이지 입력]                    │  ← 푸터 (60px)
└─────────────────────────────────────────────────────────────┘
```

## 🔧 개발 환경 설정

### 필수 요구사항

- Node.js 18+
- npm 또는 yarn

### 설치 및 실행

```bash
# 의존성 설치
npm install

# 개발 서버 실행
npm run dev

# 빌드
npm run build

# 프리뷰
npm run preview
```

## 🧪 테스트 시나리오

### 에러 핸들링 테스트

1. **404 에러**
   - 브라우저에서 `/invalid-route` 접근
   - 404 페이지 표시 확인
   - 에러 다이얼로그 "홈으로" 버튼 클릭

2. **상태 저장/복원**
   - `/e-link/editor`로 이동
   - 카테고리 "금지" 선택
   - 페이지 5로 이동
   - F5 새로고침 → 상태 유지 확인

3. **오버레이 시스템**
   - 카테고리 선택 시 오버레이 자동 활성화
   - 눈 아이콘(👁) 클릭으로 토글

## 📝 변경 이력

### v1.2.2 (2025-10-01) - 페이지별 초기화 기능 추가
#### 🎯 기능 개선
- ✨ 전체 페이지 초기화 기능 추가 (기존 기능 유지)
- ✨ 현재 페이지만 초기화 기능 추가 (새로운 기능)
- 🔄 햄버거 메뉴에 2개 초기화 옵션 제공
- 📝 메뉴 라벨 명확화: "PDF 전체 페이지 서식화 작성 초기화"

### v1.2.1 (2025-10-01) - 드래그 앤 드롭 + 코드 구조 정리
#### 🎯 기능 개선
- ✨ 드래그 앤 드롭 방식으로 컴포넌트 생성 변경
- 🔒 이중 안전장치로 경계 제한 강화 (절대 벗어날 수 없음)
- ⚠️ 실시간 경고 시스템 (경계 근처 빨간 경고선 + 메시지)
- 🚨 경계 벗어남 감지 시 상단 경고 배너 표시
- 🎯 도구 선택 시 좌측 상단(20, 40)에 자동 생성
- 🔄 PDFWorkspace 컴포넌트 전면 개편

#### 🏗️ 아키텍처 개선
- 📁 `/types/index.ts` 추가 - 전체 타입 정의 통합 (40개+ 타입)
- 📁 `/constants/config.ts` 추가 - 모든 설정 상수 중앙화
- 📁 `/utils/helpers.ts` 추가 - 공통 헬퍼 함수 40개+ 
- 📁 `/utils/logger.ts` 추가 - 통합 로깅 시스템
- 📁 `/docs/CODE_STRUCTURE.md` 추가 - 코드 구조 가이드
- 📁 `/guidelines/Guidelines.md` 전면 개편 - 개발 가이드라인 상세화

#### 📦 코드 품질 향상
- ✅ TypeScript 타입 안전성 강화
- ✅ 코딩 컨벤션 통일
- ✅ JSDoc 주석 추가
- ✅ Import 순서 정리
- ✅ 유지보수성 대폭 향상

### v1.2.0 (2025-10-01) - 경계 제한 시스템 추가
- ✨ 경계 제한 유틸리티 (`boundaryUtils.ts`) 추가
- ✨ `useBoundaryConstraint` 커스텀 훅 추가
- ✨ `BoundaryIndicator` 컴포넌트 추가 (시각적 피드백)
- ✨ `DraggableComponent` 래퍼 컴포넌트 추가
- 🔄 `editorStore`에 위치/크기 업데이트 액션 추가
- 📐 PDF 페이지 경계(520x736px) 자동 제한 구현
- 📖 경계 제한 가이드 문서 작성

### v1.1.0 (2025-10-01) - 에러 핸들링 시스템 추가
- ✨ ErrorDialog 컴포넌트 추가
- ✨ ErrorBoundary 컴포넌트 추가
- ✨ errorStore (Zustand) 추가
- ✨ useErrorHandler 훅 추가
- ✨ NotFoundPage (404) 추가
- 📖 에러 핸들링 가이드 문서 작성

### v1.0.0 (2025-09-30) - 초기 버전
- 🎉 PDF Editor 기본 기능 구현
- 💾 Zustand + IndexedDB 상태 저장 시스템
- 🎨 고정 레이아웃 및 도구 팔레트
- 📄 상태 저장 가이드 문서 작성

## 🤝 기여 가이드

1. 새로운 에러 타입 추가 시 `errorStore.ts`의 `ErrorType` 수정
2. 에러 메시지 추가 시 `dialogMessages.ts` 수정
3. 공통 컴포넌트는 `components/common/` 디렉토리에 배치
4. 문서 업데이트는 `docs/` 디렉토리에 마크다운으로 작성

## 📄 라이선스

이 프로젝트는 내부 사용 목적으로 제작되었습니다.

---

**마지막 업데이트:** 2025-10-01  
**버전:** 1.2.2  
**배포 환경:** 온라인 / **오프라인(폐쇄망)** ✅
