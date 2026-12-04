import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseLine, ZoneTracker } from '@divbelt/client-log';
import { applyLevel, applyZone, characterId, startBook, type ZoneEvent } from '../src/shared/progress';
import { RUN_ID } from '../src/shared/types';
import { panelView } from '../src/shared/view';
import { act1Index } from './helpers';

const LOG = fileURLToPath(
  new URL('../../../packages/client-log/test/fixtures/campaign-act1.txt', import.meta.url),
);

describe('replay of a recorded Client.txt', () => {
  it('ends in Ogham Village at level 12 with the act 1 zones visited', () => {
    const index = act1Index();
    const zones = new ZoneTracker();
    let book = startBook(0);
    for (const line of readFileSync(LOG, 'utf8').split('\n')) {
      const ev = parseLine(line);
      if (!ev) continue;
      if (ev.type === 'level-up')
        book = applyLevel(book, {
          character: ev.character,
          characterClass: ev.characterClass,
          level: ev.level,
          at: ev.at ?? 0,
        });
      const z = zones.push(ev);
      if (!z) continue;
      const change: ZoneEvent = { name: z.name, at: z.at };
      if (z.areaId) change.areaId = z.areaId;
      if (z.areaLevel !== null) change.areaLevel = z.areaLevel;
      book = applyZone(book, index, change);
    }

    expect(book.active).toBe(characterId('Testchar'));
    const rec = book.records[book.active]!;
    expect(rec).toMatchObject({ character: 'Testchar', characterClass: 'Warrior', level: 12 });
    expect(rec.visited).toEqual([
      'G1_3',
      'G1_2',
      'G1_4',
      'G1_town',
      'G1_6',
      'G1_5',
      'G1_7',
      'G1_8',
      'G1_9',
      'G1_11',
      'G1_12',
      'G1_13_1',
      'G1_13_2',
    ]);
    expect(rec.current).toMatchObject({ name: 'Ogham Village', zoneKey: 'G1_13_2', areaLevel: 13 });
    expect(book.records[RUN_ID]!.visited).toEqual([]);

    const view = panelView(index, rec, {}, 5);
    expect(view.next).toEqual({ name: 'The Manor Ramparts', waypoint: true, actTitle: 'Act 1' });
    expect(view.act).toMatchObject({ title: 'Act 1', visited: 12, total: 15 });
    expect(view.levelsBelow).toBeNull();
  });
});
