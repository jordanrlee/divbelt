import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Trunc, usePluginData, useSettings } from '@divbelt/ui';
import { DEFAULT_SETTINGS, type Bone, type Omen, type ScanView } from '../shared/types';
import { boneOptions, Choices, ESTIMATE_NOTE, itemLine, omenOptions, PLUGIN, Segmented } from './parts';

/** The scan result over the game: item line, bone and omen, the three choices. Only the controls take the mouse. */
export function ResultPanel({ close }: PanelProps) {
  const { data: view } = usePluginData<ScanView>(PLUGIN, 'view', [], ['scan']);
  const [settings, set] = useSettings(PLUGIN);
  const bone = (view?.bone ?? DEFAULT_SETTINGS.bone) as Bone;
  const omen = (view?.omen ?? DEFAULT_SETTINGS.omen) as Omen;
  const showTags = typeof settings?.showTags === 'boolean' ? settings.showTags : DEFAULT_SETTINGS.showTags;
  const ok = view?.status === 'ok';
  const warning = ok ? (view.warning ?? '') : '';

  return (
    <Box
      data-testid="wos-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', px: 1.5, pb: 1.5, gap: 0.75 }}
    >
      <Box sx={{ height: 32, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1, fontWeight: 700 }} noWrap>
          Well of Souls
        </Typography>
        <Box data-ek-hit sx={{ display: 'flex', flexShrink: 0 }}>
          <IconAction title="Close" onClick={close} testId="wos-close">
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
      </Box>
      <Box sx={{ height: 20, flexShrink: 0 }} data-testid="wos-item">
        <Trunc variant="caption" color="text.secondary">
          {ok ? itemLine(view) : ''}
        </Trunc>
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, flexShrink: 0 }}>
        <Box data-ek-hit sx={{ display: 'flex', alignSelf: 'flex-start' }}>
          <Segmented
            label="Bone"
            testId="wos-bone"
            value={bone}
            options={boneOptions(view?.bonePart === 'Cranium')}
            onChange={(v) => void set('bone', v)}
          />
        </Box>
        <Box data-ek-hit sx={{ display: 'flex', alignSelf: 'flex-start' }}>
          <Segmented
            label="Omen"
            testId="wos-omen"
            value={omen}
            options={omenOptions}
            onChange={(v) => void set('omen', v)}
          />
        </Box>
      </Box>
      <Choices view={view} showTags={showTags} />
      <Box
        sx={{ height: 34, flexShrink: 0, visibility: warning ? 'visible' : 'hidden' }}
        data-testid="wos-warning"
      >
        <Trunc variant="caption" lines={2} color="var(--ek-warn)" sx={{ lineHeight: '17px' }}>
          {warning || ' '}
        </Trunc>
      </Box>
      <Box sx={{ height: 20, flexShrink: 0 }} data-testid="wos-note">
        <Trunc variant="caption" color="text.secondary">
          {ESTIMATE_NOTE}
        </Trunc>
      </Box>
    </Box>
  );
}
