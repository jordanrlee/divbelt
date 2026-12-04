import { Box } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { formatPrice } from '@divbelt/economy';
import { invoke } from '@divbelt/ui';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { COLS, ROWS } from '../shared/geometry';
import type { Box as Rect } from '../shared/image';
import { lit } from '../shared/pricing';
import { HIGHLIGHTS, PLUGIN, type ResultItem, type ScanView } from '../shared/types';
import { TIER_COLOR, useScanView } from './parts';

const PANEL_ID = `${PLUGIN}/${HIGHLIGHTS}`;
const UNIT = { divine: 'div', exalted: 'ex', chaos: 'c' } as const;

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

const same = (a: Frame, b: Frame) =>
  a.left === b.left &&
  a.top === b.top &&
  a.scale === b.scale &&
  a.width === b.width &&
  a.height === b.height &&
  a.dpr === b.dpr;

/** Measures where the panel sits and asks the host to make it cover the whole overlay window. */
function useWindowFrame(root: RefObject<HTMLDivElement | null>): Frame {
  const [frame, setFrame] = useState<Frame>(() => readFrame(null));
  useEffect(() => {
    let asked = '';
    const measure = () => {
      const f = readFrame(root.current);
      setFrame((old) => (same(old, f) ? old : f));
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
    else measure();
    return () => {
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [root]);
  return frame;
}

/** Snaps a box to whole device pixels so its edges stay crisp. */
const snap = (b: Rect, dpr: number): Rect => {
  const x0 = Math.round(b.x * dpr) / dpr;
  const y0 = Math.round(b.y * dpr) / dpr;
  const x1 = Math.round((b.x + b.width) * dpr) / dpr;
  const y1 = Math.round((b.y + b.height) * dpr) / dpr;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
};

/** A frame drawn inside the box, so it never spills past the box edges. */
function Outline({ box, t, color, dash }: { box: Rect; t: number; color: string; dash?: string }) {
  if (box.width <= 2 * t || box.height <= 2 * t) return null;
  return (
    <rect
      x={box.x + t / 2}
      y={box.y + t / 2}
      width={box.width - t}
      height={box.height - t}
      rx={6}
      fill="none"
      strokeWidth={t}
      strokeDasharray={dash}
      style={{ stroke: color }}
    />
  );
}

const LABEL = {
  fill: 'var(--ek-bone)',
  stroke: 'var(--ek-void)',
  strokeWidth: 3,
  paintOrder: 'stroke',
  fontSize: 12,
  fontWeight: 800,
  fontFamily: 'var(--ek-font)',
} as const;

function priceLabel(it: ResultItem, view: ScanView): string | null {
  if (it.value === null || !view.rates) return null;
  const p = formatPrice(it.value, view.rates, view.unit);
  return `${p.amount} ${UNIT[p.unit]}`;
}

/** The valuable rewards over the game, plus the detected grid when debugging; takes no clicks. */
export function HighlightPanel(_: PanelProps) {
  const { data: view } = useScanView();
  const root = useRef<HTMLDivElement>(null);
  const frame = useWindowFrame(root);
  const settings = view?.settings;
  const lights = view && settings ? lit(view.items, settings) : [];
  const debug = settings?.debugOverlay ? view?.debug : null;
  const t = Math.max(1, Math.round(2 * frame.dpr)) / frame.dpr;
  const hair = 1 / frame.dpr;

  return (
    <Box
      ref={root}
      data-testid="ritual-highlights"
      sx={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}
    >
      {view && (
        <svg
          width={frame.width}
          height={frame.height}
          viewBox={`0 0 ${frame.width} ${frame.height}`}
          shapeRendering="crispEdges"
          data-testid="ritual-highlight-svg"
          style={{
            position: 'absolute',
            left: -frame.left / frame.scale,
            top: -frame.top / frame.scale,
            transform: frame.scale === 1 ? 'none' : `scale(${1 / frame.scale})`,
            transformOrigin: '0 0',
            pointerEvents: 'none',
            overflow: 'visible',
          }}
        >
          {debug && (
            <g data-testid="ritual-debug-grid" style={{ fill: 'var(--ek-bone)', fillOpacity: 0.55 }}>
              {Array.from({ length: COLS + 1 }, (_, c) => {
                const x = Math.round((debug.grid.x + (c * debug.grid.width) / COLS) * frame.dpr) / frame.dpr;
                return <rect key={`c${c}`} x={x} y={debug.grid.y} width={hair} height={debug.grid.height} />;
              })}
              {Array.from({ length: ROWS + 1 }, (_, r) => {
                const y = Math.round((debug.grid.y + (r * debug.grid.height) / ROWS) * frame.dpr) / frame.dpr;
                return <rect key={`r${r}`} x={debug.grid.x} y={y} width={debug.grid.width} height={hair} />;
              })}
              {view.items.map((it) => (
                <Outline
                  key={it.key}
                  box={snap(it.box, frame.dpr)}
                  t={hair * 2}
                  color="var(--ek-scarlet)"
                  dash="4 3"
                />
              ))}
            </g>
          )}
          {lights.map((it) => {
            const b = snap(it.box, frame.dpr);
            const color = TIER_COLOR[it.tier!];
            const label = priceLabel(it, view);
            return (
              <g key={it.key} data-testid="ritual-highlight" data-tier={it.tier}>
                <rect
                  x={b.x}
                  y={b.y}
                  width={b.width}
                  height={b.height}
                  rx={6}
                  style={{ fill: color, fillOpacity: 0.2 }}
                />
                <Outline box={b} t={t} color={color} />
                {label && (
                  <text
                    x={b.x + b.width / 2}
                    y={b.y + b.height - 8}
                    textAnchor="middle"
                    shapeRendering="auto"
                    style={LABEL}
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </Box>
  );
}
