import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hook, launchApp } from './harness';

const installed = (userData: string) =>
  JSON.parse(readFileSync(join(userData, 'update-install.json'), 'utf8')) as unknown;

test('a downloaded update offers a restart, which installs it silently and starts the new version', async () => {
  const L = await launchApp();
  const card = L.appPage.getByTestId('update-ready');
  await L.appPage.getByTestId('nav-about').click();
  await expect(L.appPage.getByTestId('about-updates')).toHaveText(
    'The app checks for updates when it starts and every few hours.',
  );
  await expect(card).toHaveCount(0);

  await hook(L.app, 'deliverUpdate', '9.9.9');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Update ready');
  await expect(card).toContainText('Version 9.9.9 installs when you quit.');
  await expect(L.appPage.getByTestId('about-updates')).toHaveText(
    'Version 9.9.9 is ready and installs when you quit.',
  );
  await L.appPage.screenshot({ path: 'test-results/shots/update-ready.png' });

  const closed = L.app.waitForEvent('close');
  await L.appPage.getByTestId('update-restart').click();
  await closed;
  expect(installed(L.userData)).toEqual({ isSilent: true, isForceRunAfter: true });
});

test('quitting with a downloaded update installs it silently without starting the app', async () => {
  const L = await launchApp();
  await hook(L.app, 'deliverUpdate', '9.9.9');
  await expect(L.appPage.getByTestId('update-ready')).toBeVisible();
  await L.app.close();
  expect(installed(L.userData)).toEqual({ isSilent: true, isForceRunAfter: false });
});

test('quitting with no update installs nothing', async () => {
  const L = await launchApp();
  await expect(L.appPage.getByTestId('update-ready')).toHaveCount(0);
  await L.app.close();
  expect(existsSync(join(L.userData, 'update-install.json'))).toBe(false);
});
