import {
  Box,
  IconButton,
  MenuItem,
  Select as MuiSelect,
  Slider,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { hotkeyFromKeyboardEvent } from '@divbelt/core';
import { useState, type ReactNode } from 'react';
import { invoke } from '../bridge';
import { RADIUS } from '../theme/tokens';
import { Trunc } from './layout';

export interface Option {
  value: string;
  label: string;
}

/** The one dropdown: never a native select. */
export function Select({
  value,
  options,
  onChange,
  width = 220,
  testId,
  disabled,
  placeholder,
}: {
  value: string;
  options: readonly Option[];
  onChange: (v: string) => void;
  /** Pixels, or a CSS length such as "100%" to fill the parent. */
  width?: number | string;
  testId?: string;
  disabled?: boolean;
  /** Dim text shown while no option is picked. */
  placeholder?: string;
}) {
  return (
    <MuiSelect
      size="small"
      value={options.some((o) => o.value === value) ? value : ''}
      onChange={(e) => onChange(String(e.target.value))}
      sx={{ width }}
      displayEmpty
      disabled={disabled}
      inputProps={{ 'data-testid': testId }}
      renderValue={(v) => {
        const label = options.find((o) => o.value === v)?.label;
        return label === undefined && placeholder ? (
          <Typography
            noWrap
            variant="body2"
            sx={{ color: 'text.secondary' }}
            data-testid={testId ? `${testId}-placeholder` : undefined}
          >
            {placeholder}
          </Typography>
        ) : (
          <Typography noWrap variant="body2">
            {label ?? ''}
          </Typography>
        );
      }}
      MenuProps={{ slotProps: { paper: { sx: { maxHeight: 360 } } } }}
    >
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value}>
          {o.label}
        </MenuItem>
      ))}
    </MuiSelect>
  );
}

/** A setting row: label and one-line hint on the left, the control in a fixed slot on the right. */
export function Row({
  label,
  hint,
  children,
  testId,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <Box data-testid={testId} sx={{ display: 'flex', alignItems: 'center', gap: 2, minHeight: 56, py: 0.5 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" sx={{ fontWeight: 700 }}>
          {label}
        </Trunc>
        {hint && <Trunc variant="caption">{hint}</Trunc>}
      </Box>
      <Box sx={{ flexShrink: 0, display: 'flex', justifyContent: 'flex-end', minWidth: 64 }}>{children}</Box>
    </Box>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  testId,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  testId?: string;
  disabled?: boolean;
}) {
  return (
    <Switch
      checked={checked}
      disabled={disabled}
      onChange={(_e, v) => onChange(v)}
      slotProps={{
        input: { 'aria-label': label, ...(testId ? { 'data-testid': testId } : {}) } as Record<
          string,
          string
        >,
      }}
    />
  );
}

/** A slider with its value in a fixed-width slot, so the row never moves while dragging. */
export function NumberSlider({
  value,
  min,
  max,
  step = 1,
  unit = '',
  format,
  onChange,
  width = 220,
  label,
  testId,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  format?: (v: number) => string;
  onChange: (v: number) => void;
  width?: number;
  label?: string;
  testId?: string;
}) {
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, width }}>
      <Slider
        size="small"
        value={shown}
        min={min}
        max={max}
        step={step}
        onChange={(_e, v) => setDraft(v as number)}
        onChangeCommitted={(_e, v) => {
          setDraft(null);
          onChange(v as number);
        }}
        slotProps={{
          input: { 'aria-label': label, ...(testId ? { 'data-testid': testId } : {}) } as Record<
            string,
            string
          >,
        }}
      />
      <Typography
        variant="body2"
        sx={{ width: 48, textAlign: 'right', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}
      >
        {format ? format(shown) : `${shown}${unit}`}
      </Typography>
    </Box>
  );
}

export function TextInput({
  value,
  onChange,
  placeholder,
  width = 260,
  testId,
  maxLength,
  onEnter,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  width?: number | string;
  testId?: string;
  maxLength?: number;
  onEnter?: () => void;
  autoFocus?: boolean;
}) {
  return (
    <TextField
      size="small"
      autoFocus={autoFocus}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && onEnter?.()}
      sx={{ width }}
      slotProps={{ htmlInput: { maxLength, 'data-testid': testId, spellCheck: false } }}
    />
  );
}

/** An icon button that always has a tooltip. */
export function IconAction({
  title,
  onClick,
  children,
  testId,
  disabled,
  size = 'small',
}: {
  title: string;
  onClick: () => void;
  children: ReactNode;
  testId?: string;
  disabled?: boolean;
  size?: 'small' | 'medium';
}) {
  return (
    <Tooltip title={title}>
      <span>
        <IconButton aria-label={title} size={size} onClick={onClick} data-testid={testId} disabled={disabled}>
          {children}
        </IconButton>
      </span>
    </Tooltip>
  );
}

/** Records a hotkey: click, press the keys, done. Global hotkeys pause while it listens. */
export function HotkeyInput({
  value,
  onChange,
  conflict,
  testId,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  conflict?: boolean;
  testId?: string;
}) {
  const [recording, setRecording] = useState(false);
  const stop = () => {
    setRecording(false);
    void invoke('hotkeys:suspend', false);
  };
  return (
    <Box
      role="button"
      tabIndex={0}
      data-testid={testId}
      onClick={() => {
        setRecording(true);
        void invoke('hotkeys:suspend', true);
      }}
      onBlur={() => recording && stop()}
      onKeyDown={(e) => {
        if (!recording) return;
        e.preventDefault();
        if (e.key === 'Escape') return stop();
        if (e.key === 'Backspace' || e.key === 'Delete') {
          onChange(null);
          return stop();
        }
        const hk = hotkeyFromKeyboardEvent(e);
        if (hk) {
          onChange(hk);
          stop();
        }
      }}
      sx={{
        width: 180,
        height: 36,
        px: 1.5,
        display: 'flex',
        alignItems: 'center',
        borderRadius: `${RADIUS.control}px`,
        bgcolor: recording ? 'var(--ek-obs3)' : 'var(--ek-control)',
        border: 1,
        borderColor: 'var(--ek-control-line)',
        color: conflict ? 'var(--ek-crit)' : value ? 'text.primary' : 'text.secondary',
        fontWeight: 700,
        fontSize: 13,
        cursor: 'pointer',
        userSelect: 'none',
        outline: 'none',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
    >
      {recording ? 'Press keys' : (value ?? 'Not set')}
    </Box>
  );
}
