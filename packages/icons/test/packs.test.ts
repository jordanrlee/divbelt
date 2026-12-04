import { describe, expect, it } from 'vitest';
import { FEATURED, iconKey, MATERIAL, materialName, splitKey, uploadMessage } from '../src';

describe('materialName', () => {
  it('turns module names into Material names', () => {
    expect(materialName('../node_modules/@mui/icons-material/LocalFireDepartmentRounded.mjs')).toBe(
      'local_fire_department',
    );
    expect(materialName('Inventory2Rounded.mjs')).toBe('inventory_2');
    expect(materialName('Filter9PlusRounded.mjs')).toBe('filter_9_plus');
    expect(materialName('AcUnitRounded.mjs')).toBe('ac_unit');
  });
});

describe('the Material pack', () => {
  const names = MATERIAL.icons.map((i) => i.name);

  it('holds the whole Rounded set with unique names, picked icons first', () => {
    expect(names.length).toBeGreaterThan(2000);
    expect(new Set(names).size).toBe(names.length);
    expect(names.slice(0, FEATURED.length)).toEqual(FEATURED.map((i) => i.name));
  });

  it('gives every picked icon the name of a real Material icon', () => {
    const lazy = new Set(
      Object.keys(import.meta.glob('../node_modules/@mui/icons-material/*Rounded.mjs')).map(materialName),
    );
    for (const f of FEATURED) expect(lazy.has(f.name), f.name).toBe(true);
  });

  it('loads a lazy icon', async () => {
    const abc = MATERIAL.icons.find((i) => i.name === 'abc')!;
    expect(abc.Svg).toBeUndefined();
    expect(typeof (await abc.load!())).toBe('object');
  });
});

describe('icon keys', () => {
  it('leaves the default pack out of the key', () => {
    expect(iconKey('material', 'star')).toBe('star');
    expect(iconKey('custom', 'boss')).toBe('custom/boss');
    expect(splitKey('star')).toEqual({ pack: 'material', name: 'star' });
    expect(splitKey('custom/boss')).toEqual({ pack: 'custom', name: 'boss' });
  });
});

describe('uploadMessage', () => {
  it('says what was added and what was not', () => {
    expect(uploadMessage({ added: ['a'], rejected: [] })).toEqual(['Added 1 icon.']);
    expect(
      uploadMessage({
        added: ['a', 'b'],
        rejected: [{ fileName: 'x.gif', reason: 'Use an SVG, PNG or WebP image.' }],
      }),
    ).toEqual(['Added 2 icons.', 'x.gif: Use an SVG, PNG or WebP image.']);
  });
});
