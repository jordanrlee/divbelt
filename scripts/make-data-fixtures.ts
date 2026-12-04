// Cuts small RePoE fixtures for the data tests from full downloads: only entries the item fixtures need.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseItem } from '../packages/item-parser/src/index';
import { statKey } from '../packages/data/src/stats';
import { stripMarkup } from '../packages/item-parser/src/mods';
import type { RawBaseItem, RawMod, RawStatDescription } from '../packages/data/src/types';

const [src, out] = [process.argv[2]!, process.argv[3] ?? 'packages/data/test/fixtures'];
const read = <T>(f: string): T => JSON.parse(readFileSync(join(src, f), 'utf8')) as T;
const bases = read<Record<string, RawBaseItem>>('base_items.json');
const mods = read<Record<string, RawMod>>('mods.json');
const stats = ['stat_descriptions', 'tablet_stat_descriptions', 'sanctum_relic_stat_descriptions'].flatMap(
  (f) => read<RawStatDescription[]>(`${f}.json`),
);

const itemDir = 'packages/item-parser/test/fixtures';
const items = readdirSync(itemDir).map((f) => parseItem(readFileSync(join(itemDir, f), 'utf8')));
const keys = new Set(items.flatMap((i) => i.mods.map((m) => statKey(m.template))));
const baseNames = new Set(items.map((i) => i.baseType));
baseNames.add('Ruby Ring');
baseNames.add('Ultimate Life Flask');
baseNames.add('Life Flask');

const pickBases = Object.fromEntries(Object.entries(bases).filter(([, b]) => baseNames.has(b.name)));
const pickMods = Object.fromEntries(
  Object.entries(mods).filter(
    ([, m]) =>
      m.domain === 'item' && ['IncreasedLife', 'FireResistance', 'MovementVelocity'].includes(m.type),
  ),
);
const pickStats = stats.filter(
  (d) =>
    d.trade_stats?.length &&
    d.English.some((v) =>
      keys.has(
        statKey(stripMarkup(v.string).replace(/\{(\d+)\}/g, (_m, i: string) => v.format[Number(i)] ?? '#')),
      ),
    ),
);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'base_items.json'), JSON.stringify(pickBases, null, 1));
writeFileSync(join(out, 'mods.json'), JSON.stringify(pickMods, null, 1));
writeFileSync(join(out, 'stat_descriptions.json'), JSON.stringify(pickStats, null, 1));
process.stdout.write(
  `bases ${Object.keys(pickBases).length}, mods ${Object.keys(pickMods).length}, stats ${pickStats.length}\n`,
);
