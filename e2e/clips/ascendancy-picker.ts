import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'ascendancy-picker',
  async run(c) {
    await c.say('1. Open Characters');
    await c.hold(900);
    await c.open('tool:ascendancy-picker/characters');
    await c.say('Every class and ascendancy of the game', ['ap-classes']);
    await c.hold(2800);
    await c.say('2. In the game, press Shift+K to open the picker over the game', []);
    await c.fire('ascendancy-picker/picker');
    await c.L.overlay.getByTestId('ap-panel').waitFor();
    await c.hold(800);
    await c.panel('ap-panel');
    await c.say('3. Pick a class and an ascendancy to see its builds', ['#ek-mirror'], 4);
    await c.page.mouse.move(500, 560, { steps: 20 });
    await c.hold(5000);
  },
};
