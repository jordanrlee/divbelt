import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'item-info',
  async run(c) {
    await c.say('1. Open Item info');
    await c.hold(900);
    await c.open('tool:item-info/lookup');
    await c.say('2. Type the name of an item', ['info-search']);
    await c.type('info-search', 'ring');
    await c.hold(1200);
    await c.say('3. Click an item in the list', ['info-hits']);
    await c.click(c.page.getByTestId('info-hits').getByRole('button').first());
    await c.hold(4500);
  },
};
