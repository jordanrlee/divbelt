// Resolves every item fixture against a full RePoE download and prints mods with no trade stat.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildGameData, resolveItem, type RepoeFiles } from '../packages/data/src/index';
import { parseItem } from '../packages/item-parser/src/index';

const src = process.argv[2]!;
const read = (f: string): unknown => JSON.parse(readFileSync(join(src, f), 'utf8'));
const files = {
  base_items: read('base_items.json'),
  mods: read('mods.json'),
  stat_descriptions: read('stat_descriptions.json'),
  map_stat_descriptions: read('map_stat_descriptions.json'),
  endgame_map_stat_descriptions: read('endgame_map_stat_descriptions.json'),
  tablet_stat_descriptions: read('tablet_stat_descriptions.json'),
  sanctum_relic_stat_descriptions: read('sanctum_relic_stat_descriptions.json'),
  item_classes: read('item_classes.json'),
  uniques: read('uniques.json'),
  world_areas: read('world_areas.json'),
} as RepoeFiles;
const data = buildGameData(files, null);
const dir = 'packages/item-parser/test/fixtures';
let total = 0;
let matched = 0;
const lines: string[] = [`bases ${data.bases.size}, stat keys ${data.stats.size}`];
for (const f of readdirSync(dir)) {
  const r = resolveItem(parseItem(readFileSync(join(dir, f), 'utf8')), data);
  total += r.mods.length;
  matched += r.mods.length - r.unmatched.length;
  lines.push(
    `${f}: base=${r.base?.name ?? '-'} ${r.mods.map((m) => (m.match ? m.match.tradeId : `MISSING<${m.mod.template}>`)).join(' ')}`,
  );
}
lines.push(`matched ${matched}/${total}`);
process.stdout.write(`${lines.join('\n')}\n`);
