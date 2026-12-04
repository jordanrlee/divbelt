import { buildCode, type Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'passive-tree',
  async run(c) {
    await c.say('1. Import a build first');
    await c.hold(700);
    await c.open('tool:pob/pob');
    await c.paste('pob-input', buildCode('c75wj0yu'));
    await c.click('pob-import-button');
    await c.page.getByTestId('pob-import-message').waitFor();
    await c.say('2. Open Passive tree');
    await c.open('tool:passive-tree/tree');
    await c.page.getByTestId('tree-canvas').waitFor({ timeout: 60_000 });
    await c.hold(2500);
    await c.say('Your build shows on the tree', ['tree-canvas']);
    await c.hold(2500);
    await c.say('3. Search for a passive or a stat', ['tree-search-input']);
    await c.type('tree-search-input', 'life');
    await c.hold(3500);
  },
};
