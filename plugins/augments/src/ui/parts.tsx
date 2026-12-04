import AddRounded from '@mui/icons-material/AddRounded';
import CompareArrowsRounded from '@mui/icons-material/CompareArrowsRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import { Box, ButtonBase, Tooltip, Typography } from '@mui/material';
import { IconAction, Price, Select, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useState, type ReactNode } from 'react';
import { SLOTS } from '../shared/slots';
import { MAX_SOCKETS, type AugmentsState, type AugmentView, type PriceText } from '../shared/types';
import {
  FAMILY_TABS,
  familyCounts,
  filterAugments,
  levelText,
  statOptions,
  type FamilyTab,
} from '../shared/view';

export const PLUGIN = 'augments';
const CURRENCY = 'var(--ek-item-currency)';

const SLOT_OPTIONS = SLOTS.map((s) => ({ value: s.id, label: s.label }));

/** The tool state from the main side, reloaded on every change. */
export function useAugments() {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<AugmentsState>(PLUGIN, 'state', [], ['changed']);
  return { api, data };
}

/** The list filters, the active socket, and placing an augment into it. */
export function usePlanner(data: AugmentsState | null) {
  const api = usePlugin(PLUGIN);
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState<FamilyTab>('all');
  const [stat, setStat] = useState('');
  const [active, setActive] = useState(0);
  const [seenLookup, setSeenLookup] = useState(0);
  const sockets = data?.plan.sockets ?? [];
  const at = Math.min(active, Math.max(0, sockets.length - 1));
  const lookup = data?.lookup;

  // a copied augment turns into a search once per request
  if (lookup && lookup.seq !== seenLookup) {
    setSeenLookup(lookup.seq);
    setQuery(lookup.name);
    setFamily('all');
    setStat('');
  }

  const augments = data?.augments ?? [];
  const showBonded = data?.settings.showBonded ?? true;
  const stats = statOptions(augments, showBonded);
  const statKnown = !stat || stats.some((s) => s.shape === stat);
  const list = filterAugments(augments, {
    query,
    family,
    stat: statKnown ? stat : '',
    showBonded,
    sort: data?.settings.sort ?? 'level',
  });

  const place = (key: string | null) => {
    void api.invoke('place', at, key);
    // the next empty socket becomes the target, so a plan fills in order
    if (key === null) return;
    const next = sockets.findIndex((k, i) => i > at && k === null);
    if (next >= 0) setActive(next);
  };

  return {
    query,
    setQuery,
    family,
    setFamily,
    stat: statKnown ? stat : '',
    setStat,
    active: at,
    setActive,
    stats,
    list,
    counts: familyCounts(augments),
    place,
  };
}

export type Planner = ReturnType<typeof usePlanner>;

/** The augment art, or a neutral tile with its first letter while the art is not loaded. */
export function AugmentIcon({ view, size = 32 }: { view: AugmentView | null; size?: number }) {
  if (view?.icon)
    return (
      <Box sx={{ width: size, height: size, flexShrink: 0 }}>
        <img src={view.icon} alt={view.name} width={size} height={size} style={{ objectFit: 'contain' }} />
      </Box>
    );
  return (
    <Box
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: view ? 'var(--ek-obs3)' : 'transparent',
        color: CURRENCY,
        fontSize: Math.round(size * 0.45),
        fontWeight: 800,
      }}
    >
      {view ? view.name.slice(0, 1) : ''}
    </Box>
  );
}

/** A price in a fixed-width slot, or a dim note when it is unknown. */
export function PriceSlot({
  price,
  width = 64,
  testId,
}: {
  price: PriceText | null;
  width?: number;
  testId?: string;
}) {
  return (
    <Box
      data-testid={testId}
      sx={{ width, flexShrink: 0, textAlign: 'right', overflow: 'hidden', whiteSpace: 'nowrap' }}
    >
      {price ? (
        <Price
          amount={price.amount}
          unit={price.unit}
          title={`${Number(price.value.toFixed(4))} ${price.unit}`}
        />
      ) : (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          No price
        </Typography>
      )}
    </Box>
  );
}

/** Every line of an augment in its slot, for tooltips. */
export function AugmentDetail({ view, showBonded }: { view: AugmentView; showBonded: boolean }) {
  return (
    <Box sx={{ maxWidth: 360 }}>
      <Box sx={{ fontWeight: 800 }}>{view.name}</Box>
      {view.lines.map((l, i) => (
        <Box key={`l${i}`}>{l.text}</Box>
      ))}
      {showBonded && view.bonded.length > 0 && (
        <Box sx={{ mt: 0.5, opacity: 0.75 }}>
          {view.bonded.map((l, i) => (
            <Box key={`b${i}`}>Bonded: {l.text}</Box>
          ))}
        </Box>
      )}
      {(view.level || view.limit) && (
        <Box sx={{ mt: 0.5, opacity: 0.75 }}>
          {[levelText(view), view.limit ? `Limit ${view.limit}` : ''].filter(Boolean).join(', ')}
        </Box>
      )}
    </Box>
  );
}

