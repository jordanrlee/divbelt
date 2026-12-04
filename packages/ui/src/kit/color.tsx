import { Box, Button, Popover, Tooltip, Typography } from '@mui/material';
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { hexColor, hexToHsv, hsvToHex, type Hsv } from '@divbelt/core';
import { ITEM, PICKER, SEVERITY } from '../theme/tokens';

/** A named color offered as a one-click choice in the picker. */
export interface ColorPreset {
  name: string;
  hex: string;
}

/** The game's rarity colors and the app's status colors. */
export const COLOR_PRESETS: readonly ColorPreset[] = [
  { name: 'Normal', hex: ITEM.normal },
  { name: 'Magic', hex: ITEM.magic },
  { name: 'Rare', hex: ITEM.rare },
  { name: 'Unique', hex: ITEM.unique },
  { name: 'Gem', hex: ITEM.gem },
  { name: 'Currency', hex: ITEM.currency },
  { name: 'Rune', hex: ITEM.rune },
  { name: 'Desecrated', hex: ITEM.desecrated },
  { name: 'Corrupted', hex: ITEM.corrupted },
  { name: 'Good', hex: SEVERITY.good },
  { name: 'Warning', hex: SEVERITY.warn },
  { name: 'Danger', hex: SEVERITY.crit },
].map((p) => ({ name: p.name, hex: p.hex.toUpperCase() }));

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Pointer drag inside an element; calls back with 0..1 fractions on press and on every move. */
const drag = (on: (x: number, y: number) => void) => (e: PointerEvent<HTMLDivElement>) => {
  const el = e.currentTarget;
  const at = (ev: { clientX: number; clientY: number }) => {
    const r = el.getBoundingClientRect();
    on(clamp((ev.clientX - r.left) / (r.width || 1)), clamp((ev.clientY - r.top) / (r.height || 1)));
  };
  at(e);
  el.setPointerCapture?.(e.pointerId);
  const move = (ev: globalThis.PointerEvent) => at(ev);
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
};

const thumb = {
  position: 'absolute',
  width: 14,
  height: 14,
  borderRadius: '50%',
  border: `2px solid ${PICKER.white}`,
  boxShadow: '0 0 0 1px rgba(0,0,0,0.6)',
  transform: 'translate(-50%, -50%)',
  pointerEvents: 'none',
} as const;

const focusRing = { outline: 'none', '&:focus-visible': { boxShadow: '0 0 0 2px var(--ek-bone)' } } as const;

/** Hex text box: takes 3 or 6 hex digits; a bad value goes back on blur. */
function HexBox({
  value,
  onChange,
  testId,
}: {
  value: string;
  onChange: (v: string) => void;
  testId?: string;
}) {
  const [text, setText] = useState(value.slice(1));
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(value.slice(1));
  }
  const bad = hexColor(text) === null;
  const keep = () => {
    const h = hexColor(text);
    if (h) onChange(h);
    setText((h ?? value).slice(1));
  };
  return (
    <Box
      component="label"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.5,
        height: 32,
        px: 1.25,
        width: 112,
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: 'var(--ek-well)',
        border: '1px solid',
        borderColor: bad ? 'error.main' : 'var(--ek-line)',
        '&:focus-within': { borderColor: bad ? 'error.main' : 'var(--ek-bone)' },
      }}
    >
      <Typography variant="body2" color="text.secondary" component="span">
        #
      </Typography>
      <Box
        component="input"
        value={text}
        maxLength={7}
        spellCheck={false}
        aria-label="Hex color"
        aria-invalid={bad}
        data-testid={testId}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
          const v = e.target.value.replace(/[^0-9a-fA-F#]/g, '').replace(/^#/, '');
          setText(v);
          const h = hexColor(v);
          if (h) onChange(h);
        }}
        onBlur={keep}
        onKeyDown={(e: KeyboardEvent) => e.key === 'Enter' && keep()}
        sx={{
          flex: 1,
          minWidth: 0,
          border: 0,
          outline: 'none',
          bgcolor: 'transparent',
          color: 'text.primary',
          font: 'inherit',
          fontSize: 14,
          fontVariantNumeric: 'tabular-nums',
          textTransform: 'uppercase',
        }}
      />
    </Box>
  );
}

/**
 * A color picker in a popover: saturation and brightness square, hue slider, presets and a hex box.
 * Nothing is chosen until Save; Escape, a click outside and Cancel close it unchanged.
 */
