import { describe, expect, it } from 'vitest';
import { readCache, writeCache } from '../src/main/cache';
import { character } from './fakes';
import { memoryStore } from './memory-store';

describe('character cache', () => {
  it('keeps the last list with its time for the same account', () => {
    const store = memoryStore();
    expect(readCache(store, 'Name#1234')).toBeNull();
    writeCache(store, 'Name#1234', [character('A')], 1000);
    expect(readCache(store, 'Name#1234')).toEqual({
      account: 'Name#1234',
      fetchedAt: 1000,
      characters: [character('A')],
    });
    expect(readCache(store, ' Name-1234 ')?.fetchedAt).toBe(1000);
  });

  it('misses for another account and replaces the old list', () => {
    const store = memoryStore();
    writeCache(store, 'Name#1234', [character('A')], 1000);
    expect(readCache(store, 'Other#1234')).toBeNull();
    writeCache(store, 'Other#1234', [], 2000);
    expect(readCache(store, 'Name#1234')).toBeNull();
    expect(readCache(store, 'Other#1234')).toMatchObject({ fetchedAt: 2000, characters: [] });
  });

  it('ignores a damaged entry', () => {
    const store = memoryStore();
    store.set('characters', { account: 'Name#1234', fetchedAt: 'soon', characters: null });
    expect(readCache(store, 'Name#1234')).toBeNull();
  });
});
