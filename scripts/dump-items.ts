// Prints a short parse summary for each item text file in a folder, for reviewing parser output.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseItem } from '../packages/item-parser/src/index';

const dir = process.argv[2] ?? 'packages/item-parser/test/fixtures';
const out: string[] = [];
for (const f of readdirSync(dir).filter((n) => n.endsWith('.txt'))) {
  const it = parseItem(readFileSync(join(dir, f), 'utf8'));
  const flags = (['corrupted', 'mirrored', 'unidentified', 'advanced'] as const)
    .filter((k) => it[k])
    .join(',');
  out.push(
    `## ${f} | ${it.kind} ${it.rarity} | ${it.name} / ${it.baseType} | ilvl ${it.itemLevel} ${flags} ${it.stack ? JSON.stringify(it.stack) : ''} ${it.gemLevel ?? ''}`,
  );
  for (const m of it.mods)
    out.push(
      `    ${m.kind.padEnd(10)} ${m.template} ${JSON.stringify(m.values)} ${m.affix ? `${m.affix.type}:${m.affix.name}:T${m.affix.tier}` : ''}`,
    );
  if (it.description.length) out.push(`    desc: ${it.description.map((d) => d.slice(0, 50)).join(' | ')}`);
  if (Object.keys(it.properties.other).length) out.push(`    other: ${JSON.stringify(it.properties.other)}`);
}
process.stdout.write(`${out.join('\n')}\n`);
