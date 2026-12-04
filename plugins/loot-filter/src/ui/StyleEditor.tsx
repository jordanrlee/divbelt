import BlockRounded from '@mui/icons-material/BlockRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import { Box, Button, ButtonBase, Popover, Typography } from '@mui/material';
import { IconAction, NumberSlider, Select, Toggle } from '@divbelt/ui';
import { useState, type ReactNode } from 'react';
import {
  beamOf,
  colorValues,
  cssColor,
  FONT_MAX,
  FONT_MIN,
  ICON_SHAPES,
  ICON_SIZES,
  minimapIconOf,
  NAMED_COLORS,
  parseColor,
  soundOf,
  soundPatch,
  VOLUME_MAX,
  type ColorKeyword,
  type Rgba,
} from '../shared/style';
import type { StylePatch } from '../shared/types';
import { SoundButton, type AlertSound } from './sound';

const ROW = 48;
const LABEL_W = 120;

function EditorRow({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  return (
    <Box data-testid={testId} sx={{ height: ROW, display: 'flex', alignItems: 'center', gap: 1.5 }}>
      <Typography variant="body2" color="text.secondary" noWrap sx={{ width: LABEL_W, flexShrink: 0 }}>
        {label}
      </Typography>
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          justifyContent: 'flex-end',
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

const CHANNELS = ['Red', 'Green', 'Blue', 'Opacity'] as const;

/** A color swatch that opens sliders for red, green, blue and opacity. */
export function ColorSwatch({
  label,
  value,
  onChange,
  testId,
}: {
  label: string;
  value: Rgba | null;
  onChange: (v: Rgba | null) => void;
  testId?: string;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const shown: Rgba = value ?? [128, 128, 128, 255];
  return (
    <>
      <ButtonBase
        aria-label={`${label} color`}
        data-testid={testId}
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={{
          width: 64,
          height: 28,
          borderRadius: '8px',
          bgcolor: 'var(--ek-well)',
          overflow: 'hidden',
          color: 'text.secondary',
          flexShrink: 0,
        }}
      >
        {value ? (
          <Box sx={{ width: '100%', height: '100%' }} style={{ backgroundColor: cssColor(value) }} />
        ) : (
          <BlockRounded sx={{ fontSize: 16 }} />
        )}
      </ButtonBase>
      <Popover
        open={anchor !== null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { borderRadius: 'var(--ek-r-panel)', p: 2, width: 300 } } }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Box
            sx={{ width: 40, height: 24, borderRadius: '6px', bgcolor: 'var(--ek-well)', overflow: 'hidden' }}
          >
            {value && (
              <Box sx={{ width: '100%', height: '100%' }} style={{ backgroundColor: cssColor(value) }} />
            )}
          </Box>
          <Typography variant="body2" sx={{ flex: 1, fontVariantNumeric: 'tabular-nums' }} noWrap>
            {value ? value.join(' ') : 'Not set'}
          </Typography>
          <IconAction title="Close" onClick={() => setAnchor(null)}>
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
        {CHANNELS.map((c, i) => (
          <Box key={c} sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 36 }}>
            <Typography variant="caption" color="text.secondary" sx={{ width: 56 }}>
              {c}
            </Typography>
            <NumberSlider
              value={shown[i]!}
              min={0}
              max={255}
              width={200}
              onChange={(v) => {
                const next = [...shown] as Rgba;
                next[i] = v;
                onChange(next);
              }}
            />
          </Box>
        ))}
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
          <Button
            variant="outlined"
            size="small"
            disabled={!value}
            onClick={() => {
              onChange(null);
              setAnchor(null);
            }}
          >
            Remove
          </Button>
        </Box>
      </Popover>
    </>
  );
}

const COLOR_ROWS: Array<{ keyword: ColorKeyword; label: string }> = [
  { keyword: 'SetTextColor', label: 'Text' },
  { keyword: 'SetBorderColor', label: 'Border' },
  { keyword: 'SetBackgroundColor', label: 'Background' },
];

const SOUND_IDS = Array.from({ length: 16 }, (_v, i) => String(i + 1));
const NONE = 'none';
// keeps the play button's slot when no sound is set
const SILENT: AlertSound = { kind: 'builtin', id: '1', volume: 0, positional: false };
const colorOptions = NAMED_COLORS.map((c) => ({ value: c, label: c }));

/** Edits a label style; every change is a patch where null removes the keyword. */
export function StyleEditor({
  style,
  onPatch,
  testId = 'loot-filter-style',
}: {
  style: Record<string, string[]>;
  onPatch: (p: StylePatch) => void;
  testId?: string;
}) {
  const fontSet = !!style.SetFontSize;
  const font = Number(style.SetFontSize?.[0]) || 32;
  const sound = soundOf(style);
  const icon = minimapIconOf(style);
  const beam = beamOf(style);
  const soundValue = sound === null ? NONE : sound.kind === 'custom' ? 'custom' : sound.id;
  const soundOptions = [
    { value: NONE, label: 'None' },
    ...(sound?.kind === 'custom' ? [{ value: 'custom', label: `File ${sound.file}` }] : []),
    ...SOUND_IDS.map((id) => ({ value: id, label: `Sound ${id}` })),
  ];
  return (
    <Box data-testid={testId}>
      {COLOR_ROWS.map((r) => (
        <EditorRow key={r.keyword} label={r.label}>
          <ColorSwatch
            label={r.label}
            value={parseColor(style[r.keyword])}
            onChange={(c) => onPatch({ [r.keyword]: c ? colorValues(c) : null })}
            testId={`${testId}-${r.keyword}`}
          />
        </EditorRow>
      ))}
      <EditorRow label="Font size">
        <Box sx={{ visibility: fontSet ? 'visible' : 'hidden' }}>
          <IconAction title="Use the game's size" onClick={() => onPatch({ SetFontSize: null })}>
            <ReplayRounded fontSize="small" />
          </IconAction>
        </Box>
        <NumberSlider
          value={font}
          min={FONT_MIN}
          max={FONT_MAX}
          width={220}
          onChange={(v) => onPatch({ SetFontSize: [String(v)] })}
        />
      </EditorRow>
      <EditorRow label="Alert sound">
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, visibility: sound ? 'visible' : 'hidden' }}>
          <SoundButton sound={sound ?? SILENT} testId={`${testId}-play`} />
          <NumberSlider
            value={sound?.volume ?? VOLUME_MAX}
            min={0}
            max={VOLUME_MAX}
            step={10}
            width={160}
            onChange={(v) => sound && onPatch(soundPatch({ ...sound, volume: v }))}
          />
        </Box>
        <Select
          value={soundValue}
          options={soundOptions}
          width={150}
          testId={`${testId}-sound`}
          onChange={(v) => {
            if (v === NONE) onPatch(soundPatch(null));
            else if (v !== 'custom')
              onPatch(
                soundPatch({
                  kind: 'builtin',
                  id: v,
                  volume: sound?.volume ?? VOLUME_MAX,
                  positional: sound?.kind === 'builtin' && sound.positional,
                }),
              );
          }}
        />
      </EditorRow>
      <EditorRow label="Minimap icon">
        <Box sx={{ display: 'flex', gap: 1, visibility: icon ? 'visible' : 'hidden' }}>
          <Select
            value={icon?.color ?? 'White'}
            options={colorOptions}
            width={100}
            onChange={(v) => icon && onPatch({ MinimapIcon: [icon.size, v, icon.shape] })}
          />
          <Select
            value={icon?.shape ?? 'Circle'}
            options={ICON_SHAPES.map((s) => ({ value: s, label: s === 'UpsideDownHouse' ? 'House' : s }))}
            width={110}
            onChange={(v) => icon && onPatch({ MinimapIcon: [icon.size, icon.color, v] })}
          />
        </Box>
        <Select
          value={icon?.size ?? NONE}
          options={[{ value: NONE, label: 'None' }, ...ICON_SIZES]}
          width={100}
          testId={`${testId}-icon`}
          onChange={(v) =>
            onPatch({ MinimapIcon: v === NONE ? null : [v, icon?.color ?? 'White', icon?.shape ?? 'Circle'] })
          }
        />
      </EditorRow>
      <EditorRow label="Beam">
        <Box
          sx={{ display: 'flex', alignItems: 'center', gap: 0.5, visibility: beam ? 'visible' : 'hidden' }}
        >
          <Typography variant="caption" color="text.secondary">
            Short
          </Typography>
          <Toggle
            label="Short beam"
            checked={beam?.temp ?? false}
            onChange={(on) => beam && onPatch({ PlayEffect: on ? [beam.color, 'Temp'] : [beam.color] })}
          />
        </Box>
        <Select
          value={beam?.color ?? NONE}
          options={[{ value: NONE, label: 'None' }, ...colorOptions]}
          width={100}
          testId={`${testId}-beam`}
          onChange={(v) => onPatch({ PlayEffect: v === NONE ? null : beam?.temp ? [v, 'Temp'] : [v] })}
        />
      </EditorRow>
    </Box>
  );
}
