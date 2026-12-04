import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import KeyboardDoubleArrowDownRounded from '@mui/icons-material/KeyboardDoubleArrowDownRounded';
import KeyboardDoubleArrowRightRounded from '@mui/icons-material/KeyboardDoubleArrowRightRounded';
import { Box, Button, Typography } from '@mui/material';
import type { Rect } from '@divbelt/core';
import { IconAction, Trunc } from '@divbelt/ui';
import type { ReactNode } from 'react';
import { tabLabel, type Size, type TabType } from '../shared/types';

export interface Nudge {
  dx: number;
  dy: number;
  /** True changes the size instead of the position. */
  size: boolean;
}

const BAR_W = 272;
const BAR_H = 360;
const GAP = 16;
const ROW = 36;

/** Places the bar to the right of the area, else to its left, always inside the window. */
export function barPlace(area: Rect, size: Size): { left: number; top: number } {
  const right = area.x + area.width + GAP;
  const leftSide = area.x - BAR_W - GAP;
  const left =
    right + BAR_W <= size.width - GAP
      ? right
      : leftSide >= GAP
        ? leftSide
        : Math.max(GAP, size.width - BAR_W - GAP);
  const top = Math.max(GAP, Math.min(area.y, size.height - BAR_H - GAP));
  return { left, top };
}

const num = (v: number) => String(Math.round(v));

function Bar({
  area,
  size,
  testId,
  children,
}: {
  area: Rect;
  size: Size;
  testId: string;
  children: ReactNode;
}) {
  const at = barPlace(area, size);
  return (
    <Box
      data-ek-hit
      data-testid={testId}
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
      {children}
    </Box>
  );
}

function Head({ title, sub }: { title: string; sub: string }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Trunc variant="body2" sx={{ fontWeight: 800 }}>
        {title}
      </Trunc>
      <Typography
        variant="caption"
        component="div"
        sx={{ color: 'text.secondary', lineHeight: 1.4, height: 34 }}
      >
        {sub}
      </Typography>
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

/** A label and four arrow buttons that move or resize by one px. */
function NudgeRow({
  label,
  size,
  onNudge,
  disabled,
  testId,
}: {
  label: string;
  size: boolean;
  onNudge: (n: Nudge) => void;
  disabled?: boolean;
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
      <IconAction title={titles[0]!} onClick={go(-1, 0)} disabled={disabled} testId={`${testId}-left`}>
        <ArrowBackRounded fontSize="small" />
      </IconAction>
      <IconAction title={titles[1]!} onClick={go(1, 0)} disabled={disabled} testId={`${testId}-right`}>
        <ArrowForwardRounded fontSize="small" />
      </IconAction>
      <IconAction title={titles[2]!} onClick={go(0, -1)} disabled={disabled} testId={`${testId}-up`}>
        <ArrowUpwardRounded fontSize="small" />
      </IconAction>
      <IconAction title={titles[3]!} onClick={go(0, 1)} disabled={disabled} testId={`${testId}-down`}>
        <ArrowDownwardRounded fontSize="small" />
      </IconAction>
    </Box>
  );
}

const KEYS = 'Arrow keys move by 1 px, Shift by 10 px. Hold Ctrl to resize.';

/** The calibration controls beside the tab area. */
export function CalibrateBar({
  area,
  size,
  calibrated,
  onNudge,
  onReset,
  onDone,
}: {
  area: Rect;
  size: Size;
  calibrated: boolean;
  onNudge: (n: Nudge) => void;
  onReset: () => void;
  onDone: () => void;
}) {
  return (
    <Bar area={area} size={size} testId="stash-calibrate-bar">
      <Head title="Calibrate the grid" sub="Drag the corners onto the stash grid. Drag inside to move it." />
      <Value label="Position" value={`${num(area.x)}, ${num(area.y)}`} testId="stash-calibrate-position" />
      <Value label="Size" value={`${num(area.width)} x ${num(area.height)}`} testId="stash-calibrate-size" />
      <NudgeRow label="Move" size={false} onNudge={onNudge} testId="stash-move" />
      <NudgeRow label="Size" size onNudge={onNudge} testId="stash-size" />
      <Typography
        variant="caption"
        component="div"
        sx={{ color: 'text.secondary', lineHeight: 1.4, height: 34 }}
      >
        {KEYS}
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', pt: 0.5 }}>
        <Button
          variant="outlined"
          onClick={onReset}
          disabled={!calibrated}
          data-testid="stash-calibrate-reset"
        >
          Reset
        </Button>
        <Button variant="contained" onClick={onDone} data-testid="stash-calibrate-done">
          Done
        </Button>
      </Box>
    </Bar>
  );
}

/** The slot editing controls beside the tab area. */
export function SlotsBar({
  area,
  size,
  tab,
  count,
  selected,
  onNudge,
  onDuplicate,
  onDelete,
  onDone,
}: {
  area: Rect;
  size: Size;
  tab: TabType;
  count: number;
  selected: number;
  onNudge: (n: Nudge) => void;
  onDuplicate: (dir: 'right' | 'down') => void;
  onDelete: () => void;
  onDone: () => void;
}) {
  const none = selected < 0;
  return (
    <Bar area={area} size={size} testId="stash-slots-bar">
      <Head
        title={`Slots of the ${tabLabel(tab).toLowerCase()}`}
        sub="Drag on the tab to add a slot. Drag a slot to move it."
      />
      <Value label="Slots" value={String(count)} testId="stash-slots-count" />
      <Value label="Picked" value={none ? 'None' : `Slot ${selected + 1}`} testId="stash-slots-picked" />
      <NudgeRow label="Move" size={false} onNudge={onNudge} disabled={none} testId="stash-slot-move" />
      <NudgeRow label="Size" size onNudge={onNudge} disabled={none} testId="stash-slot-size" />
      <Box sx={{ display: 'flex', alignItems: 'center', height: ROW, gap: 0.25 }}>
        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, flex: 1 }}>
          Picked slot
        </Typography>
        <IconAction
          title="Copy to the right"
          onClick={() => onDuplicate('right')}
          disabled={none}
          testId="stash-slot-copy-right"
        >
          <KeyboardDoubleArrowRightRounded fontSize="small" />
        </IconAction>
        <IconAction
          title="Copy below"
          onClick={() => onDuplicate('down')}
          disabled={none}
          testId="stash-slot-copy-down"
        >
          <KeyboardDoubleArrowDownRounded fontSize="small" />
        </IconAction>
        <IconAction title="Delete" onClick={onDelete} disabled={none} testId="stash-slot-delete">
          <DeleteOutlineRounded fontSize="small" />
        </IconAction>
      </Box>
      <Typography
        variant="caption"
        component="div"
        sx={{ color: 'text.secondary', lineHeight: 1.4, height: 34 }}
      >
        {KEYS}
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', pt: 0.5 }}>
        <Button variant="contained" onClick={onDone} data-testid="stash-slots-done">
          Done
        </Button>
      </Box>
    </Bar>
  );
}
