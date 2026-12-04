import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import TravelExploreRounded from '@mui/icons-material/TravelExploreRounded';
import { Box, Button, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  CardGrid,
  Chip,
  Empty,
  IconAction,
  Page,
  Row,
  Trunc,
  usePlugin,
  usePluginData,
} from '@divbelt/ui';
import { useState } from 'react';
import { PLUGIN, type DebugData, type RuneView, type ScanResult } from '../shared/types';
import { RewardList, Total } from './parts';

const LIST_ROWS = 10;
const DEBUG_H = 360;
const px = (v: number) => String(Math.round(v));

const SOURCE_LABEL: Record<ScanResult['source'], string> = {
  custom: 'Your region',
  keyboard: 'Keyboard and mouse region',
  controller: 'Controller region',
};

const when = (at: number) => new Date(at).toLocaleTimeString();

/** The last scan: the ranked rewards and their total. */
function LastScan({ view }: { view: RuneView | null }) {
  const api = usePlugin(PLUGIN);
  const scan = view?.scan ?? null;
  const key = view?.hotkey ? `Press ${view.hotkey} in the game` : 'Bind the scan hotkey in Settings, Hotkeys';
  return (
    <Card
      title="Last scan"
      count={scan?.status === 'ok' ? scan.rewards.length : undefined}
      hint={
        scan
          ? `${when(scan.at)}, ${SOURCE_LABEL[scan.source].toLowerCase()}`
          : `${key} with the reward panel open`
      }
      actions={
        <IconAction
          title="Read the reward panel now"
          onClick={() => void api.invoke('scan', true)}
          disabled={view?.scanning ?? false}
          testId="rune-scan"
        >
          <TravelExploreRounded fontSize="small" />
        </IconAction>
      }
      testId="rune-last-scan"
    >
      <Box sx={{ height: LIST_ROWS * 32 + 40, display: 'flex', flexDirection: 'column' }}>
        {!scan || scan.status !== 'ok' ? (
          <Empty fill>
            {view?.scanning
              ? 'Reading the rewards'
              : scan
                ? scan.message
                : `${key} with the reward panel open.`}
          </Empty>
        ) : (
          <>
            <Box sx={{ flex: 1, minHeight: 0 }}>
              <RewardList scan={scan} max={LIST_ROWS} />
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 40, px: 1 }}>
              <Typography variant="body2" color="text.secondary" sx={{ flex: 1, fontWeight: 700 }}>
                Total
              </Typography>
              <Total scan={scan} />
            </Box>
          </>
        )}
      </Box>
      <Box sx={{ height: 20 }}>
        <Trunc variant="caption" color="var(--ek-warn)">
          {scan?.priceNote ?? ''}
        </Trunc>
      </Box>
    </Card>
  );
}

/** Window size, the region and its calibration. */
function RegionCard({ view }: { view: RuneView | null }) {
  const api = usePlugin(PLUGIN);
  const r = view?.region;
  return (
    <Card
      title="Region"
      hint="Fit it once per window size"
      actions={
        <IconAction
          title="Reset to the default"
          onClick={() => void api.invoke('reset-region')}
          disabled={!view?.calibrated}
          testId="rune-reset-region"
        >
          <RestartAltRounded fontSize="small" />
        </IconAction>
      }
      testId="rune-region-card"
    >
      <Row label="Game window" hint="The region is saved for this size">
        <Typography
          variant="body2"
          sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}
          data-testid="rune-window-size"
        >
          {view ? `${px(view.size.width)} x ${px(view.size.height)}` : ''}
        </Typography>
      </Row>
      <Row label="Region" hint={r ? `At ${px(r.x)}, ${px(r.y)}, ${px(r.width)} x ${px(r.height)} px` : ''}>
        <Box sx={{ width: 96, display: 'flex', justifyContent: 'flex-end' }} data-testid="rune-region-state">
          {view && (
            <Chip tone={view.calibrated ? 'good' : 'dim'}>{view.calibrated ? 'Fitted' : 'Default'}</Chip>
          )}
        </Box>
      </Row>
      <Row label="Fit" hint="Drag it over the game">
        <Button
          variant="contained"
          onClick={() => void api.invoke('set-mode', 'calibrate')}
          data-testid="rune-calibrate"
        >
          Fit region
        </Button>
      </Row>
    </Card>
  );
}

