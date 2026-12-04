import { LiveThemeRoot } from '@divbelt/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { OverlayRoot } from './OverlayRoot';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LiveThemeRoot transparent>
      <OverlayRoot />
    </LiveThemeRoot>
  </StrictMode>,
);
