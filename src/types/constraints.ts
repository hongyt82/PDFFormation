// src/types/constraints.ts

// constraint.json 전체 문서 구조
export interface ConstraintDoc {
  // components.json 과 같은 문서 ID (예: "W2345A")
  docId: string;
  pages: ConstraintPageRule[];
}

// 페이지 단위 규칙
export interface ConstraintPageRule {
  // 1부터 시작하는 페이지 번호
  page: number;
  components: ConstraintComponentRule[];
}

// 개별 컴포넌트에 대한 규칙
export interface ConstraintComponentRule {
  // components.json 의 id 와 동일
  id: string;

  // 체크박스들을 라디오처럼 묶을 때 사용
  groupby?: string[]; // 같이 묶일 다른 컴포넌트 ID 목록
  behavior?: 'radio'; // 라디오 동작 등 추후 용도 지정

  // 값에 따른 조건식 목록
  constraints?: ConstraintExpression[];

  // 조건 결과에 따라 다른 컴포넌트에 값을 전달하는 이벤트 목록
  events?: ConstraintEvent[];
}

// 조건식 한 줄
export interface ConstraintExpression {
  // 예: "100 < value && value < 1000"
  // 예: "W2345A0012002.value - value"
  // 예: "default"
  expression: string;

  // 예: "allow", "warning", "error", "calculated"
  status: string;
}

// 조건 결과에 따른 이벤트 한 줄
export interface ConstraintEvent {
  // 어떤 status 에서 동작할지 (allow, warning, error, calculated 등)
  onStatus: string;

  // 영향을 주는 대상 컨트롤 ID
  targetId: string;

  // 전달할 값
  //  - "0", "1" 같은 상수
  //  - "result" 라고 두면 계산 결과 값을 전달하는 의미로 사용할 예정
  targetValue: string;
}
