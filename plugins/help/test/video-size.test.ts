import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const DIR = fileURLToPath(new URL('../videos', import.meta.url));
const MB = 1024 * 1024;

describe('guide video size', () => {
  it('keeps each clip and the whole set inside the installer budget', () => {
    const sizes = readdirSync(DIR)
      .filter((n) => /\.(webm|mp4)$/.test(n))
      .map((n) => ({ n, size: statSync(join(DIR, n)).size }));
    for (const { n, size } of sizes) expect(size, n).toBeLessThanOrEqual(5 * MB);
    expect(sizes.reduce((sum, v) => sum + v.size, 0)).toBeLessThanOrEqual(64 * MB);
  });
});
