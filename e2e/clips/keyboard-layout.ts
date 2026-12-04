import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'keyboard-layout',
  async run(c) {
    await c.say('1. Open Keyboard');
    await c.hold(900);
    await c.open('tool:keyboard-layout/keyboard');
    await c.say('Every key that does something in the game or in DivBelt is marked', ['kb-diagram']);
    await c.hold(2800);
    await c.say('2. Hold a modifier to see what it changes', ['kb-layer-Alt']);
    await c.click('kb-layer-Alt');
    await c.hold(2200);
    await c.click('kb-layer-Ctrl');
    await c.hold(2200);
    await c.say('3. Find a binding in the list', ['kb-legend']);
    await c.hold(2500);
  },
};
