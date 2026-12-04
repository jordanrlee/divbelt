import { describe, expect, it } from 'vitest';
import { ROUTE_FILES, routeFileFor } from '../src/shared/languages';
import { buildRoute, ZoneIndex } from '../src/shared/route';
import { validateRoute } from '../src/shared/route-schema';
import type { RouteFile } from '../src/shared/types';
import { act1Index, areas } from './helpers';

const labels = {
  town: 'Town',
  waypoint: 'Waypoint here',
  boss: 'Boss fight here',
  actLevels: '{min} to {max}',
};
const file = (acts: unknown, over: Record<string, unknown> = {}) => ({
  schema: 1,
  language: 'en',
  labels,
  acts,
  ...over,
});

describe('validateRoute', () => {
  it('accepts every bundled route file without problems', () => {
    for (const [lang, raw] of Object.entries(ROUTE_FILES)) {
      const { file: f, problems } = validateRoute(raw);
      expect(problems, lang).toEqual([]);
      expect(f?.language).toBe(lang);
      expect(f?.acts.length).toBeGreaterThan(0);
    }
  });

  it('falls back to English for an unknown language', () => {
    expect(routeFileFor('xx')).toBe(ROUTE_FILES.en);
    expect(routeFileFor(null)).toBe(ROUTE_FILES.en);
  });

  it('refuses a file that is not usable', () => {
    expect(validateRoute(null)).toEqual({ file: null, problems: ['route file is not an object'] });
    expect(validateRoute(file([])).file).toBeNull();
    expect(validateRoute(file([{ id: 'a', title: 'A', zones: [] }], { labels: {} })).file).toBeNull();
  });

  it('keeps the good parts and lists each problem', () => {
    const { file: f, problems } = validateRoute(
      file(
        [
          {
            id: 'act-1',
            title: 'Act 1',
            zones: [{ area: 'G1_1', steps: ['Go', ''] }, { area: 'bad id!' }, 'x'],
          },
          { id: 'act-1', title: 'Again', zones: [] },
          { id: 'act-2', title: '', zones: [{ area: 'G1_1' }, { area: 'G2_1', also: ['G2_1a'] }] },
        ],
        { schema: 2, labels: { ...labels, actLevels: 'levels' } },
      ),
    );
    expect(problems).toEqual([
      'unknown schema 2',
      'label "actLevels" needs {min} and {max}',
      'act 1 zone 1 has an empty or too long step',
      'act 1 zone 2 has a bad area id',
      'act 1 zone 3 is not an object',
      'act 2 repeats id "act-1"',
      'act 3 has no title',
      'act 3 zone 1 repeats area "G1_1"',
    ]);
    expect(f?.acts).toEqual([
      { id: 'act-1', title: 'Act 1', zones: [{ area: 'G1_1', steps: ['Go'] }] },
      { id: 'act-2', title: 'act-2', zones: [{ area: 'G2_1', also: ['G2_1a'], steps: [] }] },
    ]);
  });
});

describe('buildRoute', () => {
  it('joins the route order with game data and reports areas the data lacks', () => {
    const route: RouteFile = {
      schema: 1,
      language: 'en',
      labels,
      acts: [
        {
          id: 'act-1',
          title: 'Act 1',
          zones: [
            { area: 'G1_1', steps: ['Start'] },
            { area: 'G1_town' },
            { area: 'G1_2', also: ['G1_2x'] },
            { area: 'G1_99' },
          ],
        },
        { id: 'act-2', title: 'Act 2', zones: [{ area: 'G2_1' }] },
      ],
    };
    const { route: r, problems } = buildRoute(route, areas());
    expect(problems).toEqual([
      'area "G1_99" in act-1 is not in the game data',
      'area "G2_1" in act-2 is not in the game data',
    ]);
    expect(r.acts).toHaveLength(1);
    const act = r.acts[0]!;
    expect(act.zones.map((z) => z.name)).toEqual(['The Riverbank', 'Clearfell Encampment', 'Clearfell']);
    expect(act.levels).toEqual({ min: 1, max: 2 });
    expect(act.levelText).toBe('1 to 2');
    expect(act.zones[0]).toMatchObject({
      key: 'G1_1',
      waypoint: false,
      town: false,
      boss: true,
      steps: ['Start'],
    });
    expect(act.zones[0]!.facts).toEqual(['Boss fight here']);
    expect(act.zones[1]!.facts).toEqual(['Town', 'Waypoint here']);
    expect(act.zones[2]!.areaIds).toEqual(['G1_2']);
  });

  it('builds the bundled act 1 from data in route order', () => {
    const index = act1Index();
    expect(index.route.acts.map((a) => a.title)).toEqual(['Act 1']);
    expect(index.zones.map((z) => z.key)).toEqual([
      'G1_1',
      'G1_town',
      'G1_2',
      'G1_3',
      'G1_4',
      'G1_5',
      'G1_6',
      'G1_7',
      'G1_8',
      'G1_9',
      'G1_11',
      'G1_12',
      'G1_13_1',
      'G1_13_2',
      'G1_14',
      'G1_15',
    ]);
    expect(index.route.acts[0]!.levelText).toBe('Area levels 1 to 15');
  });
});

describe('ZoneIndex', () => {
  const index = act1Index();
  const all = index.zones.map((z) => z.key);

  it('finds zones by area id first and by name without one', () => {
    expect(index.find('G1_4', 'whatever')?.name).toBe('The Grelwood');
    expect(index.find(null, ' mud burrow ')?.key).toBe('G1_3');
    expect(index.find('HideoutCanal', 'Canal Hideout')).toBeNull();
    expect(index.find(undefined, 'Nowhere')).toBeNull();
  });

  it('points to the next unvisited zone, skipping towns and wrapping inside the act', () => {
    expect(index.next(null, [])?.key).toBe('G1_1');
    expect(index.next('G1_1', ['G1_1'])?.key).toBe('G1_2');
    expect(index.next('G1_town', ['G1_1', 'G1_town', 'G1_2'])?.key).toBe('G1_3');
    expect(index.next('G1_4', ['G1_2', 'G1_4', 'G1_5'])?.key).toBe('G1_6');
    expect(
      index.next(
        'G1_15',
        all.filter((k) => k !== 'G1_3'),
      )?.key,
    ).toBe('G1_3');
    expect(index.next('G1_15', all)).toBeNull();
  });

  it('moves on to the first zone of the next act when an act is done', () => {
    const act1 = index.route.acts[0]!;
    const act2 = {
      ...act1,
      id: 'act-2',
      title: 'Act 2',
      zones: act1.zones.map((z) => ({ ...z, key: `${z.key}x`, actId: 'act-2' })),
    };
    const two = new ZoneIndex({ language: 'en', acts: [act1, act2] });
    expect(two.next('G1_15', all)?.key).toBe('G1_1x');
  });

  it('counts act progress without towns', () => {
    expect(index.progress('act-1', ['G1_town', 'G1_1', 'G1_2'])).toEqual({ visited: 2, total: 15 });
    expect(index.progress('nope', [])).toEqual({ visited: 0, total: 0 });
  });
});
