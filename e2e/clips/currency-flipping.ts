import { join } from 'node:path';
import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'currency-flipping',
  env: { DIVBELT_HTTP_REPLAY: join(process.cwd(), 'e2e/fixtures/currency-flipping-http.json') },
  async run(c) {
    await c.say('1. Open Currency flipping');
    await c.hold(900);
    await c.open('tool:currency-flipping/currency-flipping');
    const first = c.page.locator('[data-testid^="flip-row-"]').first();
    await first.waitFor({ timeout: 60_000 });
    await c.say('Trades where the price of a currency is out of line with the market', []);
    await c.hold(2800);
    await c.say('2. Click an opportunity to see the trade', []);
    await c.click(first);
    await c.page.locator('[data-testid^="flip-pair-"]').first().waitFor({ timeout: 30_000 });
    await c.hold(4500);
  },
};
