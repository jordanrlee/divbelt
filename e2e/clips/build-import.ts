import { buildCode, type Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'build-import',
  async run(c) {
    await c.say('1. Open Build import');
    await c.hold(900);
    await c.open('tool:build-import/import');
    await c.say('No build is active yet', ['bi-active']);
    await c.hold(1800);
    await c.say('2. Paste a Path of Building code or a build link', ['bi-paste-text']);
    await c.paste('bi-paste-text', buildCode('c75wj0yu'));
    await c.hold(1800);
    await c.say('3. Press Import', ['bi-paste-import']);
    await c.click('bi-paste-import');
    await c.page.getByTestId('bi-paste-note').waitFor();
    await c.hold(800);
    await c.say('Every tool now uses this build', ['bi-active']);
    await c.page.mouse.move(640, 600, { steps: 20 });
    await c.hold(3500);
  },
};
