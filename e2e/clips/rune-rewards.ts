import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'rune-rewards',
  async run(c) {
    await c.say('1. Open Rune rewards');
    await c.hold(900);
    await c.open('tool:rune-rewards/rune-rewards');
    await c.say('2. In the game, open the rune reward panel', []);
    await c.hold(2500);
    await c.say('3. Press F6 or Scan: the rewards are read and ranked by price', ['rune-scan']);
    await c.hold(3000);
    await c.say('Fit the scan region once for your window size', ['rune-region-card']);
    await c.hold(3500);
  },
};
