import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  detectGameFolder,
  FileTail,
  isGameFolder,
  parseLine,
  parseSteamLibraries,
  ZoneTracker,
  type Zone,
} from '../src';

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8').split('\n');

function replay(lines: string[], includeHideouts = false): Zone[] {
  const t = new ZoneTracker({ includeHideouts });
  const out: Zone[] = [];
  for (const l of lines) {
    const ev = parseLine(l);
    const z = ev && t.push(ev);
    if (z) out.push(z);
  }
  return out;
}

describe('parseLine', () => {
  it('reads generating, scene and level-up lines', () => {
    expect(
      parseLine(
        '2026/11/29 12:33:45 1942421 2caa22f9 [DEBUG Client 39068] Generating level 7 area "G1_7" with seed 1',
      ),
    ).toEqual({
      type: 'generating',
      areaId: 'G1_7',
      areaLevel: 7,
      at: new Date(2026, 10, 29, 12, 33, 45).getTime(),
    });
    expect(
      parseLine(
        '2026/11/29 12:33:46 1 7fbd1225 [INFO Client 1] [SCENE] Set Source [Cemetery of the Eternals]\r',
      ),
    ).toMatchObject({ type: 'scene', name: 'Cemetery of the Eternals' });
    expect(
      parseLine('2026/11/29 12:34:22 1 3ef23348 [INFO Client 1] : Some Name (Warrior) is now level 7'),
    ).toMatchObject({
      type: 'level-up',
      character: 'Some Name',
      characterClass: 'Warrior',
      level: 7,
    });
  });

  it('ignores other lines, including chat that mimics a level-up', () => {
    expect(parseLine('2026/11/29 12:00:00 1 abc [INFO Client 1] Connecting to instance server')).toBeNull();
    expect(parseLine('')).toBeNull();
    expect(
      parseLine('2026/11/29 12:00:00 1 abc [INFO Client 1] #Someone: Bob (Warrior) is now level 7 lol'),
    ).toBeNull();
  });

  it('rejects area levels outside 1..200', () => {
    expect(parseLine('Generating level 0 area "X" with seed 1')).toMatchObject({ areaLevel: null });
  });
});

