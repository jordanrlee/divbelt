import { AsyncLocalStorage } from 'node:async_hooks';
import { ToolError, type MainServices } from '@divbelt/plugin-api';

export interface ToolScope {
  tool: string;
  client: string;
  /** What the running tool declared it needs, such as "clipboard". */
  needs: readonly string[];
}

const scope = new AsyncLocalStorage<ToolScope>();

/** Runs a tool call; everything it awaits sees the call through `currentTool`. */
export const runInTool = <T>(s: ToolScope, fn: () => T): T => scope.run(s, fn);

export const currentTool = (): ToolScope | null => scope.getStore() ?? null;

/** Wraps a service so a tool call fails on it, unless `allowed` says yes. */
export function guardTool<A extends unknown[], R>(
  what: string,
  fn: (...a: A) => R,
  allowed: () => boolean = () => false,
): (...a: A) => R {
  return (...a: A): R => {
    if (currentTool() && !allowed()) throw new ToolError(`Claude cannot ${what}.`);
    return fn(...a);
  };
}

/** Services a tool call never reaches, with what the refusal says Claude cannot do. */
export const GUARDED = {
  captureItem: 'copy an item in the game',
  pasteToGame: 'paste into the game',
  openExternal: 'open a browser link',
  pickFolder: 'open a folder dialog',
  captureGame: 'read the screen',
  ocr: 'read the screen',
} as const satisfies Partial<Record<keyof MainServices, string>>;

/** Wraps the services in place: game input, the clipboard, the screen, dialogs and the account fail in a tool call. */
export function guardServices(
  s: MainServices,
  allow: { clipboardWrite: () => boolean } = { clipboardWrite: () => false },
): MainServices {
  const any = s as unknown as Record<string, (...a: unknown[]) => unknown>;
  for (const [key, what] of Object.entries(GUARDED)) {
    const fn = any[key]!.bind(s);
    any[key] = guardTool(what, fn);
  }
  const clip = s.clipboard;
  s.clipboard = {
    readText: guardTool('read the clipboard', () => clip.readText()),
    // only a tool that declared the clipboard, while the player allows it
    writeText: guardTool(
      'write to the clipboard',
      (t: string) => clip.writeText(t),
      () => (currentTool()?.needs.includes('clipboard') ?? false) && allow.clipboardWrite(),
    ),
  };
  const ggg = s.ggg;
  s.ggg = {
    status: () => ggg.status(),
    signIn: guardTool('sign in to the Path of Exile account', () => ggg.signIn()),
    signOut: guardTool('sign out of the Path of Exile account', () => ggg.signOut()),
    get: guardTool('read the Path of Exile account', (path: string) =>
      ggg.get(path),
    ) as MainServices['ggg']['get'],
  };
  return s;
}
