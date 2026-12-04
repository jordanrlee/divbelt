import { Box, Typography } from '@mui/material';
import { useLayoutEffect, useRef, useState } from 'react';
import { amountText, currencyShort } from '../shared/format';
import { DAY_MS } from '../shared/ninja';
import type { PairDay } from '../shared/types';

const PAD = { left: 48, right: 10 };
const GAP = 10;
const AXIS = 20;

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

/**
 * The daily rate of one market as a line, with its daily volume as bars on a second plot below.
 * Both share the day axis and one crosshair; each keeps its own scale.
 */
export function PairChart({
  days,
  currency,
  height,
}: {
  days: readonly PairDay[];
  currency: string;
  height: number;
}) {
  const [ref, width] = useWidth(320);
  return (
    <Box ref={ref} sx={{ position: 'relative', height, width: '100%' }}>
      {days.length < 2 ? (
        <Box
          data-testid="flip-chart-empty"
          sx={{
            height,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'var(--ek-well)',
            borderRadius: 'var(--ek-r-inner)',
          }}
        >
          <Typography variant="caption">Not enough history for this market</Typography>
        </Box>
      ) : (
        <Plot days={days} currency={currency} height={height} width={width} />
      )}
    </Box>
  );
}

function Plot({
  days,
  currency,
  height,
  width,
}: {
  days: readonly PairDay[];
  currency: string;
  height: number;
  width: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const rateH = Math.round((height - AXIS - GAP) * 0.66);
  const volTop = rateH + GAP;
  const volH = Math.max(1, height - AXIS - volTop);
  const d0 = days[0]!.day;
  const d1 = days[days.length - 1]!.day;
  const x = (day: number) => PAD.left + ((day - d0) / (d1 - d0 || 1)) * plotW;

  const rates = days.map((d) => d.rate);
  let lo = Math.min(...rates);
  let hi = Math.max(...rates);
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1;
  lo = Math.max(0, lo - pad);
  hi += pad;
  const y = (v: number) => 4 + (1 - (v - lo) / (hi - lo || 1)) * (rateH - 8);
  const path = days.map((d, i) => `${i ? 'L' : 'M'}${x(d.day).toFixed(1)},${y(d.rate).toFixed(1)}`).join(' ');
  const vMax = Math.max(...days.map((d) => d.volume), 0);
  const barW = Math.max(1, Math.min(10, plotW / Math.max(1, d1 - d0 + 1) - 2));
  const vy = (v: number) => volTop + volH - (vMax > 0 ? (v / vMax) * volH : 0);

  const pick = (clientX: number, left: number) => {
    const day = d0 + ((clientX - left - PAD.left) / plotW) * (d1 - d0);
    let best = 0;
    days.forEach((p, i) => {
      if (Math.abs(p.day - day) < Math.abs(days[best]!.day - day)) best = i;
    });
    setHover(best);
  };
  const h = hover !== null ? days[hover] : undefined;
  const hx = h ? x(h.day) : 0;
  const unit = currencyShort(currency);
  const axisText = { fontSize: 11, fill: 'var(--ek-ash-dim)', style: { fontVariantNumeric: 'tabular-nums' } };

  return (
    <Box sx={{ position: 'absolute', inset: 0 }} data-testid="flip-chart">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`Daily rate in ${unit} above, daily volume in divine orbs below`}
        style={{ display: 'block' }}
        onMouseMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect().left)}
        onMouseLeave={() => setHover(null)}
      >
        {[lo, hi].map((t, i) => (
          <g key={i}>
            <line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--ek-line)"
              strokeWidth={1}
            />
            <text x={PAD.left - 8} y={y(t)} dy="0.35em" textAnchor="end" {...axisText}>
              {amountText(t)}
            </text>
          </g>
        ))}
        <path d={path} fill="none" stroke="var(--ek-scarlet)" strokeWidth={2} strokeLinejoin="round" />
        <line
          x1={PAD.left}
          x2={width - PAD.right}
          y1={volTop + volH}
          y2={volTop + volH}
          stroke="var(--ek-line)"
          strokeWidth={1}
        />
        <text x={PAD.left - 8} y={volTop + 4} dy="0.35em" textAnchor="end" {...axisText}>
          {amountText(vMax)}
        </text>
        {days.map((d, i) => {
          const top = vy(d.volume);
          const bh = volTop + volH - top;
          if (bh <= 0) return null;
          return (
            <rect
              key={d.day}
              x={x(d.day) - barW / 2}
              y={top}
              width={barW}
              height={bh}
              rx={Math.min(2, barW / 2)}
              fill={i === hover ? 'var(--ek-bone)' : 'var(--ek-ash-dim)'}
            />
          );
        })}
        <text x={PAD.left} y={height - 5} {...axisText}>
          {dayLabel(d0)}
        </text>
        <text x={width - PAD.right} y={height - 5} textAnchor="end" {...axisText}>
          {dayLabel(d1)}
        </text>
        {h && (
          <>
            <line x1={hx} x2={hx} y1={0} y2={volTop + volH} stroke="var(--ek-line-strong)" strokeWidth={1} />
            <circle
              cx={hx}
              cy={y(h.rate)}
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
        data-testid="flip-chart-tip"
        sx={{
          position: 'absolute',
          top: 0,
          left: hx > width / 2 ? Math.max(0, hx - 148) : Math.min(hx + 8, width - 140),
          width: 140,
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
          {h ? dayLabel(h.day) : ' '}
        </Typography>
        <Typography variant="body2" noWrap sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
          {h ? `${amountText(h.rate)} ${unit} each` : ' '}
        </Typography>
        <Typography variant="caption" component="div" noWrap sx={{ fontVariantNumeric: 'tabular-nums' }}>
          {h ? `${amountText(h.volume)} div traded` : ' '}
        </Typography>
      </Box>
    </Box>
  );
}
