import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HttpClient } from '@divbelt/net';
import {
  anointments,
  equipmentSlots,
  formatStat,
  isFlaskSlot,
  parseGggCharacter,
  resistTone,
  statLabel,
} from '../src/index';
import {
  BuildImportError,
  importBuildInput,
  importNinjaCharacter,
  isNinjaProfile,
  NINJA_PROFILE_HINT,
  ninjaCharacterLink,
  ninjaExportUrl,
  parsePobCode,
} from '../src/node';

const code = (id: string) => readFileSync(new URL(`./fixtures/maxroll-${id}.txt`, import.meta.url), 'utf8');

const http = (respond: (url: string) => Response, urls: string[] = []) =>
  new HttpClient({
    fetch: async (u: string) => {
      urls.push(u);
      return respond(u);
    },
    retries: 0,
    sleep: async () => {},
  });

describe('jewels and anointments', () => {
  it('reads the jewels in allocated sockets of the active spec', () => {
    const b = parsePobCode(code('c75wj0yu'));
    expect(b.jewels?.map((j) => [j.nodeId, j.item.name, j.item.base])).toEqual([
      [7960, 'Kraken Breath', 'Sapphire'],
      [61834, 'Bramble Heart', 'Time-Lost Sapphire'],
      [21984, 'Rapture Cut', 'Sapphire'],
      [61419, 'Controlled Metamorphosis', 'Diamond'],
      [32763, 'Fulgent Ornament', 'Sapphire'],
      [63132, 'Blight Hope', 'Sapphire'],
    ]);
    for (const j of b.jewels ?? []) expect(b.tree?.nodes).toContain(j.nodeId);
    expect(parsePobCode(code('m2mv805p')).jewels).toHaveLength(9);
    expect(parsePobCode(code('4s7us0qb')).jewels?.map((j) => j.item.name)).toEqual(['Blight Joy']);
  });

  it('names the passives that items allocate', () => {
    expect(anointments(parsePobCode(code('c75wj0yu')))).toEqual([
      { slot: 'amulet', name: 'Preemptive Strike' },
    ]);
    expect(anointments(parsePobCode(code('z04il07a')))).toEqual([{ slot: 'amulet', name: 'Sharpened Claw' }]);
    expect(anointments(parsePobCode(code('ix9r0wd9')))).toEqual([]);
  });

  it('lists the main slots always and the numbered ones by number', () => {
    const b = parsePobCode(code('c75wj0yu'));
    const slots = equipmentSlots(b);
    expect(slots.slice(0, 3)).toEqual(['weapon1', 'weapon2', 'helmet']);
    expect(slots.filter(isFlaskSlot)).toEqual(['charm1']);
  });
});

describe('stat labels', () => {
  it('formats the key stats and names any stat key', () => {
    expect(formatStat(28374.79, 'dps')).toBe('28,374.8');
    expect(formatStat(undefined, 'int')).toBe('-');
    expect(formatStat(5.35, 'mult')).toBe('535%');
    expect(statLabel('LifeRegenRecovery')).toBe('Life regen recovery');
    expect(statLabel('FireResist')).toBe('Fire resistance');
    expect(statLabel('Minion:CombinedDPS')).toBe('Minion DPS');
    expect(statLabel('Minion:TotalDPS')).toBe('Minion total DPS');
    expect(statLabel('Minion:LifeRegenRecovery')).toBe('Minion life regen recovery');
    expect(resistTone(76, 0)).toBe('good');
    expect(resistTone(-10, 0)).toBe('crit');
  });
});

describe('GGG character extras', () => {
  it('reads the league, the tree jewels and the skill gems with their supports', () => {
    const b = parseGggCharacter(
      JSON.stringify({
        character: {
          name: 'Gemmy',
          class: 'Witch',
          league: 'Runes of Aldur',
          level: 80,
          equipment: [],
          jewels: [
            { inventoryId: 'PassiveJewels', x: 2, frameType: 3, name: 'Grand Spectrum', baseType: 'Ruby' },
          ],
          skills: [
            {
              typeLine: 'Spark',
              baseType: 'Spark',
              properties: [
                { name: 'Level', values: [['18 (Max)', 0]] },
                { name: 'Quality', values: [['+20%', 1]] },
              ],
              socketedItems: [
                { typeLine: 'Chain', baseType: 'Chain', support: true },
                { typeLine: 'Pierce', baseType: 'Pierce', support: true },
              ],
            },
            { typeLine: '' },
          ],
        },
      }),
    );
    expect(b.league).toBe('Runes of Aldur');
    expect(b.jewels).toEqual([{ nodeId: null, item: expect.objectContaining({ name: 'Grand Spectrum' }) }]);
    expect(b.skills).toHaveLength(1);
    expect(b.skills[0]!.gems.map((g) => [g.name, g.level, g.quality, g.support])).toEqual([
      ['Spark', 18, 20, false],
      ['Chain', 1, 0, true],
      ['Pierce', 1, 0, true],
    ]);
  });

  it('leaves the league out when the JSON has none', () => {
    expect(parseGggCharacter('{"name":"X"}').league).toBeUndefined();
  });
});

