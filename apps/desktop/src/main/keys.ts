import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ClipboardLike, KeySender } from './capture';

/** Sends real key presses through the OS input queue; one tap per call. */
export async function createNativeKeySender(): Promise<KeySender> {
  const { uIOhook, UiohookKey } = await import('uiohook-napi');
  return {
    async copy(advanced) {
      uIOhook.keyTap(UiohookKey.C, advanced ? [UiohookKey.Ctrl, UiohookKey.Alt] : [UiohookKey.Ctrl]);
    },
    async paste(focusSearch) {
      if (focusSearch) {
        uIOhook.keyTap(UiohookKey.F, [UiohookKey.Ctrl]);
        await new Promise((r) => setTimeout(r, 60));
      }
      uIOhook.keyTap(UiohookKey.V, [UiohookKey.Ctrl]);
    },
  };
}

/** Stands in for the game in tests: a copy puts the text of <dir>/next-item.txt on the clipboard. */
export function createFakeKeySender(dir: string, clipboard: ClipboardLike): KeySender & { pasted: string[] } {
  const pasted: string[] = [];
  return {
    pasted,
    async copy() {
      try {
        await clipboard.writeText(readFileSync(join(dir, 'next-item.txt'), 'utf8'));
      } catch {
        // no item under the cursor
      }
    },
    async paste() {
      pasted.push(await clipboard.readText());
    },
  };
}
