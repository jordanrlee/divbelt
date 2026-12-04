import CheckRounded from '@mui/icons-material/CheckRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import PauseRounded from '@mui/icons-material/PauseRounded';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import StarBorderRounded from '@mui/icons-material/StarBorderRounded';
import StarRounded from '@mui/icons-material/StarRounded';
import StopRounded from '@mui/icons-material/StopRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import { Box, Button, ButtonBase, Dialog, TextField, Tooltip, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, Chip, Empty, IconAction, Page, Select, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import { splitDeltas } from '../shared/compare';
import { exportName, type ExportFormat } from '../shared/export';
import { elapsedAt } from '../shared/timer';
import type { LiveState, RunDetail, RunSummary } from '../shared/types';
import { DeltaText, PLUGIN, STATE_LABEL, TimeText, useNow } from './parts';

const LIST_HEIGHT = 440;
const SPLITS_HEIGHT = 360;
const ROW = 40;
const SPLIT_ROW = 32;
const TIME_W = 96;
const DELTA_W = 88;

const runDate = (t: number) =>
  new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const FORMATS = [
  { value: 'json', label: 'JSON' },
  { value: 'csv', label: 'CSV' },
];

const dialogPaper = { paper: { sx: { borderRadius: 'var(--ek-r-panel)', p: 2.5 } } };

/** The Speedrun page: the current run with its controls, the run history, one run's splits, and export. */
export function SpeedrunPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const history = usePluginData<RunSummary[]>(PLUGIN, 'history', [], ['history']);
  const [picked, setPicked] = useState<string | null>(null);
  const [doomed, setDoomed] = useState<RunSummary | null>(null);
  const [exporting, setExporting] = useState<{ id: string | null } | null>(null);
  const runs = history.data ?? [];
  const selected = runs.find((r) => r.id === picked) ?? runs[0] ?? null;

  const remove = (r: RunSummary) => {
    setDoomed(null);
    void api.invoke('delete', r.id);
  };

  return (
    <Page
      title="Speedrun"
      sub="Time a campaign run with area splits and compare it against your personal best"
      actions={
        <>
          <IconAction
            title="Export all runs"
            onClick={() => setExporting({ id: null })}
            disabled={runs.length === 0}
            testId="speedrun-export-all"
          >
            <DownloadRounded fontSize="small" />
          </IconAction>
          <IconAction title="Show or hide the timer panel" onClick={() => void api.invoke('toggle-panel')}>
            <VisibilityRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <CurrentRun />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '360px 1fr' } }}>
        <Card title="History" count={runs.length}>
          <Box sx={{ height: LIST_HEIGHT, overflowY: 'auto' }} data-testid="speedrun-history">
            {history.data && runs.length === 0 && <Empty>No runs yet. Stop a run to save it here.</Empty>}
            {runs.map((r) => (
              <HistoryRow
                key={r.id}
                run={r}
                selected={r.id === selected?.id}
                onPick={() => setPicked(r.id)}
              />
            ))}
          </Box>
        </Card>
        {selected ? (
          <RunCard
            key={selected.id}
            summary={selected}
            onDelete={() => setDoomed(selected)}
            onExport={() => setExporting({ id: selected.id })}
            onMark={(on) => void api.invoke('mark', selected.id, on)}
          />
        ) : (
          <Card title="Splits" hint="Pick a run to see its splits">
            <Empty>Nothing to show.</Empty>
          </Card>
        )}
      </Box>
      <Dialog open={doomed !== null} onClose={() => setDoomed(null)} slotProps={dialogPaper}>
        <Box sx={{ width: 360 }}>
          <DialogHead title="Delete run" onClose={() => setDoomed(null)} />
          <Trunc color="text.secondary">
            {doomed ? `Delete the run from ${runDate(doomed.startedAt)} for good?` : ''}
          </Trunc>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
            <Button variant="outlined" onClick={() => setDoomed(null)}>
              Cancel
            </Button>
            <Button
              variant="contained"
              color="error"
              onClick={() => doomed && remove(doomed)}
              data-testid="speedrun-confirm-delete"
            >
              Delete
            </Button>
          </Box>
        </Box>
      </Dialog>
      <ExportDialog
        open={exporting !== null}
        id={exporting?.id ?? null}
        run={runs.find((r) => r.id === exporting?.id) ?? null}
        onClose={() => setExporting(null)}
      />
    </Page>
  );
}

function DialogHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
      <Typography variant="h3" sx={{ flex: 1 }} noWrap>
        {title}
      </Typography>
      <IconAction title="Close" onClick={onClose} testId="speedrun-dialog-close">
        <CloseRounded fontSize="small" />
      </IconAction>
    </Box>
  );
}

