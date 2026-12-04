import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'crafting',
  async run(c) {
    await c.say('1. Open Crafting simulator');
    await c.hold(900);
    await c.open('tool:crafting/simulator');
    await c.say('2. Search for a base item', ['craft-search']);
    await c.type('craft-search', 'ring');
    await c.hold(900);
    await c.say('3. Click a base to start', ['craft-bases']);
    await c.click(c.page.getByTestId('craft-bases').getByRole('button').first());
    await c.hold(1200);
    await c.say('4. Use a currency on the item and see what you get', ['craft-use', 'craft-odds-card']);
    await c.click('craft-use');
    await c.hold(1800);
    await c.say('5. Pick the next currency and use it again', ['craft-currency']);
    await c.click(c.page.getByTestId('craft-currency-row').nth(1));
    await c.hold(600);
    await c.click('craft-use');
    await c.hold(2500);
  },
};
