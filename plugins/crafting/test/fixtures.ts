import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export { craft, game } from './data';

const dir = join(__dirname, '../../../packages/crafting/test/fixtures');

export const itemText = (name: string): string => readFileSync(join(dir, `${name}.txt`), 'utf8');
