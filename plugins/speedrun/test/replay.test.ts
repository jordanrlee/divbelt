import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseLine, parseStamp, ZoneTracker } from '@divbelt/client-log';
import { SpeedrunTimer } from '../src/shared/timer';

const FIXTURE = join(__dirname, '../../../packages/client-log/test/fixtures/campaign-act1.txt');

const stamp = (text: string) => parseStamp(text)!;

/** Feeds every log line through the parser and zone tracker into a timer started at the first zone. */
function replay(lines: string[]) {
  const tracker = new ZoneTracker({ now: () => 0 });
  const timer = new SpeedrunTimer(() => {
    throw new Error('a log replay must not read the clock');
  });
  for (const line of lines) {
    const ev = parseLine(line);
    if (!ev) continue;
    const zone = tracker.push(ev);
    if (!zone) continue;
    timer.enterZone(zone);
    if (timer.state === 'idle') timer.start(zone.at);
  }
  return timer;
}

describe('replay of a recorded campaign log', () => {
  const lines = readFileSync(FIXTURE, 'utf8').split('\n');
  const start = stamp('2026/11/28 23:15:43');
  const expected: Array<[string, string, string]> = [
    ['Clearfell', 'G1_2', '2026/11/28 23:15:46'],
    ['The Grelwood', 'G1_4', '2026/11/28 23:18:08'],
    ['Clearfell Encampment', 'G1_town', '2026/11/28 23:18:27'],
    ['The Grim Tangle', 'G1_6', '2026/11/28 23:20:12'],
    ['The Red Vale', 'G1_5', '2026/11/28 23:21:18'],
    ['Cemetery of the Eternals', 'G1_7', '2026/11/29 12:33:46'],
    ['Mausoleum of the Praetor', 'G1_8', '2026/11/29 12:35:32'],
    ['Tomb of the Consort', 'G1_9', '2026/11/29 12:37:32'],
    ['Hunting Grounds', 'G1_11', '2026/11/29 12:40:49'],
    ['Freythorn', 'G1_12', '2026/11/29 12:44:42'],
    ['Ogham Farmlands', 'G1_13_1', '2026/11/29 12:50:08'],
    ['Ogham Village', 'G1_13_2', '2026/11/29 12:52:11'],
  ];

  it('records the first entry of each zone with the log time', () => {
    const timer = replay(lines);
    expect(timer.state).toBe('running');
    expect(timer.data.startedAt).toBe(start);
    expect(timer.splits).toEqual(
      expected.map(([name, areaId, at]) => ({
        name,
        areaId,
        kind: 'zone',
        elapsed: stamp(at) - start,
        at: stamp(at),
      })),
    );
  });

  it('gives the same splits on a second replay', () => {
    expect(replay(lines).splits).toEqual(replay(lines).splits);
  });
});