/** The run in progress with start, pause, split, stop and reset. */
function CurrentRun() {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<LiveState>(PLUGIN, 'state', [], ['changed', 'history']);
  const t = data?.timer;
  const state = t?.state ?? 'idle';
  const running = state === 'running';
  const active = running || state === 'paused';
  const now = useNow(running);
  const last = t?.splits.at(-1) ?? null;
  const lastDelta = last ? (splitDeltas([last], data?.reference ?? null)[0] ?? null) : null;

  return (
    <Card
      title="Current run"
      hint={t?.zone ? `In ${t.zone.name}` : 'Enter a zone or press start'}
      testId="speedrun-current"
      actions={
        <>
          <IconAction
            title={running ? 'Pause' : state === 'paused' ? 'Resume' : 'Start'}
            onClick={() => void api.invoke('start-pause')}
            testId="speedrun-start"
          >
            {running ? <PauseRounded fontSize="small" /> : <PlayArrowRounded fontSize="small" />}
          </IconAction>
          <IconAction
            title="Split"
            onClick={() => void api.invoke('split')}
            disabled={!running}
            testId="speedrun-split"
          >
            <FlagRounded fontSize="small" />
          </IconAction>
          <IconAction
            title="Stop and save"
            onClick={() => void api.invoke('stop')}
            disabled={!active}
            testId="speedrun-stop"
          >
            <StopRounded fontSize="small" />
          </IconAction>
          <IconAction
            title="Reset without saving"
            onClick={() => void api.invoke('reset')}
            disabled={state === 'idle'}
            testId="speedrun-reset"
          >
            <ReplayRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, height: 48 }}>
        <TimeText
          ms={t ? elapsedAt(t, now) : 0}
          width={200}
          testId="speedrun-current-time"
          sx={{
            fontSize: 32,
            fontWeight: 800,
            textAlign: 'left',
            color: running ? 'text.primary' : 'text.secondary',
          }}
        />
        <Typography variant="body2" color="text.secondary" sx={{ width: 72, flexShrink: 0, fontWeight: 700 }}>
          {STATE_LABEL[state]}
        </Typography>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="body2" color="text.secondary">
            {last ? `Last split: ${last.name}` : 'No splits yet'}
          </Trunc>
        </Box>
        <DeltaText ms={lastDelta} width={DELTA_W} />
      </Box>
    </Card>
  );
}

