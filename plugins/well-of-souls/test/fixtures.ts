import type { GameImage, OcrLine } from '@divbelt/plugin-api';
export { realIndex } from './data';

const CHAR_W = 8;

/** One OCR line as Windows OCR returns it: words with boxes, spaced like the game font. */
export function line(text: string, x: number, y: number, height = 20): OcrLine {
  let at = x;
  const words = text.split(' ').map((w) => {
    const word = { text: w, x: at, y, width: w.length * CHAR_W, height };
    at += (w.length + 1) * CHAR_W;
    return word;
  });
  return { text, words };
}

/** A solid image in one colour. */
export function solid(width: number, height: number, [r, g, b]: [number, number, number]): GameImage {
  const bgra = new Uint8Array(width * height * 4);
  for (let i = 0; i < bgra.length; i += 4) {
    bgra[i] = b;
    bgra[i + 1] = g;
    bgra[i + 2] = r;
    bgra[i + 3] = 255;
  }
  return { width, height, bgra, scale: 1 };
}

/** Paints a rectangle into an image. */
export function paint(img: GameImage, x: number, y: number, w: number, h: number, [r, g, b]: number[]) {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) {
      const i = (yy * img.width + xx) * 4;
      img.bgra[i] = b!;
      img.bgra[i + 1] = g!;
      img.bgra[i + 2] = r!;
    }
}

/** The pale green of revealed mod text, the white of other game text and the dark panel background. */
export const REVEALED = [150, 190, 130];
export const WHITE = [220, 220, 215];
export const DARK: [number, number, number] = [18, 14, 12];

/** Lines Windows OCR reads off a 1600x900 frame with the revealed choices open, typical misreads included. */
export function panelScene(): { image: GameImage; lines: OcrLine[] } {
  const image = solid(1600, 900, DARK);
  const green: OcrLine[] = [
    line('+38% to Fire Resistance', 580, 413),
    line('38% increased Spirit Reservation Efficiency', 520, 482),
    line('of Ski11s', 650, 506),
    line('+12 to Dexterity and lntelligence', 540, 575),
  ];
  const white: OcrLine[] = [
    line('Doom Weave', 1000, 40),
    line('Expert Hexer|s Robe', 990, 64),
    line('Item Level: 82', 1010, 200),
    line('Energy Shield: 312', 1000, 224),
    line('CONFIRM', 652, 660),
    line('Choose 1 of 3 modifiers to keep', 640, 360),
  ];
  // chat sits low on the screen, where the panel never is
  const chat = line('Trade: WTB 3 Ancient Rib 10 ex each', 40, 790);
  for (const l of [...green, chat])
    for (const w of l.words) paint(image, w.x, w.y + 4, w.width, w.height - 8, REVEALED);
  for (const l of white) for (const w of l.words) paint(image, w.x, w.y + 4, w.width, w.height - 8, WHITE);
  return { image, lines: [white[0]!, white[1]!, white[5]!, ...green, white[4]!, white[2]!, white[3]!, chat] };
}
