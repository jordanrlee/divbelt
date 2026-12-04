/** An OCR line as the host returns it: text and word boxes in pixels of the read image. */
export interface TextLine {
  text: string;
  words: Array<{ text: string; x: number; y: number; width: number; height: number }>;
}

/** A reward row in pixels of the crop. */
export interface Row {
  y: number;
  height: number;
  highTier: boolean;
  text: string;
}

/** The most rows a panel holds. */
export const MAX_ROWS = 16;

/** Row text shorter than this is noise, such as an icon read as letters. */
const MIN_TEXT = 6;

interface Box {
  text: string;
  left: number;
  top: number;
  bottom: number;
  center: number;
}

const boxOf = (l: TextLine): Box | null => {
  const words = l.words.filter((w) => w.height > 0);
  if (words.length === 0) return null;
  const top = Math.min(...words.map((w) => w.y));
  const bottom = Math.max(...words.map((w) => w.y + w.height));
  return { text: l.text, left: Math.min(...words.map((w) => w.x)), top, bottom, center: (top + bottom) / 2 };
};

/** Cleans one row of OCR text: quotes, tabs, the multiplication sign and runs of spaces. */
export function rowText(text: string): string {
  return text
    .replace(/[\r\n\t]/g, ' ')
    .replace(/[‘’`]/g, "'")
    .replace(/×/g, 'x')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Groups OCR lines into reward rows from the top of the crop, up to a gap taller than a high tier row. */
export function detectRows(lines: TextLine[], heights: { normal: number; high: number }): Row[] {
  const boxes = lines
    .map(boxOf)
    .filter((b): b is Box => b !== null)
    .sort((a, b) => a.center - b.center || a.left - b.left);
  // lines whose centers sit within half a normal row share a row
  const groups: Box[][] = [];
  for (const b of boxes) {
    const g = groups.at(-1);
    const c = g ? g.reduce((s, x) => s + x.center, 0) / g.length : 0;
    if (g && Math.abs(b.center - c) < heights.normal / 2) g.push(b);
    else groups.push([b]);
  }
  // the text of a high tier row sits in the lower half of its slot, a normal row's in the middle
  const highFrom = (heights.normal / 2 + heights.high * 0.75) / 2;
  const rows: Row[] = [];
  let slotEnd = 0;
  for (const g of groups) {
    if (rows.length >= MAX_ROWS) break;
    const text = rowText(
      [...g]
        .sort((a, b) => a.left - b.left)
        .map((b) => b.text)
        .join(' '),
    );
    if (text.length < MIN_TEXT) continue;
    const center = g.reduce((s, x) => s + x.center, 0) / g.length;
    const offset = center - slotEnd;
    if (offset > heights.high * 1.1) break;
    const highTier = offset > highFrom;
    const top = highTier ? center - heights.high * 0.75 : center - heights.normal / 2;
    const height = highTier ? heights.high : heights.normal;
    rows.push({ y: Math.round(Math.max(0, top)), height, highTier, text });
    slotEnd = top + height;
  }
  return rows;
}