/** What the read engine saw: the prepared crop with the found rows, and the raw text lines. */
function DebugCard() {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<DebugData | null>(PLUGIN, 'debug', [], ['scanned']);
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void api.invoke<boolean>('copy-fixture').then((ok) => setCopied(ok));
  };
  return (
    <Card
      title="Debug"
      hint={
        data
          ? `Crop of ${data.width} x ${data.height} px and the text read from it`
          : 'Shows the crop and the raw text after a scan'
      }
      actions={
        <IconAction
          title="Copy the text lines as test data"
          onClick={copy}
          disabled={!data}
          testId="rune-copy-fixture"
        >
          <ContentCopyRounded fontSize="small" />
        </IconAction>
      }
      testId="rune-debug"
    >
      <CardGrid cols={2}>
        <Box
          sx={{
            height: DEBUG_H,
            overflow: 'auto',
            bgcolor: 'var(--ek-well)',
            borderRadius: 'var(--ek-r-inner)',
          }}
          data-testid="rune-debug-crop"
        >
          {data?.image ? (
            <Box sx={{ position: 'relative', width: data.width, height: data.height }}>
              <Box
                component="img"
                src={data.image}
                alt="Read crop"
                sx={{ display: 'block', width: data.width, height: data.height }}
              />
              {data.rows.map((r, i) => (
                <Box
                  key={i}
                  data-testid="rune-debug-row"
                  title={r.highTier ? 'High tier row' : 'Normal row'}
                  sx={{
                    position: 'absolute',
                    left: 0,
                    top: r.y,
                    width: data.width,
                    height: r.height,
                    outline: '1px solid var(--ek-scarlet)',
                    outlineOffset: '-1px',
                  }}
                />
              ))}
            </Box>
          ) : (
            <Empty fill>No crop yet</Empty>
          )}
        </Box>
        <Box
          sx={{
            height: DEBUG_H,
            overflow: 'auto',
            bgcolor: 'var(--ek-well)',
            borderRadius: 'var(--ek-r-inner)',
            p: 1.5,
          }}
          data-testid="rune-debug-lines"
        >
          {data && data.lines.length > 0 ? (
            data.lines.map((l, i) => (
              <Box key={i} sx={{ display: 'flex', gap: 1, height: 24, alignItems: 'center' }}>
                <Typography
                  variant="caption"
                  sx={{
                    width: 40,
                    flexShrink: 0,
                    color: 'text.secondary',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {px(l.words[0]?.y ?? 0)}
                </Typography>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc variant="caption" sx={{ fontFamily: 'var(--ek-mono)' }}>
                    {l.text}
                  </Trunc>
                </Box>
              </Box>
            ))
          ) : (
            <Empty fill>No text read yet</Empty>
          )}
        </Box>
      </CardGrid>
      <Box sx={{ height: 20, mt: 1 }}>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ visibility: copied ? 'visible' : 'hidden' }}
        >
          Copied. Paste it into a test fixture file.
        </Typography>
      </Box>
    </Card>
  );
}

/** The Rune rewards page: the last scan, the region and the debug view. */
export function RunePage(_props: PageProps) {
  const { data: view } = usePluginData<RuneView>(PLUGIN, 'view', [], ['changed']);
  return (
    <Page title="Rune rewards" sub="Reads the rune reward panel and ranks the rewards by price">
      <CardGrid cols="2:1">
        <LastScan view={view} />
        <RegionCard view={view} />
      </CardGrid>
      <DebugCard />
    </Page>
  );
}
