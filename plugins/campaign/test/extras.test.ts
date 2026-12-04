import { describe, expect, it } from 'vitest';
import { extrasByZone, validateExtras } from '../src/shared/extras';
import { EXTRAS_FILES, extrasFileFor, ROUTE_FILES } from '../src/shared/languages';
import { buildRoute } from '../src/shared/route';
import { validateRoute } from '../src/shared/route-schema';
import type { ExtrasFile, RouteFile } from '../src/shared/types';
import { areas } from './helpers';

const bundled = (lang: string): ExtrasFile => validateExtras(EXTRAS_FILES[lang]).file!;
const route = (lang: string): RouteFile => validateRoute(ROUTE_FILES[lang]).file!;
const entry = (over: Record<string, unknown> = {}) => ({
  id: 'x',
  zone: 'G1_2',
  kind: 'spirit',
  reward: '+30 Spirit',
  how: 'Kill the boss.',
  optional: true,
  sources: ['https://poe2db.tw/us/Act_1'],
  ...over,
});
const file = (extras: unknown, over: Record<string, unknown> = {}) => ({
  schema: 1,
  language: 'en',
  gameVersion: '0.5',
  extras,
  ...over,
});

describe('bundled extras data', () => {
  it('passes the schema with no problems in every language', () => {
    for (const [lang, raw] of Object.entries(EXTRAS_FILES)) {
      const { file: f, problems } = validateExtras(raw);
      expect(problems, lang).toEqual([]);
      expect(f?.language).toBe(lang);
      expect(f?.extras.length).toBeGreaterThan(0);
    }
  });

  it('names only zones that are route zones of the same language', () => {
    for (const lang of Object.keys(EXTRAS_FILES)) {
      const keys = new Set(route(lang).acts.flatMap((a) => a.zones.map((z) => z.area)));
      const missing = bundled(lang)
        .extras.filter((e) => !keys.has(e.zone))
        .map((e) => e.id);
      expect(missing, lang).toEqual([]);
    }
  });

  it('has unique ids, and every extra cites a source', () => {
    const ids = bundled('en').extras.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of bundled('en').extras)
      expect(
        e.sources.every((s) => /^https:\/\/(poe2db\.tw|www\.poe2wiki\.net)\//.test(s)),
        e.id,
      ).toBe(true);
  });

  it('adds up to the known campaign totals', () => {
    const extras = bundled('en').extras;
    const spirit = extras
      .filter((e) => e.kind === 'spirit')
      .reduce((n, e) => n + Number(/\+(\d+) Spirit/.exec(e.reward)![1]), 0);
    expect(spirit).toBe(100);
    const points = extras.filter((e) => e.kind === 'points');
    expect(points.every((e) => e.reward.startsWith('2 passive skill points'))).toBe(true);
    expect(points.length * 2).toBe(24);
    expect(extras.filter((e) => e.kind === 'ascendancy').map((e) => e.zone)).toEqual([
      'G2_2',
      'G2_13',
      'G3_10_Airlock',
    ]);
  });

  it('puts the Freythorn spirit reward on Freythorn', () => {
    const king = bundled('en').extras.find((e) => e.id === 'a1-king-in-the-mists')!;
    expect(king).toMatchObject({ zone: 'G1_12', kind: 'spirit', optional: true });
    expect(king.reward).toBe('+30 Spirit and an Uncut Spirit Gem');
  });

  it('falls back to English for an unknown language', () => {
    expect(extrasFileFor('xx')).toBe(EXTRAS_FILES.en);
    expect(extrasFileFor(undefined)).toBe(EXTRAS_FILES.en);
  });
});

describe('validateExtras', () => {
  it('refuses a file that is not usable', () => {
    expect(validateExtras('x')).toEqual({ file: null, problems: ['extras file is not an object'] });
    expect(validateExtras(file(undefined)).file).toBeNull();
  });

  it('keeps the good entries and lists each problem', () => {
    const { file: f, problems } = validateExtras(
      file(
        [
          entry(),
          entry(),
          entry({ id: 'Bad Id' }),
          entry({ id: 'b', kind: 'gold', reward: '', sources: ['http://x'] }),
          entry({ id: 'c', zone: 'G1 2', optional: 'yes', how: 'x'.repeat(161) }),
          7,
        ],
        { schema: 2, gameVersion: '' },
      ),
    );
    expect(problems).toEqual([
      'unknown schema 2',
      'gameVersion missing',
      'extra 2 repeats id "x"',
      'extra 3 has a bad id',
      'extra 4 "b" has a bad kind, reward, sources',
      'extra 5 "c" has a bad zone, how, optional',
      'extra 6 is not an object',
    ]);
    expect(f?.extras.map((e) => e.id)).toEqual(['x']);
  });
});

describe('extras in the built route', () => {
  it('attaches extras to their zones and reports zones outside the route', () => {
    const extras = extrasByZone(
      validateExtras(file([entry({ id: 'a', zone: 'G1_12' }), entry({ id: 'b', zone: 'Nowhere' })])).file,
    );
    const { route: r, problems } = buildRoute(route('en'), areas(), extras);
    const freythorn = r.acts[0]!.zones.find((z) => z.key === 'G1_12')!;
    expect(freythorn.extras).toEqual([
      { id: 'a', kind: 'spirit', reward: '+30 Spirit', how: 'Kill the boss.', optional: true },
    ]);
    expect(r.acts[0]!.zones.find((z) => z.key === 'G1_2')!.extras).toEqual([]);
    expect(problems).toContain('extras b name zone "Nowhere", which is not in the route');
  });
});
