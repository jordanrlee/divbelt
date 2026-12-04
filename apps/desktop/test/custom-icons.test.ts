import { describe, expect, it } from 'vitest';
import { kvStore, openDb } from '@divbelt/storage';
import { CustomIcons, iconName, MAX_ICON_BYTES } from '../src/main/custom-icons';

const svg = (body = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle r="9"/></svg>') =>
  `data:image/svg+xml;base64,${Buffer.from(body).toString('base64')}`;
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const png = (bytes = PNG) => `data:image/png;base64,${bytes.toString('base64')}`;

const store = () => {
  let t = 0;
  return new CustomIcons(kvStore(openDb(':memory:'), 'icons/custom'), () => ++t);
};

describe('iconName', () => {
  it('makes a safe name from a file name', () => {
    expect(iconName('Boss Skull (2).svg')).toBe('boss_skull_2');
    expect(iconName('42.png')).toBe('icon_42');
    expect(iconName('---.png')).toBe('icon');
    expect(iconName(`${'a'.repeat(60)}.png`)).toHaveLength(40);
  });
});

describe('CustomIcons', () => {
  it('adds SVG and PNG icons, names them and keeps them in order', () => {
    const icons = store();
    expect(
      icons.add([
        { fileName: 'Skull.svg', dataUrl: svg() },
        { fileName: 'coin.png', dataUrl: png() },
      ]),
    ).toEqual({
      added: ['skull', 'coin'],
      rejected: [],
    });
    expect(icons.add([{ fileName: 'skull.png', dataUrl: png() }]).added).toEqual(['skull_2']);
    expect(icons.list().map((i) => i.name)).toEqual(['skull', 'coin', 'skull_2']);
    expect(icons.list()[0]!.src).toBe(svg());
  });

  it('rejects files that are not small images of the type they claim', () => {
    const icons = store();
    const big = Buffer.concat([PNG, Buffer.alloc(MAX_ICON_BYTES)]);
    const r = icons.add([
      { fileName: 'a.gif', dataUrl: 'data:image/gif;base64,R0lGOD' },
      { fileName: 'b.png', dataUrl: png(Buffer.from('not a png')) },
      { fileName: 'c.svg', dataUrl: svg('<html><script>alert(1)</script></html>') },
      { fileName: 'd.png', dataUrl: png(big) },
      { fileName: 'e.png', dataUrl: 'javascript:alert(1)' },
    ]);
    expect(r.added).toEqual([]);
    expect(r.rejected.map((x) => x.reason)).toEqual([
      'Use an SVG, PNG or WebP image.',
      'The file is not a PNG image.',
      'The file is not an SVG image.',
      'The file is larger than 64 KB.',
      'Use an SVG, PNG or WebP image.',
    ]);
    expect(icons.list()).toEqual([]);
  });

  it('removes an icon by name', () => {
    const icons = store();
    icons.add([{ fileName: 'x.svg', dataUrl: svg() }]);
    expect(icons.remove('nope')).toBe(false);
    expect(icons.remove('x')).toBe(true);
    expect(icons.list()).toEqual([]);
  });
});
