import { describe, expect, it } from 'vitest';
import {
  HELP_PAGE,
  holeFor,
  placeCard,
  startsOnLaunch,
  TOUR_CLOSED,
  TOUR_STEPS,
  tourReducer,
  type TourState,
} from '../src/shared/tour';

const run = (actions: Parameters<typeof tourReducer>[1][], from: TourState = TOUR_CLOSED) =>
  actions.reduce((s, a) => tourReducer(s, a), from);

describe('tour steps', () => {
  it('has five to seven steps that point at the shell and the help page', () => {
    expect(TOUR_STEPS.length).toBeGreaterThanOrEqual(5);
    expect(TOUR_STEPS.length).toBeLessThanOrEqual(7);
    const targets = TOUR_STEPS.map((s) => s.target);
    expect(targets).toEqual(
      expect.arrayContaining([
        'nav',
        '[data-testid="nav-home"]',
        '[data-testid="move-mode"]',
        '[data-testid="nav-settings"]',
        `[data-testid="nav-${HELP_PAGE}"]`,
      ]),
    );
    expect(new Set(TOUR_STEPS.map((s) => s.id)).size).toBe(TOUR_STEPS.length);
  });

  it('opens Home for the step that points at the move button', () => {
    expect(TOUR_STEPS.find((s) => s.target === '[data-testid="move-mode"]')!.page).toBe('home');
  });

  it('uses no em dash and short text', () => {
    for (const s of TOUR_STEPS) {
      expect(`${s.title} ${s.body}`).not.toContain(String.fromCharCode(0x2014));
      expect(s.body.length).toBeLessThanOrEqual(140);
      expect(s.title.length).toBeLessThanOrEqual(36);
    }
  });
});

describe('tour state', () => {
  it('starts on a first run and not after it was seen', () => {
    expect(startsOnLaunch(undefined)).toBe(true);
    expect(startsOnLaunch(false)).toBe(true);
    expect(startsOnLaunch(true)).toBe(false);
  });

  it('walks the steps and ends after the last one', () => {
    const total = TOUR_STEPS.length;
    let s = run([{ type: 'start', from: null }]);
    expect(s).toEqual({ open: true, step: 0, returnTo: null });
    s = run(
      Array.from({ length: total - 1 }, () => ({ type: 'next' }) as const),
      s,
    );
    expect(s).toMatchObject({ open: true, step: total - 1 });
    s = run([{ type: 'next' }], s);
    expect(s.open).toBe(false);
  });

  it('goes back but not before the first step', () => {
    const s = run([{ type: 'start', from: null }, { type: 'next' }, { type: 'back' }, { type: 'back' }]);
    expect(s).toMatchObject({ open: true, step: 0 });
  });

  it('closes on skip from any step', () => {
    const s = run([{ type: 'start', from: null }, { type: 'next' }, { type: 'close' }]);
    expect(s.open).toBe(false);
  });

  it('restarts from the first step and remembers the page it started on', () => {
    const s = run([
      { type: 'start', from: null },
      { type: 'next' },
      { type: 'next' },
      { type: 'close' },
      { type: 'start', from: HELP_PAGE },
    ]);
    expect(s).toEqual({ open: true, step: 0, returnTo: HELP_PAGE });
  });

  it('ignores moves while closed', () => {
    expect(run([{ type: 'next' }])).toBe(TOUR_CLOSED);
    expect(run([{ type: 'back' }])).toBe(TOUR_CLOSED);
  });
});

describe('tour layout', () => {
  const view = { width: 1240, height: 820 };
  const card = { width: 360, height: 216 };

  it('centers the card without a target', () => {
    expect(placeCard(null, card, view)).toEqual({ x: 440, y: 302 });
  });

  it('puts the card right of a nav item, level with it', () => {
    expect(placeCard({ x: 12, y: 60, width: 224, height: 40 }, card, view)).toEqual({ x: 252, y: 16 });
    expect(placeCard({ x: 12, y: 400, width: 224, height: 40 }, card, view)).toEqual({ x: 252, y: 312 });
  });

  it('keeps the card inside the view near the bottom edge', () => {
    expect(placeCard({ x: 12, y: 770, width: 224, height: 40 }, card, view)).toEqual({ x: 252, y: 588 });
  });

  it('puts the card below a target on the right edge, else above, else left', () => {
    expect(placeCard({ x: 1000, y: 40, width: 200, height: 40 }, card, view)).toEqual({ x: 864, y: 96 });
    expect(placeCard({ x: 1000, y: 700, width: 200, height: 40 }, card, view)).toEqual({ x: 864, y: 468 });
    expect(placeCard({ x: 900, y: 0, width: 340, height: 820 }, card, view)).toEqual({ x: 524, y: 302 });
  });

  it('centers the card when nothing fits', () => {
    expect(placeCard({ x: 0, y: 0, width: 1240, height: 820 }, card, view)).toEqual({ x: 440, y: 302 });
  });

  it('pads the cut-out and keeps it inside the view', () => {
    expect(holeFor({ x: 100, y: 100, width: 50, height: 20 }, view)).toEqual({
      x: 94,
      y: 94,
      width: 62,
      height: 32,
    });
    expect(holeFor({ x: 0, y: 0, width: 248, height: 820 }, view)).toEqual({
      x: 0,
      y: 0,
      width: 254,
      height: 820,
    });
  });
});
