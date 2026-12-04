import { describe, expect, it } from 'vitest';
import {
  applyLevel,
  applyZone,
  characterId,
  cleanRecord,
  resetRecord,
  setExtraDone,
  startBook,
} from '../src/shared/progress';
import { RUN_ID } from '../src/shared/types';
import { panelView } from '../src/shared/view';
import { act1Index } from './helpers';

const index = act1Index();
const zone = (areaId: string | undefined, name: string, at = 1, areaLevel?: number) => ({
  name,
  at,
  ...(areaId ? { areaId } : {}),
  ...(areaLevel ? { areaLevel } : {}),
});
const level = (character: string, lv: number, at = 1) => ({
  character,
  characterClass: 'Warrior',
  level: lv,
  at,
});

describe('progress tracker', () => {
  it('records visits on the current run until a character is known', () => {
    let book = startBook(0);
    book = applyZone(book, index, zone('G1_1', 'The Riverbank', 1));
    book = applyZone(book, index, zone('HideoutCanal', 'Canal Hideout', 2));
    book = applyZone(book, index, zone('G1_1', 'The Riverbank', 3));
    const run = book.records[RUN_ID]!;
    expect(book.active).toBe(RUN_ID);
    expect(run.visited).toEqual(['G1_1']);
    expect(run.current).toMatchObject({ name: 'The Riverbank', zoneKey: 'G1_1', areaLevel: 1 });
  });

  it('keeps the last campaign zone when the player leaves the campaign', () => {
    let book = applyZone(startBook(0), index, zone('G1_2', 'Clearfell'));
    book = applyZone(book, index, zone('HideoutCanal', 'Canal Hideout', 2, 65));
    const run = book.records[RUN_ID]!;
    expect(run.current).toMatchObject({ name: 'Canal Hideout', zoneKey: null, areaLevel: 65 });
    expect(run.lastZoneKey).toBe('G1_2');
  });

  it('gives the current run to the first character that levels up', () => {
    let book = applyZone(startBook(0), index, zone('G1_2', 'Clearfell'));
    book = applyLevel(book, level('Ann', 3, 5));
    expect(book.active).toBe(characterId('Ann'));
    const ann = book.records[characterId('Ann')]!;
    expect(ann).toMatchObject({ character: 'Ann', characterClass: 'Warrior', level: 3, visited: ['G1_2'] });
    expect(ann.current?.name).toBe('Clearfell');
    expect(book.records[RUN_ID]!.visited).toEqual([]);
  });

  it('merges the current run into a known character after a restart', () => {
    let book = applyLevel(applyZone(startBook(0), index, zone('G1_1', 'The Riverbank')), level('Ann', 2));
    book = startBook(10, { [characterId('Ann')]: book.records[characterId('Ann')]! });
    book = applyZone(book, index, zone('G1_2', 'Clearfell', 11));
    book = applyLevel(book, level('Ann', 3, 12));
    expect(book.records[characterId('Ann')]!.visited).toEqual(['G1_1', 'G1_2']);
  });

  it('starts a fresh record for a new character and keeps the old one', () => {
    let book = applyLevel(applyZone(startBook(0), index, zone('G1_2', 'Clearfell')), level('Ann', 3));
    book = applyZone(book, index, zone('G1_town', 'Clearfell Encampment', 2));
    book = applyLevel(book, level('Bob', 2, 3));
    expect(book.active).toBe(characterId('Bob'));
    expect(book.records[characterId('Bob')]).toMatchObject({ level: 2, visited: [] });
    expect(book.records[characterId('Bob')]!.current?.name).toBe('Clearfell Encampment');
    expect(book.records[characterId('Ann')]!.visited).toEqual(['G1_2', 'G1_town']);
    book = applyLevel(book, level('Ann', 4, 4));
    expect(book.active).toBe(characterId('Ann'));
    expect(book.records[characterId('Ann')]!.level).toBe(4);
  });

  it('resets a record and keeps the zone the character stands in', () => {
    let book = applyZone(startBook(0), index, zone('G1_1', 'The Riverbank'));
    book = applyZone(book, index, zone('G1_2', 'Clearfell'));
    book = resetRecord(book, RUN_ID, 9);
    expect(book.records[RUN_ID]).toMatchObject({ visited: ['G1_2'], lastZoneKey: 'G1_2', startedAt: 9 });
    expect(resetRecord(book, 'missing', 9)).toBe(book);
  });

  it('reads stored records and drops broken ones', () => {
    expect(cleanRecord(null)).toBeNull();
    expect(cleanRecord({ id: 'x' })).toBeNull();
    expect(
      cleanRecord({ id: 'x', visited: ['G1_1', 3], level: 'high', current: { name: 'A', at: 'no' } }),
    ).toEqual({
      id: 'x',
      character: null,
      characterClass: null,
      level: null,
      visited: ['G1_1'],
      current: null,
      lastZoneKey: null,
      extrasDone: [],
      startedAt: 0,
      updatedAt: 0,
    });
  });
});

