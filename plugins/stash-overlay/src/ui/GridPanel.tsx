import type { Point, Rect } from '@divbelt/core';
import { Box } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { invoke, usePlugin, usePluginData, useSettings } from '@divbelt/ui';
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import {
  clampArea,
  dragCorner,
  fromFrac,
  MIN_SLOT,
  moveRect,
  resizeRect,
  slotAt,
  spanRect,
  toFrac,
  type Corner,
} from '../shared/geometry';
import { DEFAULT_SETTINGS, PANEL, PLUGIN, type FracRect, type OverlayView } from '../shared/types';
import { GridLayer } from './GridLayer';
import { CalibrateBar, SlotsBar, type Nudge } from './Toolbars';

const PANEL_ID = `${PLUGIN}/${PANEL}`;
const HANDLE = 14;
const GRAB = 12;

type Drag =
  | { kind: 'corner'; corner: Corner; start: Point; from: Rect }
  | { kind: 'area'; start: Point; from: Rect }
  | { kind: 'slot'; index: number; start: Point; from: Rect }
  | { kind: 'new'; start: Point };

interface Frame {
  left: number;
  top: number;
  scale: number;
  width: number;
  height: number;
  dpr: number;
}

const readFrame = (el: HTMLElement | null): Frame => {
  const r = el?.getBoundingClientRect();
  const scale = r && el && el.offsetWidth > 0 ? r.width / el.offsetWidth : 1;
  return {
    left: r?.left ?? 0,
    top: r?.top ?? 0,
    scale: scale > 0 ? scale : 1,
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: window.devicePixelRatio || 1,
  };
};

const sameFrame = (a: Frame, b: Frame) =>
  a.left === b.left &&
  a.top === b.top &&
  a.scale === b.scale &&
  a.width === b.width &&
  a.height === b.height &&
  a.dpr === b.dpr;

