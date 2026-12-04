import CloseRounded from '@mui/icons-material/CloseRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import VisibilityOffRounded from '@mui/icons-material/VisibilityOffRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import type { LookupResult } from '../shared/types';
import { Ground, LabelPreview, PLUGIN } from './parts';

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 28 }}>
      <Typography variant="body2" color="text.secondary" sx={{ width: 88, flexShrink: 0 }}>
        {label}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc>{value}</Trunc>
      </Box>
    </Box>
  );
}

/** Which rule of the written profile catches the hovered item, with quick show and hide overrides. */
export function LookupPanel({ close }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<LookupResult | null>(PLUGIN, 'lookup', [], ['lookup']);
  const r = data;
  const base = r?.baseType ?? null;
  const vis = r?.override?.visibility ?? null;
  const set = (v: 'Show' | 'Hide' | null) => base && void api.invoke('quick-override', base, v);
  return (
    <Box
      data-testid="loot-filter-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', px: 2, py: 1.5 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 36, flexShrink: 0 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="h4">{r?.name ?? r?.baseType ?? 'Filter rule'}</Trunc>
        </Box>
        <IconAction title="Open the loot filter editor" onClick={() => void api.invoke('open-editor')}>
          <OpenInNewRounded fontSize="small" />
        </IconAction>
        <IconAction title="Close" onClick={close} testId="loot-filter-panel-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      {!r || r.state === 'error' ? (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mt: 2 }}
          data-testid="loot-filter-panel-message"
        >
          {r?.message ?? 'Hover an item and press the hotkey to see its filter rule.'}
        </Typography>
      ) : (
        <>
          <Ground height={64}>
            <LabelPreview
              style={r.style}
              name={r.baseType ?? 'Item'}
              rarity={r.rarity}
              scale={0.6}
              hidden={r.rule?.visibility === 'Hide'}
              testId="loot-filter-panel-preview"
            />
          </Ground>
          <Box sx={{ mt: 1 }}>
            <Fact label="Rule" value={r.rule ? r.rule.label : 'No rule; the game shows it plainly'} />
            <Fact label="Category" value={r.rule?.category ?? 'None'} />
            <Fact
              label="Shown"
              value={r.rule ? `${r.rule.visibility}, line ${r.rule.line} of the managed filter` : 'Show'}
            />
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1, height: 40 }}>
            <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }} noWrap>
              {vis ? `Override: ${vis === 'Hide' ? 'hidden' : 'shown'}` : 'No override for this base'}
            </Typography>
            <Box sx={{ borderRadius: 999, bgcolor: vis === 'Show' ? 'var(--ek-obs3)' : 'transparent' }}>
              <IconAction
                title="Always show this base"
                onClick={() => set('Show')}
                testId="loot-filter-panel-show"
              >
                <VisibilityRounded fontSize="small" />
              </IconAction>
            </Box>
            <Box sx={{ borderRadius: 999, bgcolor: vis === 'Hide' ? 'var(--ek-obs3)' : 'transparent' }}>
              <IconAction title="Hide this base" onClick={() => set('Hide')} testId="loot-filter-panel-hide">
                <VisibilityOffRounded fontSize="small" />
              </IconAction>
            </Box>
            <Box sx={{ visibility: r.override ? 'visible' : 'hidden' }}>
              <IconAction
                title="Remove the override"
                onClick={() => set(null)}
                testId="loot-filter-panel-clear"
              >
                <ReplayRounded fontSize="small" />
              </IconAction>
            </Box>
          </Box>
          <Typography variant="caption" color="text.secondary" noWrap component="div">
            Overrides apply after you write the filter in the editor.
          </Typography>
        </>
      )}
    </Box>
  );
}
