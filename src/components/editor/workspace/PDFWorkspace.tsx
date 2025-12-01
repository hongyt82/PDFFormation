import React from 'react';
import { OverlayItem } from './overlay/OverlayItem';

interface Props {
  scale: number;
  constraints?: any;
  readonly?: boolean;
}

export const PDFWorkspace: React.FC<Props> = ({ scale }) => {
  return (
    <div style={{ width: 720, height: 1000, position: 'relative' }}>
      {/* TODO: PDF 렌더링 + Overlay 렌더링 */}
      <OverlayItem />
    </div>
  );
};
