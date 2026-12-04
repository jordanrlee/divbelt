import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { allowClaudeChanges, callJson, connectLikeClaude, desktopConfig } from './claude-client';
import { APP_DIR, launchApp, type Launched } from './harness';

const code = (id: string) =>
  readFileSync(join(process.cwd(), 'packages/build/test/fixtures', `maxroll-${id}.txt`), 'utf8');

/** A fake Path of Building PoE2 install with the files detection and the copy need. */
function fakeInstall(): string {
  const root = mkdtempSync(join(tmpdir(), 'divbelt-e2e-pob-'));
  const file = (p: string, text = '') => {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), text);
  };
  file('Launch.lua', '-- launch');
  file('lua51.dll');
  file('Modules/Main.lua', '-- main');
  file('Data/Gems.lua', '-- gems');
  file(
    'manifest.xml',
    '<PoBVersion><Version number="0.23.1-601768bd1"/><Source url="PathOfBuilding-PoE2"/></PoBVersion>',
  );
  return root;
}

const REAL_POB = join(process.env.APPDATA ?? '', 'Path of Building Community (PoE2)');
const hasRealPob = (() => {
  try {
    readFileSync(join(REAL_POB, 'lua51.dll'));
    readFileSync(join(REAL_POB, 'Launch.lua'));
    return true;
  } catch {
    return false;
  }
})();

const openPob = async (page: Page) => {
  await page.setViewportSize({ width: 1240, height: 820 });
  await page.getByTestId('nav-tool:pob/pob').click();
};

const importCode = async (page: Page, id: string) => {
  await page.getByTestId('pob-input').fill(code(id));
  await page.getByTestId('pob-import-button').click();
  await expect(page.getByTestId('pob-import-message')).toHaveText(/It is now the active build\.$/);
};

const shoot = async (page: Page, testId: string, name: string) => {
  await page.getByTestId(testId).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `test-results/shots/${name}.png` });
};

test.describe('without Path of Building', () => {
  let L: Launched;
  test.beforeAll(async () => {
    L = await launchApp();
  });
  test.afterAll(async () => {
    await L?.app.close();
  });

  test('the page says it is not installed and points to Settings', async () => {
    const page = L.appPage;
    await openPob(page);
    await importCode(page, 'c75wj0yu');
    await expect(page.getByTestId('pob-calc-line')).toHaveText(
      'Path of Building PoE2 is not installed. Install it, or set its folder in Settings.',
    );
    await expect(page.getByTestId('pob-engine-action')).toHaveText('Open settings');
    await expect(page.getByTestId('pob-stat-Life-value')).toHaveText('1,930');
    await shoot(page, 'pob-build', 'pob-local-missing');
    await page.getByTestId('pob-engine-action').click();
    await page.getByTestId('settings-tab-tools').click();
    await page.getByTestId('tool-pob').getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByTestId('pob-setting-pobPath-input')).toHaveAttribute('placeholder', 'Automatic');
    await shoot(page, 'pob-setting-pobPath', 'pob-local-settings');
  });
});

