import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { item, type Clip } from '../clip-kit';

const ring = readFileSync(
  join(process.cwd(), 'packages/crafting/test/fixtures/rare-ring-advanced.txt'),
  'utf8',
);

export const clip: Clip = {
  id: 'compare-item',
  async run(c) {
    await c.say('1. Open Compare item');
    await c.hold(900);
    await c.open('tool:compare-item/worn');
    await c.say('2. In the game, point at an item you wear and press Ctrl+Shift+E', ['worn-card']);
    await c.fire('compare-item/save-worn', item('magic-ring'));
    await c.page.getByTestId('worn-row').first().waitFor();
    await c.hold(3000);
    await c.say('3. Point at a new item and press Ctrl+Shift+C to compare it', []);
    await c.fire('compare-item/compare', ring);
    await c.L.overlay.getByTestId('compare-panel').waitFor();
    await c.hold(2000);
    await c.panel('compare-panel');
    await c.say('The panel shows what you gain and what you lose', ['#ek-mirror'], 4);
    await c.page.mouse.move(500, 560, { steps: 20 });
    await c.hold(5000);
  },
};
