import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'instilling',
  async run(c) {
    await c.say('1. Open Instilling');
    await c.hold(900);
    await c.open('tool:instilling/instilling');
    await c.say('2. Type a notable or what it does', ['inst-finder']);
    await c.type('inst-find', 'fire');
    await c.hold(2500);
    await c.say('It shows the recipe, what it costs and where it sits', ['inst-finder']);
    await c.hold(3500);
    await c.say('3. Track the recipes you want, and mark the emotions you own', [
      'inst-recipes',
      'inst-emotions',
    ]);
    await c.hold(3500);
  },
};
