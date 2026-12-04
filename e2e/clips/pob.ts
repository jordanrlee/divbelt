import { buildCode, type Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'pob',
  async run(c) {
    await c.say('1. Open Path of Building');
    await c.hold(900);
    await c.open('tool:pob/pob');
    await c.say('2. Paste a code or a build link', ['pob-input']);
    await c.paste('pob-input', buildCode('c75wj0yu'));
    await c.hold(1500);
    await c.say('3. Press Import', ['pob-import-button']);
    await c.click('pob-import-button');
    await c.page.getByTestId('pob-import-message').waitFor();
    await c.say('The build is saved, and every tool uses it', ['pob-saved']);
    await c.page.mouse.move(640, 640, { steps: 20 });
    await c.hold(3000);
    await c.say('The stats, the gear and the skills show here', ['pob-stats']);
    await c.hold(3500);
  },
};
