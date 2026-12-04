import { item, type Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'price-check',
  async run(c) {
    await c.say('1. Open Prices in the sidebar');
    await c.hold(1000);
    await c.open('tool:price-check/prices');
    await c.say('2. Type an amount to convert currency', ['convert-amount']);
    await c.type('convert-amount', '5');
    await c.page.getByTestId('convert-exalted').waitFor();
    await c.say('It converts at the live poe.ninja rates', [
      'convert-amount',
      'convert-exalted',
      'convert-chaos',
    ]);
    await c.hold(2800);
    await c.say('3. Paste the text of an item', ['paste-item']);
    await c.paste('paste-item', item('omen'));
    await c.hold(1800);
    await c.say('4. Press Price check', ['paste-check']);
    await c.click('paste-check');
    await c.L.overlay.getByTestId('price-panel').waitFor();
    await c.L.overlay.getByTestId('price-value').waitFor({ timeout: 30_000 });
    await c.panel('price-panel');
    await c.say('5. The price shows in a panel over your game', ['#ek-mirror'], 4);
    await c.page.mouse.move(500, 560, { steps: 20 });
    await c.hold(5500);
  },
};
