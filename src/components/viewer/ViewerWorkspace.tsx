// src/components/viewer/ViewerWorkspace.tsx
import { forwardRef } from 'react';
import {
  PDFWorkspace,
  type PDFWorkspaceHandle,
  type PDFWorkspaceProps,
} from '../workspace/PDFWorkspace';

// 뷰어에서도 PDFWorkspace 의 handle 그대로 사용
export type ViewerWorkspaceHandle = PDFWorkspaceHandle;

// 뷰어에서는 항상 readonly=true 로 쓸 거라
// 밖에서 readonly 를 바꿀 수 없게 막아둠
export type ViewerWorkspaceProps = Omit<PDFWorkspaceProps, 'readonly'>;

export const ViewerWorkspace = forwardRef<
  ViewerWorkspaceHandle,
  ViewerWorkspaceProps
>((props, ref) => {
  return <PDFWorkspace ref={ref} {...props} readonly={true} />;
});

ViewerWorkspace.displayName = 'ViewerWorkspace';
