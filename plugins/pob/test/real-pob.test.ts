import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { decodePobCode } from '@divbelt/build/node';
import { detectInstall } from '../src/main/detect';
import { nodeHost, PobEngine } from '../src/main/engine';
import { toView } from '../src/main/live';
import { fixtureCode } from './fixtures';

// Runs the Path of Building installed on this computer; skips when there is none.
const found = detectInstall(process.env.DIVBELT_TEST_POB_DIR ?? '', process.env);
const root = mkdtempSync(join(tmpdir(), 'pob-real-'));
const engine = new PobEngine({
  root,
  settings: () => ({ pobPath: found.ok ? found.install.path : '', timeout: 120 }),
  env: process.env,
  spawnHost: nodeHost,
  log: { info: () => {}, warn: () => {} },
  onStatus: () => {},
  now: Date.now,
});
engine.enabled = true;

afterAll(async () => {
  // the folder can go only once the process has let go of its files
  await engine.stop();
  rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
}, 60_000);

describe.skipIf(!found.ok)('the installed Path of Building', () => {
  const xml = decodePobCode(fixtureCode('c75wj0yu'));
  const sync = async (edits: object) =>
    toView('b', await engine.run('sync', { key: 'b', xml, edits }), {}, 'PoB', 1);

  it('prepares a copy, starts and calculates a build', async () => {
    const v = await sync({});
    expect(engine.status().phase).toBe('ready');
    expect(v.stats.Life).toBeGreaterThan(1000);
    expect(v.stats).toEqual(v.base);
    expect(v.groups.length).toBeGreaterThan(2);
    expect(v.level).toBe(95);
    expect(v.config.length).toBeGreaterThan(10);
  }, 240_000);

  it('applies the level, main skill and config edits and puts them back', async () => {
    const base = await sync({});
    const low = await sync({ level: 50 });
    expect(low.level).toBe(50);
    expect(low.stats.Life).toBeLessThan(base.stats.Life!);
    const other = base.groups.find((g) => g.index !== base.mainGroup && g.enabled)!;
    const switched = await sync({ mainGroup: other.index });
    expect(switched.mainGroup).toBe(other.index);
    expect(switched.level).toBe(95);
    const check = base.config.find((c) => c.kind === 'check' && c.value === false)!;
    const toggled = await sync({ config: { [check.var]: true } });
    expect(toggled.config.find((c) => c.var === check.var)?.value).toBe(true);
    const back = await sync({});
    expect(back.stats.Life).toBe(base.stats.Life);
    expect(back.stats.TotalDPS).toBe(base.stats.TotalDPS);
    expect(back.mainGroup).toBe(base.mainGroup);
    const dps = (await engine.run('skill_dps', { key: 'b' })) as Record<string, number>;
    expect(Object.values(dps).some((n) => n > 0)).toBe(true);
  }, 240_000);

  type Answer = Record<string, unknown>;
  const run = <T = Answer>(op: string, args: object = {}, edits: object = {}) =>
    engine.run<T>(op, { key: 'b', xml, edits, ...args });

  it('lists skill groups with their gems and changes a gem through the change list', async () => {
    const base = await sync({});
    const skills = await run<
      Array<{
        index: number;
        main: boolean;
        gems: Array<{ name: string; support: boolean; level: number }>;
      }>
    >('list_skills');
    const main = skills.find((g) => g.main)!;
    expect(main.gems.length).toBeGreaterThan(1);
    const support = main.gems.findIndex((g) => g.support) + 1;
    expect(support).toBeGreaterThan(0);
    const off = { id: 1, op: 'set_gem', args: { group: main.index, gem: support, enabled: false } };
    const changed = await sync({ changes: [off] });
    expect(changed.base).toEqual(base.base);
    expect(changed.stats.TotalDPS).not.toBe(base.stats.TotalDPS);
    expect((changed as unknown as { changeErrors: unknown[] }).changeErrors).toEqual([]);
    const back = await sync({});
    expect(back.stats.TotalDPS).toBe(base.stats.TotalDPS);
  }, 240_000);

  it('tries changes without keeping them and names a change that no longer applies', async () => {
    const base = await sync({});
    const skills =
      await run<Array<{ index: number; main: boolean; gems: Array<{ support: boolean }> }>>('list_skills');
    const skillGem = skills.find((g) => g.main)!.gems.findIndex((g) => !g.support) + 1;
    const tried = await run<{
      ok: boolean;
      before: Record<string, number>;
      after: Record<string, number>;
      results: Answer[];
    }>('try_changes', {
      changes: [{ op: 'set_gem', args: { group: base.mainGroup, gem: skillGem, level: 1 } }],
    });
    expect(tried.ok).toBe(true);
    expect(tried.before.TotalDPS).toBe(base.stats.TotalDPS);
    expect(tried.after.TotalDPS!).toBeLessThan(base.stats.TotalDPS!);
    expect((await sync({})).stats.TotalDPS).toBe(base.stats.TotalDPS);
    const bad = await run<{ ok: boolean; results: Array<{ ok: boolean; error: string }> }>('try_changes', {
      changes: [{ op: 'remove_gem', args: { group: 999, gem: 1 } }],
    });
    expect(bad.ok).toBe(false);
    expect(bad.results[0]!.error).toBe('There is no skill group 999.');
    const broken = await sync({ changes: [{ id: 9, op: 'remove_gem', args: { group: 999, gem: 1 } }] });
    expect((broken as unknown as { changeErrors: unknown[] }).changeErrors).toEqual([
      { id: 9, error: 'There is no skill group 999.' },
    ]);
    expect(broken.stats.TotalDPS).toBe(base.stats.TotalDPS);
  }, 240_000);

  it('searches, ranks and allocates passives', async () => {
    const base = await sync({});
    const found = await run<{
      total: number;
      nodes: Array<{ id: number; allocated: boolean; distance: number }>;
    }>('search_nodes', {
      query: 'life',
      allocated: false,
      maxDistance: 3,
    });
    expect(found.total).toBeGreaterThan(0);
    const ranked = await run<{
      evaluated: number;
      nodes: Array<{ id: number; change: number; points: number }>;
    }>('rank_nodes', {
      stat: 'Life',
      top: 5,
    });
    expect(ranked.evaluated).toBeGreaterThan(10);
    const best = ranked.nodes[0]!;
    expect(best.change).toBeGreaterThan(0);
    const allocated = await sync({ changes: [{ id: 1, op: 'allocate', args: { nodes: [best.id] } }] });
    // the fast calculator matches a real allocation, at the build's own level
    expect(allocated.level).toBe(base.level);
    expect(allocated.stats.Life! - base.stats.Life!).toBeCloseTo(best.change, 3);
    const again = await sync({ changes: [{ id: 1, op: 'allocate', args: { nodes: [best.id] } }] });
    expect(again.level).toBe(base.level);
    expect(again.stats.Life).toBe(allocated.stats.Life);
    const weakest = await run<{ nodes: Array<{ change: number }> }>('rank_nodes', {
      stat: 'Life',
      mode: 'remove',
      top: 3,
    });
    expect(weakest.nodes.length).toBe(3);
    expect(weakest.nodes[0]!.change).toBeLessThanOrEqual(0);
  }, 240_000);

  it('reads, compares and equips items', async () => {
    const base = await sync({});
    const items = await run<{ slots: Array<{ slot: string; name: string }> }>('list_items');
    const body = items.slots.find((s) => s.slot === 'Body Armour')!;
    expect(body.name).toBeTruthy();
    const worn = await run<{ raw: string }>('get_item', { slot: 'Body Armour' });
    const same = await run<{
      slots: Array<{ slot: string; before: Record<string, number>; after: Record<string, number> }>;
    }>('compare_item', { raw: worn.raw });
    const bodySlot = same.slots.find((s) => s.slot === 'Body Armour')!;
    expect(bodySlot.after.Life).toBeCloseTo(bodySlot.before.Life!, 6);
    const removed = await sync({ changes: [{ id: 1, op: 'unequip', args: { slot: 'Body Armour' } }] });
    expect(removed.stats.Life! + removed.stats.EnergyShield!).toBeLessThan(
      base.stats.Life! + base.stats.EnergyShield!,
    );
    const again = await sync({
      changes: [
        { id: 1, op: 'unequip', args: { slot: 'Body Armour' } },
        { id: 2, op: 'equip', args: { raw: worn.raw, slot: 'Body Armour' } },
      ],
    });
    expect(again.stats.Life).toBeCloseTo(base.stats.Life!, 6);
    expect(again.stats.EnergyShield).toBeCloseTo(base.stats.EnergyShield!, 6);
  }, 240_000);

  it('ranks support gems for the main skill without changing it', async () => {
    const base = await sync({});
    const ranked = await run<{ evaluated: number; supports: Array<{ name: string; change: number }> }>(
      'rank_supports',
      { top: 5 },
    );
    expect(ranked.evaluated).toBeGreaterThan(20);
    expect(ranked.supports.length).toBe(5);
    expect(ranked.supports[0]!.change).toBeGreaterThanOrEqual(ranked.supports[4]!.change);
    expect((await sync({})).stats.TotalDPS).toBe(base.stats.TotalDPS);
  }, 240_000);

  it('reads a minion skill and ranks passives by its minion damage', async () => {
    const skills = await run<Array<{ index: number; includeInFullDps: boolean }>>('list_skills');
    // only the minion counts: no group adds to Full DPS, and the new minion group is the main skill
    const changes = [
      ...skills
        .filter((g) => g.includeInFullDps)
        .map((g, i) => ({ id: i + 1, op: 'set_group', args: { group: g.index, includeInFullDps: false } })),
      { id: 100, op: 'add_group', args: { gems: ['Skeletal Warrior'] } },
    ];
    const mainGroup = skills.length + 1;
    const edits = { changes, mainGroup };
    const v = await sync(edits);
    expect((v as unknown as { changeErrors: unknown[] }).changeErrors).toEqual([]);
    expect(v.mainGroup).toBe(mainGroup);
    expect(v.stats.FullDPS ?? 0).toBe(0);
    expect(v.stats['Minion:CombinedDPS']).toBeGreaterThan(0);
    expect(v.stats['Minion:Life']).toBeGreaterThan(0);

    const ranked = await run<{ stat: string; base: number; nodes: Array<{ id: number; change: number }> }>(
      'rank_nodes',
      { top: 3 },
      edits,
    );
    expect(ranked.stat).toBe('Minion:CombinedDPS');
    expect(ranked.base).toBeCloseTo(v.stats['Minion:CombinedDPS']!, 3);
    const best = ranked.nodes[0]!;
    expect(best.change).toBeGreaterThan(0);
    // the fast calculator matches a real allocation for the minion too
    const allocated = await sync({
      ...edits,
      changes: [...changes, { id: 101, op: 'allocate', args: { nodes: [best.id] } }],
    });
    expect(allocated.stats['Minion:CombinedDPS']! - v.stats['Minion:CombinedDPS']!).toBeCloseTo(
      best.change,
      3,
    );

    const dps = await run<Record<string, number>>('skill_dps', {}, edits);
    expect(Object.entries(dps).some(([label, n]) => /Skeletal Warrior/.test(label) && n > 0)).toBe(true);
  }, 240_000);
});
