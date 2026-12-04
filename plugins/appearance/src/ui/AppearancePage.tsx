import CheckRounded from '@mui/icons-material/CheckRounded';
import { Box, Button, ButtonBase, Switch, Typography } from '@mui/material';
import {
  ACCENT_IDS,
  ACCENT_LABELS,
  allFields,
  APPEARANCE_DEFAULTS,
  APPEARANCE_ID,
  APPEARANCE_LIMITS,
  APPEARANCE_SETTINGS,
  readAppearance,
  type AccentId,
  type Appearance,
} from '@divbelt/core';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  ACCENT_PRESETS,
  Card,
  CardGrid,
  Chip,
  invoke,
  NumberSlider,
  Page,
  RADIUS,
  ResetButton,
  Row,
  Select,
  Toggle,
  useSettings,
} from '@divbelt/ui';
import { useState } from 'react';

const FIELD = Object.fromEntries(allFields(APPEARANCE_SETTINGS).map((f) => [f.key, f]));
const TEXT_SIZES = [
  { value: 'normal', label: 'Normal' },
  { value: 'large', label: 'Large' },
];

const isDefault = (a: Appearance): boolean =>
  (Object.keys(APPEARANCE_DEFAULTS) as Array<keyof Appearance>).every((k) => a[k] === APPEARANCE_DEFAULTS[k]);

/** The appearance page: accent, overlay panel background and size, text size and motion; changes apply at once. */
export function AppearancePage(_props: PageProps) {
  const [values, set] = useSettings(APPEARANCE_ID);
  const a = readAppearance(values);
  const save = (key: keyof Appearance) => (v: unknown) => void set(key, v);
  const row = (key: keyof Appearance) => ({
    label: FIELD[key]!.label,
    hint: FIELD[key]!.hint,
    testId: `appearance-row-${key}`,
  });

  return (
    <Page
      title="Appearance"
      sub="Changes apply at once to the app window and the overlay"
      actions={
        <Box sx={{ visibility: values && !isDefault(a) ? 'visible' : 'hidden' }}>
          <ResetButton onReset={() => void invoke('settings:reset', APPEARANCE_ID)} />
        </Box>
      }
    >
      <CardGrid cols={2}>
        <Card
          title="Accent color"
          hint="Buttons, switches, selection and highlights"
          testId="appearance-accent"
        >
          <Box
            role="radiogroup"
            aria-label="Accent color"
            sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1 }}
          >
            {ACCENT_IDS.map((id) => (
              <Swatch key={id} id={id} selected={a.accent === id} onPick={() => save('accent')(id)} />
            ))}
          </Box>
        </Card>
        <Card title="Preview" hint="How controls look with this accent" testId="appearance-preview">
          <Preview />
        </Card>
        <Card title="Overlay panels" hint="Every panel over the game" testId="appearance-overlay">
          <Row {...row('overlayOpacity')}>
            <NumberSlider
              value={a.overlayOpacity}
              {...APPEARANCE_LIMITS.overlayOpacity}
              unit="%"
              width={180}
              label={FIELD.overlayOpacity!.label}
              testId="appearance-opacity"
              onChange={save('overlayOpacity')}
            />
          </Row>
          <Row {...row('overlayScale')}>
            <NumberSlider
              value={a.overlayScale}
              {...APPEARANCE_LIMITS.overlayScale}
              unit="%"
              width={180}
              label={FIELD.overlayScale!.label}
              testId="appearance-scale"
              onChange={save('overlayScale')}
            />
          </Row>
        </Card>
        <Card title="App window" hint="This window only" testId="appearance-window">
          <Row {...row('textSize')}>
            <Select
              value={a.textSize}
              options={TEXT_SIZES}
              onChange={save('textSize')}
              width={160}
              testId="appearance-text-size"
            />
          </Row>
          <Row {...row('reducedMotion')}>
            <Toggle
              checked={a.reducedMotion}
              onChange={save('reducedMotion')}
              label={FIELD.reducedMotion!.label}
              testId="appearance-motion"
            />
          </Row>
        </Card>
      </CardGrid>
    </Page>
  );
}

/** One accent choice: its color, its name and a check in a fixed slot. */
function Swatch({ id, selected, onPick }: { id: AccentId; selected: boolean; onPick: () => void }) {
  return (
    <ButtonBase
      role="radio"
      aria-checked={selected}
      aria-label={ACCENT_LABELS[id]}
      data-testid={`appearance-accent-${id}`}
      onClick={onPick}
      sx={{
        height: 48,
        px: 1.5,
        gap: 1.25,
        justifyContent: 'flex-start',
        borderRadius: `${RADIUS.control}px`,
        bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-control)',
        color: selected ? 'text.primary' : 'text.secondary',
        '&:hover': { bgcolor: 'var(--ek-obs3)', color: 'text.primary' },
        '&.Mui-focusVisible': { outline: '2px solid var(--ek-ash-dim)', outlineOffset: 2 },
      }}
    >
      <Box
        sx={{ width: 20, height: 20, borderRadius: '50%', flexShrink: 0, bgcolor: ACCENT_PRESETS[id].main }}
      />
      <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0, textAlign: 'left', fontWeight: 700 }}>
        {ACCENT_LABELS[id]}
      </Typography>
      <CheckRounded fontSize="small" sx={{ visibility: selected ? 'visible' : 'hidden' }} />
    </ButtonBase>
  );
}

/** Sample controls in the current accent; they change nothing. */
function Preview() {
  const [on, setOn] = useState(true);
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 40, px: 1.5 }}>
        <Button variant="contained" size="small">
          Search
        </Button>
        <Button variant="outlined" size="small">
          Cancel
        </Button>
        <Box sx={{ flex: 1 }} />
        <Chip tone="accent">Pinned</Chip>
      </Box>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          height: 40,
          px: 1.5,
          borderRadius: `${RADIUS.inner}px`,
          bgcolor: 'action.selected',
        }}
      >
        <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0, fontWeight: 700 }}>
          Selected row
        </Typography>
        <Switch
          edge="end"
          checked={on}
          onChange={(_e, v) => setOn(v)}
          slotProps={{ input: { 'aria-label': 'Sample switch' } }}
        />
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 40, px: 1.5 }}>
        <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0, color: 'var(--ek-accent-light)' }}>
          Highlighted text
        </Typography>
        <Box sx={{ width: 120, height: 6, borderRadius: 3, bgcolor: 'var(--ek-obs4)' }}>
          <Box sx={{ width: '60%', height: '100%', borderRadius: 3, bgcolor: 'primary.main' }} />
        </Box>
      </Box>
    </Box>
  );
}