/** The item type select and the socket count stepper. */
export function SlotControls({
  data,
  selectWidth = 200,
}: {
  data: AugmentsState | null;
  selectWidth?: number;
}) {
  const api = usePlugin(PLUGIN);
  const count = data?.plan.sockets.length ?? 1;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
      <Select
        value={data?.plan.slot ?? ''}
        options={SLOT_OPTIONS}
        onChange={(v) => void api.invoke('set-slot', v)}
        width={selectWidth}
        testId="aug-slot"
        disabled={!data}
      />
      <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
        <IconAction
          title="One socket less"
          onClick={() => void api.invoke('set-socket-count', count - 1)}
          disabled={!data || count <= 1}
          testId="aug-socket-less"
        >
          <RemoveRounded fontSize="small" />
        </IconAction>
        <Tooltip title="Sockets">
          <Typography
            data-testid="aug-socket-count"
            variant="body2"
            sx={{ width: 20, textAlign: 'center', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}
          >
            {count}
          </Typography>
        </Tooltip>
        <IconAction
          title="One socket more"
          onClick={() => void api.invoke('set-socket-count', count + 1)}
          disabled={!data || count >= MAX_SOCKETS}
          testId="aug-socket-more"
        >
          <AddRounded fontSize="small" />
        </IconAction>
      </Box>
    </Box>
  );
}

/** One tile per socket; the active one is filled. Right click empties a socket. */
export function SocketStrip({
  data,
  planner,
  size = 44,
}: {
  data: AugmentsState | null;
  planner: Planner;
  size?: number;
}) {
  const api = usePlugin(PLUGIN);
  const sockets = data?.sockets ?? [];
  return (
    <Box
      sx={{ display: 'flex', gap: 0.75, height: size + 8, alignItems: 'center' }}
      data-testid="aug-sockets"
    >
      {sockets.map((v, i) => (
        <Tooltip
          key={i}
          placement="top"
          title={
            v ? <AugmentDetail view={v} showBonded={data?.settings.showBonded ?? true} /> : 'Empty socket'
          }
        >
          <ButtonBase
            data-testid={`aug-socket-${i}`}
            aria-label={`Socket ${i + 1}: ${v?.name ?? 'empty'}`}
            aria-pressed={i === planner.active}
            onClick={() => planner.setActive(i)}
            onContextMenu={(e) => {
              e.preventDefault();
              void api.invoke('place', i, null);
            }}
            sx={{
              width: size + 8,
              height: size + 8,
              borderRadius: 'var(--ek-r-inner)',
              bgcolor: i === planner.active ? 'var(--ek-obs4)' : 'var(--ek-well)',
              '&:hover': { bgcolor: i === planner.active ? 'var(--ek-obs4)' : 'var(--ek-obs3)' },
            }}
          >
            {v ? (
              <AugmentIcon view={v} size={size - 6} />
            ) : (
              <Box
                sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: 'var(--ek-obs4)' }}
                aria-hidden
              />
            )}
          </ButtonBase>
        </Tooltip>
      ))}
    </Box>
  );
}

/** Small text tabs, with counts unless compact; the active one is filled. */
export function FamilyTabs({ planner, compact = false }: { planner: Planner; compact?: boolean }) {
  return (
    <Box sx={{ display: 'flex', gap: 0.5, height: 32, alignItems: 'center', overflow: 'hidden' }}>
      {FAMILY_TABS.map((t) => {
        const on = planner.family === t.id;
        const n = planner.counts[t.id];
        return (
          <ButtonBase
            key={t.id}
            onClick={() => planner.setFamily(t.id)}
            aria-pressed={on}
            data-testid={`aug-tab-${t.id}`}
            sx={{
              height: 28,
              px: compact ? 1 : 1.25,
              flexShrink: 0,
              borderRadius: 'var(--ek-r-inner)',
              fontSize: 13,
              fontWeight: 700,
              color: on ? 'text.primary' : 'text.secondary',
              bgcolor: on ? 'var(--ek-obs3)' : 'transparent',
              '&:hover': { bgcolor: 'var(--ek-obs3)' },
            }}
          >
            {t.label}
            {!compact && (
              <Box
                component="span"
                sx={{
                  ml: 0.75,
                  color: 'text.secondary',
                  fontVariantNumeric: 'tabular-nums',
                  fontWeight: 700,
                }}
              >
                {n}
              </Box>
            )}
          </ButtonBase>
        );
      })}
    </Box>
  );
}

/** The stat filter: every stat the slot's augments grant. */
export function StatSelect({ planner, width }: { planner: Planner; width: number | string }) {
  return (
    <Select
      value={planner.stat}
      options={[
        { value: '', label: 'Any stat' },
        ...planner.stats.map((s) => ({ value: s.shape, label: s.label })),
      ]}
      onChange={planner.setStat}
      width={width}
      testId="aug-stat"
    />
  );
}

