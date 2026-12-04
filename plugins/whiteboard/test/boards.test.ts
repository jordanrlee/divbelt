import { kvStore, openDb } from '@divbelt/storage';
import { describe, expect, it } from 'vitest';
import { BoardStore, MIGRATIONS } from '../src/main/boards';
import type { Stroke } from '../src/shared/model';

const setup = () => {
  const db = openDb(':memory:');
  db.migrate(MIGRATIONS);
  let n = 0;
  let t = 1000;
  const store = kvStore(db, 'whiteboard');
  const boards = new BoardStore(
    db,
    store,
    () => `id${++n}`,
    () => (t += 10),
  );
  return { db, store, boards };
};

const stroke = (id: string): Stroke => ({ id, color: 'crimson', width: 6, points: [1, 2, 3, 4] });

describe('BoardStore', () => {
  it('creates a first board on open and reopens it', () => {
    const { boards } = setup();
    expect(boards.open()).toMatchObject({ id: 'id1', name: 'Board 1', strokes: [], strokeCount: 0 });
    expect(boards.open().id).toBe('id1');
    expect(boards.list()).toHaveLength(1);
  });

  it('reopens the last board used', () => {
    const { boards } = setup();
    boards.open();
    const b = boards.create();
    expect(b.name).toBe('Board 2');
    expect(boards.open().id).toBe(b.id);
    boards.open('id1');
    expect(boards.open().id).toBe('id1');
  });

  it('falls back to the first board for an unknown id', () => {
    const { boards } = setup();
    boards.create('Maps');
    boards.create('Bosses');
    boards.remove('id2');
    expect(boards.open('nope').name).toBe('Maps');
  });

  it('saves strokes exactly and updates the summary', () => {
    const { boards } = setup();
    const b = boards.open();
    const strokes = [stroke('a'), stroke('b')];
    const s = boards.save(b.id, strokes);
    expect(s).toMatchObject({ id: b.id, strokeCount: 2 });
    expect(s!.updatedAt).toBeGreaterThan(b.updatedAt);
    expect(boards.get(b.id)!.strokes).toEqual(strokes);
  });

  it('drops malformed strokes on save and returns null for a missing board', () => {
    const { boards } = setup();
    const b = boards.open();
    boards.save(b.id, [stroke('a'), { id: 'x' }, 'junk']);
    expect(boards.get(b.id)!.strokes.map((x) => x.id)).toEqual(['a']);
    expect(boards.save('missing', [stroke('a')])).toBeNull();
  });

  it('renames with a trimmed name and keeps the old name when empty', () => {
    const { boards } = setup();
    const b = boards.open();
    expect(boards.rename(b.id, '  Boss   plan  ')).toBe(true);
    expect(boards.get(b.id)!.name).toBe('Boss plan');
    expect(boards.rename(b.id, '   ')).toBe(false);
    expect(boards.get(b.id)!.name).toBe('Boss plan');
    expect(boards.rename('missing', 'x')).toBe(false);
    boards.rename(b.id, 'x'.repeat(200));
    expect(boards.get(b.id)!.name).toHaveLength(60);
  });

  it('deletes a board and forgets it as the last board', () => {
    const { boards, store } = setup();
    boards.open();
    const b = boards.create('Second');
    expect(boards.remove(b.id)).toBe(true);
    expect(store.get('last-board', '')).toBe('');
    expect(boards.remove(b.id)).toBe(false);
    expect(boards.open().id).toBe('id1');
  });

  it('lists boards in creation order and picks the next free default name', () => {
    const { boards } = setup();
    boards.create();
    boards.create();
    boards.rename('id1', 'Atlas');
    expect(boards.create().name).toBe('Board 1');
    expect(boards.list().map((b) => b.name)).toEqual(['Atlas', 'Board 2', 'Board 1']);
  });

  it('applies its migration once', () => {
    const { db } = setup();
    expect(db.migrate(MIGRATIONS)).toEqual([]);
  });
});
