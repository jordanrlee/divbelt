import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'whiteboard',
  async run(c) {
    await c.say('1. Open Whiteboard');
    await c.hold(900);
    await c.open('tool:whiteboard/boards');
    await c.say('2. Press New board', ['boards-new']);
    await c.click('boards-new');
    await c.hold(1500);
    await c.say('3. In the game, press Alt+W to draw over the game', []);
    await c.fire('whiteboard/toggle');
    await c.L.overlay.getByTestId('whiteboard-panel').waitFor();
    await c.hold(800);
    const canvas = c.L.overlay.getByTestId('whiteboard-canvas');
    const box = await canvas.boundingBox();
    if (box) {
      const m = c.L.overlay.mouse;
      await m.move(box.x + 80, box.y + 90);
      await m.down();
      await m.move(box.x + 220, box.y + 150, { steps: 12 });
      await m.move(box.x + 300, box.y + 90, { steps: 12 });
      await m.up();
    }
    await c.hold(500);
    await c.panel('whiteboard-panel');
    await c.say('Draw, add text and arrows, and the lines stay for next time', ['#ek-mirror'], 4);
    await c.page.mouse.move(500, 560, { steps: 20 });
    await c.hold(4000);
  },
};