describe('ZoneTracker on a real act 1 log', () => {
  const zones = replay(fixture('campaign-act1.txt'));

  it('skips hideouts, act titles and placeholder scenes', () => {
    for (const z of zones) {
      expect(z.kind === 'hideout' || /^\(|^Act \d/.test(z.name)).toBe(false);
    }
  });

  it('pairs each scene with the area generated before it', () => {
    const last = zones.at(-1)!;
    expect(last).toMatchObject({ name: 'Ogham Village', areaId: 'G1_13_2', areaLevel: 13, kind: 'area' });
    const town = zones.find((z) => z.name === 'Clearfell Encampment');
    expect(town).toMatchObject({ areaId: 'G1_town', kind: 'town' });
  });

  it('keeps the campaign order', () => {
    const names = zones.map((z) => z.name);
    const order = [
      'Cemetery of the Eternals',
      'Mausoleum of the Praetor',
      'Tomb of the Consort',
      'Hunting Grounds',
      'Freythorn',
      'Ogham Farmlands',
      'Ogham Village',
    ];
    let i = 0;
    for (const n of names) if (n === order[i]) i++;
    expect(i).toBe(order.length);
  });

  it('reports hideouts when asked', () => {
    const withHideouts = replay(fixture('campaign-act1.txt'), true);
    expect(withHideouts.some((z) => z.name === 'Canal Hideout' && z.kind === 'hideout')).toBe(true);
    expect(withHideouts.length).toBeGreaterThan(zones.length);
  });

  it('tracks the character level', () => {
    const t = new ZoneTracker();
    for (const l of fixture('campaign-act1.txt')) {
      const ev = parseLine(l);
      if (ev) t.push(ev);
    }
    expect(t.characterLevel).toEqual({ character: 'Testchar', characterClass: 'Warrior', level: 12 });
  });
});

describe('ZoneTracker on an endgame log', () => {
  it('treats the Atlas as the map device, not a zone', () => {
    const zones = replay(fixture('endgame-hideout.txt'));
    expect(zones.some((z) => z.name === 'Atlas')).toBe(false);
    const all = replay(fixture('endgame-hideout.txt'), true);
    expect(all.find((z) => z.name === 'Atlas')?.kind).toBe('map-device');
  });

  it('does not repeat a zone when the scene repeats without a new area', () => {
    const t = new ZoneTracker();
    expect(t.push({ type: 'scene', name: 'Clearfell', at: 1 })).not.toBeNull();
    expect(t.push({ type: 'scene', name: 'Clearfell', at: 2 })).toBeNull();
    t.push({ type: 'generating', areaId: 'G1_2', areaLevel: 2, at: 3 });
    expect(t.push({ type: 'scene', name: 'Clearfell', at: 3 })).not.toBeNull();
  });
});

describe('FileTail', () => {
  const dir = mkdtempSync(join(tmpdir(), 'divbelt-tail-'));

  function collect(path: string, backfillBytes = 80_000) {
    const got: { lines: string[]; backfill: boolean }[] = [];
    const statuses: string[] = [];
    let resets = 0;
    const tail = new FileTail(path, {
      backfillBytes,
      onLines: (lines, backfill) => got.push({ lines, backfill }),
      onStatus: (s) => statuses.push(s),
      onReset: () => resets++,
    });
    return { tail, got, statuses, resets: () => resets };
  }

  it('backfills, then follows appends and holds partial lines', async () => {
    const p = join(dir, 'a.txt');
    writeFileSync(p, 'one\ntwo\n');
    const c = collect(p);
    await c.tail.tick();
    appendFileSync(p, 'three\nfou');
    await c.tail.tick();
    appendFileSync(p, 'r\r\n');
    await c.tail.tick();
    expect(c.got).toEqual([
      { lines: ['one', 'two'], backfill: true },
      { lines: ['three'], backfill: false },
      { lines: ['four'], backfill: false },
    ]);
    expect(c.statuses).toEqual(['ok']);
  });

  it('drops the cut first line of a partial backfill', async () => {
    const p = join(dir, 'b.txt');
    writeFileSync(p, 'aaaaaaaaaa\nbbb\nccc\n');
    const c = collect(p, 8);
    await c.tail.tick();
    expect(c.got).toEqual([{ lines: ['ccc'], backfill: true }]);
  });

  it('restarts at the top when the file shrinks', async () => {
    const p = join(dir, 'c.txt');
    writeFileSync(p, 'old line one\nold line two\n');
    const c = collect(p);
    await c.tail.tick();
    writeFileSync(p, 'new\n');
    await c.tail.tick();
    expect(c.resets()).toBe(1);
    expect(c.got.at(-1)).toEqual({ lines: ['new'], backfill: false });
  });

  it('reports a missing file and recovers when it appears', async () => {
    const p = join(dir, 'later.txt');
    const c = collect(p);
    await c.tail.tick();
    expect(c.tail.status).toBe('not-found');
    writeFileSync(p, 'hello\n');
    await c.tail.tick();
    expect(c.tail.status).toBe('ok');
    expect(c.got).toEqual([{ lines: ['hello'], backfill: true }]);
  });

  it('decodes multi-byte characters split across reads', async () => {
    const p = join(dir, 'd.txt');
    writeFileSync(p, '');
    const c = collect(p);
    await c.tail.tick();
    const bytes = Buffer.from('Château\n', 'utf8');
    appendFileSync(p, bytes.subarray(0, 4));
    await c.tail.tick();
    appendFileSync(p, bytes.subarray(4));
    await c.tail.tick();
    expect(c.got.flatMap((g) => g.lines)).toEqual(['Château']);
  });
});

describe('parseSteamLibraries', () => {
  it('reads library paths from libraryfolders.vdf', () => {
    const vdf =
      '"libraryfolders"\n{\n "0"\n {\n  "path"\t\t"C:\\\\Program Files (x86)\\\\Steam"\n }\n "1"\n {\n  "path"\t\t"D:\\\\SteamLibrary"\n }\n}';
    expect(parseSteamLibraries(vdf)).toEqual(['C:\\Program Files (x86)\\Steam', 'D:\\SteamLibrary']);
  });
});

describe('detectGameFolder', () => {
  const install = (root: string) => {
    const dir = join(root, 'steamapps', 'common', 'Path of Exile 2');
    mkdirSync(join(dir, 'logs'), { recursive: true });
    writeFileSync(join(dir, 'PathOfExileSteam.exe'), '');
    return dir;
  };
  const envAt = (pf86: string) => ({ 'ProgramFiles(x86)': pf86, ProgramFiles: join(pf86, 'none') });

  it('takes the folder of the followed Client.txt, then the usual install folders', async () => {
    const pf86 = mkdtempSync(join(tmpdir(), 'divbelt-game-'));
    expect(await detectGameFolder(null, envAt(pf86))).toBeNull();
    const steam = install(join(pf86, 'Steam'));
    expect(await detectGameFolder(null, envAt(pf86))).toBe(steam);
    const moved = install(join(pf86, 'Elsewhere'));
    expect(await detectGameFolder(join(moved, 'logs', 'Client.txt'), envAt(pf86))).toBe(moved);
  });

  it('ignores a Client.txt outside a game folder', async () => {
    const pf86 = mkdtempSync(join(tmpdir(), 'divbelt-game-'));
    expect(await detectGameFolder(join(pf86, 'Client.txt'), envAt(pf86))).toBeNull();
    expect(await isGameFolder(pf86)).toBe(false);
  });
});
