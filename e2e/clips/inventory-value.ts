import { item, type Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'inventory-value',
  async run(c) {
    await c.say('1. Open Inventory value');
    await c.hold(900);
    await c.open('tool:inventory-value/inventory');
    await c.say('2. Paste the text of an item you carry', ['inventory-paste']);
    await c.paste('inventory-paste', item('omen'));
    await c.hold(1200);
    await c.say('3. Press Add', ['inventory-add-text']);
    await c.click('inventory-add-text');
    await c.hold(1500);
    await c.paste('inventory-paste', item('currency-divine'));
    await c.click('inventory-add-text');
    await c.say('The total value of everything you added', ['inventory-scan']);
    await c.hold(4000);
  },
};
