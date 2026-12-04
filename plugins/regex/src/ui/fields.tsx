import { Box, Checkbox, FormControlLabel, InputBase, Tooltip, Typography } from '@mui/material';
import { Label, Select, TextInput } from '@divbelt/ui';
import type { ReactNode } from 'react';
import type { Rarity } from '../shared/builders';
import type { MatchMode } from '../shared/compose';

/** A small whole-number box; empty means no minimum. */
export function MinInput({
  value,
  onChange,
  label,
  hidden,
  testId,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  label: string;
  hidden?: boolean;
  testId?: string;
}) {
  return (
    <Tooltip title={label}>
      <InputBase
        value={value ?? ''}
        onChange={(e) => {
          const raw = e.target.value.replace(/\D/g, '').slice(0, 4);
          onChange(raw === '' ? null : Number(raw));
        }}
        inputProps={{ inputMode: 'numeric', 'aria-label': label, 'data-testid': testId }}
        placeholder="min"
        sx={{
          width: 56,
          height: 26,
          px: 1,
          flexShrink: 0,
          fontSize: 13,
          bgcolor: 'var(--ek-control)',
          borderRadius: '8px',
          visibility: hidden ? 'hidden' : 'visible',
          '& input': { textAlign: 'right', p: 0 },
        }}
      />
    </Tooltip>
  );
}

const RARITIES: Array<[keyof Rarity, string]> = [
  ['normal', 'Normal'],
  ['magic', 'Magic'],
  ['rare', 'Rare'],
  ['unique', 'Unique'],
];

/** Rarity checkboxes; none checked means any rarity. */
export function RarityPicker({
  value,
  onChange,
  without = [],
}: {
  value: Rarity;
  onChange: (v: Rarity) => void;
  without?: Array<keyof Rarity>;
}) {
  return (
    <Field label="Rarity">
      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1 }}>
        {RARITIES.filter(([k]) => !without.includes(k)).map(([k, label]) => (
          <Check key={k} label={label} checked={value[k]} onChange={(v) => onChange({ ...value, [k]: v })} />
        ))}
      </Box>
    </Field>
  );
}

export function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <FormControlLabel
      control={<Checkbox size="small" checked={checked} onChange={(_e, v) => onChange(v)} />}
      label={<Typography variant="body2">{label}</Typography>}
      sx={{ mr: 1, height: 32 }}
    />
  );
}

const MODES = [
  { value: 'any', label: 'Match any' },
  { value: 'all', label: 'Match all' },
];

export function ModeSelect({
  value,
  onChange,
  testId,
}: {
  value: MatchMode;
  onChange: (v: MatchMode) => void;
  testId?: string;
}) {
  return (
    <Select
      value={value}
      options={MODES}
      onChange={(v) => onChange(v === 'all' ? 'all' : 'any')}
      width={160}
      testId={testId}
    />
  );
}

/** A labelled group inside a builder. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box>
      <Label>{label}</Label>
      {children}
    </Box>
  );
}

export function ExtraText({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Extra search text, added as typed">
      <TextInput
        value={value}
        onChange={onChange}
        width="100%"
        placeholder={'"!corr"'}
        maxLength={250}
        testId="regex-extra"
      />
    </Field>
  );
}
