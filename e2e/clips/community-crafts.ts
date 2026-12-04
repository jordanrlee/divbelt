import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'community-crafts',
  async run(c) {
    await c.say('1. Open Community crafts');
    await c.hold(900);
    await c.open('tool:community-crafts/crafts');
    await c.say('2. Pick a craft from the library', ['cc-list']);
    await c.click('cc-row-2');
    await c.hold(1200);
    await c.say('It lists the target, the materials and every step', ['cc-materials', 'cc-steps']);
    await c.hold(3500);
    await c.say('3. Press Replay to follow the steps over the game', ['cc-replay']);
    await c.click('cc-replay');
    await c.hold(3000);
  },
};
