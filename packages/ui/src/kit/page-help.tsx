import { createContext, useContext, useSyncExternalStore } from 'react';

/** The page the app window shows, such as "tool:notes/notes"; null outside the app window. */
export const PageKeyContext = createContext<string | null>(null);

/** Opens the guide of a page; the Help tool provides it while it is on. */
export interface PageHelp {
  has(page: string): boolean;
  open(page: string): void;
}

let current: PageHelp | null = null;
const listeners = new Set<() => void>();

/** Sets the page help and returns a function that takes it away again. */
export function providePageHelp(help: PageHelp): () => void {
  current = help;
  listeners.forEach((f) => f());
  return () => {
    if (current !== help) return;
    current = null;
    listeners.forEach((f) => f());
  };
}

/** Opens the guide of the shown page, or null when the page has no guide. */
export function usePageHelp(): (() => void) | null {
  const page = useContext(PageKeyContext);
  const help = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
  if (!page || !help || !help.has(page)) return null;
  return () => help.open(page);
}
