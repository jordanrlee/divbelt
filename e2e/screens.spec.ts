import { expect, test } from '@playwright/test';
import { basename } from 'node:path';
import type { ScanView } from '../plugins/well-of-souls/src/shared/types';
import { hasScreen, screenCases, viewProblems } from '../plugins/well-of-souls/test/screens';
import { FakeGame, focusGame, hook, launchApp, shootOverlay, waitFor } from './harness';

interface Bridge {
  invoke: (channel: string, ...args: unknown[]) => Promise<unknown>;
}

// each case starts the app on a real game screenshot, presses the scan hotkey and checks the panel's view
for (const c of screenCases()) {
  test(`well of souls reads ${c.file}`, async () => {
    test.setTimeout(120_000);
    expect(hasScreen(c), c.file).toBe(true);
    const L = await launchApp({ DIVBELT_FAKE_SCREEN: c.path });
    const game = await FakeGame.start();
    try {
      await focusGame(L.app, game);
      await hook(L.app, 'fireHotkey', 'well-of-souls/scan');
      // the overlay page asks the plugin for its view through the same bridge the panel uses
      const view = await waitFor(
        () =>
          L.overlay.evaluate(() => {
            const page = globalThis as unknown as { divbelt: Bridge };
            return page.divbelt.invoke('plugin:invoke', 'well-of-souls', 'view', []) as Promise<ScanView>;
          }),
        (v) => v.status !== 'scanning' && v.status !== 'idle',
        90_000,
      );
      await L.overlay.waitForTimeout(800);
      await shootOverlay(
        L.app,
        `test-results/shots/screen-wos-${basename(c.file).replace(/\.\w+$/, '')}.png`,
      );
      await L.appPage.setViewportSize({ width: 1240, height: 820 });
      await L.appPage.getByTestId('nav-tool:well-of-souls/well-of-souls').click();
      await L.appPage.waitForTimeout(1500);
      await L.appPage.screenshot({
        path: `test-results/shots/screen-wos-page-${basename(c.file).replace(/\.\w+$/, '')}.png`,
      });
      expect(viewProblems(view, c)).toEqual([]);
    } finally {
      await L.app.close();
      await game.stop();
    }
  });
}