/** One augment: art, name, its effect here, level, price and the compare toggle; a click socket it. */
export function AugmentRow({
  view,
  height,
  showBonded,
  comparing,
  onPlace,
  onCompare,
  showLevel = true,
}: {
  view: AugmentView;
  height: number;
  showBonded: boolean;
  comparing: boolean;
  onPlace: () => void;
  onCompare: () => void;
  showLevel?: boolean;
}) {
  const effect = view.lines.map((l) => l.text).join(', ');
  return (
    <Box
      data-testid={`aug-row-${view.key}`}
      sx={{
        height,
        display: 'flex',
        alignItems: 'center',
        gap: 0.5,
        pr: 0.5,
        borderRadius: 'var(--ek-r-inner)',
        '&:hover': { bgcolor: 'var(--ek-well)' },
      }}
    >
      <Tooltip
        placement="left"
        enterDelay={500}
        title={<AugmentDetail view={view} showBonded={showBonded} />}
      >
        <ButtonBase
          onClick={onPlace}
          aria-label={`Socket ${view.name}`}
          data-testid={`aug-place-${view.key}`}
          sx={{
            flex: 1,
            minWidth: 0,
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-start',
            gap: 1.25,
            pl: 1,
            borderRadius: 'var(--ek-r-inner)',
          }}
        >
          <AugmentIcon view={view} size={height - 16} />
          <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
            <Typography variant="body2" noWrap sx={{ fontWeight: 700, color: CURRENCY }}>
              {view.name}
            </Typography>
            <Typography variant="caption" component="div" noWrap sx={{ color: 'text.primary' }}>
              {effect}
            </Typography>
          </Box>
          {showLevel && (
            <Typography
              variant="caption"
              sx={{ width: 56, flexShrink: 0, textAlign: 'right', color: 'text.secondary' }}
              noWrap
            >
              {levelText(view)}
            </Typography>
          )}
          <PriceSlot price={view.price} testId={`aug-price-${view.key}`} />
        </ButtonBase>
      </Tooltip>
      <Box sx={{ color: comparing ? 'text.primary' : 'text.secondary', flexShrink: 0 }}>
        <IconAction
          title={comparing ? `Stop comparing ${view.name}` : `Compare ${view.name}`}
          onClick={onCompare}
          testId={`aug-compare-${view.key}`}
        >
          <CompareArrowsRounded fontSize="small" sx={{ color: comparing ? 'var(--ek-bone)' : 'inherit' }} />
        </IconAction>
      </Box>
    </Box>
  );
}

/** The augments that fit, filtered, in a scrolling box of fixed height. */
export function AugmentList({
  data,
  planner,
  rowHeight,
  showLevel = true,
  empty,
}: {
  data: AugmentsState | null;
  planner: Planner;
  rowHeight: number;
  showLevel?: boolean;
  empty: ReactNode;
}) {
  const api = usePlugin(PLUGIN);
  const compare = new Set(data?.plan.compare ?? []);
  if (!planner.list.length) return <>{empty}</>;
  return (
    <>
      {planner.list.map((v) => (
        <AugmentRow
          key={v.key}
          view={v}
          height={rowHeight}
          showBonded={data?.settings.showBonded ?? true}
          comparing={compare.has(v.key)}
          onPlace={() => planner.place(v.key)}
          onCompare={() => void api.invoke('toggle-compare', v.key)}
          showLevel={showLevel}
        />
      ))}
    </>
  );
}

/** The last action's notice, else the first broken limit; the line keeps its height when empty. */
export function StatusLine({ data, height = 20 }: { data: AugmentsState | null; height?: number }) {
  const api = usePlugin(PLUGIN);
  const text = data?.notice ?? data?.warnings[0] ?? '';
  const tone = data?.notice ? 'var(--ek-warn)' : 'var(--ek-crit)';
  return (
    <Box
      data-testid="aug-status"
      role="status"
      onClick={() => data?.notice && void api.invoke('dismiss')}
      sx={{
        height,
        display: 'flex',
        alignItems: 'center',
        minWidth: 0,
        visibility: text ? 'visible' : 'hidden',
      }}
    >
      <Trunc variant="caption" color={tone} sx={{ fontWeight: 700 }}>
        {text || ' '}
      </Trunc>
    </Box>
  );
}

/** A plain dim sentence for empty or loading states. */
export function Dim({ children }: { children: string }) {
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary', py: 1, px: 1 }}>
      {children}
    </Typography>
  );
}

/** The one-line summary of what the item would hold: socket count, cost and unpriced sockets. */
export function costText(data: AugmentsState): string {
  const t = data.totals;
  if (!t.filled) return 'No augments socketed';
  const n = `${t.filled} of ${data.plan.sockets.length} sockets filled`;
  return t.unpriced ? `${n}, ${t.unpriced} without a price` : n;
}
