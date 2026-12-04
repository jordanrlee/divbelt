import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'notes',
  async run(c) {
    const p = c.page;
    await c.say('1. Open Notes');
    await c.hold(900);
    await c.open('tool:notes/notes');
    await c.say('2. Add a note', ['notes-add']);
    await c.click('notes-add');
    await c.hold(900);
    await c.say('3. Write a title and a checklist', []);
    await c.type(p.getByRole('textbox').first(), 'Act 2 to do');
    await c.type(p.getByRole('textbox').nth(1), '- [ ] Kill the boss\n- [ ] Buy a ring\n- [ ] Sell the loot');
    await c.hold(1200);
    await c.say('4. In the game, press Alt+N to show it over the game', []);
    await c.fire('notes/toggle');
    await c.L.overlay.getByTestId('notes-panel').waitFor();
    await c.hold(800);
    await c.panel('notes-panel');
    await c.say('Click a box to tick it off', ['#ek-mirror'], 4);
    await c.page.mouse.move(500, 560, { steps: 20 });
    await c.hold(4000);
  },
};
