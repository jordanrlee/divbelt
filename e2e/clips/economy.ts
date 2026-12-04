import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'economy',
  async run(c) {
    await c.say('1. Open Economy');
    await c.hold(900);
    await c.open('tool:economy/economy');
    await c.say('Prices from poe.ninja, with the trend of the week', ['economy-list']);
    await c.hold(2500);
    await c.say('2. Search for an item', ['economy-search']);
    await c.type('economy-search', 'chaos');
    await c.hold(900);
    await c.say('3. Click it to see its price history', ['economy-list']);
    await c.click(c.page.locator('[data-testid^="economy-row-"]').first());
    await c.hold(4000);
  },
};