function HistoryRow({ run, selected, onPick }: { run: RunSummary; selected: boolean; onPick: () => void }) {
  return (
    <ButtonBase
      onClick={onPick}
      data-testid={`speedrun-row-${run.id}`}
      aria-label={`Run from ${runDate(run.startedAt)}`}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        width: '100%',
        height: ROW,
        px: 1.5,
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-well)' },
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <Trunc variant="body2" color={selected ? 'text.primary' : 'text.secondary'} sx={{ fontWeight: 700 }}>
          {runDate(run.startedAt)}
        </Trunc>
      </Box>
      <Box sx={{ width: 56, flexShrink: 0, visibility: run.paused ? 'visible' : 'hidden' }}>
        <Chip tone="warn" title="This run was paused">
          Paused
        </Chip>
      </Box>
      <Tooltip title="Splits">
        <Typography
          variant="caption"
          sx={{ width: 28, flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
        >
          {run.splitCount}
        </Typography>
      </Tooltip>
      <Typography variant="body2" component="span" sx={{ fontWeight: 700 }}>
        <TimeText ms={run.totalMs} width={TIME_W} />
      </Typography>
      <Tooltip title="Personal best">
        <StarRounded
          fontSize="small"
          data-testid={`speedrun-pb-${run.id}`}
          sx={{ flexShrink: 0, color: 'var(--ek-good)', visibility: run.pb ? 'visible' : 'hidden' }}
        />
      </Tooltip>
    </ButtonBase>
  );
}

/** One run: its splits with deltas against the personal best, and mark, export and delete. */
function RunCard({
  summary,
  onDelete,
  onExport,
  onMark,
}: {
  summary: RunSummary;
  onDelete: () => void;
  onExport: () => void;
  onMark: (on: boolean) => void;
}) {
  const { data } = usePluginData<RunDetail | null>(PLUGIN, 'run', [summary.id], ['history']);
  const run = data?.run ?? null;
  const reference = data?.reference ?? null;
  const deltas = run ? splitDeltas(run.splits, reference) : [];
  const total = run && reference ? run.totalMs - reference.totalMs : null;
  const hint = summary.pb
    ? 'This run is the personal best of its route'
    : reference
      ? 'Deltas compare against your personal best'
      : 'No personal best to compare against';

  return (
    <Card
      title={runDate(summary.startedAt)}
      hint={hint}
      testId="speedrun-detail"
      actions={
        <>
          <IconAction
            title={summary.marked ? 'Clear the personal best mark' : 'Mark as personal best'}
            onClick={() => onMark(!summary.marked)}
            testId="speedrun-mark"
          >
            {summary.marked ? <StarRounded fontSize="small" /> : <StarBorderRounded fontSize="small" />}
          </IconAction>
          <IconAction title="Export this run" onClick={onExport} testId="speedrun-export">
            <DownloadRounded fontSize="small" />
          </IconAction>
          <IconAction title="Delete" onClick={onDelete} testId="speedrun-delete">
            <DeleteOutlineRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: SPLIT_ROW, px: 1.5 }}>
        <Typography variant="body2" sx={{ flex: 1, fontWeight: 800 }}>
          Total
        </Typography>
        <Box sx={{ width: 56, flexShrink: 0, visibility: summary.paused ? 'visible' : 'hidden' }}>
          <Chip tone="warn" title="This run was paused">
            Paused
          </Chip>
        </Box>
        <Typography variant="body2" component="span" sx={{ display: 'flex', fontWeight: 800 }}>
          <DeltaText ms={total} width={DELTA_W} testId="speedrun-total-delta" />
          <TimeText ms={summary.totalMs} width={TIME_W} testId="speedrun-total" />
        </Typography>
      </Box>
      <Box sx={{ height: SPLITS_HEIGHT, overflowY: 'auto', mt: 1 }} data-testid="speedrun-detail-splits">
        {run && run.splits.length === 0 && <Empty>This run has no splits.</Empty>}
        {run?.splits.map((s, i) => (
          <Box
            key={i}
            data-testid={`speedrun-detail-split-${i + 1}`}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              height: SPLIT_ROW,
              px: 1.5,
              borderRadius: 'var(--ek-r-inner)',
              '&:hover': { bgcolor: 'var(--ek-well)' },
            }}
          >
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ width: 24, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}
            >
              {i + 1}
            </Typography>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="body2">{s.name}</Trunc>
            </Box>
            <Typography variant="body2" component="span" sx={{ display: 'flex' }}>
              <DeltaText ms={deltas[i] ?? null} width={DELTA_W} />
              <TimeText ms={s.elapsed} width={TIME_W} />
            </Typography>
          </Box>
        ))}
      </Box>
    </Card>
  );
}

/** Shows one run or every run as JSON or CSV text with Copy and a download link. */
function ExportDialog({
  open,
  id,
  run,
  onClose,
}: {
  open: boolean;
  id: string | null;
  run: RunSummary | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} slotProps={dialogPaper}>
      <Box sx={{ width: 560 }} data-testid="speedrun-export-dialog">
        <DialogHead title={id === null ? 'Export all runs' : 'Export run'} onClose={onClose} />
        {open && <ExportBody id={id} run={run} />}
      </Box>
    </Dialog>
  );
}

function ExportBody({ id, run }: { id: string | null; run: RunSummary | null }) {
  const [format, setFormat] = useState<ExportFormat>('json');
  const [copied, setCopied] = useState(false);
  const { data } = usePluginData<string>(PLUGIN, 'export', [id, format], ['history']);
  const body = data ?? '';
  const href = `data:${format === 'csv' ? 'text/csv' : 'application/json'};charset=utf-8,${encodeURIComponent(body)}`;

  const copy = () => {
    void navigator.clipboard?.writeText(body).then(() => setCopied(true));
  };

  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
        <Select
          value={format}
          options={FORMATS}
          onChange={(v) => {
            setFormat(v === 'csv' ? 'csv' : 'json');
            setCopied(false);
          }}
          width={140}
          testId="speedrun-export-format"
        />
      </Box>
      <TextField
        value={body}
        multiline
        minRows={14}
        maxRows={14}
        fullWidth
        slotProps={{
          htmlInput: {
            readOnly: true,
            spellCheck: false,
            'data-testid': 'speedrun-export-text',
            style: { fontFamily: 'var(--ek-mono)', fontSize: 12 },
          },
        }}
      />
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2 }}>
        <Button
          variant="outlined"
          onClick={copy}
          startIcon={copied ? <CheckRounded /> : <ContentCopyRounded />}
          sx={{ width: 112 }}
          data-testid="speedrun-copy"
        >
          Copy
        </Button>
        <Button
          variant="contained"
          component="a"
          href={href}
          download={exportName(run, format)}
          startIcon={<DownloadRounded />}
          data-testid="speedrun-download"
        >
          Download
        </Button>
      </Box>
    </>
  );
}
