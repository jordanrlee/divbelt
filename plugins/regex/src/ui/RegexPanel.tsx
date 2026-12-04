import CloseRounded from '@mui/icons-material/CloseRounded';
import ContentPasteGoRounded from '@mui/icons-material/ContentPasteGoRounded';
import DensityMediumRounded from '@mui/icons-material/DensityMediumRounded';
import DensitySmallRounded from '@mui/icons-material/DensitySmallRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { Chip, Empty, IconAction, invoke, Select, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { checkLength } from '../shared/compose';
import { activePreset, type PresetState } from '../shared/presets';
import type { ViewState } from '../shared/types';
import { PLUGIN, useSlotHotkeys } from './common';

/** The overlay list of the active preset's slots, each with its hotkey and an Apply button. */
export function RegexPanel({ close }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const { data: state, error } = usePluginData<PresetState>(PLUGIN, 'state', [], ['changed']);
  const view = usePluginData<ViewState>(PLUGIN, 'view', [], ['view']);
  const compact = view.data?.compact ?? false;
  const hotkey = useSlotHotkeys();
  const preset = state ? activePreset(state) : null;

  const apply = async (index: number) => {
    await invoke('overlay:focus-game');
    await api.invoke('apply', index);
  };

  return (
    <Box
      data-testid="regex-panel"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        p: 1.5,
        gap: 1,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minHeight: 40 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {state && (
            <Select
              value={state.activeId}
              options={state.presets.map((p) => ({ value: p.id, label: p.name }))}
              onChange={(id) => void api.invoke('activate', id)}
              width={200}
              testId="regex-panel-preset"
            />
          )}
        </Box>
        <IconAction
          title={compact ? 'Full view' : 'Compact view'}
          onClick={() => void api.invoke('set-compact', !compact)}
          testId="regex-compact"
        >
          {compact ? <DensityMediumRounded fontSize="small" /> : <DensitySmallRounded fontSize="small" />}
        </IconAction>
        <IconAction title="Close" onClick={close} testId="regex-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>

      {error && (
        <Typography variant="body2" sx={{ color: 'var(--ek-crit)' }}>
          {error}
        </Typography>
      )}
      {!preset && !error && <Empty>Loading presets</Empty>}

      {preset && (
        <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }} data-testid="regex-slots">
          {preset.slots.map((slot, i) => {
            const empty = !slot.regex.trim();
            const len = checkLength(slot.regex.trim());
            const key = hotkey(i);
            return (
              <Box
                key={i}
                data-testid={`regex-slot-${i + 1}`}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  height: compact ? 32 : 52,
                  px: 1,
                  borderRadius: 'var(--ek-r-inner)',
                  '&:nth-of-type(odd)': { bgcolor: 'var(--ek-well)' },
                }}
              >
                <Typography
                  variant="caption"
                  sx={{ width: 16, textAlign: 'center', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                >
                  {i + 1}
                </Typography>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc
                    variant="body2"
                    color={empty ? 'text.secondary' : undefined}
                    sx={{ fontWeight: 700 }}
                  >
                    {empty ? 'Empty slot' : slot.label || `Slot ${i + 1}`}
                  </Trunc>
                  {!compact && (
                    <Trunc variant="caption" sx={{ fontFamily: 'var(--ek-mono)' }}>
                      {slot.regex.trim() || ' '}
                    </Trunc>
                  )}
                </Box>
                <Box sx={{ width: 64, display: 'flex', justifyContent: 'flex-end' }}>
                  <Box
                    data-testid={`regex-over-${i + 1}`}
                    sx={{ visibility: len.over ? 'visible' : 'hidden' }}
                  >
                    <Chip tone="crit" title={`Longer than the ${len.limit} character search limit`}>
                      {String(len.length)}
                    </Chip>
                  </Box>
                </Box>
                <Typography
                  variant="caption"
                  noWrap
                  sx={{ width: 56, textAlign: 'right', color: 'text.secondary', fontWeight: 700 }}
                >
                  {key ?? ''}
                </Typography>
                <IconAction
                  title={empty ? 'Empty slot' : 'Paste into the game search'}
                  onClick={() => void apply(i)}
                  disabled={empty}
                  testId={`regex-apply-${i + 1}`}
                >
                  <ContentPasteGoRounded fontSize="small" />
                </IconAction>
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
}
