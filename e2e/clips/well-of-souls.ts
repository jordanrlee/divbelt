import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'well-of-souls',
  async run(c) {
    await c.say('1. Open Well of Souls');
    await c.hold(900);
    await c.open('tool:well-of-souls/well-of-souls');
    await c.say('2. In the game, reveal the desecrated mods, then press Ctrl+Shift+W', ['wos-last']);
    await c.hold(3000);
    await c.say('3. Pick the bone, the omen and the item type', ['wos-options']);
    await c.hold(2500);
    await c.say('4. Or search the pool of mods yourself', ['wos-search']);
    await c.type('wos-search', 'life');
    await c.hold(3500);
  },
};
