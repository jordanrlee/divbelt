import { Box, Typography } from '@mui/material';
import { compact, fromDivine, type CurrencyUnit } from '@divbelt/economy';
import { useLayoutEffect, useRef, useState } from 'react';
import { DAY_MS } from '../shared/history';
import { price } from '../shared/format';
import type { HistoryPoint, Rates } from '../shared/types';

const PAD = { left: 44, right: 10, top: 10, bottom: 22 };

export const dayLabel = (day: number): string =>
  new Date(day * DAY_MS).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Width of the box, kept current as it resizes. */
function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.clientWidth > 0) setWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => el.clientWidth > 0 && setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** A daily price line in one unit, with a crosshair and the price of the day under the mouse. */
export function HistoryChart({
  points,
  rates,
  unit,
  height,
  today,
}: {
  points: readonly HistoryPoint[];
  rates: Rates;
  unit: CurrencyUnit | 'auto';
  height: number;
  today: number;
}) {
  const [ref, width] = useWidth(360);
  return (
    <Box ref={ref} sx={{ position: 'relative', height, width: '100%' }}>
      {points.length < 2 ? (
        <Box
          data-testid="economy-chart-empty"
          sx={{
            height,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'var(--ek-well)',
            borderRadius: 'var(--ek-r-inner)',
          }}
        >
          <Typography variant="caption">Not enough history yet</Typography>
        </Box>
      ) : (
        <Plot points={points} rates={rates} unit={unit} height={height} today={today} width={width} />
      )}
    </Box>
  );
}

function Plot({
  points,
  rates,
  unit,
  height,
  today,
  width,
}: {
  points: readonly HistoryPoint[];
  rates: Rates;
  unit: CurrencyUnit | 'auto';
  height: number;
  today: number;
  width: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const last = points[points.length - 1];
  const shownUnit: CurrencyUnit = last ? price(last.value, rates, unit).unit : 'divine';
  const ys = points.map((p) => fromDivine(p.value, shownUnit, rates));

  let lo = Math.min(...ys);
  let hi = Math.max(...ys);
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1;
  lo = Math.max(0, lo - pad);
  hi += pad;
  const d0 = points[0]!.day;
  const d1 = last!.day;
  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const plotH = Math.max(1, height - PAD.top - PAD.bottom);
  const x = (day: number) => PAD.left + ((day - d0) / (d1 - d0 || 1)) * plotW;
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo || 1)) * plotH;
  const path = points
    .map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(ys[i]!).toFixed(1)}`)
    .join(' ');
  const ticks = [lo, (lo + hi) / 2, hi];

  const pick = (clientX: number, left: number) => {
    const day = d0 + ((clientX - left - PAD.left) / plotW) * (d1 - d0);
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(p.day - day) < Math.abs(points[best]!.day - day)) best = i;
    });
    setHover(best);
  };
  const h = hover !== null ? points[hover] : undefined;
  const hx = h ? x(h.day) : 0;

  return (
    <Box sx={{ position: 'absolute', inset: 0 }} data-testid="economy-chart">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`Price history in ${shownUnit} orbs`}
        style={{ display: 'block' }}
        onMouseMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect().left)}
        onMouseLeave={() => setHover(null)}
      >
        {ticks.map((t, i) => (
          <g key={i}>
            <line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--ek-line)"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={y(t)}
              dy="0.35em"
              textAnchor="end"
              fontSize={11}
              fill="var(--ek-ash-dim)"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {compact(t)}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={height - 6} fontSize={11} fill="var(--ek-ash-dim)">
          {dayLabel(d0)}
        </text>
        <text x={width - PAD.right} y={height - 6} fontSize={11} fill="var(--ek-ash-dim)" textAnchor="end">
          {d1 === today ? 'Today' : dayLabel(d1)}
        </text>
        <path d={path} fill="none" stroke="var(--ek-scarlet)" strokeWidth={2} strokeLinejoin="round" />
        {h && (
          <>
            <line
              x1={hx}
              x2={hx}
              y1={PAD.top}
              y2={PAD.top + plotH}
              stroke="var(--ek-line-strong)"
              strokeWidth={1}
            />
            <circle
              cx={hx}
              cy={y(ys[hover!]!)}
              r={4}
              fill="var(--ek-scarlet)"
              stroke="var(--ek-panel)"
              strokeWidth={2}
            />
          </>
        )}
        <rect x={PAD.left} y={0} width={plotW} height={height} fill="transparent" />
      </svg>
      <Box
        data-testid="economy-chart-tip"
        sx={{
          position: 'absolute',
          top: 0,
          left: hx > width / 2 ? Math.max(0, hx - 132) : Math.min(hx + 8, width - 124),
          width: 124,
          px: 1,
          py: 0.5,
          borderRadius: '8px',
          bgcolor: 'var(--ek-obs3)',
          border: 1,
          borderColor: 'var(--ek-control-line)',
          pointerEvents: 'none',
          visibility: h ? 'visible' : 'hidden',
        }}
      >
        <Typography variant="caption" component="div" noWrap>
          {h ? (h.day === today ? 'Today' : dayLabel(h.day)) : ' '}
        </Typography>
        <Typography variant="body2" noWrap sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
          {h ? `${compact(ys[hover!]!)} ${shownUnit}` : ' '}
        </Typography>
      </Box>
    </Box>
  );
}
