import type { Rect } from '@divbelt/core';
import type { Size } from './types';

/** Price badge size and its gap to the row, in px. */
export const BADGE = { width: 104, height: 32, gap: 8 } as const;
/** The ranked list card: width, header, row height and padding, in px. */
export const LIST = { width: 300, head: 56, row: 32, pad: 12, foot: 8 } as const;
/** Space kept between overlay cards and the window edge, in px. */
export const EDGE = 16;

/** The badge of the `i`th reward on a row: right of the row, centered on it. */
export function badgeBox(row: Rect, i: number): Rect {
  return {
    x: row.x + row.width + BADGE.gap + i * (BADGE.width + 4),
    y: row.y + row.height / 2 - BADGE.height / 2,
    width: BADGE.width,
    height: BADGE.height,
  };
}

/** Height of the list card for `n` rows. */
export const listHeight = (n: number): number => LIST.head + Math.max(1, n) * LIST.row + LIST.pad + LIST.foot;

/** Places a card right of the region and its badges, else left of the region, always inside the window. */
export function cardPlace(
  region: Rect,
  size: Size,
  width: number,
  height: number,
): { left: number; top: number } {
  const right = region.x + region.width + BADGE.gap + BADGE.width + EDGE;
  const leftSide = region.x - width - EDGE;
  const left =
    right + width <= size.width - EDGE
      ? right
      : leftSide >= EDGE
        ? leftSide
        : Math.max(EDGE, size.width - width - EDGE);
  const top = Math.max(EDGE, Math.min(region.y, size.height - height - EDGE));
  return { left, top };
}
