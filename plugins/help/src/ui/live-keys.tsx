import type { HotkeysState } from '@divbelt/plugin-api/ui';
import { invoke, useLive } from '@divbelt/ui';
import { createContext, useContext, type ReactNode } from 'react';

const KeysContext = createContext<HotkeysState | null>(null);

/** The player's current hotkeys for every guide text below it. */
export function LiveKeys({ children }: { children: ReactNode }) {
  const state = useLive<HotkeysState, 'hotkeys:state'>(
    () => invoke('hotkeys:get'),
    'hotkeys:state',
    (s) => s,
  );
  return <KeysContext.Provider value={state}>{children}</KeysContext.Provider>;
}

/** The hotkeys state, or null before it loads. */
export const useKeys = (): HotkeysState | null => useContext(KeysContext);
