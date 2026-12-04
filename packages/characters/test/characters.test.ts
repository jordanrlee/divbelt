import { describe, expect, it } from 'vitest';
import { HttpClient } from '@divbelt/net';
import { baseClassOf, CharacterError, fetchCharacters, normalizeAccountTag } from '../src';

const sample = [
  {
    accountName: 'Test#1234',
    name: 'Low',
    level: 12,
    className: 'Warrior',
    league: 'Standard',
    leagueUrl: 'standard',
    eligibility: { type: 'listed' },
  },
  {
    accountName: 'Test#1234',
    name: 'High',
    level: 97,
    className: 'Disciple of Varashta',
    league: 'Forbidden Rites',
    leagueUrl: 'forbiddenrites',
    isCurrent: true,
    eligibility: { type: 'inactive' },
  },
  { accountName: 'Test#1234', name: '', level: 1 },
];

const http = (body: unknown, status = 200) => {
  const urls: string[] = [];
  return {
    urls,
    client: new HttpClient({
      fetch: async (u: string) => {
        urls.push(u);
        return new Response(JSON.stringify(body), { status });
      },
      retries: 0,
      sleep: async () => {},
    }),
  };
};

describe('characters', () => {
  it('normalizes account tags', () => {
    expect(normalizeAccountTag('Name#1234')).toBe('Name#1234');
    expect(normalizeAccountTag(' Name-1234 ')).toBe('Name#1234');
    expect(normalizeAccountTag('Name')).toBeNull();
    expect(normalizeAccountTag('a b#1234')).toBeNull();
  });

  it('lists characters highest level first and marks listed ones', async () => {
    const h = http(sample);
    const list = await fetchCharacters(h.client, 'Test#1234');
    expect(h.urls[0]).toBe('https://poe.ninja/poe2/api/profile/characters/Test-1234/0');
    expect(list.map((c) => [c.name, c.level, c.listed, c.isCurrent])).toEqual([
      ['High', 97, false, true],
      ['Low', 12, true, false],
    ]);
    expect(list[0]!.leagueSlug).toBe('forbiddenrites');
  });

  it('explains bad input, private profiles and odd answers', async () => {
    await expect(fetchCharacters(http([]).client, 'nope')).rejects.toThrow('account tag');
    await expect(fetchCharacters(http({}, 404).client, 'A#1234')).rejects.toThrow(CharacterError);
    await expect(fetchCharacters(http({ x: 1 }).client, 'A#1234')).rejects.toThrow(
      'no public character list',
    );
  });

  it('groups ascendancies under their class', () => {
    expect(baseClassOf('Titan')).toBe('Warrior');
    expect(baseClassOf('Warrior')).toBe('Warrior');
  });
});
