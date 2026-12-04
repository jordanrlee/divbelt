import { test } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { recordClip, type Clip } from './clip-kit';

// Records the how-to videos of the Help drawer; it runs only with RECORD_VIDEOS=1.
// CLIP=<id>,<id> records some clips; no CLIP records them all.
test.skip(!process.env.RECORD_VIDEOS, 'set RECORD_VIDEOS=1 to record the guide videos');
test.setTimeout(240_000);

const DIR = join(process.cwd(), 'e2e/clips');
const only = new Set((process.env.CLIP ?? '').split(',').filter(Boolean));

for (const file of readdirSync(DIR).filter((f) => f.endsWith('.ts'))) {
  const id = file.replace(/\.ts$/, '');
  if (only.size > 0 && !only.has(id)) continue;
  test(`records the ${id} guide video`, async () => {
    const { clip } = (await import(pathToFileURL(join(DIR, file)).href)) as { clip: Clip };
    await recordClip(clip);
  });
}
