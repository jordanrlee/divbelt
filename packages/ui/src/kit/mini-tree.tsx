import { Box } from '@mui/material';
import type { NodeKind, TreeWindow, WindowEdge, WindowNode } from '@divbelt/tree';

/** Smallest drawn node radius in pixels, by kind. */
const MIN_PX: Record<NodeKind, number> = {
  normal: 2.5,
  attribute: 2.2,
  notable: 4.5,
  keystone: 6,
  jewel: 4,
  mastery: 0,
  classStart: 8,
  ascendancyStart: 0,
};
/** Node radius in tree units, by kind. */
const WORLD: Record<NodeKind, number> = {
  normal: 26,
  attribute: 22,
  notable: 40,
  keystone: 58,
  jewel: 38,
  mastery: 0,
  classStart: 90,
  ascendancyStart: 0,
};
const TARGET_PX = 7;
const RING_PX = 13;

const FILL: Record<WindowNode['state'], string> = {
  free: 'var(--ek-obs4)',
  allocated: 'var(--ek-ash)',
  path: 'var(--ek-accent-light)',
  target: 'var(--ek-bone)',
};
/** Tree units per pixel above which dots shrink, so a far view stays readable. */
const DENSE = 14;
const EDGE: Record<WindowEdge['state'], { color: string; px: number }> = {
  free: { color: 'var(--ek-obs3)', px: 1.6 },
  allocated: { color: 'var(--ek-ash)', px: 2 },
  path: { color: 'var(--ek-accent-light)', px: 2.4 },
};

function edgePath(e: WindowEdge): string {
  if (!e.arc) return `M${e.ax} ${e.ay}L${e.bx} ${e.by}`;
  const { cx, cy, r } = e.arc;
  let d = Math.atan2(e.by - cy, e.bx - cx) - Math.atan2(e.ay - cy, e.ax - cx);
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d < -Math.PI) d += Math.PI * 2;
  return `M${e.ax} ${e.ay}A${r} ${r} 0 0 ${d > 0 ? 1 : 0} ${e.bx} ${e.by}`;
}

/** A still picture of part of the passive tree around one node, with a path and allocated nodes lit. */
export function MiniTree({
  view,
  height = 200,
  label,
  testId,
}: {
  view: TreeWindow;
  /** Drawn height in pixels; the width follows the window's shape. */
  height?: number;
  /** What the picture shows, for screen readers. */
  label: string;
  testId?: string;
}) {
  const perPx = (view.halfHeight * 2) / height;
  const shrink = Math.sqrt(Math.min(1, DENSE / perPx));
  const radius = (n: WindowNode) =>
    n.state === 'target' ? TARGET_PX * perPx : Math.max(WORLD[n.kind], MIN_PX[n.kind] * shrink * perPx);
  const target = view.nodes.find((n) => n.state === 'target');
  return (
    <Box
      data-testid={testId}
      sx={{
        height,
        width: '100%',
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: 'var(--ek-well)',
        overflow: 'hidden',
      }}
    >
      <svg
        role="img"
        aria-label={label}
        width="100%"
        height="100%"
        viewBox={`${view.cx - view.halfWidth} ${view.cy - view.halfHeight} ${view.halfWidth * 2} ${view.halfHeight * 2}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <g fill="none" strokeLinecap="round">
          {view.edges.map((e, i) => (
            <path
              key={i}
              d={edgePath(e)}
              stroke={EDGE[e.state].color}
              strokeWidth={EDGE[e.state].px * (e.state === 'free' ? shrink : 1) * perPx}
              data-state={e.state}
            />
          ))}
        </g>
        {target && (
          <circle
            cx={target.x}
            cy={target.y}
            r={RING_PX * perPx}
            fill="none"
            stroke="var(--ek-accent-light)"
            strokeWidth={1.5 * perPx}
          />
        )}
        {view.nodes.map((n) => {
          const r = radius(n);
          if (r <= 0) return null;
          const shape =
            n.kind === 'jewel' ? (
              <path
                d={`M${n.x} ${n.y - r}L${n.x + r} ${n.y}L${n.x} ${n.y + r}L${n.x - r} ${n.y}Z`}
                fill={FILL[n.state]}
              />
            ) : (
              <circle cx={n.x} cy={n.y} r={r} fill={FILL[n.state]} />
            );
          return (
            <g key={n.id} data-node={n.id} data-state={n.state}>
              {n.name && <title>{n.name}</title>}
              {shape}
            </g>
          );
        })}
      </svg>
    </Box>
  );
}