/** Measures where the panel sits in the overlay and asks the host to make it cover the whole window. */
function useWindowFrame(root: RefObject<HTMLDivElement | null>): Frame {
  const [frame, setFrame] = useState<Frame>(() => readFrame(null));
  useEffect(() => {
    let asked = '';
    const measure = () => {
      const f = readFrame(root.current);
      setFrame((old) => (sameFrame(old, f) ? old : f));
      const fits = f.left === 0 && f.top === 0 && f.scale === 1 && root.current?.offsetWidth === f.width;
      const key = `${f.width}x${f.height}`;
      if (fits) asked = '';
      else if (asked !== key) {
        asked = key;
        void invoke('overlay:layout', PANEL_ID, {
          rect: { x: 0, y: 0, width: f.width, height: f.height },
          scale: 1,
        });
      }
    };
    window.addEventListener('resize', measure);
    // the observer also reports once right away, which gives the first measurement
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (root.current) ro?.observe(root.current);
    return () => {
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [root]);
  return frame;
}

const cornerAt = (a: Rect, p: Point): Corner | null => {
  const near = (x: number, y: number) => Math.abs(p.x - x) <= GRAB && Math.abs(p.y - y) <= GRAB;
  if (near(a.x, a.y)) return 'tl';
  if (near(a.x + a.width, a.y)) return 'tr';
  if (near(a.x, a.y + a.height)) return 'bl';
  if (near(a.x + a.width, a.y + a.height)) return 'br';
  return null;
};

/** A local edit shown until the main side answers with a newer view. */
interface Draft<T> {
  rev: number;
  value: T;
  pending: boolean;
}

const live = <T,>(d: Draft<T> | null, v: OverlayView | null): T | null =>
  d && (d.pending || d.rev === v?.rev) ? d.value : null;

const newest = (a: OverlayView | null, b: OverlayView | null) => (!a ? b : !b || a.rev >= b.rev ? a : b);

const sameSlot = (a: FracRect, b: FracRect) => Math.abs(a.x - b.x) < 1e-4 && Math.abs(a.y - b.y) < 1e-4;

const inside = (a: Rect, p: Point) =>
  p.x >= a.x && p.y >= a.y && p.x <= a.x + a.width && p.y <= a.y + a.height;

/** The stash grid over the game: click-through, except the calibration and slot editing controls. */
export function GridPanel({ focusGame }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<OverlayView>(PLUGIN, 'view', [], ['changed']);
  const [answer, setAnswer] = useState<OverlayView | null>(null);
  const view = newest(data, answer);
  const [settings] = useSettings(PLUGIN);
  const root = useRef<HTMLDivElement>(null);
  const frame = useWindowFrame(root);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [areaDraft, setAreaDraft] = useState<Draft<Rect> | null>(null);
  const [slotsDraft, setSlotsDraft] = useState<Draft<FracRect[]> | null>(null);
  const [newSlot, setNewSlot] = useState<Rect | null>(null);
  const [selected, setSelected] = useState(-1);

  const mode = view?.mode ?? 'view';
  const editing = mode !== 'view';
  const size = { width: frame.width, height: frame.height };
  const draftArea = live(areaDraft, view);
  const draftSlots = live(slotsDraft, view);
  const setDraftArea = (value: Rect, pending = false) =>
    setAreaDraft({ rev: view?.rev ?? -1, value, pending });
  const setDraftSlots = (value: FracRect[], pending = false) =>
    setSlotsDraft({ rev: view?.rev ?? -1, value, pending });
  const area = draftArea ?? view?.area ?? null;
  const slots = draftSlots ?? view?.slots ?? [];
  const showLines =
    editing || (typeof settings?.showLines === 'boolean' ? settings.showLines : DEFAULT_SETTINGS.showLines);
  const strength =
    typeof settings?.lineStrength === 'number' ? settings.lineStrength : DEFAULT_SETTINGS.lineStrength;

  const commitArea = (r: Rect) => {
    const next = clampArea(r, size);
    setDraftArea(next, true);
    void api.invoke<OverlayView | null>('set-area', next).then(
      (v) => {
        if (!v) return;
        setAnswer(v);
        setAreaDraft((d) => (d?.value === next ? { ...d, pending: false } : d));
      },
      () => setAreaDraft(null),
    );
  };

  // the main side sorts slots into reading order, so the pick is found again by position
  const commitSlots = (list: FracRect[], pick: FracRect | null) => {
    setDraftSlots(list, true);
    void api.invoke<OverlayView | null>('set-slots', list).then(
      (v) => {
        if (!v) return;
        setAnswer(v);
        setSlotsDraft((d) => (d?.value === list ? { ...d, pending: false } : d));
        setSelected(pick ? v.slots.findIndex((s) => sameSlot(s, pick)) : -1);
      },
      () => setSlotsDraft(null),
    );
  };

  const done = () => {
    setSelected(-1);
    void api.invoke('set-mode', 'view').finally(focusGame);
  };

  const nudgeArea = (n: Nudge) => {
    if (!area) return;
    commitArea(n.size ? resizeRect(area, n.dx, n.dy) : moveRect(area, n.dx, n.dy));
  };

  const nudgeSlot = (n: Nudge) => {
    const s = slots[selected];
    if (!area || !s) return;
    const px = fromFrac(s, area);
    const next = toFrac(n.size ? resizeRect(px, n.dx, n.dy, MIN_SLOT) : moveRect(px, n.dx, n.dy), area);
    commitSlots(
      slots.map((x, i) => (i === selected ? next : x)),
      next,
    );
  };

  const duplicate = (dir: 'right' | 'down') => {
    const s = slots[selected];
    if (!area || !s) return;
    const px = fromFrac(s, area);
    const gap = 4;
    const copy = toFrac(
      dir === 'right' ? moveRect(px, px.width + gap, 0) : moveRect(px, 0, px.height + gap),
      area,
    );
    commitSlots([...slots, copy], copy);
  };

  const removeSlot = () => {
    if (selected < 0) return;
    commitSlots(
      slots.filter((_, i) => i !== selected),
      null,
    );
  };

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        done();
        return;
      }
      if (mode === 'slots' && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        removeSlot();
        return;
      }
      const step = e.shiftKey ? 10 : 1;
      const d: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const v = d[e.key];
      if (!v) return;
      e.preventDefault();
      const n: Nudge = { dx: v[0], dy: v[1], size: e.ctrlKey || e.altKey };
      if (mode === 'calibrate') nudgeArea(n);
      else nudgeSlot(n);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // the layer sits at the window origin at scale 1, so client coordinates are layer coordinates
  const point = (e: PointerEvent): Point => ({ x: e.clientX, y: e.clientY });

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!area || e.button !== 0) return;
    const p = point(e);
    let next: Drag | null = null;
    if (mode === 'calibrate') {
      const corner = cornerAt(area, p);
      if (corner) next = { kind: 'corner', corner, start: p, from: area };
      else if (inside(area, p)) next = { kind: 'area', start: p, from: area };
    } else if (mode === 'slots') {
      const i = slotAt(slots, area, p);
      setSelected(i);
      if (i >= 0) next = { kind: 'slot', index: i, start: p, from: fromFrac(slots[i]!, area) };
      else if (inside(area, p)) next = { kind: 'new', start: p };
    }
    if (!next) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag(next);
  };

  // the base slot list of a drag never includes its own draft, so a move always starts from the saved list
  const dragged = (d: Drag, p: Point): { area?: Rect; slots?: FracRect[]; span?: Rect } => {
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    if (d.kind === 'corner') return { area: dragCorner(d.from, d.corner, dx, dy) };
    if (d.kind === 'area') return { area: moveRect(d.from, dx, dy) };
    if (d.kind === 'new') return { span: spanRect(d.start, p) };
    if (!area || (dx === 0 && dy === 0)) return {};
    const moved = toFrac(moveRect(d.from, dx, dy), area);
    return { slots: (view?.slots ?? []).map((s, i) => (i === d.index ? moved : s)) };
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const r = dragged(drag, point(e));
    if (r.area) setDraftArea(r.area);
    if (r.slots) setDraftSlots(r.slots);
    if (r.span) setNewSlot(r.span);
  };

  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag;
    setDrag(null);
    setNewSlot(null);
    if (!d || !area) return;
    const r = dragged(d, point(e));
    if (r.area) commitArea(r.area);
    if (r.slots && d.kind === 'slot') commitSlots(r.slots, r.slots[d.index] ?? null);
    if (r.span && r.span.width >= MIN_SLOT && r.span.height >= MIN_SLOT) {
      const f = toFrac(r.span, area);
      commitSlots([...slots, f], f);
    }
  };

  const cursor =
    drag?.kind === 'corner'
      ? drag.corner === 'tl' || drag.corner === 'br'
        ? 'nwse-resize'
        : 'nesw-resize'
      : drag
        ? 'move'
        : mode === 'slots'
          ? 'crosshair'
          : 'default';

  return (
    <Box
      ref={root}
      data-testid="stash-panel"
      sx={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}
    >
      {view && area && (
        <Box
          sx={{
            position: 'absolute',
            left: -frame.left / frame.scale,
            top: -frame.top / frame.scale,
            width: frame.width,
            height: frame.height,
            transform: frame.scale === 1 ? 'none' : `scale(${1 / frame.scale})`,
            transformOrigin: '0 0',
          }}
        >
          <GridLayer
            width={frame.width}
            height={frame.height}
            area={area}
            tab={view.tab}
            slots={slots}
            highlights={editing ? [] : view.highlights}
            dpr={frame.dpr}
            lines={showLines}
            lineOpacity={editing ? Math.max(0.6, strength / 100) : strength / 100}
            numbers={mode === 'slots'}
            selected={mode === 'slots' ? selected : -1}
          />
          {editing && (
            <Box
              data-ek-hit
              data-testid="stash-hit"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              sx={{ position: 'absolute', inset: 0, cursor, touchAction: 'none' }}
            />
          )}
          {editing && <EditFrame area={area} handles={mode === 'calibrate'} newSlot={newSlot} />}
          {mode === 'calibrate' && (
            <CalibrateBar
              area={area}
              size={size}
              calibrated={view.calibrated}
              onNudge={nudgeArea}
              onReset={() => void api.invoke('reset-area')}
              onDone={done}
            />
          )}
          {mode === 'slots' && (
            <SlotsBar
              area={area}
              size={size}
              tab={view.tab}
              count={slots.length}
              selected={selected}
              onNudge={nudgeSlot}
              onDuplicate={duplicate}
              onDelete={removeSlot}
              onDone={done}
            />
          )}
        </Box>
      )}
    </Box>
  );
}

