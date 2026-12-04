import { clampRect, type GameWindowState, type PanelSpec, type Point, type Rect } from '@divbelt/core';
import type { OverlayState, PanelLayout, PanelState } from '@divbelt/plugin-api';

/** Mouse owner id for the move-mode bar. */
export const EDIT_BAR = '__editbar__';
const MARGIN = 24;
const BOTTOM_BAR = 120;

/** Where a panel first appears inside an overlay of the given size. */
export function defaultRect(spec: PanelSpec, size: { width: number; height: number }, cursor?: Point): Rect {
  const w = size.width;
  const h = size.height;
  // a panel larger than the game shrinks to keep the margin on every side
  const width = Math.max(1, Math.min(spec.defaultSize.width, w - 2 * MARGIN));
  const height = Math.max(1, Math.min(spec.defaultSize.height, h - 2 * MARGIN));
  const mid = (a: number, b: number) => Math.round((a - b) / 2);
  switch (spec.anchor) {
    case 'top-left':
      return { x: MARGIN, y: MARGIN, width, height };
    case 'top-right':
      return { x: w - width - MARGIN, y: MARGIN, width, height };
    case 'left':
      return { x: MARGIN, y: mid(h, height), width, height };
    case 'right':
      return { x: w - width - MARGIN, y: mid(h, height), width, height };
    case 'bottom':
      return { x: mid(w, width), y: Math.max(MARGIN, h - height - BOTTOM_BAR), width, height };
    case 'cursor':
      return cursor
        ? { x: Math.round(cursor.x + 16), y: Math.round(cursor.y - height / 2), width, height }
        : { x: mid(w, width), y: mid(h, height), width, height };
    case 'cursor-center':
      return cursor
        ? { x: Math.round(cursor.x - width / 2), y: Math.round(cursor.y - height / 2), width, height }
        : { x: mid(w, width), y: mid(h, height), width, height };
    case 'center':
      return { x: mid(w, width), y: mid(h, height), width, height };
  }
}

export interface OverlayModelStore {
  loadLayouts(): Record<string, PanelLayout>;
  saveLayout(id: string, layout: PanelLayout | null): void;
}

interface PanelEntry {
  spec: PanelSpec;
  open: boolean;
  props: unknown;
  openCount: number;
  /** Set when opened at the cursor; not persisted. */
  cursorRect: Rect | null;
}

/** Panel state for the overlay: what is open, where it sits, and which panel takes the mouse. */
export class OverlayModel {
  private readonly panels = new Map<string, PanelEntry>();
  private layouts: Record<string, PanelLayout>;
  private game: GameWindowState = { found: false, focused: false, bounds: null, fullscreen: false };
  private editing = false;
  private listeners = new Set<(s: OverlayState) => void>();
  interactivePanel: string | null = null;

  constructor(private readonly store: OverlayModelStore) {
    this.layouts = store.loadLayouts();
  }

  register(id: string, spec: PanelSpec): void {
    this.panels.set(id, { spec, open: false, props: null, openCount: 0, cursorRect: null });
  }

  has(id: string): boolean {
    return this.panels.has(id);
  }

  spec(id: string): PanelSpec | undefined {
    return this.panels.get(id)?.spec;
  }

  open(id: string, props: unknown = null, cursor?: Point): void {
    const p = this.mustGet(id);
    // one transient panel at a time, so quick results never stack on each other
    if (p.spec.transient)
      for (const [other, q] of this.panels) if (other !== id && q.open && q.spec.transient) this.close(other);
    p.open = true;
    p.props = props;
    p.openCount++;
    p.cursorRect =
      (p.spec.anchor === 'cursor' || p.spec.anchor === 'cursor-center') && cursor
        ? defaultRect(p.spec, this.size(), cursor)
        : null;
    this.changed();
  }

  close(id: string): void {
    const p = this.mustGet(id);
    if (!p.open) return;
    p.open = false;
    p.props = null;
    if (this.interactivePanel === id) this.interactivePanel = null;
    this.changed();
  }

  toggle(id: string, cursor?: Point): void {
    if (this.mustGet(id).open) this.close(id);
    else this.open(id, null, cursor);
  }

  isOpen(id: string): boolean {
    return this.panels.get(id)?.open ?? false;
  }

  /** Closes every open transient panel; returns their ids. */
  closeTransient(): string[] {
    const closed = [...this.panels.entries()].filter(([, p]) => p.open && p.spec.transient).map(([id]) => id);
    for (const id of closed) this.close(id);
    return closed;
  }

  anyOpen(): boolean {
    return [...this.panels.values()].some((p) => p.open);
  }

  setLayout(id: string, patch: Partial<PanelLayout>): void {
    const current = this.layoutOf(id);
    const next: PanelLayout = {
      rect: patch.rect ? roundRect(patch.rect) : current.rect,
      opacity: clamp(patch.opacity ?? current.opacity, 0.2, 1),
      scale: clamp(patch.scale ?? current.scale, 0.5, 2),
    };
    this.layouts[id] = next;
    this.mustGet(id).cursorRect = null;
    this.store.saveLayout(id, next);
    this.changed();
  }

  resetLayouts(): void {
    for (const id of Object.keys(this.layouts)) this.store.saveLayout(id, null);
    this.layouts = {};
    this.changed();
  }

  setGame(game: GameWindowState): void {
    this.game = game;
    this.changed();
  }

  setEditing(on: boolean): void {
    this.editing = on;
    if (!on && this.interactivePanel === EDIT_BAR) this.interactivePanel = null;
    this.changed();
  }

  get isEditing(): boolean {
    return this.editing;
  }

  setInteractive(id: string | null): boolean {
    const next = id && (this.isOpen(id) || (id === EDIT_BAR && this.editing)) ? id : null;
    if (next === this.interactivePanel) return false;
    this.interactivePanel = next;
    return true;
  }

  /** The panel's layout with its rect kept inside the current overlay. */
  layoutOf(id: string): PanelLayout {
    const p = this.mustGet(id);
    const size = this.size();
    const saved = this.layouts[id];
    const rect = p.cursorRect ?? saved?.rect ?? defaultRect(p.spec, size);
    return {
      rect: clampRect(rect, { x: 0, y: 0, width: size.width, height: size.height }),
      opacity: saved?.opacity ?? 1,
      scale: saved?.scale ?? 1,
    };
  }

  state(): OverlayState {
    const panels: PanelState[] = [...this.panels.entries()].map(([id, p]) => ({
      id,
      open: p.open,
      layout: this.layoutOf(id),
      props: p.props,
      openCount: p.openCount,
    }));
    return { game: this.game, panels, editing: this.editing };
  }

  onChange(fn: (s: OverlayState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private size(): { width: number; height: number } {
    const b = this.game.bounds;
    return b && b.width > 0 && b.height > 0
      ? { width: b.width, height: b.height }
      : { width: 1920, height: 1080 };
  }

  private mustGet(id: string): PanelEntry {
    const p = this.panels.get(id);
    if (!p) throw new Error(`Unknown panel "${id}"`);
    return p;
  }

  private changed(): void {
    const s = this.state();
    for (const fn of this.listeners) fn(s);
  }
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const roundRect = (r: Rect): Rect => ({
  x: Math.round(r.x),
  y: Math.round(r.y),
  width: Math.max(80, Math.round(r.width)),
  height: Math.max(40, Math.round(r.height)),
});
