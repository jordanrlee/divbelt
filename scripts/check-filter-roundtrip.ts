// Reads every .filter file in a folder and checks that parsing and writing returns the same bytes.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFilter, writeFilter } from '../packages/filter/src/index';

const dir = process.argv[2]!;
let bad = 0;
for (const f of readdirSync(dir).filter((n) => n.endsWith('.filter'))) {
  const text = readFileSync(join(dir, f), 'utf8');
  const doc = parseFilter(text);
  const same = writeFilter(doc) === text;
  if (!same) bad++;
  const rules = doc.blocks.reduce((n, b) => n + b.conditions.length + b.actions.length, 0);
  process.stdout.write(`${same ? 'same' : 'DIFFERENT'}  ${doc.blocks.length} blocks, ${rules} rules  ${f}\n`);
}
process.exit(bad ? 1 : 0);