describe('panelView', () => {
  it('shows the zone, its steps, the next zone and act progress', () => {
    let book = applyZone(startBook(0), index, zone('G1_1', 'The Riverbank', 1, 1));
    book = applyLevel(book, level('Ann', 1));
    const v = panelView(index, book.records[book.active]!, { G1_1: ['My step'] }, 5);
    expect(v.character).toEqual({ name: 'Ann', className: 'Warrior', level: 1 });
    expect(v.zone).toEqual({
      name: 'The Riverbank',
      inRoute: true,
      areaLevel: 1,
      facts: ['Boss fight here'],
      steps: ['The campaign starts here.'],
      userSteps: ['My step'],
      extras: [],
    });
    expect(v.next).toEqual({ name: 'Clearfell', waypoint: true, actTitle: 'Act 1' });
    expect(v.act).toEqual({ title: 'Act 1', visited: 1, total: 15, levelText: 'Area levels 1 to 15' });
    expect(v.levelsBelow).toBeNull();
  });

  it('warns when the area is far above the character, but never in town', () => {
    let book = applyLevel(startBook(0), level('Ann', 2));
    book = applyZone(book, index, zone('G1_7', 'Cemetery of the Eternals', 2, 7));
    expect(panelView(index, book.records[book.active]!, {}, 5).levelsBelow).toBe(5);
    expect(panelView(index, book.records[book.active]!, {}, 6).levelsBelow).toBeNull();
    book = applyZone(book, index, zone('G1_town', 'Clearfell Encampment', 3, 15));
    expect(panelView(index, book.records[book.active]!, {}, 5).levelsBelow).toBeNull();
  });

  it('says why when there is no route', () => {
    const v = panelView(null, null, {}, 5, 'Loading');
    expect(v).toMatchObject({ problem: 'Loading', zone: null, next: null, act: null });
  });
});

describe('extras done', () => {
  it('marks extras on a record, keeps them through a level-up and clears them on reset', () => {
    let book = startBook(0);
    book = applyZone(book, index, zone('G1_12', 'Freythorn', 1));
    book = setExtraDone(book, RUN_ID, 'a1-king-in-the-mists', true, 2);
    expect(setExtraDone(book, RUN_ID, 'a1-king-in-the-mists', true, 3)).toBe(book);
    expect(setExtraDone(book, 'nobody', 'a1-king-in-the-mists', true, 3)).toBe(book);
    book = applyLevel(book, level('Ann', 11, 4));
    const ann = book.records[characterId('Ann')]!;
    expect(ann.extrasDone).toEqual(['a1-king-in-the-mists']);
    expect(book.records[RUN_ID]!.extrasDone).toEqual([]);
    book = setExtraDone(book, ann.id, 'a1-crowbell', true, 5);
    book = setExtraDone(book, ann.id, 'a1-king-in-the-mists', false, 6);
    expect(book.records[ann.id]!.extrasDone).toEqual(['a1-crowbell']);
    book = resetRecord(book, ann.id, 7);
    expect(book.records[ann.id]!.extrasDone).toEqual([]);
  });

  it('reads done extras from storage and drops bad ones', () => {
    expect(cleanRecord({ id: 'x', visited: [], extrasDone: ['a', 3] })!.extrasDone).toEqual(['a']);
    expect(cleanRecord({ id: 'x', visited: [] })!.extrasDone).toEqual([]);
  });

  it('shows the extras of the current zone with their done state', () => {
    let book = startBook(0);
    book = applyZone(book, index, zone('G1_12', 'Freythorn', 1));
    book = setExtraDone(book, RUN_ID, 'a1-ominous-altars', true, 2);
    const v = panelView(index, book.records[RUN_ID]!, {}, 5);
    expect(v.zone!.extras.map((e) => [e.id, e.kind, e.optional, e.done])).toEqual([
      ['a1-king-in-the-mists', 'spirit', true, false],
      ['a1-ominous-altars', 'loot', true, true],
    ]);
    expect(v.zone!.extras[0]!.reward).toBe('+30 Spirit and an Uncut Spirit Gem');
  });
});