/** The tab area outline with corner handles, and the slot being drawn. */
function EditFrame({ area, handles, newSlot }: { area: Rect; handles: boolean; newSlot: Rect | null }) {
  const corners: Array<[Corner, number, number]> = [
    ['tl', area.x, area.y],
    ['tr', area.x + area.width, area.y],
    ['bl', area.x, area.y + area.height],
    ['br', area.x + area.width, area.y + area.height],
  ];
  return (
    <Box sx={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <Box
        data-testid="stash-area"
        sx={{
          position: 'absolute',
          left: area.x,
          top: area.y,
          width: area.width,
          height: area.height,
          outline: '1px solid var(--ek-scarlet)',
        }}
      />
      {handles &&
        corners.map(([id, x, y]) => (
          <Box
            key={id}
            data-testid={`stash-handle-${id}`}
            sx={{
              position: 'absolute',
              left: x - HANDLE / 2,
              top: y - HANDLE / 2,
              width: HANDLE,
              height: HANDLE,
              borderRadius: '4px',
              bgcolor: 'var(--ek-bone)',
              outline: '2px solid var(--ek-void)',
            }}
          />
        ))}
      {newSlot && (
        <Box
          sx={{
            position: 'absolute',
            left: newSlot.x,
            top: newSlot.y,
            width: newSlot.width,
            height: newSlot.height,
            outline: '2px solid var(--ek-scarlet)',
            outlineOffset: '-2px',
          }}
        />
      )}
    </Box>
  );
}
