import ClearRounded from '@mui/icons-material/ClearRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ContentPasteRounded from '@mui/icons-material/ContentPasteRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import { Box, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, Empty, IconAction, Label, ModLine, Page, TextInput, Trunc, usePlugin } from '@divbelt/ui';
import { slotById } from '../shared/slots';
import { MAX_COMPARE, type AugmentsState, type AugmentView } from '../shared/types';
import { levelText } from '../shared/view';
import {
  AugmentIcon,
  AugmentList,
  costText,
  FamilyTabs,
  PLUGIN,
  PriceSlot,
  SlotControls,
  SocketStrip,
  StatSelect,
  StatusLine,
  useAugments,
  usePlanner,
  type Planner,
} from './parts';

const LIST_HEIGHT = 520;
const ROW = 56;
const TOTALS_HEIGHT = 228;
const COMPARE_LINES = 6;

/** The Augments page: the socket plan of one item, every augment that fits, and a comparison. */
export function AugmentsPage(_props: PageProps) {
  const { api, data } = useAugments();
  const planner = usePlanner(data);
  const slot = slotById(data?.plan.slot ?? '');

  return (
    <Page
      title="Augments"
      sub="Plan the runes, soul cores and idols for the sockets of an item"
      actions={
        <>
          <IconAction
            title="Plan the item on the clipboard"
            onClick={() => void api.invoke('paste-item')}
            testId="aug-paste"
          >
            <ContentPasteRounded fontSize="small" />
          </IconAction>
          <IconAction
            title="Refresh prices"
            onClick={() => void api.invoke('refresh-prices')}
            testId="aug-refresh"
          >
            <RefreshRounded fontSize="small" />
          </IconAction>
          <IconAction title="Show or hide the augments panel" onClick={() => void api.invoke('toggle-panel')}>
            <VisibilityRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 5fr) minmax(0, 7fr)' },
          alignItems: 'start',
        }}
      >
        <PlanCard data={data} planner={planner} />
        <Card
          title="Augments"
          count={data?.augments.length ?? 0}
          hint={slot ? `Everything that fits a ${slot.label.toLowerCase()}` : 'Loading'}
          testId="aug-list-card"
        >
          <FamilyTabs planner={planner} />
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', height: 52 }}>
            <TextInput
              value={planner.query}
              onChange={planner.setQuery}
              placeholder="Search names and effects"
              width="100%"
              testId="aug-search"
            />
            <Box sx={{ flexShrink: 0 }}>
              <StatSelect planner={planner} width={220} />
            </Box>
          </Box>
          <Box sx={{ height: LIST_HEIGHT, overflowY: 'auto', mt: 0.5 }} data-testid="aug-list">
            <AugmentList
              data={data}
              planner={planner}
              rowHeight={ROW}
              empty={
                <Empty>{data ? (data.problem ?? 'No augment matches.') : 'Game data is loading.'}</Empty>
              }
            />
          </Box>
        </Card>
      </Box>
      <CompareCard data={data} />
    </Page>
  );
}

