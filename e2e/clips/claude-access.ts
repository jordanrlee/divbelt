import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'claude-access',
  async run(c) {
    await c.say('1. Open Claude');
    await c.hold(900);
    await c.open('tool:claude/claude');
    await c.say('Access is off until you turn it on', ['claude-access']);
    await c.hold(2200);
    await c.say('2. Turn on Let Claude use DivBelt', ['claude-enabled']);
    await c.click('claude-enabled');
    await c.hold(1500);
    await c.say('3. Run the setup line once to connect Claude', ['claude-setup']);
    await c.page.mouse.move(640, 600, { steps: 20 });
    await c.hold(4000);
  },
};
