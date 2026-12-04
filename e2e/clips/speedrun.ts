import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'speedrun',
  async run(c) {
    await c.say('1. Open Speedrun');
    await c.hold(900);
    await c.open('tool:speedrun/speedrun');
    await c.say('2. Press Start', ['speedrun-start']);
    await c.click('speedrun-start');
    await c.hold(2500);
    await c.say('3. Press Split at the end of each area', ['speedrun-split']);
    await c.click('speedrun-split');
    await c.hold(2000);
    await c.click('speedrun-split');
    await c.hold(1500);
    await c.say('4. Press Stop: the run joins your history', ['speedrun-stop']);
    await c.click('speedrun-stop');
    await c.hold(3500);
  },
};
