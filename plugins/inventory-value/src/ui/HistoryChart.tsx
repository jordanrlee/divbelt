import { Box, Typography } from '@mui/material';
import { compact, formatPrice, type CurrencyUnit } from '@divbelt/economy';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { dateTime, shortDate } from '../shared/format';
import type { SnapshotSummary } from '../shared/types';

const HEIGHT = 220;
const PAD = { left: 52, right: 16, top: 12, bottom: 28 };
const FALLBACK_WIDTH = 640;

/** Width of an element, following resizes. */
function useWidth(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(FALLBACK_WIDTH);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0) setWidth(el.clientWidth);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** A rounded upper bound for the value axis. */
export function niceMax(v: number): number {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

/** Total value over time, one point per snapshot, with a hover readout. */
export function HistoryChart({
  points,
  unit,
}: {
  /** Oldest first. */
  points: SnapshotSummary[];
  unit: CurrencyUnit | 'auto';
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const max = niceMax(Math.max(0, ...points.map((p) => p.total)));
  const t0 = points[0]?.takenAt ?? 0;
  const span = (points.at(-1)?.takenAt ?? 0) - t0;
  const x = (t: number) => PAD.left + (span > 0 ? ((t - t0) / span) * plotW : plotW / 2);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const xy = points.map((p) => [x(p.takenAt), y(p.total)] as const);
  const path = xy.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
  const ticks = [0, max / 2, max];
  const hp = hover === null ? null : (points[hover] ?? null);
  const nearest = (mx: number) => {
    let best = 0;
    xy.forEach(([px], i) => {
      if (Math.abs(px - mx) < Math.abs(xy[best]![0] - mx)) best = i;
    });
    return best;
  };

  return (
    <Box ref={ref} sx={{ position: 'relative', height: HEIGHT, width: '100%' }} data-testid="inventory-chart">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`Inventory value over ${points.length} snapshots`}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setHover(points.length ? nearest(e.clientX - r.left) : null);
        }}
        onMouseLeave={() => setHover(null)}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line
              x1={PAD.left}
              x2={PAD.left + plotW}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--ek-line)"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={y(v)}
              textAnchor="end"
              dominantBaseline="middle"
              fill="var(--ek-ash)"
              fontSize={11}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {compact(v)}
            </text>
          </g>
        ))}
        {points.length > 0 && (
          <>
            <text x={PAD.left} y={HEIGHT - 8} fill="var(--ek-ash)" fontSize={11}>
              {shortDate(points[0]!.takenAt)}
            </text>
            {points.length > 1 && (
              <text x={PAD.left + plotW} y={HEIGHT - 8} textAnchor="end" fill="var(--ek-ash)" fontSize={11}>
                {shortDate(points.at(-1)!.takenAt)}
              </text>
            )}
          </>
        )}
        {hp && hover !== null && (
          <line
            x1={xy[hover]![0]}
            x2={xy[hover]![0]}
            y1={PAD.top}
            y2={PAD.top + plotH}
            stroke="var(--ek-line-strong)"
            strokeWidth={1}
          />
        )}
        {points.length > 1 && (
          <path d={path} fill="none" stroke="var(--ek-scarlet)" strokeWidth={2} strokeLinejoin="round" />
        )}
        {xy.map(([px, py], i) => (
          <circle
            key={points[i]!.id}
            cx={px}
            cy={py}
            r={i === hover ? 5 : 4}
            fill="var(--ek-scarlet)"
            stroke="var(--ek-panel)"
            strokeWidth={2}
          />
        ))}
      </svg>
      {hp && hover !== null && (
        <Box
          data-testid="inventory-chart-tip"
          sx={{
            position: 'absolute',
            top: 4,
            left: Math.min(Math.max(xy[hover]![0] - 90, 0), Math.max(0, width - 180)),
            width: 180,
            px: 1.5,
            py: 0.75,
            bgcolor: 'var(--ek-obs3)',
            borderRadius: 'var(--ek-r-inner)',
            pointerEvents: 'none',
          }}
        >
          <Typography variant="caption" component="div" color="text.secondary" noWrap>
            {dateTime(hp.takenAt)}
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }} noWrap>
            {(() => {
              const f = formatPrice(hp.total, hp.rates, unit);
              return `${f.amount} ${f.unit}`;
            })()}
          </Typography>
        </Box>
      )}
    </Box>
  );
}
