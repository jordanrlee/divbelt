export interface TourStep {
  id: string;
  title: string;
  body: string;
  /** CSS selector of the element the step points at; null centers the card. */
  target: string | null;
  /** The app page the step needs, such as "home". */
  page?: string;
}

export const HELP_PAGE = 'tool:help/help';

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to DivBelt',
    body: 'This short tour shows you around the app window. It has six steps. Press Skip tour to close it at any time.',
    target: null,
  },
  {
    id: 'nav',
    title: 'Every tool has a page',
    body: 'Pick a tool on the left to open its page. Tools sit in groups: click a group name to fold it. Turn tools on or off in Settings, Tools.',
    target: 'nav',
  },
  {
    id: 'home',
    title: 'Home shows what the app sees',
    body: 'Home tells you if the game runs, if Client.txt is found, and how fresh the game data and prices are.',
    target: '[data-testid="nav-home"]',
    page: 'home',
  },
  {
    id: 'overlay',
    title: 'The overlay sits over the game',
    body: 'Hotkeys open and close the panels over the game. Press Move panels to drag them where you want them.',
    target: '[data-testid="move-mode"]',
    page: 'home',
  },
  {
    id: 'settings',
    title: 'Set your league and hotkeys',
    body: 'Pick your league in Settings, General. Change hotkeys in Settings, Hotkeys. Hotkeys work only while the game has focus.',
    target: '[data-testid="nav-settings"]',
  },
  {
    id: 'help',
    title: 'Help is always here',
    body: 'Help has a guide for every tool, a list of your hotkeys and how to report a problem. You can start this tour again there.',
    target: `[data-testid="nav-${HELP_PAGE}"]`,
  },
];

/** What the main side stores about the tour. */
export interface TourInfo {
  seen: boolean;
}

export interface TourState {
  open: boolean;
  step: number;
  /** The page to go back to when the tour ends. */
  returnTo: string | null;
}

export type TourAction =
  { type: 'start'; from: string | null } | { type: 'next' } | { type: 'back' } | { type: 'close' };

export const TOUR_CLOSED: TourState = { open: false, step: 0, returnTo: null };

/** Moves the tour between steps; next on the last step ends it. */
export function tourReducer(s: TourState, a: TourAction, total: number = TOUR_STEPS.length): TourState {
  switch (a.type) {
    case 'start':
      return { open: true, step: 0, returnTo: a.from };
    case 'next':
      if (!s.open) return s;
      return s.step + 1 >= total ? { ...s, open: false } : { ...s, step: s.step + 1 };
    case 'back':
      return s.open ? { ...s, step: Math.max(0, s.step - 1) } : s;
    case 'close':
      return { ...s, open: false };
  }
}

/** The tour starts by itself only while the user has never closed it. */
export const startsOnLaunch = (seen: unknown): boolean => seen !== true;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The cut-out around the target, padded and kept inside the view. */
export function holeFor(target: Box, view: Size, pad = 6): Box {
  const x = clamp(target.x - pad, 0, view.width);
  const y = clamp(target.y - pad, 0, view.height);
  const right = clamp(target.x + target.width + pad, 0, view.width);
  const bottom = clamp(target.y + target.height + pad, 0, view.height);
  return { x, y, width: right - x, height: bottom - y };
}

/** Where the card goes: right of the target, else below, above, left, else centered; always inside the view. */
export function placeCard(
  target: Box | null,
  card: Size,
  view: Size,
  gap = 16,
  margin = 16,
): { x: number; y: number } {
  const center = {
    x: Math.max(margin, (view.width - card.width) / 2),
    y: Math.max(margin, (view.height - card.height) / 2),
  };
  if (!target) return center;
  const yBeside = clamp(
    target.y + target.height / 2 - card.height / 2,
    margin,
    view.height - card.height - margin,
  );
  const xAcross = clamp(
    target.x + target.width / 2 - card.width / 2,
    margin,
    view.width - card.width - margin,
  );
  const right = target.x + target.width + gap;
  if (right + card.width <= view.width - margin) return { x: right, y: yBeside };
  const below = target.y + target.height + gap;
  if (below + card.height <= view.height - margin) return { x: xAcross, y: below };
  const above = target.y - gap - card.height;
  if (above >= margin) return { x: xAcross, y: above };
  const left = target.x - gap - card.width;
  if (left >= margin) return { x: left, y: yBeside };
  return center;
}
