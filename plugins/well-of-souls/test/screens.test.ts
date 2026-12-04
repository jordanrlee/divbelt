import { describe, expect, it } from 'vitest';
import { displayText } from '../src/shared/text';
import { buildView, emptyView, readItem } from '../src/shared/scan';
import { DEFAULT_SETTINGS } from '../src/shared/types';
import { realIndex } from './fixtures';
import { hasScreen, screenCases, viewProblems } from './screens';

const ix = realIndex();
const known = new Set(ix.mods.map((m) => displayText(m.text)));

describe('screenshot cases', () => {
  it('lists only screenshots that exist, with mod texts the data knows', () => {
    for (const c of screenCases()) {
      expect(hasScreen(c), c.file).toBe(true);
      expect(c.file).toMatch(/\.(png|jpg)$/);
      expect(c.expect.choices).toHaveLength(c.notFound ? 0 : 3);
      for (const t of c.expect.choices) if (t !== null) expect(known.has(t), t).toBe(true);
    }
  });

  it('reports what a scan view gets wrong against a case', () => {
    const view = buildView(
      ix,
      {
        at: 1,
        choices: ['+38% to Fire Resistance', 'noise', '+56 to maximum Energy Shield'],
        item: readItem(ix, 'Item Class: Body Armours\nItem Level: 82\nEnergy Shield: 3'),
        itemText: '',
      },
      DEFAULT_SETTINGS,
    );
    const good = {
      file: 'x.png',
      expect: {
        item: 'Body Armour',
        itemLevel: 82,
        choices: ['+(36-40)% to Fire Resistance', null, '+(48-60) to maximum Energy Shield'],
        tiers: [2, null, 5],
      },
    };
    expect(viewProblems(view, good)).toEqual([]);
    const bad = { ...good, expect: { ...good.expect, item: 'Ring', choices: [null, null, null] } };
    expect(viewProblems(view, bad)).toHaveLength(3);
    expect(viewProblems(emptyView('not-found', DEFAULT_SETTINGS), good)[0]).toMatch(/^status is not-found/);
  });
});
