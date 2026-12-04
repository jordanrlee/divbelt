import type { TextLine } from '../../src/shared/rows';
import type { OcrFixture } from '../../src/shared/types';

const CHAR_W = 9;

/** One OCR line as Windows OCR reports it: words split on spaces with boxes in crop pixels. */
export function line(text: string, center: number, x = 12, height = 20): TextLine {
  let at = x;
  const words = text.split(' ').map((w) => {
    const word = { text: w, x: at, y: center - height / 2, width: w.length * CHAR_W, height };
    at += (w.length + 1) * CHAR_W;
    return word;
  });
  return { text, words };
}

/** Rows at 1080 px: normal rows 48 px tall, high tier rows 81 px tall with text in the lower half. */
export const KEYBOARD_1080: OcrFixture = {
  name: 'keyboard 1080 with misreads',
  gameHeight: 1080,
  lines: [
    line('3x Greater Exalted Orb', 24),
    line('lOx Chaos 0rb', 72),
    line('2X Divine Orb', 120),
    line('Unique Helmet', 168),
    // high tier row from 192 to 273, text in its lower half
    line('Masterwork Rune', 253),
    line('4x Orb of Alchemy', 297),
    // the panel ends; the button text far below is not a reward
    line('Confirm selection', 520),
  ],
  expected: [
    { name: 'Greater Exalted Orb', count: 3 },
    { name: 'Chaos Orb', count: 10 },
    { name: 'Divine Orb', count: 2 },
    { name: 'Unique Helmet', count: 1 },
    { name: 'Masterwork Rune', count: 1 },
    { name: 'Orb of Alchemy', count: 4 },
  ],
};

/** Merged rewards, glued counts and a count read as its own line, at 1440 px. */
export const MERGED_1440: OcrFixture = {
  name: 'merged words at 1440',
  gameHeight: 1440,
  lines: [
    line('Runeshape Combination', 32),
    line('2x Orb of Augmentation 4x Regal Orb', 96),
    line('Ix Perfect Chaos Orb', 160),
    line('5xGreater Regal Orb', 224),
    line('3x', 288, 12),
    line('Greater Exalted Orb', 289, 60),
    line('Skill: Fireball', 352),
    line('Rare Unique Iłem', 416),
  ],
  expected: [
    { name: 'Orb of Augmentation', count: 2 },
    { name: 'Regal Orb', count: 4 },
    { name: 'Perfect Chaos Orb', count: 1 },
    { name: 'Greater Regal Orb', count: 5 },
    { name: 'Greater Exalted Orb', count: 3 },
    { name: 'Skill: Fireball', count: 1 },
    { name: 'Rare Unique Item', count: 1 },
  ],
};

export const PANELS: OcrFixture[] = [KEYBOARD_1080, MERGED_1440];
