import { item, type Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'quick-upgrade',
  async run(c) {
    await c.say('1. Open Quick upgrade');
    await c.hold(900);
    await c.open('tool:quick-upgrade/quick-upgrade');
    await c.say('A profile says which stats matter most to you', ['profiles-card']);
    await c.hold(3000);
    await c.say('2. In the game, point at an item and press Alt+U', []);
    await c.fire('quick-upgrade/find', item('rare-body-armour'));
    await c.L.overlay.getByTestId('upgrade-panel').waitFor({ timeout: 30_000 });
    await c.hold(6000);
    await c.panel('upgrade-panel');
    await c.say('3. Pick a profile, then open the search on the trade site', ['#ek-mirror'], 4);
    await c.page.mouse.move(500, 560, { steps: 20 });
    await c.hold(4500);
  },
};
