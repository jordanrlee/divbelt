import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'appearance',
  async run(c) {
    await c.say('1. Open Appearance');
    await c.hold(900);
    await c.open('tool:appearance/appearance');
    await c.say('2. Pick an accent color', ['appearance-accent']);
    await c.hold(700);
    await c.click('appearance-accent-gold');
    await c.hold(900);
    await c.click('appearance-accent-azure');
    await c.hold(900);
    await c.click('appearance-accent-violet');
    await c.say('The whole app and the overlay change at once', ['appearance-accent', 'appearance-preview']);
    await c.hold(2200);
    await c.say('3. Make the overlay panels more see-through', ['appearance-overlay']);
    const slider = c.page.locator('.MuiSlider-thumb').first();
    await c.click(slider);
    for (let i = 0; i < 14; i++) {
      await c.page.keyboard.press('ArrowLeft');
      await c.hold(90);
    }
    await c.hold(1800);
    await c.say('4. Pick Crimson again to go back', ['appearance-accent-crimson']);
    await c.click('appearance-accent-crimson');
    await c.hold(1800);
  },
};
