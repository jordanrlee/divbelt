import AddRounded from '@mui/icons-material/AddRounded';
import ClearRounded from '@mui/icons-material/ClearRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { Box, Button, Dialog, TextField, Typography } from '@mui/material';
import { Card, IconAction, Select, usePlugin } from '@divbelt/ui';
import { useState } from 'react';
import { checkLength } from '../shared/compose';
import { activePreset, LABEL_MAX, NAME_MAX, REGEX_MAX, type PresetState, type Slot } from '../shared/presets';
import { PLUGIN, useSlotHotkeys } from './common';

/** A text field that keeps its own draft and saves on Enter or when it loses focus. */
function DraftField({
  value,
  onSave,
  label,
  maxLength,
  width,
  mono,
  testId,
}: {
  value: string;
  onSave: (v: string) => void;
  label: string;
  maxLength: number;
  width: number | string;
  mono?: boolean;
  testId?: string;
}) {
  const [draft, setDraft] = useState(value);
  const [base, setBase] = useState(value);
  if (value !== base) {
    setBase(value);
    setDraft(value);
  }
  const commit = () => draft !== value && onSave(draft);
  return (
    <TextField
      size="small"
      value={draft}
      placeholder={label}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
      sx={{ width, '& input': mono ? { fontFamily: 'var(--ek-mono)', fontSize: 13 } : {} }}
      slotProps={{ htmlInput: { maxLength, 'aria-label': label, 'data-testid': testId, spellCheck: false } }}
    />
  );
}

/** Preset picker and the eight editable slots of the active preset. */
export function PresetsCard({ state }: { state: PresetState }) {
  const api = usePlugin(PLUGIN);
  const hotkey = useSlotHotkeys();
  const [confirm, setConfirm] = useState(false);
  const preset = activePreset(state);
  const save = (index: number, slot: Slot) => void api.invoke('set-slot', preset.id, index, slot);

  return (
    <Card
      title="Presets"
      hint="The slot hotkeys paste the slots of the active preset"
      testId="regex-presets"
      actions={
        <>
          <Select
            value={state.activeId}
            options={state.presets.map((p) => ({ value: p.id, label: p.name }))}
            onChange={(id) => void api.invoke('activate', id)}
            width={200}
            testId="regex-page-preset"
          />
          <IconAction
            title="New preset"
            onClick={() => void api.invoke('add-preset', `Preset ${state.presets.length + 1}`)}
            testId="regex-add-preset"
          >
            <AddRounded fontSize="small" />
          </IconAction>
          <IconAction
            title="Delete preset"
            onClick={() => setConfirm(true)}
            disabled={state.presets.length <= 1}
            testId="regex-delete-preset"
          >
            <DeleteOutlineRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 44 }}>
          <Typography variant="body2" sx={{ width: 80, fontWeight: 700 }}>
            Name
          </Typography>
          <DraftField
            key={preset.id}
            value={preset.name}
            onSave={(name) => void api.invoke('rename-preset', preset.id, name)}
            label="Preset name"
            maxLength={NAME_MAX}
            width={260}
            testId="regex-preset-name"
          />
        </Box>
        {preset.slots.map((slot, i) => {
          const len = checkLength(slot.regex.trim());
          return (
            <Box
              key={`${preset.id}-${i}`}
              data-testid={`regex-page-slot-${i + 1}`}
              sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 44 }}
            >
              <Typography
                variant="body2"
                noWrap
                sx={{
                  width: 80,
                  color: 'text.secondary',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {hotkey(i) ?? `Slot ${i + 1}`}
              </Typography>
              <DraftField
                value={slot.label}
                onSave={(label) => save(i, { ...slot, label })}
                label={`Label for slot ${i + 1}`}
                maxLength={LABEL_MAX}
                width={200}
              />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <DraftField
                  value={slot.regex}
                  onSave={(regex) => save(i, { ...slot, regex })}
                  label={`Search text for slot ${i + 1}`}
                  maxLength={REGEX_MAX}
                  width="100%"
                  mono
                  testId={`regex-slot-text-${i + 1}`}
                />
              </Box>
              <Typography
                variant="caption"
                sx={{
                  width: 64,
                  textAlign: 'right',
                  fontVariantNumeric: 'tabular-nums',
                  fontWeight: 700,
                  color: len.over ? 'var(--ek-crit)' : 'text.secondary',
                }}
                title={len.over ? `Longer than the ${len.limit} character search limit` : undefined}
              >
                {`${len.length} / ${len.limit}`}
              </Typography>
              <Box sx={{ visibility: slot.label || slot.regex ? 'visible' : 'hidden' }}>
                <IconAction title="Clear slot" onClick={() => save(i, { label: '', regex: '' })}>
                  <ClearRounded fontSize="small" />
                </IconAction>
              </Box>
            </Box>
          );
        })}
      </Box>
      <Dialog open={confirm} onClose={() => setConfirm(false)} aria-labelledby="regex-delete-title">
        <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2, width: 360 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography id="regex-delete-title" variant="h3" sx={{ flex: 1 }} noWrap>
              Delete preset
            </Typography>
            <IconAction title="Close" onClick={() => setConfirm(false)}>
              <CloseRounded fontSize="small" />
            </IconAction>
          </Box>
          <Typography variant="body2">{`"${preset.name}" and its eight slots go away for good.`}</Typography>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
            <Button variant="outlined" size="small" onClick={() => setConfirm(false)}>
              Keep
            </Button>
            <Button
              variant="contained"
              size="small"
              data-testid="regex-confirm-delete"
              onClick={() => {
                setConfirm(false);
                void api.invoke('delete-preset', preset.id);
              }}
            >
              Delete
            </Button>
          </Box>
        </Box>
      </Dialog>
    </Card>
  );
}
