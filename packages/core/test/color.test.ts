import { describe, expect, it } from 'vitest';
import { hexColor, hexToHsv, hsvToHex } from '../src';

describe('color math', () => {
  it('normalizes hex text', () => {
    expect(hexColor('f80')).toBe('#FF8800');
    expect(hexColor(' #a1B2c3 ')).toBe('#A1B2C3');
    expect(hexColor('#12345')).toBeNull();
    expect(hexColor('#abcd')).toBeNull();
  });

  it('round-trips hex through hsv', () => {
    for (const hex of ['#000000', '#FFFFFF', '#C4161F', '#8888FF', '#5FD068', '#AF6025']) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    }
    expect(hexToHsv('#FF0000')).toEqual({ h: 0, s: 1, v: 1 });
  });
});
