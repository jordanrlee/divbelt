import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Select, usePluginData, usePluginEvent } from '@divbelt/ui';
import { useState } from 'react';
import type { ActionState, Hovered, OddsView } from '../shared/types';
import { PLUGIN, useCall, useCatalog } from './hooks';
import { BasisChip, ItemBlock, OutcomeList } from './parts';

/** Currencies the panel offers first, in this order, when the item can take them. */
const PREFERRED = [
  'exalt',
  'chaos',
  'annul',
  'regal',
  'augment',
  'transmute',
  'alchemy',
  'fracture',
  'divine',
];

const newest = (a: Hovered | null, b: Hovered | null): Hovered | null =>
  !a ? b : !b ? a : a.id >= b.id ? a : b;

/** The hover panel: the copied item and the outcome chances of one currency on it. */
export function OddsPanel({ close }: PanelProps) {
  const catalog = useCatalog();
  const initial = usePluginData<Hovered | null>(PLUGIN, 'hovered');
  const [pushed, setPushed] = useState<Hovered | null>(null);
  usePluginEvent<Hovered>(PLUGIN, 'hovered', setPushed);
  const h = newest(pushed, initial.data);
  const state = h?.snapshot?.state ?? null;
  const states = useCall<ActionState[]>('actions', state ? [state] : null) ?? [];
  const allowed = (catalog?.currencies ?? []).filter(
    (c) => c.group !== 'essence' && states.find((s) => s.id === c.id)?.allowed,
  );
  const [picked, setPicked] = useState('');
  const fallback = PREFERRED.find((id) => allowed.some((c) => c.id === id)) ?? allowed[0]?.id ?? '';
  const action = allowed.some((c) => c.id === picked) ? picked : fallback;
  const odds = useCall<OddsView>('odds', state && action ? [state, { action }] : null);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2, gap: 1.5, minHeight: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="h3" sx={{ flex: 1 }} noWrap>
          Crafting odds
        </Typography>
        <IconAction title="Close" onClick={close} testId="odds-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      {!h || h.status === 'loading' ? (
        <Typography variant="body2" color="text.secondary">
          Reading the item.
        </Typography>
      ) : h.status === 'error' || !h.snapshot ? (
        <Typography variant="body2" color="text.secondary" data-testid="odds-error">
          {h.error}
        </Typography>
      ) : (
        <>
          <ItemBlock view={h.snapshot.view} name={h.name} />
          <Typography
            variant="caption"
            color="text.secondary"
            noWrap
            sx={{ height: 18 }}
            data-testid="odds-unmatched"
          >
            {h.unmatched.length
              ? `${h.unmatched.length} mod line${h.unmatched.length > 1 ? 's' : ''} did not match and are left out.`
              : ''}
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Select
              value={action}
              options={allowed.map((c) => ({ value: c.id, label: c.name }))}
              onChange={setPicked}
              width="100%"
              testId="odds-action"
            />
            <Box sx={{ width: 96, flexShrink: 0, display: 'flex', justifyContent: 'flex-end' }}>
              {odds?.allowed && catalog && (
                <BasisChip estimate={odds.estimate} notes={odds.notes} weightNote={catalog.weightNote} />
              )}
            </Box>
          </Box>
          <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            <OutcomeList odds={action ? odds : null} empty="No currency fits this item." />
          </Box>
        </>
      )}
    </Box>
  );
}
