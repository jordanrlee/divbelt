/** A seeded random source; the same seed gives the same sequence on every machine. */
export interface Rng {
  /** A float in [0, 1). */
  next(): number;
}

/** Mulberry32: a small 32-bit generator, good enough for simulation and fully reproducible. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return {
    next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** An index picked with chance weight / total weight; -1 when every weight is zero. */
export function pickWeighted(rng: Rng, weights: readonly number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return -1;
  let r = rng.next() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]!;
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** A uniform value of a slot, on the slot's decimal grid. */
export function rollSlot(rng: Rng, min: number, max: number, decimals: number): number {
  const scale = 10 ** decimals;
  const lo = Math.round(min * scale);
  const hi = Math.round(max * scale);
  return (lo + Math.floor(rng.next() * (hi - lo + 1))) / scale;
}
