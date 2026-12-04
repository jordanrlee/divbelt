import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import { Box, Button, Typography } from '@mui/material';
import type { Point, Rect } from '@divbelt/core';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useEffect, useState, type PointerEvent } from 'react';
import { cardPlace } from '../shared/layout';
import {
  clampRegion,
  cornerAt,
  dragCorner,
  inside,
  moveRect,
  resizeRect,
  type Corner,
} from '../shared/region';
import { PLUGIN, REGION_PANEL, type RuneView, type ScanResult, type Size } from '../shared/types';
import { WindowLayer } from './frame';

const PANEL_ID = `${PLUGIN}/${REGION_PANEL}`;
const HANDLE = 14;
const GRAB = 12;
const BAR_W = 272;
const BAR_H = 400;
const ROW = 36;

export interface Nudge {
  dx: number;
  dy: number;
  /** True changes the size instead of the position. */
  size: boolean;
}

type Drag =
  { kind: 'corner'; corner: Corner; start: Point; from: Rect } | { kind: 'move'; start: Point; from: Rect };

const num = (v: number) => String(Math.round(v));
const sameRect = (a: Rect, b: Rect) =>
  Math.abs(a.x - b.x) < 0.5 &&
  Math.abs(a.y - b.y) < 0.5 &&
  Math.abs(a.width - b.width) < 0.5 &&
  Math.abs(a.height - b.height) < 0.5;

/** A label and four arrow buttons that move or resize by one px. */
function NudgeRow({
  label,
  size,
  onNudge,
  testId,
}: {
  label: string;
  size: boolean;
  onNudge: (n: Nudge) => void;
  testId: string;
}) {
  const go = (dx: number, dy: number) => () => onNudge({ dx, dy, size });
  const titles = size
    ? ['Narrower', 'Wider', 'Shorter', 'Taller']
    : ['Move left', 'Move right', 'Move up', 'Move down'];
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', height: ROW, gap: 0.25 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, flex: 1 }}>
        {label}
      </Typography>
      <IconAction title={titles[0]!} onClick={go(-1, 0)} testId={`${testId}-left`}>
        <ArrowBackRounded fontSize="small" />
      </IconAction>
      <IconAction title={titles[1]!} onClick={go(1, 0)} testId={`${testId}-right`}>
        <ArrowForwardRounded fontSize="small" />
      </IconAction>
      <IconAction title={titles[2]!} onClick={go(0, -1)} testId={`${testId}-up`}>
        <ArrowUpwardRounded fontSize="small" />
      </IconAction>
      <IconAction title={titles[3]!} onClick={go(0, 1)} testId={`${testId}-down`}>
        <ArrowDownwardRounded fontSize="small" />
      </IconAction>
    </Box>
  );
}

function Value({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', height: 24, gap: 1 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, flex: 1 }}>
        {label}
      </Typography>
      <Typography
        variant="body2"
        data-testid={testId}
        sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700, whiteSpace: 'nowrap' }}
      >
        {value}
      </Typography>
    </Box>
  );
}

const testText = (scan: ScanResult | null, scanning: boolean): string => {
  if (scanning) return 'Reading';
  if (!scan) return 'Not tested';
  if (scan.status !== 'ok') return 'None found';
  return `${scan.rewards.length} ${scan.rewards.length === 1 ? 'reward' : 'rewards'}`;
};

