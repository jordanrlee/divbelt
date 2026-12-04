export const MIN_ITEMS = 2;
export const MAX_ITEMS = 8;
export const LAYOUT_MAX = 20;
export const NAME_MAX = 40;
export const LABEL_MAX = 32;
export const URL_MAX = 2000;

/** The icon names a slice can use, the same names the app uses for tools. */
export const ICON_NAMES = [
  'price',
  'info',
  'note',
  'draw',
  'regex',
  'link',
  'map',
  'timer',
  'people',
  'wheel',
  'keyboard',
  'chart',
  'calc',
  'filter',
  'stash',
  'grid',
  'craft',
  'flag',
  'savings',
  'trend',
  'tree',
  'help',
  'compare',
  'upgrade',
  'heat',
  'gem',
  'palette',
] as const;
export type IconName = (typeof ICON_NAMES)[number];
export const DEFAULT_ICON: IconName = 'help';

export type WheelAction =
  { kind: 'panel'; panelId: string } | { kind: 'page'; page: string } | { kind: 'url'; url: string };
export type ActionKind = WheelAction['kind'];

/** What running a slice did; a refusal names why nothing opened. */
export type RunResult =
  | { ok: true; kind: ActionKind }
  | { ok: false; reason: 'no-slice' | 'no-panel' | 'bad-page' | 'bad-url' | 'failed' };

export interface WheelItem {
  label: string;
  icon: IconName;
  action: WheelAction;
}

export interface Layout {
  id: string;
  name: string;
  items: WheelItem[];
}

export interface WheelState {
  layouts: Layout[];
  activeId: string;
}

/** The app pages that are always there; tool pages are "tool:<tool>/<page>". */
export const FIXED_PAGES = [
  { value: 'home', label: 'Home' },
  { value: 'settings', label: 'Settings' },
  { value: 'logs', label: 'Logs' },
  { value: 'about', label: 'About' },
] as const;

const TOOL_PAGE = /^tool:[a-z][a-z0-9-]{1,40}\/[A-Za-z0-9_-]{1,40}$/;

/** True for a page the app can show. */
export const isAppPage = (page: string): boolean =>
  FIXED_PAGES.some((p) => p.value === page) || TOOL_PAGE.test(page);

/** True only for a well formed https link with a host and no user name or password. */
export function isSafeUrl(url: string): boolean {
  if (url.length > URL_MAX || /\s/.test(url)) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname.length > 0 && !u.username && !u.password;
  } catch {
    return false;
  }
}

const text = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.replace(/[\r\n\t]+/g, ' ').slice(0, max) : '';

const isIcon = (v: unknown): v is IconName => ICON_NAMES.includes(v as IconName);

/** Repairs one stored action, or returns null when its kind is unknown. */
export function cleanAction(raw: unknown): WheelAction | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  switch (r.kind) {
    case 'panel':
      return { kind: 'panel', panelId: text(r.panelId, 100) };
    case 'page': {
      const page = text(r.page, 100);
      return { kind: 'page', page: isAppPage(page) ? page : 'home' };
    }
    case 'url':
      return { kind: 'url', url: text(r.url, URL_MAX).trim() };
    default:
      return null;
  }
}

/** Repairs one stored slice, or returns null when its action is unusable. */
export function cleanItem(raw: unknown): WheelItem | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const action = cleanAction(r.action);
  if (!action) return null;
  return { label: text(r.label, LABEL_MAX), icon: isIcon(r.icon) ? r.icon : DEFAULT_ICON, action };
}

/** A new slice: it opens the app home page until the user picks something else. */
export const newItem = (): WheelItem => ({
  label: 'New slice',
  icon: DEFAULT_ICON,
  action: { kind: 'page', page: 'home' },
});

const cleanName = (v: unknown, fallback: string): string => text(v, NAME_MAX) || fallback;

/** Keeps 2 to 8 slices: extra slices go, missing ones become new slices. */
const fitItems = (items: WheelItem[]): WheelItem[] => {
  const out = items.slice(0, MAX_ITEMS);
  while (out.length < MIN_ITEMS) out.push(newItem());
  return out;
};

/** Repairs stored data into a valid state, or returns null when no layout is usable. */
export function normalizeState(raw: unknown): WheelState | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (!Array.isArray(r.layouts)) return null;
  const seen = new Set<string>();
  const layouts: Layout[] = [];
  for (const entry of r.layouts) {
    if (layouts.length >= LAYOUT_MAX) break;
    const l = (entry ?? {}) as Record<string, unknown>;
    if (typeof l.id !== 'string' || !l.id || l.id.length > 40 || seen.has(l.id)) continue;
    seen.add(l.id);
    const items = (Array.isArray(l.items) ? l.items : []).map(cleanItem).filter((i) => i !== null);
    layouts.push({ id: l.id, name: text(l.name, NAME_MAX), items: fitItems(items) });
  }
  if (!layouts.length) return null;
  const activeId = layouts.some((l) => l.id === r.activeId) ? (r.activeId as string) : layouts[0]!.id;
  return { layouts, activeId };
}

