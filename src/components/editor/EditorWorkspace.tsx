// src/components/editor/EditorWorkspace.tsx
import { forwardRef } from 'react';
import {
  PDFWorkspace,
  type PDFWorkspaceHandle,
  type PDFWorkspaceProps,
} from '../workspace/PDFWorkspace';

export type EditorWorkspaceHandle = PDFWorkspaceHandle;

export type EditorWorkspaceProps = Omit<
  PDFWorkspaceProps,
  'fileUrl' | 'overlays' | 'logicalPages' | 'currentPage' | 'onOverlaysChange'
>;

export const EditorWorkspace = forwardRef<
  EditorWorkspaceHandle,
  EditorWorkspaceProps
>((props, ref) => {
  // 에디터는 항상 편집 모드
  return <PDFWorkspace ref={ref} {...props} readonly={false} />;
});

EditorWorkspace.displayName = 'EditorWorkspace';
