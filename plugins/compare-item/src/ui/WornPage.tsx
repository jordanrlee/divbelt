import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteSweepRounded from '@mui/icons-material/DeleteSweepRounded';
import { Box, Button, Dialog, Typography } from '@mui/material';
import { slotLabel } from '@divbelt/build';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, IconAction, Page, rarityColor, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import { PLUGIN } from '../shared/manifest';
import { PAGE_SLOTS } from '../shared/slots';
import type { SavedWorn } from '../shared/types';
import { itemText } from './ComparePanel';

const ROW = 44;

const savedOn = (at: number): string =>
  new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** The worn items page: the items saved by hand, by slot, with clear and clear all. */
export function WornPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const saved = usePluginData<SavedWorn[]>(PLUGIN, 'saved', [], ['worn-changed']);
  const keys = usePluginData<{ compare: string; save: string }>(PLUGIN, 'hotkeys');
  const build = usePluginData<string | null>(PLUGIN, 'active-build', [], ['worn-changed']);
  const [confirm, setConfirm] = useState(false);
  const list = saved.data ?? [];
  const bySlot = new Map(list.map((s) => [s.slot, s]));
  const save = keys.data?.save ?? 'the save hotkey';

  const clear = async (slot?: string) => {
    await (slot ? api.invoke('clear', slot) : api.invoke('clear-all'));
    saved.reload();
  };

  return (
    <Page
      title="Worn items"
      sub={`Hover an item you wear in the game and press ${save} to save it for its slot.`}
      actions={
        <IconAction
          title="Clear all saved items"
          onClick={() => setConfirm(true)}
          disabled={list.length === 0}
          testId="worn-clear-all"
        >
          <DeleteSweepRounded fontSize="small" />
        </IconAction>
      }
    >
      <Card
        title="Saved worn items"
        count={list.length}
        hint={
          build.data
            ? `The active build ${build.data} is the comparison base unless the settings pick saved items.`
            : 'No build is active, so these items are the comparison base.'
        }
        testId="worn-card"
      >
        <Box>
          {PAGE_SLOTS.map((slot) => {
            const s = bySlot.get(slot);
            return (
              <Box
                key={slot}
                data-testid="worn-row"
                data-slot={slot}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2,
                  height: ROW,
                  px: 1,
                  borderRadius: 'var(--ek-r-inner)',
                  '&:hover': { bgcolor: 'var(--ek-obs2)' },
                }}
              >
                <Typography
                  variant="body2"
                  sx={{ width: 120, flexShrink: 0, color: 'text.secondary' }}
                  noWrap
                >
                  {slotLabel(slot)}
                </Typography>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  {s ? (
                    <Trunc sx={{ fontWeight: 700 }} color={rarityColor(s.item.rarity)}>
                      {itemText(s.item)}
                    </Trunc>
                  ) : (
                    <Typography variant="body2" color="text.secondary" noWrap>
                      Empty
                    </Typography>
                  )}
                </Box>
                <Typography
                  variant="caption"
                  noWrap
                  sx={{ width: 72, flexShrink: 0, textAlign: 'right', color: 'text.secondary' }}
                >
                  {s ? savedOn(s.savedAt) : ''}
                </Typography>
                <Box sx={{ visibility: s ? 'visible' : 'hidden', flexShrink: 0 }}>
                  <IconAction title="Clear" onClick={() => void clear(slot)} testId="worn-clear">
                    <CloseRounded fontSize="small" />
                  </IconAction>
                </Box>
              </Box>
            );
          })}
        </Box>
      </Card>

      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        slotProps={{ paper: { sx: { borderRadius: 'var(--ek-r-panel)', width: 400, p: 2.5 } } }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Typography variant="h3" sx={{ flex: 1 }}>
            Clear all saved items
          </Typography>
          <IconAction title="Close" onClick={() => setConfirm(false)}>
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
        <Trunc color="text.secondary">Remove every saved worn item?</Trunc>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
          <Button variant="outlined" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            data-testid="worn-confirm-clear"
            onClick={() => {
              setConfirm(false);
              void clear();
            }}
          >
            Clear all
          </Button>
        </Box>
      </Dialog>
    </Page>
  );
}
