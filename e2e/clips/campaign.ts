import { expect } from '@playwright/test';
import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'campaign',
  async run(c) {
    await c.say('1. Open Campaign');
    await c.hold(900);
    await c.open('tool:campaign/campaign');
    await c.say('The route lists every zone of the act, in order', ['campaign-route']);
    await c.hold(2500);
    await c.say('2. Play. The app reads the game log by itself', []);
    c.area(1, 'G1_1', 'The Riverbank');
    await c.hold(1800);
    c.area(1, 'G1_town', 'Clearfell Encampment');
    await c.hold(1500);
    c.area(2, 'G1_2', 'Clearfell');
    await c.hold(1500);
    await expect(c.page.getByTestId('campaign-visited-G1_2')).toBeVisible();
    await c.say('The route marks the zones you visit and where you are now', ['campaign-zones']);
    await c.hold(4000);
  },
};
