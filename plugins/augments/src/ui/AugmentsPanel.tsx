import CloseRounded from '@mui/icons-material/CloseRounded';
import ContentPasteRounded from '@mui/icons-material/ContentPasteRounded';
import { Box, Tooltip, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, TextInput, Trunc } from '@divbelt/ui';
import {
  AugmentList,
  costText,
  Dim,
  FamilyTabs,
  PriceSlot,
  SlotControls,
  SocketStrip,
  StatSelect,
  StatusLine,
  useAugments,
  usePlanner,
} from './parts';

const HEADER = 48;
const ROW = 48;
const FOOT = 52;

/** The socket planner over the game: sockets, the fitting augments and the plan total. */
export function AugmentsPanel({ close }: PanelProps) {
  const { api, data } = useAugments();
  const planner = usePlanner(data);
  const totals = data?.totals;

  return (
    <Box
      data-testid="aug-panel"
      onKeyDown={(e) => {
        // keys from menus in a portal bubble here too; only the panel's own elements count
        if (e.key !== 'Escape' || !e.currentTarget.contains(e.target as Node)) return;
        if (planner.query) planner.setQuery('');
        else close();
      }}
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', fontSize: 14 }}
    >
      <Box
        sx={{
          height: HEADER,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 0.5,
          pl: 1,
          pr: 0.5,
          bgcolor: 'var(--ek-well)',
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <SlotControls data={data} selectWidth={168} />
        </Box>
        <IconAction
          title="Plan the item on the clipboard"
          onClick={() => void api.invoke('paste-item')}
          testId="aug-paste"
        >
          <ContentPasteRounded fontSize="small" />
        </IconAction>
        <IconAction title="Close" onClick={close} testId="aug-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      <Box sx={{ px: 1.25, pt: 0.75, flexShrink: 0 }}>
        <Box sx={{ height: 20, display: 'flex', alignItems: 'center', minWidth: 0 }}>
          <Trunc variant="caption" color="text.secondary">
            {data?.plan.item
              ? [data.plan.item.name, data.plan.item.baseType].filter(Boolean).join(', ')
              : 'Pick the item type, or copy an item and paste it here'}
          </Trunc>
        </Box>
        <SocketStrip data={data} planner={planner} size={36} />
        <StatusLine data={data} />
        <FamilyTabs planner={planner} compact />
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', height: 48 }}>
          <TextInput
            value={planner.query}
            onChange={planner.setQuery}
            placeholder="Search names and effects"
            width="100%"
            testId="aug-search"
          />
          <Box sx={{ flexShrink: 0 }}>
            <StatSelect planner={planner} width={140} />
          </Box>
        </Box>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 0.5, py: 0.5 }} data-testid="aug-panel-list">
        {data?.problem ? (
          <Dim>{data.problem}</Dim>
        ) : (
          <AugmentList
            data={data}
            planner={planner}
            rowHeight={ROW}
            showLevel={false}
            empty={<Dim>{data ? 'No augment matches.' : 'Loading'}</Dim>}
          />
        )}
      </Box>
      <Box
        sx={{
          height: FOOT,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 1.25,
          bgcolor: 'var(--ek-well)',
        }}
      >
        <Tooltip
          placement="top-start"
          title={
            totals?.lines.length ? (
              <Box>
                {totals.lines.map((l, i) => (
                  <Box key={i}>{l}</Box>
                ))}
              </Box>
            ) : (
              ''
            )
          }
        >
          <Box sx={{ flex: 1, minWidth: 0 }} data-testid="aug-panel-totals">
            <Typography variant="body2" noWrap sx={{ fontWeight: 700, color: 'var(--ek-item-rune)' }}>
              {totals?.lines.length ? totals.lines.join(', ') : ' '}
            </Typography>
            <Typography variant="caption" component="div" noWrap sx={{ color: 'text.secondary' }}>
              {data ? costText(data) : ' '}
            </Typography>
          </Box>
        </Tooltip>
        <Box sx={{ visibility: totals?.filled ? 'visible' : 'hidden' }}>
          <PriceSlot price={totals?.cost ?? null} width={72} testId="aug-panel-cost" />
        </Box>
      </Box>
    </Box>
  );
}
