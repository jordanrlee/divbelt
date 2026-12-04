import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'stash-overlay',
  async run(c) {
    await c.say('1. Open Stash overlay');
    await c.hold(900);
    await c.open('tool:stash-overlay/stash-overlay');
    await c.say('2. Pick the kind of stash tab you have open', ['stash-tab-type']);
    await c.hold(2500);
    await c.say('3. Calibrate the grid once, so it fits the stash in your game window', ['stash-calibrate']);
    await c.hold(2800);
    await c.say('4. Test highlight: cells light up over the stash', ['stash-test', 'stash-preview']);
    await c.click('stash-test');
    await c.hold(4000);
  },
};