/** The state a new install starts with: one layout with links, app pages and the editor. */
export function initialState(id: string): WheelState {
  return {
    activeId: id,
    layouts: [
      {
        id,
        name: 'Main',
        items: [
          {
            label: 'Trade site',
            icon: 'price',
            action: { kind: 'url', url: 'https://www.pathofexile.com/trade2' },
          },
          { label: 'Wiki', icon: 'info', action: { kind: 'url', url: 'https://www.poe2wiki.net/' } },
          { label: 'App home', icon: 'grid', action: { kind: 'page', page: 'home' } },
          { label: 'Settings', icon: 'keyboard', action: { kind: 'page', page: 'settings' } },
          {
            label: 'Edit the wheel',
            icon: 'wheel',
            action: { kind: 'page', page: 'tool:selection-wheel/editor' },
          },
        ],
      },
    ],
  };
}

export const activeLayout = (s: WheelState): Layout =>
  s.layouts.find((l) => l.id === s.activeId) ?? s.layouts[0]!;

/** A layout id that no layout in the state uses. */
export function freshId(s: WheelState, seed: number): string {
  const taken = new Set(s.layouts.map((l) => l.id));
  let n = seed;
  while (taken.has(`l${n.toString(36)}`)) n++;
  return `l${n.toString(36)}`;
}

/** Adds a layout with two new slices; the list stops growing at the layout limit. */
export function addLayout(s: WheelState, id: string, name: string): WheelState {
  if (s.layouts.length >= LAYOUT_MAX || s.layouts.some((l) => l.id === id)) return s;
  return { ...s, layouts: [...s.layouts, { id, name: cleanName(name, 'Layout'), items: fitItems([]) }] };
}

/** Removes a layout; the last layout stays, and the active one moves to the first when it goes. */
export function deleteLayout(s: WheelState, id: string): WheelState {
  if (s.layouts.length <= 1) return s;
  const layouts = s.layouts.filter((l) => l.id !== id);
  if (layouts.length === s.layouts.length) return s;
  return { layouts, activeId: layouts.some((l) => l.id === s.activeId) ? s.activeId : layouts[0]!.id };
}

export function renameLayout(s: WheelState, id: string, name: string): WheelState {
  return { ...s, layouts: s.layouts.map((l) => (l.id === id ? { ...l, name: text(name, NAME_MAX) } : l)) };
}

export function setActive(s: WheelState, id: string): WheelState {
  return s.layouts.some((l) => l.id === id) ? { ...s, activeId: id } : s;
}

/** Replaces a layout's slices, kept within 2 to 8. */
export function setItems(s: WheelState, id: string, items: WheelItem[]): WheelState {
  return { ...s, layouts: s.layouts.map((l) => (l.id === id ? { ...l, items: fitItems(items) } : l)) };
}

/** Adds a new slice at the end, up to 8. */
export const addItem = (items: readonly WheelItem[]): WheelItem[] =>
  items.length >= MAX_ITEMS ? [...items] : [...items, newItem()];

/** Removes a slice, down to 2. */
export const removeItem = (items: readonly WheelItem[], index: number): WheelItem[] =>
  items.length <= MIN_ITEMS ? [...items] : items.filter((_v, i) => i !== index);

/** Swaps a slice with its neighbour before (-1) or after (1); unchanged at either end. */
export function moveItem(items: readonly WheelItem[], index: number, delta: -1 | 1): WheelItem[] {
  const out = [...items];
  const j = index + delta;
  if (index < 0 || index >= out.length || j < 0 || j >= out.length) return out;
  [out[index], out[j]] = [out[j]!, out[index]!];
  return out;
}

export function updateItem(
  items: readonly WheelItem[],
  index: number,
  patch: Partial<WheelItem>,
): WheelItem[] {
  return items.map((it, i) => (i === index ? { ...it, ...patch } : it));
}

/** The action a slice gets when the user switches its kind. */
export function defaultAction(kind: ActionKind, firstPanel: string | null): WheelAction {
  if (kind === 'panel') return { kind, panelId: firstPanel ?? '' };
  if (kind === 'page') return { kind, page: 'home' };
  return { kind, url: 'https://' };
}

/** The label to show for a slice; a blank label reads as a placeholder. */
export const displayLabel = (item: Pick<WheelItem, 'label'>): string => item.label.trim() || 'Untitled';

/** The name to show for a layout; a blank name reads as a placeholder. */
export const displayName = (layout: Pick<Layout, 'name'>): string => layout.name.trim() || 'Untitled layout';