function PlanCard({ data, planner }: { data: AugmentsState | null; planner: Planner }) {
  const api = usePlugin(PLUGIN);
  const item = data?.plan.item;
  const active = data?.sockets[planner.active] ?? null;
  const totals = data?.totals;
  const title = item ? (item.name ?? item.baseType) : (slotById(data?.plan.slot ?? '')?.label ?? 'Item');
  const hint = item
    ? [item.name ? item.baseType : '', `${item.socketLines.length} socketed lines read`]
        .filter(Boolean)
        .join(', ')
    : 'Pick the item type, or copy an item in the game and paste it';
  return (
    <Card
      title={title}
      hint={hint}
      testId="aug-plan"
      actions={
        <>
          <IconAction
            title="Empty every socket"
            onClick={() => void api.invoke('clear-sockets')}
            disabled={!totals?.filled}
            testId="aug-clear-sockets"
          >
            <RestartAltRounded fontSize="small" />
          </IconAction>
          <Box sx={{ visibility: item ? 'visible' : 'hidden' }}>
            <IconAction
              title="Forget the pasted item"
              onClick={() => void api.invoke('clear-item')}
              testId="aug-clear-item"
            >
              <CloseRounded fontSize="small" />
            </IconAction>
          </Box>
        </>
      }
      foot={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
          <Typography
            variant="body2"
            sx={{ flex: 1, color: 'text.secondary' }}
            noWrap
            data-testid="aug-cost-text"
          >
            {data ? costText(data) : ''}
          </Typography>
          <Box sx={{ visibility: totals?.filled ? 'visible' : 'hidden' }}>
            <PriceSlot price={totals?.cost ?? null} width={96} testId="aug-cost" />
          </Box>
        </Box>
      }
    >
      <SlotControls data={data} />
      <Box sx={{ mt: 1.5 }}>
        <SocketStrip data={data} planner={planner} />
      </Box>
      <Box
        sx={{ height: 44, display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}
        data-testid="aug-active"
      >
        <Typography variant="caption" sx={{ color: 'text.secondary', width: 64, flexShrink: 0 }} noWrap>
          Socket {planner.active + 1}
        </Typography>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc
            variant="body2"
            color={active ? 'var(--ek-item-currency)' : 'text.secondary'}
            sx={{ fontWeight: 700 }}
          >
            {active?.name ?? 'Empty. Click an augment to socket it here.'}
          </Trunc>
        </Box>
        <Box sx={{ visibility: active ? 'visible' : 'hidden' }}>
          <IconAction title="Empty this socket" onClick={() => planner.place(null)} testId="aug-empty-socket">
            <ClearRounded fontSize="small" />
          </IconAction>
        </Box>
      </Box>
      <StatusLine data={data} />
      <Box sx={{ mt: 1 }}>
        <Label>What the sockets grant</Label>
        <Box
          data-testid="aug-totals"
          sx={{
            height: TOTALS_HEIGHT,
            overflowY: 'auto',
            p: 1.5,
            borderRadius: 'var(--ek-r-inner)',
            bgcolor: 'var(--ek-well)',
          }}
        >
          {!totals?.lines.length && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              Nothing yet. Fill a socket to see the total.
            </Typography>
          )}
          {totals?.lines.map((l, i) => (
            <ModLine key={`l${i}`} mod={{ text: l, kind: 'rune' }} />
          ))}
          {!!totals?.bonded.length && (
            <Box sx={{ mt: 1 }}>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }} component="div">
                Bonded
              </Typography>
              {totals.bonded.map((l, i) => (
                <ModLine key={`b${i}`} mod={{ text: l, kind: 'rune' }} dim />
              ))}
            </Box>
          )}
        </Box>
      </Box>
    </Card>
  );
}

function CompareCard({ data }: { data: AugmentsState | null }) {
  const api = usePlugin(PLUGIN);
  const list = data?.compare ?? [];
  const showBonded = data?.settings.showBonded ?? true;
  return (
    <Card
      title="Compare"
      count={list.length}
      hint={`Pick up to ${MAX_COMPARE} augments with the compare button to see them side by side`}
      testId="aug-compare"
    >
      {!list.length ? (
        <Empty>Nothing to compare yet.</Empty>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gap: 1.5,
            gridTemplateColumns: {
              xs: 'repeat(2, minmax(0, 1fr))',
              md: `repeat(${MAX_COMPARE}, minmax(0, 1fr))`,
            },
          }}
        >
          {list.map((v) => (
            <CompareColumn
              key={v.key}
              view={v}
              showBonded={showBonded}
              onRemove={() => void api.invoke('toggle-compare', v.key)}
            />
          ))}
        </Box>
      )}
    </Card>
  );
}

function CompareColumn({
  view,
  showBonded,
  onRemove,
}: {
  view: AugmentView;
  showBonded: boolean;
  onRemove: () => void;
}) {
  const lines = [
    ...view.lines.map((l) => ({ ...l, bonded: false })),
    ...(showBonded ? view.bonded : []).map((l) => ({ ...l, bonded: true })),
  ];
  return (
    <Box
      data-testid={`aug-col-${view.key}`}
      sx={{ p: 1.5, borderRadius: 'var(--ek-r-inner)', bgcolor: 'var(--ek-well)', minWidth: 0 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 36 }}>
        <AugmentIcon view={view} size={32} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="body2" color="var(--ek-item-currency)" sx={{ fontWeight: 700 }}>
            {view.name}
          </Trunc>
        </Box>
        <IconAction title={`Stop comparing ${view.name}`} onClick={onRemove}>
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', height: 28, gap: 1 }}>
        <Typography variant="caption" sx={{ flex: 1, color: 'text.secondary' }} noWrap>
          {[view.kind, levelText(view)].filter(Boolean).join(', ')}
        </Typography>
        <PriceSlot price={view.price} />
      </Box>
      <Box sx={{ height: 20 }}>
        <Trunc variant="caption" color="text.secondary">
          {view.limit ? `Limit ${view.limit}` : 'No limit per item'}
        </Trunc>
      </Box>
      <Box sx={{ height: COMPARE_LINES * 20, overflow: 'hidden', mt: 0.5 }}>
        {lines.slice(0, COMPARE_LINES).map((l, i) => (
          <Trunc
            key={i}
            variant="body2"
            sx={{ lineHeight: '20px' }}
            color={l.bonded ? 'text.secondary' : 'text.primary'}
          >
            {l.bonded ? `Bonded: ${l.text}` : l.text}
          </Trunc>
        ))}
      </Box>
    </Box>
  );
}
