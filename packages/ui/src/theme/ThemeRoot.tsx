import { CssBaseline, GlobalStyles, ThemeProvider } from '@mui/material';
import { APPEARANCE_DEFAULTS, APPEARANCE_ID, readAppearance, type Appearance } from '@divbelt/core';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useSettings } from '../bridge';
import { createAppTheme } from './theme';
import { cssVariables } from './tokens';

const AppearanceContext = createContext<Appearance>(APPEARANCE_DEFAULTS);

/** The appearance the page is drawn with. */
export const useAppearance = (): Appearance => useContext(AppearanceContext);

const STILL = {
  '*, *::before, *::after': {
    transition: 'none !important',
    animation: 'none !important',
    scrollBehavior: 'auto !important',
  },
};

/** Theme, baseline and CSS variables for a page; `transparent` keeps the overlay see-through. */
export function ThemeRoot({
  children,
  transparent = false,
  appearance = APPEARANCE_DEFAULTS,
}: {
  children: ReactNode;
  transparent?: boolean;
  appearance?: Appearance;
}) {
  const { accent, reducedMotion } = appearance;
  const theme = useMemo(() => createAppTheme({ accent, reducedMotion }), [accent, reducedMotion]);
  return (
    <AppearanceContext.Provider value={appearance}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <GlobalStyles
          styles={{
            ':root': cssVariables(appearance),
            'html, body, #root': { height: '100%', margin: 0 },
            body: transparent ? { background: 'transparent !important', overflow: 'hidden' } : {},
            '*': { boxSizing: 'border-box' },
            ...(reducedMotion ? STILL : { '@media (prefers-reduced-motion: reduce)': STILL }),
          }}
        />
        {children}
      </ThemeProvider>
    </AppearanceContext.Provider>
  );
}

/** ThemeRoot that follows the stored appearance settings; it draws once they load, so no other accent flashes first. */
export function LiveThemeRoot({ children, transparent }: { children: ReactNode; transparent?: boolean }) {
  const [values] = useSettings(APPEARANCE_ID);
  const appearance = useMemo(() => (values ? readAppearance(values) : null), [values]);
  if (!appearance) return null;
  return (
    <ThemeRoot transparent={transparent} appearance={appearance}>
      {children}
    </ThemeRoot>
  );
}
