import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'heatmap',
  async run(c) {
    const p = c.page;
    await c.say('1. Open Heatmap');
    await c.hold(900);
    await c.open('tool:heatmap/heatmap');
    await c.say('2. Pick a class', ['hm-class']);
    await c.click('hm-class');
    await c.hold(600);
    await c.click(p.getByRole('option', { name: 'Sorceress' }));
    await c.hold(800);
    await c.say('3. Pick an ascendancy', ['hm-ascendancy']);
    await c.click('hm-ascendancy');
    await c.hold(600);
    await c.click(p.getByRole('option', { name: 'Stormweaver' }));
    await c.hold(800);
    await c.say('4. Open the heatmap: the passives players pick most light up', ['hm-open']);
    await c.hold(4000);
  },
};