test.describe('with a fake Path of Building', () => {
  let L: Launched;
  const errors: string[] = [];
  test.beforeAll(async () => {
    L = await launchApp({
      DIVBELT_POB_DIR: fakeInstall(),
      DIVBELT_POB_HOST: join(APP_DIR, 'harness/fake-pob-host.cjs'),
      DIVBELT_FAKE_POB_DELAY: '150',
    });
    L.appPage.on('pageerror', (e) => errors.push(e.message));
  });
  test.afterAll(async () => {
    await L?.app.close();
  });

  test('Set up is one click, then the stats are live', async () => {
    const page = L.appPage;
    await openPob(page);
    await importCode(page, 'c75wj0yu');
    await expect(page.getByTestId('pob-calc-line')).toHaveText(
      'Path of Building PoE2 is installed. Set up runs it without its window to calculate your builds.',
    );
    await expect(page.getByTestId('pob-engine-action')).toHaveText('Set up');
    await shoot(page, 'pob-build', 'pob-local-detected');
    await page.getByTestId('pob-engine-action').click();
    await expect(page.getByTestId('pob-stat-Life-value')).toHaveText('1,950', { timeout: 20_000 });
    await expect(page.getByTestId('pob-stat-Life-calc')).toHaveText('Stored 1,930');
    await expect(page.getByTestId('pob-calc-line')).toHaveText(/^Live from Path of Building PoE2 0\.23\.1, /);
    await expect(page.getByTestId('pob-engine-action')).toBeHidden();
    await shoot(page, 'pob-build', 'pob-local-live');
  });

  test('changing the level, main skill and config recalculates at once', async () => {
    const page = L.appPage;
    await page.getByTestId('pob-level').focus();
    await page.keyboard.press('Home');
    await expect(page.getByTestId('pob-stat-Life-value')).toHaveText('1,010');
    await expect(page.getByTestId('pob-what-if-Life-change')).toHaveText('-940');
    await page.getByTestId('pob-what-if').getByRole('combobox').first().click();
    await page.getByRole('option', { name: 'Flame Wall' }).click();
    await expect(page.getByTestId('pob-stat-TotalDPS-value')).toHaveText('2,000');
    await page.getByTestId('pob-config-useFrenzyCharges-input').check();
    await expect(page.getByTestId('pob-stat-TotalDPS-value')).toHaveText('2,250');
    await expect(page.getByTestId('pob-calc-line')).toHaveText(/with 3 changes\.$/);
    await shoot(page, 'pob-what-if', 'pob-local-edits');
    await page.getByTestId('pob-reset-edits').click();
    await expect(page.getByTestId('pob-stat-Life-value')).toHaveText('1,950');
    await expect(page.getByTestId('pob-stat-TotalDPS-value')).toHaveText('1,000');
    await expect(page.getByTestId('pob-reset-edits')).toBeDisabled();
  });

  test('a new active build recalculates on its own', async () => {
    const page = L.appPage;
    await importCode(page, 'm2mv805p');
    await expect(page.getByTestId('pob-calc-line')).toHaveText(/^Live from /, { timeout: 20_000 });
    await expect(page.getByTestId('pob-stat-Life-value')).toHaveText('1,880');
  });

  test('the config options and All stats have a search', async () => {
    const page = L.appPage;
    const cfg = page.getByTestId('pob-config-list');
    await page.getByTestId('pob-config-search').fill('enemy');
    await expect(cfg.locator('[data-testid^="pob-config-"][data-testid$="-input"]')).toHaveCount(3);
    await shoot(page, 'pob-config', 'pob-local-config-search');
    await page.getByTestId('pob-config-search').press('Escape');
    await expect(cfg.locator('[data-testid^="pob-config-"][data-testid$="-input"]')).toHaveCount(8);

    const rows = page.getByTestId('pob-stat-list').locator('[data-testid^="pob-row-"]');
    const all = await rows.count();
    expect(all).toBeGreaterThan(30);
    await page.getByTestId('pob-stat-search').fill('resist');
    await expect(page.getByTestId('pob-row-FireResist')).toBeVisible();
    await expect(page.getByTestId('pob-row-Life')).toHaveCount(0);
    expect(await rows.count()).toBeLessThan(all);
    await shoot(page, 'pob-all-stats', 'pob-local-stat-search');
    await page.getByTestId('pob-stat-search-clear').click();
    await expect(rows).toHaveCount(all);
  });

  test('no window reported an error', () => {
    expect(errors).toEqual([]);
  });
});