describe('importing a code or a link', () => {
  it('reads a pasted code and stamps the import time', async () => {
    const r = await importBuildInput(
      `  ${code('c75wj0yu')}\n`,
      http(() => new Response('')),
      42,
    );
    expect(r.code).toBe(code('c75wj0yu').trim());
    expect(r.build).toMatchObject({ ascendancy: 'Blood Mage', origin: 'Pasted code', importedAt: 42 });
  });

  it('fetches a build link once and keeps the link as the origin', async () => {
    const urls: string[] = [];
    const r = await importBuildInput(
      'http://pobb.in/abc',
      http(() => Response.json({ pob: code('ix9r0wd9') }), urls),
      1,
    );
    expect(urls).toEqual(['https://pobb.in/pob/abc']);
    expect(r.build.origin).toBe('https://pobb.in/abc');
  });

  it('turns away a poe.ninja account page and unknown text', async () => {
    const page = 'https://poe.ninja/poe2/profile/Some-1234';
    expect(isNinjaProfile(page)).toBe(true);
    expect(isNinjaProfile('https://poe.ninja/poe2/pob/xyz')).toBe(false);
    const urls: string[] = [];
    await expect(
      importBuildInput(
        page,
        http(() => new Response(''), urls),
        1,
      ),
    ).rejects.toThrow(NINJA_PROFILE_HINT);
    expect(urls).toEqual([]);
    await expect(
      importBuildInput(
        'nope',
        http(() => new Response('')),
        1,
      ),
    ).rejects.toBeInstanceOf(BuildImportError);
  });
});

describe('importing a poe.ninja character', () => {
  const leagues = {
    buildLeagues: [{ name: 'HC Runes of Aldur', url: 'runesofaldurhc' }],
    oldBuildLeagues: [],
  };
  const ninja = (urls: string[], exportStatus = 200) =>
    http((u) => {
      if (u.endsWith('/api/data/index-state')) return Response.json(leagues);
      return exportStatus === 200
        ? new Response(code('c75wj0yu'))
        : new Response('{"title":"Not Found"}', { status: exportStatus });
    }, urls);

  it('reads the character of a builds page and a profile page', () => {
    expect(ninjaCharacterLink('https://poe.ninja/poe2/builds/standard/character/Some-1234/Char')).toEqual({
      account: 'Some-1234',
      name: 'Char',
      leagueSlug: 'standard',
    });
    expect(
      ninjaCharacterLink('https://poe.ninja/poe2/profile/Some-1234/runesofaldurhc/character/%EB%91%90#i=0'),
    ).toEqual({ account: 'Some-1234', name: '두', leagueSlug: 'runesofaldurhc' });
    expect(ninjaCharacterLink('https://poe.ninja/poe2/profile/Some-1234')).toBeNull();
    expect(
      ninjaCharacterLink('https://example.com/poe2/builds/standard/character/Some-1234/Char'),
    ).toBeNull();
  });

  it('asks the export with the league name in lowercase with hyphens', () => {
    expect(ninjaExportUrl('Some-1234', 'My Char', 'HC Runes of Aldur')).toBe(
      'https://poe.ninja/poe2/pob/raw/overview/code?account=Some-1234&name=My+Char&overview=hc-runes-of-aldur',
    );
  });

  it('imports a pasted character link with its name, league and page', async () => {
    const urls: string[] = [];
    const r = await importBuildInput(
      'https://poe.ninja/poe2/builds/runesofaldurhc/character/Some-1234/Char',
      ninja(urls),
      7,
    );
    expect(urls).toEqual([
      'https://poe.ninja/poe2/api/data/index-state',
      'https://poe.ninja/poe2/pob/raw/overview/code?account=Some-1234&name=Char&overview=hc-runes-of-aldur',
    ]);
    expect(r.build).toMatchObject({
      character: 'Char',
      league: 'HC Runes of Aldur',
      ascendancy: 'Blood Mage',
      origin: 'https://poe.ninja/poe2/builds/runesofaldurhc/character/Some-1234/Char',
      importedAt: 7,
    });
  });

  it('skips the league list when the league name is known', async () => {
    const urls: string[] = [];
    await importNinjaCharacter(
      { account: 'Some-1234', name: 'Char', leagueSlug: 'standard', league: 'Standard' },
      ninja(urls),
      1,
    );
    expect(urls).toEqual([
      'https://poe.ninja/poe2/pob/raw/overview/code?account=Some-1234&name=Char&overview=standard',
    ]);
  });

  it('says so when poe.ninja has no build or no such league', async () => {
    await expect(
      importNinjaCharacter(
        { account: 'Some-1234', name: 'Char', leagueSlug: 'standard', league: 'Standard' },
        ninja([], 404),
        1,
      ),
    ).rejects.toThrow('poe.ninja has no build for Char. poe.ninja keeps builds only of characters it lists.');
    await expect(
      importBuildInput('https://poe.ninja/poe2/builds/nosuch/character/Some-1234/Char', ninja([]), 1),
    ).rejects.toThrow('poe.ninja does not know the league of this character. Check the link.');
  });
});