/** The calibration controls beside the region. */
function CalibrateBar({
  view,
  region,
  size,
  onNudge,
  onTest,
  onDone,
}: {
  view: RuneView;
  region: Rect;
  size: Size;
  onNudge: (n: Nudge) => void;
  onTest: () => void;
  onDone: () => void;
}) {
  const api = usePlugin(PLUGIN);
  const at = cardPlace(region, size, BAR_W, BAR_H);
  return (
    <Box
      data-ek-hit
      data-testid="rune-calibrate-bar"
      onPointerDown={(e) => e.stopPropagation()}
      sx={{
        position: 'absolute',
        left: at.left,
        top: at.top,
        width: BAR_W,
        p: 2,
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
        bgcolor: 'var(--ek-overlay-surface)',
        border: 1,
        borderColor: 'var(--ek-line)',
        borderRadius: 'var(--ek-r-panel)',
        boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
        color: 'text.primary',
        userSelect: 'none',
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Trunc variant="body2" sx={{ fontWeight: 800 }}>
          Fit the reward region
        </Trunc>
        <Typography
          variant="caption"
          component="div"
          sx={{ color: 'text.secondary', lineHeight: 1.4, height: 34 }}
        >
          Drag the corners around the reward rows. Drag inside to move it.
        </Typography>
      </Box>
      <Value label="Position" value={`${num(region.x)}, ${num(region.y)}`} testId="rune-region-position" />
      <Value label="Size" value={`${num(region.width)} x ${num(region.height)}`} testId="rune-region-size" />
      <Value label="Last test" value={testText(view.scan, view.scanning)} testId="rune-test-result" />
      <NudgeRow label="Move" size={false} onNudge={onNudge} testId="rune-move" />
      <NudgeRow label="Size" size onNudge={onNudge} testId="rune-size" />
      <Typography
        variant="caption"
        component="div"
        sx={{ color: 'text.secondary', lineHeight: 1.4, height: 34 }}
      >
        Arrow keys move by 1 px, Shift by 10 px. Hold Ctrl to resize.
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', pt: 0.5 }}>
        <Button
          variant="outlined"
          onClick={() => void api.invoke('reset-region')}
          disabled={!view.calibrated}
          data-testid="rune-region-reset"
        >
          Reset
        </Button>
        <Button variant="outlined" onClick={onTest} disabled={view.scanning} data-testid="rune-region-test">
          Test
        </Button>
        <Button variant="contained" onClick={onDone} data-testid="rune-region-done">
          Done
        </Button>
      </Box>
    </Box>
  );
}

/** The read region over the game with corner handles, and the rows the last test found. */
export function RegionPanel({ focusGame }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<RuneView>(PLUGIN, 'view', [], ['changed']);
  const [answer, setAnswer] = useState<RuneView | null>(null);
  const view = !data ? answer : !answer || data.rev >= answer.rev ? data : answer;
  const [draft, setDraft] = useState<Rect | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const region = draft ?? view?.region ?? null;

  const commit = (r: Rect) => {
    if (!view) return;
    const next = clampRegion(r, view.size);
    setDraft(next);
    void api.invoke<RuneView | null>('set-region', next).then(
      (v) => {
        if (v) setAnswer(v);
        setDraft(null);
      },
      () => setDraft(null),
    );
  };
  const nudge = (n: Nudge) => {
    if (region) commit(n.size ? resizeRect(region, n.dx, n.dy) : moveRect(region, n.dx, n.dy));
  };
  const done = () => void api.invoke('set-mode', 'view').finally(focusGame);
  const test = () => void api.invoke('scan', false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        done();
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
      nudge({ dx: v[0], dy: v[1], size: e.ctrlKey || e.altKey });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const point = (e: PointerEvent): Point => ({ x: e.clientX, y: e.clientY });
  const moved = (d: Drag, p: Point): Rect =>
    d.kind === 'corner'
      ? dragCorner(d.from, d.corner, p.x - d.start.x, p.y - d.start.y)
      : moveRect(d.from, p.x - d.start.x, p.y - d.start.y);

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!region || e.button !== 0) return;
    const p = point(e);
    const corner = cornerAt(region, p, GRAB);
    const next: Drag | null = corner
      ? { kind: 'corner', corner, start: p, from: region }
      : inside(region, p)
        ? { kind: 'move', start: p, from: region }
        : null;
    if (!next) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag(next);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag) setDraft(moved(drag, point(e)));
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag;
    setDrag(null);
    if (d) commit(moved(d, point(e)));
  };

  const cursor =
    drag?.kind === 'corner'
      ? drag.corner === 'tl' || drag.corner === 'br'
        ? 'nwse-resize'
        : 'nesw-resize'
      : drag
        ? 'move'
        : 'default';

  return (
    <WindowLayer panelId={PANEL_ID} testId="rune-region-panel">
      {(frame) => {
        const s = { width: frame.width, height: frame.height };
        if (!view || !region || view.mode !== 'calibrate') return null;
        const rows = view.scan && !view.scanning && sameRect(view.scan.region, region) ? view.scan.rows : [];
        return (
          <>
            <Box
              data-ek-hit
              data-testid="rune-region-hit"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              sx={{ position: 'absolute', inset: 0, cursor, touchAction: 'none' }}
            />
            <Box sx={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
              {rows.map((r, i) => (
                <Box
                  key={i}
                  data-testid="rune-region-row"
                  sx={{
                    position: 'absolute',
                    left: r.x,
                    top: r.y,
                    width: r.width,
                    height: r.height,
                    bgcolor: 'color-mix(in srgb, var(--ek-bone) 10%, transparent)',
                    borderRadius: 'var(--ek-r-inner)',
                  }}
                />
              ))}
              <Box
                data-testid="rune-region-area"
                sx={{
                  position: 'absolute',
                  left: region.x,
                  top: region.y,
                  width: region.width,
                  height: region.height,
                  outline: '1px solid var(--ek-scarlet)',
                }}
              />
              {(
                [
                  ['tl', region.x, region.y],
                  ['tr', region.x + region.width, region.y],
                  ['bl', region.x, region.y + region.height],
                  ['br', region.x + region.width, region.y + region.height],
                ] as Array<[Corner, number, number]>
              ).map(([id, x, y]) => (
                <Box
                  key={id}
                  data-testid={`rune-handle-${id}`}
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
            </Box>
            <CalibrateBar view={view} region={region} size={s} onNudge={nudge} onTest={test} onDone={done} />
          </>
        );
      }}
    </WindowLayer>
  );
}
