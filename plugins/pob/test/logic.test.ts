import { describe, expect, it } from 'vitest';
import { parsePobCode } from '@divbelt/build/node';
import { exportBackup, importBackup, openDb, resetPluginTables } from '@divbelt/storage';
import { codeInBody } from '@divbelt/build/node';
import { BuildStore, MIGRATIONS } from '../src/main/store';
import {
  buildTitle,
  classLine,
  cleanNotes,
  equipmentSlots,
  formatStat,
  itemRarity,
  resistTone,
  statLabel,
  statRows,
} from '../src/shared/stats';
import { fixtureCode } from './fixtures';

describe('BuildStore', () => {
  const witch = () => ({ ...parsePobCode(fixtureCode('c75wj0yu')), importedAt: 10 });

  it('saves, lists, renames, stores a calculation and deletes', () => {
    const db = openDb(':memory:');
    db.migrate(MIGRATIONS);
    const store = new BuildStore(db);
    expect(store.add({ id: 'a', name: 'Witch', code: 'CODE-A', build: witch() })).toEqual({
      id: 'a',
      name: 'Witch',
      origin: 'Pasted code',
      importedAt: 10,
      className: 'Witch',
      ascendancy: 'Blood Mage',
      level: 95,
    });
    store.add({ id: 'b', name: 'Later', code: 'CODE-B', build: { ...witch(), importedAt: 20 } });
    expect(store.list().map((b) => b.id)).toEqual(['b', 'a']);
    expect(store.findByCode('CODE-A')).toBe('a');
    expect(store.findByCode('nope')).toBeNull();
    expect(store.code('b')).toBe('CODE-B');
    expect(store.rename('a', 'New')).toBe(true);
    expect(store.rename('x', 'New')).toBe(false);
    const calc = { at: 1, stats: { Life: 1 }, skillDps: {}, engine: 'e' };
    expect(store.setCalc('a', calc)).toBe(true);
    const got = store.get('a')!;
    expect(got).toMatchObject({ name: 'New', calc });
    expect(got.build.equipment.gloves?.name).toBe("Atziri's Acuity");
    expect(store.remove('a')).toBe(true);
    expect(store.remove('a')).toBe(false);
    expect(store.get('a')).toBeNull();
    expect(store.code('a')).toBeNull();
  });

  it('reads broken rows as gone and survives backup and restore', () => {
    const db = openDb(':memory:');
    db.migrate(MIGRATIONS);
    const store = new BuildStore(db);
    store.add({ id: 'a', name: 'Witch', code: 'C', build: witch() });
    store.add({ id: 'b', name: 'Broken', code: 'D', build: witch() });
    db.run("UPDATE pob_builds SET build = 'nope', calc = 'nope' WHERE id = 'b'");
    expect(store.get('b')).toBeNull();
    const backup = exportBackup(db);
    resetPluginTables(db);
    expect(store.list()).toEqual([]);
    importBackup(db, backup);
    expect(
      store
        .list()
        .map((b) => b.id)
        .sort(),
    ).toEqual(['a', 'b']);
    expect(store.get('a')?.calc).toBeNull();
  });
});

describe('stat display', () => {
  it('formats each kind of stat', () => {
    expect(formatStat(531, 'int')).toBe('531');
    expect(formatStat(2711.6, 'int')).toBe('2,712');
    expect(formatStat(4237433.5497395, 'dps')).toBe('4,237,433.5');
    expect(formatStat(96.8289021, 'dps')).toBe('96.8');
    expect(formatStat(16.17, 'pct')).toBe('16.17%');
    expect(formatStat(2.3, 'mult')).toBe('230%');
    expect(formatStat(1.4941176, 'rate')).toBe('1.49/s');
    expect(formatStat(undefined, 'int')).toBe('-');
    expect(formatStat(Number.NaN, 'int')).toBe('-');
  });

  it('rates resistances against the cap', () => {
    expect(resistTone(75, 0)).toBe('good');
    expect(resistTone(72, 0)).toBe('warn');
    expect(resistTone(-27, 0)).toBe('crit');
    expect(resistTone(76, 3)).toBe('good');
    expect(resistTone(undefined, undefined)).toBe('warn');
  });

  it('labels any stat key in plain words', () => {
    expect(statLabel('Life')).toBe('Life');
    expect(statLabel('FireResist')).toBe('Fire resistance');
    expect(statLabel('LifeRegenRecovery')).toBe('Life regen recovery');
    expect(statLabel('TotalDotDPS')).toBe('Total damage over time DPS');
    expect(statLabel('Spec:LifeInc')).toBe('Life increase on the tree');
    expect(statLabel('ReqStr')).toBe('Required Strength');
    expect(statLabel('ESCost')).toBe('ES cost');
    const rows = statRows({ Life: 5, Mana: 2 }, { Life: 6, Spirit: 1 });
    expect(rows.map((r) => [r.key, r.stored, r.calc])).toEqual([
      ['Life', 5, 6],
      ['Mana', 2, undefined],
      ['Spirit', undefined, 1],
    ]);
  });

  it('cleans notes, picks slots and names builds', () => {
    expect(cleanNotes('^xFF0000Red ^7text\r\n  ')).toBe('Red text');
    const b = parsePobCode(fixtureCode('c75wj0yu'));
    expect(equipmentSlots(b)).toEqual([
      'weapon1',
      'weapon2',
      'helmet',
      'bodyArmour',
      'gloves',
      'boots',
      'amulet',
      'ring1',
      'ring2',
      'belt',
      'charm1',
    ]);
    expect(buildTitle(b)).toBe('Blood Mage, level 95');
    expect(classLine(b)).toBe('Blood Mage (Witch), level 95');
    expect(classLine({ className: 'Witch', ascendancy: '', level: 3 })).toBe('Witch, level 3');
    expect(buildTitle({ className: '', ascendancy: '', level: 1 })).toBe('Build, level 1');
    expect(itemRarity(b.equipment.gloves!)).toBe('unique');
    expect(itemRarity({ ...b.equipment.gloves!, rarity: 'Relic' })).toBe('unique');
    expect(itemRarity({ ...b.equipment.gloves!, rarity: 'Unknown' })).toBe('normal');
  });
});

describe('link helpers', () => {
  it('finds a code in a raw or JSON answer', () => {
    const code = fixtureCode('4s7us0qb').trim();
    expect(codeInBody(`\n${code}\n`)).toBe(code);
    expect(codeInBody(JSON.stringify({ a: 1, b: [{ code }] }))).toBe(code);
    expect(codeInBody('{"a":"short"}')).toBeNull();
    expect(codeInBody('<html></html>')).toBeNull();
  });
});
