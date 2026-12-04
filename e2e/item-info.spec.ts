import { expect, test } from '@playwright/test';
import { launchApp, type Launched } from './harness';

let L: Launched;
const errors: string[] = [];

test.beforeAll(async () => {
  L = await launchApp();
  L.appPage.on('pageerror', (e) => errors.push(`app: ${e.message}`));
  await L.appPage.setViewportSize({ width: 1240, height: 900 });
  await L.appPage.getByTestId('nav-tool:item-info/lookup').click();
});

test.afterAll(async () => {
  await L?.app.close();
});

const shot = (name: string) =>
  L.appPage.screenshot({
    path: `test-results/shots/item-info-${name.replace(/\W+/g, '-').toLowerCase()}.png`,
  });

/** Types a name into the search box and picks the unique from the hits, as a user does. */
async function pickUnique(name: string): Promise<void> {
  await L.appPage.getByTestId('info-search').fill(name);
  const hits = L.appPage.getByTestId('info-hits');
  await hits.getByText(name, { exact: true }).first().click({ timeout: 60_000 });
  // the mouse leaves the list, so no hover tooltip covers the shot
  await L.appPage.mouse.move(600, 860);
  await expect(L.appPage.getByTestId('info-view').getByText(name, { exact: true })).toBeVisible({
    timeout: 90_000,
  });
}

test('a unique shows its base, requirements, mods and flavour text', async () => {
  await pickUnique('Sine Aequo');
  const view = L.appPage.getByTestId('info-view');
  await expect(view.getByText('Grand Manchettes', { exact: true })).toBeVisible();
  const base = L.appPage.getByTestId('info-base');
  await expect(base.getByText('Requires')).toBeVisible();
  await expect(base.getByText(/^Level 65, /)).toBeVisible();
  const lines = L.appPage.getByTestId('info-unique-line');
  await expect(lines.filter({ hasText: 'increased Skill Speed' })).toHaveCount(1);
  await expect(lines.filter({ hasText: /^ModImmobilise enemies at 50% buildup/ })).toHaveCount(1);
  await expect(L.appPage.getByTestId('info-flavour')).toContainText('The greatest warrior');
  await shot('sine-aequo');
});

test('its corruption tab lists the corruption currency and the Vaal Orb enchantments for gloves', async () => {
  await L.appPage.getByTestId('info-tab-corruption').click();
  const sources = L.appPage.getByTestId('info-corruption-source');
  await expect(sources.filter({ hasText: 'Vaal Orb' }).first()).toBeVisible();
  await expect(sources.filter({ hasText: "Architect's Orb" })).toHaveCount(1);
  await expect(sources.filter({ hasText: 'Vaal Cultivation Orb' })).toHaveCount(1);
  await expect(sources.filter({ hasText: 'Orb of Sacrifice' })).toHaveCount(0);
  const enchants = L.appPage.getByTestId('info-enchant');
  await expect(enchants.filter({ hasText: 'Maximum Frenzy Charges' })).toHaveCount(1);
  await expect(enchants.filter({ hasText: 'Movement Speed' })).toHaveCount(0);
  await L.appPage.mouse.move(600, 860);
  await shot('sine-aequo-corruption');
});

for (const [name, cls] of [
  ['Quill Rain', 'Bows'],
  ['Bramblejack', 'Body Armours'],
  ['From Nothing', 'Jewels'],
  ["Olroth's Resolve", 'Life Flasks'],
  ['For Utopia', 'Charms'],
  ['Blackheart', 'Rings'],
] as const) {
  test(`the ${cls.toLowerCase()} unique ${name} shows its mods`, async () => {
    await pickUnique(name);
    await expect(L.appPage.getByTestId('info-view').getByText(cls, { exact: true }).first()).toBeVisible();
    await expect(L.appPage.getByTestId('info-unique-line').first()).toBeVisible();
    await shot(name);
  });
}

test('a charm says the game data names no corruption for it', async () => {
  await pickUnique('For Utopia');
  await L.appPage.getByTestId('info-tab-corruption').click();
  await expect(
    L.appPage.getByText('The game data names no corruption currency for this item.'),
  ).toBeVisible();
  await shot('for-utopia-corruption');
});

test('a base shows the rare-only corruption currency too', async () => {
  await pickUnique('Iron Ring');
  await L.appPage.getByTestId('info-tab-corruption').click();
  const sources = L.appPage.getByTestId('info-corruption-source');
  await expect(sources.filter({ hasText: "Kamasa's Orb of Sacrifice" })).toHaveCount(1);
  await expect(sources.filter({ hasText: 'Vaal Cultivation Orb' })).toHaveCount(0);
  await L.appPage.mouse.move(600, 860);
  await shot('iron-ring-corruption');
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
