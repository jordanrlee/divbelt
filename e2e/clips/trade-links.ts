import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'trade-links',
  async run(c) {
    const dialog = c.page.getByRole('dialog');
    await c.say('1. Open Trade links');
    await c.hold(900);
    await c.open('tool:trade-links/links');
    await c.say('2. Press Add link', ['tl-add']);
    await c.click('tl-add');
    await c.hold(1000);
    await c.say('3. Name it and paste a trade link', []);
    await c.type(dialog.getByRole('textbox').nth(0), 'Cheap life boots');
    await c.paste(
      dialog.getByRole('textbox').nth(1),
      'https://www.pathofexile.com/trade2/search/poe2/Standard/abc123',
    );
    await c.hold(900);
    await c.click(dialog.getByRole('button', { name: 'Add link' }));
    await c.hold(1200);
    await c.say('4. Click a link to open the search in your browser', ['tl-links']);
    await c.hold(3500);
  },
};