export function ColorPicker({
  anchor,
  open,
  value,
  title = 'Color',
  presets = COLOR_PRESETS,
  onSave,
  onClose,
  onClosed,
  testId,
}: {
  anchor: HTMLElement | null;
  open: boolean;
  value: string;
  title?: string;
  presets?: readonly ColorPreset[];
  onSave: (hex: string) => void;
  onClose: () => void;
  /** Runs once the picker has fully closed; with it, the caller owns focus: none is trapped or restored. */
  onClosed?: () => void;
  testId?: string;
}) {
  const start = hexColor(value) ?? PICKER.white;
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(start));
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    // each opening starts from the current value
    setWasOpen(open);
    if (open) setHsv(hexToHsv(start));
  }
  const pending = hsvToHex(hsv);
  const id = (part: string) => (testId ? `${testId}-${part}` : undefined);

  const svKeys = (e: KeyboardEvent) => {
    const d = e.shiftKey ? 0.1 : 0.02;
    const moves: Record<string, (c: Hsv) => Hsv> = {
      ArrowRight: (c) => ({ ...c, s: clamp(c.s + d) }),
      ArrowLeft: (c) => ({ ...c, s: clamp(c.s - d) }),
      ArrowUp: (c) => ({ ...c, v: clamp(c.v + d) }),
      ArrowDown: (c) => ({ ...c, v: clamp(c.v - d) }),
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    setHsv(move);
  };
  const hueKeys = (e: KeyboardEvent) => {
    const d = (e.shiftKey ? 15 : 3) * (e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1);
    if (!['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    setHsv((c) => ({ ...c, h: Math.max(0, Math.min(359.9, c.h + d)) }));
  };

  return (
    <Popover
      open={open}
      anchorEl={anchor}
      onClose={onClose}
      disableRestoreFocus={onClosed !== undefined}
      disableEnforceFocus={onClosed !== undefined}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{
        transition: { onExited: () => onClosed?.() },
        paper: {
          'data-testid': testId,
          sx: { width: 264, p: 2, mt: 0.75, borderRadius: 'var(--ek-r-panel)' },
        } as object,
      }}
    >
      <Typography variant="h3" sx={{ mb: 1.5 }}>
        {title}
      </Typography>
      <Box
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuenow={Math.round(hsv.s * 100)}
        data-testid={id('sv')}
        onPointerDown={drag((x, y) => setHsv((c) => ({ ...c, s: x, v: 1 - y })))}
        onKeyDown={svKeys}
        sx={{
          position: 'relative',
          height: 148,
          borderRadius: 'var(--ek-r-inner)',
          cursor: 'crosshair',
          touchAction: 'none',
          backgroundColor: hsvToHex({ h: hsv.h, s: 1, v: 1 }),
          backgroundImage:
            'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)',
          ...focusRing,
        }}
      >
        <Box sx={{ ...thumb, left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }} />
      </Box>
      <Box
        role="slider"
        tabIndex={0}
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        data-testid={id('hue')}
        onPointerDown={drag((x) => setHsv((c) => ({ ...c, h: Math.min(359.9, x * 360) })))}
        onKeyDown={hueKeys}
        sx={{
          position: 'relative',
          height: 14,
          mt: 1.5,
          borderRadius: 7,
          cursor: 'pointer',
          touchAction: 'none',
          background: `linear-gradient(to right, ${PICKER.hue.join(', ')})`,
          ...focusRing,
        }}
      >
        <Box sx={{ ...thumb, left: `${(hsv.h / 360) * 100}%`, top: '50%' }} />
      </Box>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1.5, mb: 0.75 }}>
        Game colors
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 0.75 }}>
        {presets.map((p) => (
          <Tooltip key={p.name} title={`${p.name} ${p.hex}`}>
            <Box
              component="button"
              type="button"
              aria-label={p.name}
              aria-pressed={p.hex === pending}
              data-testid={id(`preset-${p.name.toLowerCase()}`)}
              onClick={() => setHsv(hexToHsv(p.hex))}
              sx={{
                height: 26,
                p: 0,
                border: 0,
                borderRadius: '8px',
                cursor: 'pointer',
                bgcolor: p.hex,
                boxShadow:
                  p.hex === pending ? '0 0 0 2px var(--ek-bone)' : 'inset 0 0 0 1px rgba(0,0,0,0.35)',
                ...focusRing,
              }}
            />
          </Tooltip>
        ))}
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1.75 }}>
        <Tooltip title="Before and after">
          <Box
            sx={{
              display: 'flex',
              width: 52,
              height: 32,
              borderRadius: 'var(--ek-r-inner)',
              overflow: 'hidden',
            }}
          >
            <Box sx={{ flex: 1, bgcolor: start }} />
            <Box sx={{ flex: 1, bgcolor: pending }} data-testid={id('pending')} />
          </Box>
        </Tooltip>
        <HexBox value={pending} onChange={(h) => setHsv(hexToHsv(h))} testId={id('hex')} />
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2 }}>
        <Button variant="outlined" onClick={onClose} data-testid={id('cancel')}>
          Cancel
        </Button>
        <Button variant="contained" onClick={() => onSave(pending)} data-testid={id('save')}>
          Save
        </Button>
      </Box>
    </Popover>
  );
}
