import { Box, Tooltip, Typography } from '@mui/material';
import { Fragment, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { CHART_SERIES as SERIES_COLORS } from '@divbelt/ui';
import type { ChartSpec } from '../shared/markup';

const HEIGHT = 150;
const PAD = { left: 40, right: 12, top: 10, bottom: 22 };

const compact = (n: number): string =>
  Math.abs(n) >= 1000
    ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
    : String(Math.round(n * 100) / 100);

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

/** Round axis steps that cover the range with about four ticks. */
export function ticks(min: number, max: number): number[] {
  if (min === max) max = min + 1;
  const raw = (max - min) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 1e-9; v += step)
    out.push(Number(v.toFixed(10)));
  if (out[out.length - 1]! < max) out.push(out[out.length - 1]! + step);
  return out;
}

/** A chart block from a note: horizontal bars with values, or lines with a legend. */
export function NoteChart({ chart, interactive }: { chart: ChartSpec; interactive: boolean }) {
  return (
    <Box data-testid="note-chart" data-chart-type={chart.type} sx={{ my: '0.4em' }}>
      {chart.title && (
        <Typography sx={{ fontSize: '0.92em', fontWeight: 800, mb: '0.3em' }}>{chart.title}</Typography>
      )}
      {chart.error ? (
        <Typography
          data-testid="note-chart-error"
          sx={{
            fontSize: '0.85em',
            color: 'text.secondary',
            bgcolor: 'var(--ek-well)',
            borderRadius: 'var(--ek-r-inner)',
            px: 1.25,
            py: 0.75,
          }}
        >
          {`Chart: ${chart.error}`}
        </Typography>
      ) : chart.type === 'bar' ? (
        <Bars chart={chart} interactive={interactive} />
      ) : (
        <Lines chart={chart} interactive={interactive} />
      )}
    </Box>
  );
}

function Bars({ chart, interactive }: { chart: ChartSpec; interactive: boolean }) {
  const values = chart.series[0]?.values ?? [];
  const max = Math.max(...values.map((v) => v ?? 0), 0) || 1;
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, max-content) minmax(40px, 1fr) auto',
        columnGap: 1,
        rowGap: '0.3em',
        alignItems: 'center',
      }}
    >
      {chart.labels.map((label, i) => {
        const v = values[i] ?? 0;
        const row = (
          <Box
            data-testid="note-bar"
            sx={{
              display: 'grid',
              gridColumn: '1 / -1',
              gridTemplateColumns: 'subgrid',
              alignItems: 'center',
            }}
          >
            <Typography noWrap sx={{ fontSize: '0.85em', color: 'text.secondary', maxWidth: '12em' }}>
              {label}
            </Typography>
            <Box sx={{ height: '0.75em', display: 'flex', alignItems: 'center' }}>
              <Box
                sx={{
                  width: `${(v / max) * 100}%`,
                  minWidth: v > 0 ? 3 : 0,
                  height: '100%',
                  bgcolor: SERIES_COLORS[0],
                  borderRadius: '0 4px 4px 0',
                }}
              />
            </Box>
            <Typography sx={{ fontSize: '0.85em', fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
              {compact(v)}
            </Typography>
          </Box>
        );
        return interactive ? (
          <Tooltip key={i} title={`${label}: ${v.toLocaleString('en')}`} placement="top" followCursor>
            {row}
          </Tooltip>
        ) : (
          <Fragment key={i}>{row}</Fragment>
        );
      })}
    </Box>
  );
}

function Lines({ chart, interactive }: { chart: ChartSpec; interactive: boolean }) {
  const [ref, width] = useWidth(280);
  const [hover, setHover] = useState<number | null>(null);
  const all = chart.series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const ys = ticks(Math.min(0, ...all), Math.max(...all, 0));
  const lo = ys[0]!;
  const hi = ys[ys.length - 1]!;
  const n = chart.labels.length;
  const plotW = Math.max(10, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const y = (v: number) => PAD.top + plotH - ((v - lo) / (hi - lo || 1)) * plotH;
  const markers = n <= 12;
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 56))));
  // every step-th x label, and the last one, dropping a stepped label that would crowd the last
  const showX = (i: number) => i === n - 1 || (i % every === 0 && n - 1 - i >= every * 0.75);

  const path = (values: Array<number | null>) => {
    let d = '';
    let pen = false;
    values.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  const move = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left - PAD.left) / plotW) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <Box>
      {chart.series.length > 1 && (
        <Box
          data-testid="note-chart-legend"
          sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.5, rowGap: 0.25, mb: '0.3em' }}
        >
          {chart.series.map((s, i) => (
            <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
              <Box
                sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: SERIES_COLORS[i], flexShrink: 0 }}
              />
              <Typography noWrap sx={{ fontSize: '0.8em', color: 'text.secondary' }}>
                {s.name}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
      <Box ref={ref} sx={{ position: 'relative', width: '100%', height: HEIGHT }}>
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`${chart.title ?? 'Line chart'}: ${chart.series.map((s) => s.name).join(', ')}`}
          onMouseMove={interactive ? move : undefined}
          onMouseLeave={interactive ? () => setHover(null) : undefined}
          style={{ display: 'block' }}
        >
          {ys.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)} stroke="var(--ek-line)" />
              <text x={PAD.left - 6} y={y(t) + 3.5} textAnchor="end" fontSize={11} fill="var(--ek-ash)">
                {compact(t)}
              </text>
            </g>
          ))}
          {chart.labels.map((l, i) =>
            showX(i) ? (
              <text
                key={i}
                x={x(i)}
                y={HEIGHT - 6}
                textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}
                fontSize={11}
                fill="var(--ek-ash)"
              >
                {l.slice(0, 10)}
              </text>
            ) : null,
          )}
          {hover !== null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.top}
              y2={PAD.top + plotH}
              stroke="var(--ek-line-strong)"
            />
          )}
          {chart.series.map((s, si) => (
            <g key={si} data-testid="note-line">
              <path
                d={path(s.values)}
                fill="none"
                stroke={SERIES_COLORS[si]}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {s.values.map((v, i) =>
                v !== null && (markers || hover === i) ? (
                  <circle
                    key={i}
                    cx={x(i)}
                    cy={y(v)}
                    r={4}
                    fill={SERIES_COLORS[si]}
                    stroke="var(--ek-panel)"
                    strokeWidth={2}
                  />
                ) : null,
              )}
            </g>
          ))}
        </svg>
        {hover !== null && (
          <Box
            data-testid="note-chart-tip"
            sx={{
              position: 'absolute',
              top: 4,
              left: x(hover) > width / 2 ? undefined : x(hover) + 10,
              right: x(hover) > width / 2 ? width - x(hover) + 10 : undefined,
              pointerEvents: 'none',
              bgcolor: 'var(--ek-obs3)',
              border: '1px solid var(--ek-line-strong)',
              borderRadius: 'var(--ek-r-inner)',
              px: 1,
              py: 0.5,
              minWidth: 96,
            }}
          >
            <Typography sx={{ fontSize: 12, fontWeight: 800 }}>{chart.labels[hover]}</Typography>
            {chart.series.map((s, si) => (
              <Box key={si} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <Box sx={{ width: 8, height: 8, borderRadius: '2px', bgcolor: SERIES_COLORS[si] }} />
                <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary', flex: 1, maxWidth: 120 }}>
                  {s.name}
                </Typography>
                <Typography sx={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
                  {s.values[hover] === null || s.values[hover] === undefined
                    ? '-'
                    : s.values[hover]!.toLocaleString('en')}
                </Typography>
              </Box>
            ))}
          </Box>
        )}
      </Box>
    </Box>
  );
}
