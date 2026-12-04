import type { Rect } from '@divbelt/core';
import { cellBox, gridLines, hairline, slotBox } from '../shared/geometry';
import { isSlotTarget } from '../shared/highlight';
import {
  GRID_CELLS,
  isGridTab,
  type FracRect,
  type Highlight,
  type TabType,
  type Tone,
} from '../shared/types';

export const TONE_COLOR: Record<Tone, string> = {
  accent: 'var(--ek-scarlet)',
  good: 'var(--ek-good)',
  warn: 'var(--ek-warn)',
  crit: 'var(--ek-crit)',
};

const LINE = 'var(--ek-bone)';

/** Every px box a highlight covers on the given tab. */
export function highlightBoxes(
  h: Highlight,
  tab: TabType,
  area: Rect,
  slots: FracRect[],
  dpr: number,
): Rect[] {
  if (isGridTab(tab))
    return h.targets.flatMap((t) => (isSlotTarget(t) ? [] : [cellBox(area, GRID_CELLS[tab], t, dpr)]));
  return h.targets.flatMap((t) => {
    const s = isSlotTarget(t) ? slots[t.slot] : undefined;
    return s ? [slotBox(area, s, dpr)] : [];
  });
}

/** An outline drawn inside the box, so it never spills past the box edges. */
function Outline({ box, t, color, opacity }: { box: Rect; t: number; color: string; opacity: number }) {
  if (box.width <= 2 * t || box.height <= 2 * t) return null;
  return (
    <rect
      x={box.x + t / 2}
      y={box.y + t / 2}
      width={box.width - t}
      height={box.height - t}
      fill="none"
      strokeWidth={t}
      style={{ stroke: color, strokeOpacity: opacity }}
    />
  );
}

/** The grid lines or slot outlines of a tab, with its highlights, in the coordinates of the given area. */
export function GridLayer({
  width,
  height,
  area,
  tab,
  slots,
  highlights,
  dpr,
  lines,
  lineOpacity,
  numbers = false,
  selected = -1,
}: {
  width: number;
  height: number;
  area: Rect;
  tab: TabType;
  slots: FracRect[];
  highlights: Highlight[];
  dpr: number;
  lines: boolean;
  lineOpacity: number;
  numbers?: boolean;
  selected?: number;
}) {
  const t = hairline(dpr);
  const grid = isGridTab(tab) ? gridLines(area, GRID_CELLS[tab], dpr) : null;
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}
      data-testid="stash-grid-svg"
    >
      {lines && grid && (
        <g style={{ fill: LINE, fillOpacity: lineOpacity }} data-testid="stash-grid-lines">
          {grid.xs.map((x, i) => (
            <rect key={`x${i}`} x={x} y={grid.ys[0]} width={t} height={grid.ys.at(-1)! - grid.ys[0]! + t} />
          ))}
          {grid.ys.map((y, i) => (
            <rect key={`y${i}`} x={grid.xs[0]} y={y} width={grid.xs.at(-1)! - grid.xs[0]! + t} height={t} />
          ))}
        </g>
      )}
      {lines && !grid && (
        <g data-testid="stash-grid-slots">
          {slots.map((s, i) => (
            <Outline
              key={i}
              box={slotBox(area, s, dpr)}
              t={i === selected ? 2 * t : t}
              color={i === selected ? 'var(--ek-scarlet)' : LINE}
              opacity={i === selected ? 1 : lineOpacity}
            />
          ))}
        </g>
      )}
      {highlights.map((h) =>
        highlightBoxes(h, tab, area, slots, dpr).map((b, i) => (
          <g key={`${h.source}-${i}`} data-testid="stash-highlight">
            <rect
              x={b.x}
              y={b.y}
              width={b.width}
              height={b.height}
              style={{ fill: TONE_COLOR[h.tone], fillOpacity: 0.28 }}
            />
            <Outline box={b} t={2 * t} color={TONE_COLOR[h.tone]} opacity={1} />
          </g>
        )),
      )}
      {numbers &&
        slots.map((s, i) => {
          const b = slotBox(area, s, dpr);
          return (
            <text
              key={`n${i}`}
              x={b.x + b.width / 2}
              y={b.y + b.height / 2}
              textAnchor="middle"
              dominantBaseline="central"
              shapeRendering="auto"
              style={{
                fill: LINE,
                stroke: 'var(--ek-void)',
                strokeWidth: 3,
                paintOrder: 'stroke',
                fontSize: 12,
                fontWeight: 800,
                fontFamily: 'var(--ek-font)',
              }}
            >
              {i + 1}
            </text>
          );
        })}
    </svg>
  );
}
