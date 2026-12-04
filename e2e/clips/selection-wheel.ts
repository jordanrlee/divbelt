import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'selection-wheel',
  async run(c) {
    await c.say('1. Open Selection wheel');
    await c.hold(900);
    await c.open('tool:selection-wheel/editor');
    await c.say('The wheel opens at your mouse and holds your shortcuts', ['wheel']);
    await c.hold(2500);
    await c.say('2. Hover a slice to see it, click it to edit it', ['wheel']);
    await c.click('wheel-slice-2');
    await c.hold(2500);
    await c.say('3. Add, remove and move slices in the list', ['wheel-slices']);
    await c.click('wheel-add-slice');
    await c.hold(1800);
    await c.say('4. In the game, press Ctrl+Space: the wheel opens at your mouse', []);
    await c.fire('selection-wheel/toggle');
    await c.L.overlay.getByTestId('wheel-panel').waitFor();
    await c.hold(800);
    await c.panel('wheel-panel');
    await c.say('Move to a slice and release to pick it', ['#ek-mirror'], 4);
    await c.page.mouse.move(500, 560, { steps: 20 });
    await c.hold(3500);
  },
};
