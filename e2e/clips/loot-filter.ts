import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'loot-filter',
  async run(c) {
    const p = c.page;
    await c.say('1. Open Loot filter');
    await c.hold(900);
    await c.open('tool:loot-filter/editor');
    await c.say('2. Pick a base filter', ['loot-filter-file']);
    await c.click('loot-filter-file');
    await c.hold(700);
    await c.click(p.getByRole('option').first());
    await c.hold(1800);
    await c.say('The app edits a copy and keeps your own filter safe', ['loot-filter-source']);
    await c.hold(3500);
  },
};
