import { describe, expect, it } from 'vitest';
import { deltaTone, formatDelta, formatTime } from '../src/shared/format';
import { elapsedAt, emptyTimer, parseTimer, sameZone, SpeedrunTimer } from '../src/shared/timer';

const clock = (start = 1_000_000) => {
  let t = start;
  const now = () => t;
  return { now, set: (v: number) => void (t = v), add: (ms: number) => void (t += ms) };
};

describe('formatTime', () => {
  it('shows hours, minutes, seconds and hundredths', () => {
    expect(formatTime(0)).toBe('0:00:00.00');
    expect(formatTime(9)).toBe('0:00:00.00');
    expect(formatTime(10)).toBe('0:00:00.01');
    expect(formatTime(61_234)).toBe('0:01:01.23');
    expect(formatTime(3_599_999)).toBe('0:59:59.99');
    expect(formatTime(3_600_000)).toBe('1:00:00.00');
    expect(formatTime(36_000_000 + 754_560)).toBe('10:12:34.56');
  });

  it('reads negative time as zero', () => {
    expect(formatTime(-500)).toBe('0:00:00.00');
  });
});

describe('formatDelta', () => {
  it('signs the difference and drops the hour when it is zero', () => {
    expect(formatDelta(1_230)).toBe('+0:01.23');
    expect(formatDelta(-65_400)).toBe('-1:05.40');
    expect(formatDelta(3_723_450)).toBe('+1:02:03.45');
    expect(formatDelta(5)).toBe('0:00.00');
    expect(formatDelta(-9)).toBe('0:00.00');
  });

  it('tells ahead from behind at hundredths precision', () => {
    expect(deltaTone(-10)).toBe('ahead');
    expect(deltaTone(10)).toBe('behind');
    expect(deltaTone(9)).toBe('even');
    expect(deltaTone(0)).toBe('even');
  });
});

describe('SpeedrunTimer states', () => {
  it('starts idle with no time', () => {
    const c = clock();
    const t = new SpeedrunTimer(c.now);
    expect(t.state).toBe('idle');
    c.add(5000);
    expect(t.elapsed()).toBe(0);
    expect(t.split()).toBeNull();
    expect(t.pause()).toBe(false);
    expect(t.resume()).toBe(false);
    expect(t.stop()).toBe(false);
    expect(t.reset()).toBe(false);
  });

  it('counts while running and keeps hundredths', () => {
    const c = clock();
    const t = new SpeedrunTimer(c.now);
    expect(t.start()).toBe(true);
    expect(t.start()).toBe(false);
    c.add(12_345);
    expect(t.elapsed()).toBe(12_345);
    expect(formatTime(t.elapsed())).toBe('0:00:12.34');
  });

  it('leaves paused time out of the run time', () => {
    const c = clock();
    const t = new SpeedrunTimer(c.now);
    t.start();
    c.add(10_000);
    expect(t.pause()).toBe(true);
    expect(t.pause()).toBe(false);
    c.add(60_000);
    expect(t.elapsed()).toBe(10_000);
    expect(t.split()).toBeNull();
    expect(t.resume()).toBe(true);
    c.add(5_000);
    expect(t.elapsed()).toBe(15_000);
    t.pause();
    c.add(1_000);
    t.resume();
    c.add(2_000);
    expect(t.elapsed()).toBe(17_000);
    expect(t.data.everPaused).toBe(true);
    expect(t.data.pausedMs).toBe(61_000);
  });

  it('toggles start, pause and resume', () => {
    const c = clock();
    const t = new SpeedrunTimer(c.now);
    t.toggle();
    expect(t.state).toBe('running');
    t.toggle();
    expect(t.state).toBe('paused');
    t.toggle();
    expect(t.state).toBe('running');
  });

  it('stops into finished and freezes the time', () => {
    const c = clock();
    const t = new SpeedrunTimer(c.now);
    t.start();
    c.add(4_000);
    expect(t.stop()).toBe(true);
    c.add(9_000);
    expect(t.state).toBe('finished');
    expect(t.elapsed()).toBe(4_000);
    expect(t.stop()).toBe(false);
    expect(t.split()).toBeNull();
  });

  it('stops a paused run at the pause', () => {
    const c = clock();
    const t = new SpeedrunTimer(c.now);
    t.start();
    c.add(3_000);
    t.pause();
    c.add(50_000);
    t.stop();
    expect(t.elapsed()).toBe(3_000);
    expect(t.data.everPaused).toBe(true);
  });

  it('starts a fresh run from finished and resets to idle', () => {
    const c = clock();
    const t = new SpeedrunTimer(c.now);
    t.start();
    c.add(1_000);
    t.split();
    t.stop();
    expect(t.start()).toBe(true);
    expect(t.splits).toHaveLength(0);
    expect(t.elapsed()).toBe(0);
    c.add(2_000);
    expect(t.reset()).toBe(true);
    expect(t.state).toBe('idle');
    expect(t.elapsed()).toBe(0);
  });
});

