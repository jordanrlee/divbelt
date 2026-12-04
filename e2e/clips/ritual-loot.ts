import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'ritual-loot',
  async run(c) {
    await c.say('1. Open Ritual loot');
    await c.hold(900);
    await c.open('tool:ritual-loot/ritual-loot');
    await c.say('2. In the game, open the ritual reward window', []);
    await c.hold(2500);
    await c.say('3. Press F5 or Scan now: the rewards are read and priced', ['ritual-scan']);
    await c.hold(3000);
    await c.say('The most valuable reward comes first', ['ritual-rewards']);
    await c.hold(3500);
  },
};