test.describe('with the installed Path of Building', () => {
  test.skip(!hasRealPob, 'Path of Building PoE2 is not installed on this computer');
  let L: Launched;
  test.beforeAll(async () => {
    L = await launchApp({ DIVBELT_POB_DIR: REAL_POB });
  });
  test.afterAll(async () => {
    await L?.app.close();
  });

  test('sets up, calculates and follows a level change', async () => {
    test.setTimeout(240_000);
    const page = L.appPage;
    await openPob(page);
    await importCode(page, 'c75wj0yu');
    await page.getByTestId('pob-engine-action').click();
    await expect(page.getByTestId('pob-calc-line')).toHaveText(/^Live from Path of Building PoE2 /, {
      timeout: 180_000,
    });
    await expect(page.getByTestId('pob-stat-Life-calc')).toHaveText('Stored 1,930');
    const life = Number((await page.getByTestId('pob-stat-Life-value').textContent())!.replace(/,/g, ''));
    expect(life).toBeGreaterThan(1000);
    await shoot(page, 'pob-build', 'pob-local-real');
    await page.getByTestId('pob-level').focus();
    await page.keyboard.press('Home');
    await expect
      .poll(
        async () => Number((await page.getByTestId('pob-stat-Life-value').textContent())!.replace(/,/g, '')),
        {
          timeout: 60_000,
        },
      )
      .toBeLessThan(life);
    await shoot(page, 'pob-what-if', 'pob-local-real-edits');
  });

  test('Claude ranks passives, keeps the best one, and the page shows and removes the change', async () => {
    test.setTimeout(240_000);
    const page = L.appPage;
    await openPob(page);
    await page.getByTestId('pob-reset-edits').click();
    const lifeNow = async () =>
      Number((await page.getByTestId('pob-stat-Life-value').textContent())!.replace(/,/g, ''));
    await expect.poll(lifeNow, { timeout: 60_000 }).toBeGreaterThan(1500);
    const before = await lifeNow();

    await allowClaudeChanges(page);
    const { client } = await connectLikeClaude(await desktopConfig(page));
    try {
      const ranked = await callJson<{ nodes: Array<{ id: number; name: string; change: number }> }>(
        client,
        'pob_rank_passives',
        { stat: 'Life', top: 3 },
      );
      const best = ranked.nodes[0]!;
      expect(best.change).toBeGreaterThan(0);
      const tried = await callJson<{ ok: boolean; changed: Array<{ stat: string; change: number }> }>(
        client,
        'pob_what_if',
        { changes: [{ op: 'allocate', nodes: [best.id] }] },
      );
      expect(tried.changed.find((c) => c.stat === 'Life')!.change).toBeCloseTo(best.change, 0);
      const kept = await callJson<{ kept: Array<{ changeId: number }> }>(client, 'pob_change_build', {
        changes: [{ op: 'allocate', nodes: [best.id] }],
      });
      expect(kept.kept).toHaveLength(1);

      await openPob(page);
      const change = page.getByTestId(`pob-change-${kept.kept[0]!.changeId}`);
      await expect(change).toContainText(`Allocate ${best.name}`);
      await expect.poll(lifeNow, { timeout: 60_000 }).toBe(before + Math.round(best.change));
      // the level stays the build's own while it has changes
      await expect(page.getByTestId('pob-level')).toHaveValue('95');
      expect((await callJson<{ level: number }>(client, 'pob_live_stats')).level).toBe(95);
      await shoot(page, 'pob-changes', 'pob-local-real-claude-change');

      await page.getByTestId(`pob-change-${kept.kept[0]!.changeId}-remove`).click();
      await expect(page.getByTestId('pob-changes')).toHaveCount(0);
      await expect.poll(lifeNow, { timeout: 60_000 }).toBe(before);
    } finally {
      await client.close();
    }
  });

  test('a minion main skill shows its minion numbers on the page and to Claude', async () => {
    test.setTimeout(240_000);
    const page = L.appPage;
    await openPob(page);
    const reset = page.getByTestId('pob-reset-edits');
    if (await reset.isEnabled()) await reset.click();
    // a build whose main skill is not a minion has no Minions row
    await expect(page.getByTestId('pob-stat-Life-value')).not.toHaveText('-', { timeout: 60_000 });
    await expect(page.getByTestId('pob-stat-Minion:CombinedDPS')).toHaveCount(0);

    await allowClaudeChanges(page);
    const { client } = await connectLikeClaude(await desktopConfig(page));
    try {
      const { groups } = await callJson<{ groups: unknown[] }>(client, 'pob_list_skills');
      await callJson(client, 'pob_change_build', {
        changes: [{ op: 'add_group', gems: ['Skeletal Warrior'] }],
      });
      await callJson(client, 'pob_edit', { mainGroup: groups.length + 1 });
      const live = await callJson<{ stats: Array<{ stat: string; now: number }> }>(client, 'pob_live_stats');
      const minionDps = live.stats.find((s) => s.stat === 'Minion:CombinedDPS')!;
      expect(minionDps.now).toBeGreaterThan(0);

      await openPob(page);
      const tile = page.getByTestId('pob-stat-Minion:CombinedDPS-value');
      await expect(tile).not.toHaveText('-', { timeout: 60_000 });
      expect(Number((await tile.textContent())!.replace(/,/g, ''))).toBeCloseTo(minionDps.now, 0);
      await expect(page.getByTestId('pob-stat-Minion:Life-value')).not.toHaveText('-');
      await shoot(page, 'pob-stat-Minion:CombinedDPS', 'pob-local-real-minions');
      await page
        .getByTestId('pob-stats')
        .screenshot({ path: 'test-results/shots/pob-local-real-minion-stats.png' });
    } finally {
      await callJson(client, 'pob_reset_edits').catch(() => undefined);
      await client.close();
    }
  });
});

const PACKAGED = join(APP_DIR, 'release/win-unpacked/DivBelt.exe');
const PACKAGED_ASAR = join(APP_DIR, 'release/win-unpacked/resources/app.asar');
const BUILT_MAIN = join(APP_DIR, 'out/main/index.cjs');

/** The package holds the current build only when it is newer than the last `pnpm build`. */
const packageIsCurrent =
  existsSync(PACKAGED_ASAR) &&
  existsSync(BUILT_MAIN) &&
  statSync(PACKAGED_ASAR).mtimeMs >= statSync(BUILT_MAIN).mtimeMs;

test.describe('the packaged app with the installed Path of Building', () => {
  test.skip(!hasRealPob || !existsSync(PACKAGED), 'needs the installer build and Path of Building PoE2');
  test.skip(
    !packageIsCurrent,
    'the installer build is older than the app build; run `pnpm --filter @divbelt/desktop dist`',
  );
  let L: Launched;
  test.beforeAll(async () => {
    L = await launchApp({ DIVBELT_POB_DIR: REAL_POB }, { executable: PACKAGED });
  });
  test.afterAll(async () => {
    await L?.app.close();
  });

  test('loads the Lua runtime from inside the package and calculates', async () => {
    test.setTimeout(240_000);
    const page = L.appPage;
    await openPob(page);
    await importCode(page, 'c75wj0yu');
    await page.getByTestId('pob-engine-action').click();
    await expect(page.getByTestId('pob-calc-line')).toHaveText(/^Live from Path of Building PoE2 /, {
      timeout: 180_000,
    });
    await expect(page.getByTestId('pob-stat-Life-calc')).toHaveText('Stored 1,930');
  });
});
