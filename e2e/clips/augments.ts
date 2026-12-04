import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'augments',
  async run(c) {
    await c.say('1. Open Augments');
    await c.hold(900);
    await c.open('tool:augments/augments');
    await c.say('2. Search for the effect you want', ['aug-search']);
    await c.type('aug-search', 'fire');
    await c.hold(900);
    await c.say('3. Click an augment to put it in a socket', ['aug-list']);
    await c.click(c.page.locator('[data-testid^="aug-place-"]').first());
    await c.hold(900);
    await c.say('What the sockets give, and what they cost, adds up here', ['aug-totals']);
    await c.page.mouse.move(640, 640, { steps: 20 });
    await c.hold(3500);
  },
};
