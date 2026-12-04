/// <reference types="node" />
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const dir = join(__dirname, '../../../packages/build/test/fixtures');

/** The fake host the tests run instead of Path of Building's runtime. */
export const FAKE_HOST = join(__dirname, '../../../apps/desktop/harness/fake-pob-host.cjs');

export const pobManifest = (version: string): string =>
  `<?xml version="1.0"?>\n<PoBVersion>\n\t<Version branch="beta" number="${version}" platform="win32"/>\n\t<Source part="tree" url="https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/{branch}/src/"/>\n</PoBVersion>\n`;

/** A fake Path of Building PoE2 install: the files detection and the copy look at, plus art the copy skips. */
export function fakePob(version = '0.23.1-601768bd1'): string {
  const root = mkdtempSync(join(tmpdir(), 'pob-install-'));
  const file = (p: string, text = '') => {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), text);
  };
  file('Launch.lua', '-- launch');
  file('lua51.dll');
  file('lua-utf8.dll');
  file('SimpleGraphic.dll');
  file('Modules/Main.lua', '-- main');
  file('Data/Gems.lua', '-- gems');
  file('TreeData/0_4/tree.lua', '-- tree');
  file('TreeData/0_4/skills.png');
  file('Assets/icon.png');
  file('manifest.xml', pobManifest(version));
  return root;
}

/** A real PoB2 export code from the build package fixtures. */
export const fixtureCode = (id: string): string => readFileSync(join(dir, `maxroll-${id}.txt`), 'utf8');

/** The six sample builds with the class, level and stats Path of Building stored in each. */
export const SAMPLES: Array<{
  id: string;
  className: string;
  ascendancy: string;
  level: number;
  stats: Record<string, number>;
}> = [
  {
    id: '4s7us0qb',
    className: 'Sorceress',
    ascendancy: 'Stormweaver',
    level: 29,
    stats: { Life: 531, EnergyShield: 211, TotalDPS: 96.8289021, FireResist: -27 },
  },
  {
    id: 'z04il07a',
    className: 'Huntress',
    ascendancy: 'Amazon',
    level: 67,
    stats: { Life: 2305, EnergyShield: 49, TotalDPS: 586.90524539887 },
  },
  {
    id: 'x66mok0h',
    className: 'Monk',
    ascendancy: 'Martial Artist',
    level: 94,
    stats: { Life: 1583, EnergyShield: 2711, TotalDPS: 4237433.5497395 },
  },
  {
    id: 'c75wj0yu',
    className: 'Witch',
    ascendancy: 'Blood Mage',
    level: 95,
    stats: { Life: 1930, EnergyShield: 3043, TotalDPS: 28374.790067456, Spirit: 376 },
  },
  {
    id: 'ix9r0wd9',
    className: 'Warrior',
    ascendancy: 'Warbringer',
    level: 87,
    stats: { Life: 2917, TotalDPS: 6550.7766692553, FireResist: 76 },
  },
  {
    id: 'm2mv805p',
    className: 'Ranger',
    ascendancy: 'Deadeye',
    level: 88,
    stats: { EnergyShield: 2987, TotalDPS: 762478.83992713, Spirit: 155 },
  },
];
