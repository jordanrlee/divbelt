import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchApp } from './harness';

test('the first DivBelt start moves the ExileKit data and keeps the settings', async () => {
  test.setTimeout(120_000);
  // a profile in use: one setting changed, then the app closed
  const first = await launchApp();
  await first.appPage.getByTestId('nav-settings').click();
  await first.appPage.getByTestId('settings-tab-general').click();
  await first.appPage.getByTestId('setting-includeHideouts-input').click();
  await expect(first.appPage.getByTestId('setting-includeHideouts-input')).toBeChecked();
  await first.app.close();

  // the same profile laid out as ExileKit kept it
  const appData = mkdtempSync(join(tmpdir(), 'divbelt-e2e-appdata-'));
  const legacy = join(appData, '@exilekit', 'desktop');
  mkdirSync(join(appData, '@exilekit'));
  renameSync(first.userData, legacy);
  for (const f of ['divbelt.db', 'divbelt.db-wal', 'divbelt.db-shm']) {
    if (existsSync(join(legacy, f)))
      renameSync(join(legacy, f), join(legacy, f.replace('divbelt', 'exilekit')));
  }
  renameSync(join(legacy, 'logs', 'divbelt.log'), join(legacy, 'logs', 'exilekit.log'));

  // the moved profile already finished the tour, so none shows
  const next = await launchApp({ DIVBELT_USER_DATA: '', DIVBELT_APP_DATA: appData }, { keepTour: true });
  try {
    await expect(next.appPage.getByTestId('tour')).toHaveCount(0);
    const moved = join(appData, 'DivBelt');
    expect(existsSync(join(moved, 'divbelt.db'))).toBe(true);
    expect(existsSync(join(moved, 'exilekit.db'))).toBe(false);
    expect(existsSync(join(appData, '@exilekit'))).toBe(false);
    await next.appPage.getByTestId('nav-settings').click();
    await next.appPage.getByTestId('settings-tab-general').click();
    await expect(next.appPage.getByTestId('setting-includeHideouts-input')).toBeChecked();
    await next.appPage.getByTestId('nav-about').click();
    await expect(next.appPage.getByText(moved)).toBeVisible();
    await next.appPage.screenshot({ path: 'test-results/shots/rename-about.png' });
  } finally {
    await next.app.close();
  }
});
