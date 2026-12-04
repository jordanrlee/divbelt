import { describe, expect, it, vi } from 'vitest';
import type { EconomyService } from '@divbelt/economy';
import { openDb } from '@divbelt/storage';
import { createEconomyApi } from '../src/main/services';
import { APP_ID, SettingsService } from '../src/main/settings';

const leagues = [
  { id: 'Standard', text: 'Standard', hardcore: false, standard: true },
  { id: 'Runes of Aldur', text: 'Runes of Aldur', hardcore: false, standard: false },
];

function setup(listDelayMs: number, fail = false) {
  const asked: string[] = [];
  const economy = {
    leagues: () =>
      new Promise((ok, no) => setTimeout(() => (fail ? no(new Error('offline')) : ok(leagues)), listDelayMs)),
    prices: vi.fn(async (league: string) => {
      asked.push(league);
      return { snapshot: { league } };
    }),
    status: () => ({}),
    priceHistory: vi.fn(async () => []),
  } as unknown as EconomyService;
  const settings = new SettingsService(openDb(':memory:'));
  const log = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  return { api: createEconomyApi(economy, settings, log, 200), asked, settings };
}

describe('economy api', () => {
  it('waits for the current league before the first prices when none is set', async () => {
    const { api, asked } = setup(20);
    await api.prices();
    expect(asked).toEqual(['Runes of Aldur']);
  });

  it('uses the league from the settings at once, and Standard when the list never comes', async () => {
    const set = setup(10_000);
    set.settings.set(APP_ID, 'league', 'Runes of Aldur');
    await set.api.prices();
    expect(set.asked).toEqual(['Runes of Aldur']);
    const down = setup(5, true);
    await down.api.prices();
    expect(down.asked).toEqual(['Standard']);
  });
});
