import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'help',
  async run(c) {
    await c.say('1. Open Help');
    await c.hold(900);
    await c.open('tool:help/help');
    await c.say('Getting started and a guide for every tool', ['help-guide-list']);
    await c.hold(2200);
    await c.say('2. Search for what you need', ['help-search']);
    await c.type('help-search', 'price');
    await c.hold(1200);
    await c.say('3. Click a guide to read it', ['help-guide-list']);
    await c.click('help-guide-price-check');
    await c.hold(2500);
    await c.say('4. The Hotkeys tab lists your keys', ['help-tab-hotkeys']);
    await c.click('help-tab-hotkeys');
    await c.hold(3500);
  },
};
