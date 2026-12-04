import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'regex',
  async run(c) {
    const boxes = c.page.getByTestId('regex-properties').getByRole('checkbox');
    await c.say('1. Open Regex');
    await c.hold(900);
    await c.open('tool:regex/builder');
    await c.say('2. Tick what you want to find in the stash', ['regex-properties']);
    await c.hold(900);
    await c.click(boxes.nth(0));
    await c.hold(500);
    await c.click(boxes.nth(4));
    await c.hold(500);
    await c.click(boxes.nth(5));
    await c.say('The search text is built for you', ['regex-result']);
    await c.hold(2800);
    await c.say('3. Save it in a slot', ['regex-save-slot', 'regex-save']);
    await c.click('regex-save');
    await c.hold(1500);
    await c.say('In the game, press Shift+1 to paste slot 1 into the search box', ['regex-presets']);
    await c.hold(3500);
  },
};
