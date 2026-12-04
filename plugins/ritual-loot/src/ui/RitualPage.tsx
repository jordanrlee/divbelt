import RadarRounded from '@mui/icons-material/RadarRounded';
import { Box, Button, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, CardGrid, Empty, Page, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { COLS, ROWS, cellsBox } from '../shared/geometry';
import { PLUGIN, type CaptureImage, type ScanView } from '../shared/types';
import { ResultList, ScanProgress, statusText, useScanView } from './parts';

const ms = (v: number) => `${Math.round(v)} ms`;
const px = (v: number) => `${Math.round(v)}`;
const signed = (v: number) => (v > 0 ? `+${v}` : `${v}`);

/** A label and a value on one fixed-height line. */
function Fact({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <Box data-testid={testId} sx={{ display: 'flex', alignItems: 'center', gap: 2, height: 32 }}>
      <Typography variant="body2" sx={{ color: 'text.secondary', flexShrink: 0, width: 132 }}>
        {label}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0, textAlign: 'right' }}>
        <Trunc sx={{ fontVariantNumeric: 'tabular-nums' }}>{value}</Trunc>
      </Box>
    </Box>
  );
}

/** The last grid capture with the cell lines and the found footprints drawn over it. */
function GridPicture({ view }: { view: ScanView }) {
  const { data: shot } = usePluginData<CaptureImage | null>(PLUGIN, 'capture', [view.scannedAt], []);
  if (!shot) return <Empty>No capture yet</Empty>;
  const { width: w, height: h } = shot;
  return (
    <Box
      data-testid="ritual-debug-picture"
      sx={{
        position: 'relative',
        width: '100%',
        aspectRatio: `${w} / ${h}`,
        borderRadius: '12px',
        overflow: 'hidden',
        bgcolor: 'var(--ek-well)',
      }}
    >
      <Box
        component="img"
        src={shot.url}
        alt="Last grid capture"
        sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />
      <svg
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      >
        <g style={{ stroke: 'var(--ek-bone)', strokeOpacity: 0.6 }} strokeWidth={1}>
          {Array.from({ length: COLS + 1 }, (_, c) => (
            <line
              key={`c${c}`}
              x1={(c * w) / COLS}
              x2={(c * w) / COLS}
              y1={0}
              y2={h}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {Array.from({ length: ROWS + 1 }, (_, r) => (
            <line
              key={`r${r}`}
              y1={(r * h) / ROWS}
              y2={(r * h) / ROWS}
              x1={0}
              x2={w}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
        {view.items.map((it) => {
          const b = cellsBox(w, h, it.cells.col, it.cells.row, it.cells.w, it.cells.h);
          return (
            <rect
              key={it.key}
              data-testid="ritual-debug-item"
              x={b.x + 2}
              y={b.y + 2}
              width={b.width - 4}
              height={b.height - 4}
              fill="none"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
              style={{ stroke: it.confident ? 'var(--ek-good)' : 'var(--ek-warn)' }}
            />
          );
        })}
      </svg>
    </Box>
  );
}

/** What the last scan saw: the grid estimate, the line check, the anchor estimate and the timing. */
function DebugCard({ view }: { view: ScanView | null }) {
  const d = view?.debug ?? null;
  return (
    <Card title="Grid check" hint="Where the tool looked and what it found" testId="ritual-debug">
      {!view || !d ? (
        <Empty>Scan once to see the grid</Empty>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <GridPicture view={view} />
          <Box>
            <Fact label="Game size" value={`${d.game.width} x ${d.game.height} px at ${d.game.scale}x`} />
            <Fact
              label="Grid estimate"
              value={`${px(d.gridPx.x)}, ${px(d.gridPx.y)}, ${px(d.gridPx.width)} x ${px(d.gridPx.height)} px`}
              testId="ritual-debug-grid-rect"
            />
            <Fact
              label="Cell lines"
              value={`${d.check.found ? 'Found' : 'Not clear'}, ${d.check.strongColumns} of 11 columns, ${d.check.strongRows} of 9 rows`}
              testId="ritual-debug-lines"
            />
            <Fact
              label="Anchor estimate"
              value={
                d.anchor.dx === 0 && d.anchor.dy === 0
                  ? 'Lines fit at the estimate'
                  : `Lines fit best ${signed(d.anchor.dx)}, ${signed(d.anchor.dy)} px away`
              }
              testId="ritual-debug-anchor"
            />
            <Fact label="Found regions" value={`${d.regions}`} />
            <Fact
              label="Icons ready"
              value={`${view.catalogue.ready}, ${view.catalogue.failed} unavailable`}
            />
            <Fact
              label="Time"
              value={`${ms(d.timings.total)}: find ${ms(d.timings.detect)}, name ${ms(d.timings.identify)}, icons ${ms(d.timings.catalogue)}`}
              testId="ritual-debug-time"
            />
          </Box>
        </Box>
      )}
    </Card>
  );
}

/** The ritual loot page: scan, the rewards of the last scan, and the grid check. */
export function RitualPage(_: PageProps) {
  const api = usePlugin(PLUGIN);
  const { data: view } = useScanView();
  const working = view?.state === 'working';
  return (
    <Page
      title="Ritual loot"
      sub={statusText(view)}
      actions={
        <Button
          variant="contained"
          startIcon={<RadarRounded />}
          disabled={working}
          onClick={() => void api.invoke('scan')}
          data-testid="ritual-scan"
        >
          Scan now
        </Button>
      }
    >
      <CardGrid cols="2:1">
        <Card
          title="Rewards"
          count={view?.items.length ?? 0}
          hint="From the last scan, most valuable first"
          testId="ritual-rewards"
        >
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, height: 520 }}>
            <ScanProgress view={view} />
            <ResultList view={view} />
          </Box>
        </Card>
        <DebugCard view={view} />
      </CardGrid>
    </Page>
  );
}