describe('SpeedrunTimer splits', () => {
  it('names manual splits by number', () => {
    const c = clock();
    const t = new SpeedrunTimer(c.now);
    t.start();
    c.add(1_500);
    expect(t.split()).toMatchObject({ name: 'Split 1', kind: 'manual', elapsed: 1_500, areaId: null });
    c.add(500);
    expect(t.split()).toMatchObject({ name: 'Split 2', elapsed: 2_000 });
  });

  it('splits on the first entry of each zone only and uses the event time', () => {
    const c = clock(0);
    const t = new SpeedrunTimer(c.now);
    t.enterZone({ name: 'Clearfell Encampment', areaId: 'G1_town', at: 100 });
    t.start(100);
    c.set(99_999);
    expect(t.enterZone({ name: 'Clearfell Encampment', areaId: 'G1_town', at: 500 })).toBeNull();
    expect(t.enterZone({ name: 'Clearfell', areaId: 'G1_2', at: 2_100 })).toMatchObject({
      name: 'Clearfell',
      areaId: 'G1_2',
      kind: 'zone',
      elapsed: 2_000,
      at: 2_100,
    });
    expect(t.enterZone({ name: 'Clearfell Encampment', areaId: 'G1_town', at: 3_000 })).toBeNull();
    expect(t.enterZone({ name: 'Clearfell', areaId: 'G1_2', at: 4_000 })).toBeNull();
    expect(t.enterZone({ name: 'The Grelwood', areaId: 'G1_4', at: 5_100 })?.elapsed).toBe(5_000);
    expect(t.splits.map((s) => s.name)).toEqual(['Clearfell', 'The Grelwood']);
    expect(t.data.zone).toEqual({ name: 'The Grelwood', areaId: 'G1_4' });
  });

  it('matches a zone by name when one entry has no area id', () => {
    expect(sameZone({ name: 'Mud Burrow', areaId: null }, { name: 'mud burrow ', areaId: 'G1_3' })).toBe(
      true,
    );
    expect(sameZone({ name: 'Clearfell', areaId: 'G1_2' }, { name: 'Clearfell', areaId: 'C_G1_2' })).toBe(
      false,
    );
    const t = new SpeedrunTimer(() => 0);
    t.enterZone({ name: 'Mud Burrow', at: 0 });
    t.start(0);
    expect(t.enterZone({ name: 'Mud Burrow', areaId: 'G1_3', at: 10 })).toBeNull();
  });

  it('tracks zones while paused without splitting, and they stay entered', () => {
    const c = clock(0);
    const t = new SpeedrunTimer(c.now);
    t.start(0);
    c.set(1_000);
    t.pause();
    expect(t.enterZone({ name: 'The Grelwood', areaId: 'G1_4', at: 2_000 })).toBeNull();
    c.set(3_000);
    t.resume();
    expect(t.enterZone({ name: 'The Grelwood', areaId: 'G1_4', at: 4_000 })).toBeNull();
    expect(t.enterZone({ name: 'The Red Vale', areaId: 'G1_5', at: 5_000 })?.elapsed).toBe(3_000);
  });

  it('records each level once', () => {
    const c = clock(0);
    const t = new SpeedrunTimer(c.now);
    expect(t.levelUp(2, 0)).toBeNull();
    t.start(0);
    expect(t.levelUp(2, 1_000)).toMatchObject({ name: 'Level 2', kind: 'level', elapsed: 1_000 });
    expect(t.levelUp(2, 2_000)).toBeNull();
    expect(t.levelUp(0, 2_000)).toBeNull();
    expect(t.levelUp(3, 3_000)?.name).toBe('Level 3');
  });

  it('never puts a split before the one ahead of it', () => {
    const c = clock(10_000);
    const t = new SpeedrunTimer(c.now);
    t.start(10_000);
    c.set(12_500);
    t.split();
    // a log stamp has whole seconds, so it can trail the clock
    const s = t.enterZone({ name: 'Clearfell', areaId: 'G1_2', at: 12_000 });
    expect(s).toMatchObject({ elapsed: 2_500, at: 12_500 });
    expect(t.enterZone({ name: 'Early', areaId: 'X', at: 5_000 })?.elapsed).toBe(2_500);
  });
});

describe('timer data', () => {
  it('round trips through JSON', () => {
    const c = clock(0);
    const t = new SpeedrunTimer(c.now);
    t.enterZone({ name: 'A', areaId: 'a', at: 0 });
    t.start(0);
    t.enterZone({ name: 'B', areaId: 'b', at: 1_000 });
    c.set(2_000);
    t.pause();
    const back = new SpeedrunTimer(c.now, parseTimer(JSON.parse(JSON.stringify(t.data))));
    expect(back.data).toEqual(t.data);
    c.set(9_000);
    back.resume();
    c.set(10_000);
    expect(back.elapsed()).toBe(3_000);
  });

  it('reads broken data as idle and keeps a valid zone', () => {
    expect(parseTimer(null)).toEqual(emptyTimer());
    expect(parseTimer('x')).toEqual(emptyTimer());
    expect(parseTimer({ state: 'flying' })).toEqual(emptyTimer());
    const zone = { name: 'A', areaId: null };
    expect(parseTimer({ state: 'running', startedAt: 'x', zone })).toEqual(emptyTimer(zone));
    expect(parseTimer({ state: 'paused', startedAt: 1, zone })).toEqual(emptyTimer(zone));
    expect(parseTimer({ state: 'finished', startedAt: 1, zone })).toEqual(emptyTimer(zone));
    const ok = parseTimer({
      state: 'running',
      startedAt: 5,
      splits: [{ name: 'x' }, null],
      seen: 'no',
      pausedMs: -4,
    });
    expect(ok).toMatchObject({ state: 'running', startedAt: 5, splits: [], seen: [], pausedMs: 0 });
  });

  it('computes run time from data alone', () => {
    const d = { ...emptyTimer(), state: 'running' as const, startedAt: 1_000, pausedMs: 500 };
    expect(elapsedAt(d, 4_000)).toBe(2_500);
    expect(elapsedAt({ ...d, state: 'paused', pausedSince: 2_000 }, 9_000)).toBe(500);
    expect(elapsedAt({ ...d, state: 'finished', endedAt: 3_000 }, 9_000)).toBe(1_500);
    expect(elapsedAt(emptyTimer(), 9_000)).toBe(0);
  });
});
