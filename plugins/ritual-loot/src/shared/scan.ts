import { bySize, type Candidate } from './candidates';
import { detectItems } from './detect';
import { noYield, type Yield } from './yield';
import { footprintBox } from './geometry';
import { crop, type Box, type Pixels } from './image';
import { identify, verdict, type Verdict } from './match';

export interface FoundItem {
  col: number;
  row: number;
  w: number;
  h: number;
  /** Footprint box in grid image pixels. */
  box: Box;
  verdict: Verdict;
}

export interface GridResult {
  found: FoundItem[];
  regions: number;
  detectMs: number;
  identifyMs: number;
}

const now = () => performance.now();

/** Finds the items of a reward grid image and names each one from the candidates of its footprint. */
export async function readGrid(
  grid: Pixels,
  candidates: readonly Candidate[],
  tick: Yield = noYield,
): Promise<GridResult> {
  const t0 = now();
  const layout = await detectItems(grid, candidates, tick);
  const t1 = now();
  const sizes = bySize(candidates);
  const found: FoundItem[] = [];
  for (const h of layout) {
    await tick();
    const box = footprintBox(grid.width, grid.height, h.col, h.row, h.w, h.h);
    if (!box) continue;
    const v = verdict(await identify(crop(grid, box), sizes.get(`${h.w}x${h.h}`) ?? [], h.w, h.h, 5, tick));
    if (v) found.push({ col: h.col, row: h.row, w: h.w, h: h.h, box, verdict: v });
  }
  return { found, regions: layout.length, detectMs: t1 - t0, identifyMs: now() - t1 };
}
