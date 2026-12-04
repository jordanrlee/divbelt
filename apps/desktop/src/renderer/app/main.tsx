import { LiveThemeRoot } from '@divbelt/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LiveThemeRoot>
      <App />
    </LiveThemeRoot>
  </StrictMode>,
);
