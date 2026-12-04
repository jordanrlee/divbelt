import { Box, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  CardGrid,
  Chip,
  Empty,
  Page,
  Row,
  Select,
  TextInput,
  Toggle,
  Trunc,
  usePluginData,
  useSettings,
} from '@divbelt/ui';
import { useMemo, useState } from 'react';
import { BONE_OPTIONS, CLASS_OPTIONS, OMEN_OPTIONS } from '../shared/manifest';
import {
  DEFAULT_SETTINGS,
  FAMILY_NAMES,
  type CandidateView,
  type PoolView,
  type ScanView,
} from '../shared/types';
import { Choices, itemLine, PLUGIN, shareText, tierTone } from './parts';

const POOL_ROW = 44;
const POOL_H = 440;
const LEVEL_W = 56;
const WEIGHT_W = 64;
const SHARE_W = 64;

type Kind = 'all' | 'base' | 'exclusive';
const KINDS = [
  { value: 'all', label: 'All mods' },
  { value: 'base', label: 'Base mods' },
  { value: 'exclusive', label: 'Desecrated-only mods' },
];

const timeText = (at: number) =>
  new Date(at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });

/** One mod of the reveal pool in a fixed-height row with fixed value slots. */
function PoolRow({ c }: { c: CandidateView }) {
  const sub = [
    c.side === 'prefix' ? 'Prefix' : c.side === 'suffix' ? 'Suffix' : '',
    c.family !== 'none' ? FAMILY_NAMES[c.family] : c.exclusive ? 'Desecrated' : '',
    c.tags.join(', '),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Box
      data-testid={`wos-pool-${c.id}`}
      sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: POOL_ROW, px: 1 }}
    >
      <Box sx={{ width: 44, flexShrink: 0 }}>
        <Chip tone={tierTone(c.tier)}>{c.tier === null ? 'T?' : `T${c.tier}`}</Chip>
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2">{c.text}</Trunc>
        <Trunc variant="caption" color="text.secondary">
          {sub || ' '}
        </Trunc>
      </Box>
      <Num width={LEVEL_W}>{String(c.level)}</Num>
      <Num width={WEIGHT_W}>{c.weight.toLocaleString('en-US')}</Num>
      <Num width={SHARE_W} strong>
        {shareText(c.share)}
      </Num>
    </Box>
  );
}

function Num({ width, strong, children }: { width: number; strong?: boolean; children: string }) {
  return (
    <Typography
      variant="body2"
      sx={{
        width,
        flexShrink: 0,
        textAlign: 'right',
        fontVariantNumeric: 'tabular-nums',
        fontWeight: strong ? 800 : 600,
        color: strong ? 'text.primary' : 'text.secondary',
      }}
    >
      {children}
    </Typography>
  );
}

/** The tool page: the last scan, the options and every mod a reveal can offer on the item. */
export function WellPage(_props: PageProps) {
  const { data: view } = usePluginData<ScanView>(PLUGIN, 'view', [], ['scan']);
  const { data: pool } = usePluginData<PoolView>(PLUGIN, 'pool', [], ['scan']);
  const { data: meta } = usePluginData<{ hotkey: string | null }>(PLUGIN, 'meta', []);
  const [settings, set] = useSettings(PLUGIN);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const s = { ...DEFAULT_SETTINGS, ...(settings ?? {}) };
  const ok = view?.status === 'ok';

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (pool?.candidates ?? []).filter(
      (c) =>
        (kind === 'all' || (kind === 'exclusive') === c.exclusive) &&
        (!q || c.text.toLowerCase().includes(q) || c.tags.some((t) => t.toLowerCase() === q)),
    );
  }, [pool, search, kind]);

  const hotkey = meta?.hotkey;
  return (
    <Page
      title="Well of Souls"
      sub={
        hotkey
          ? `Press ${hotkey} while the revealed desecrated mods show in the game`
          : 'Set a hotkey in Settings, Hotkeys to read the revealed desecrated mods'
      }
    >
      <CardGrid cols={2}>
        <Card
          title="Last scan"
          hint={ok && view.at ? `Read at ${timeText(view.at)}` : 'Nothing read yet'}
          testId="wos-last"
        >
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Box sx={{ height: 20 }}>
              <Trunc variant="caption" color="text.secondary">
                {ok ? itemLine(view) : ' '}
              </Trunc>
            </Box>
            <Choices view={view} showTags={s.showTags as boolean} />
            <Box sx={{ height: 34, visibility: ok && view.warning ? 'visible' : 'hidden' }}>
              <Trunc variant="caption" lines={2} color="var(--ek-warn)" sx={{ lineHeight: '17px' }}>
                {(ok && view.warning) || ' '}
              </Trunc>
            </Box>
          </Box>
        </Card>
        <Card title="Options" hint="Changes apply to the last scan at once" testId="wos-options">
          <Row label="Bone">
            <Select
              value={String(s.bone)}
              options={BONE_OPTIONS}
              onChange={(v) => void set('bone', v)}
              width={200}
              testId="wos-page-bone"
            />
          </Row>
          <Row label="Omen">
            <Select
              value={String(s.omen)}
              options={OMEN_OPTIONS}
              onChange={(v) => void set('omen', v)}
              width={200}
              testId="wos-page-omen"
            />
          </Row>
          <Row label="Item type" hint="Overrides the screen read">
            <Select
              value={String(s.itemClass)}
              options={CLASS_OPTIONS}
              onChange={(v) => void set('itemClass', v)}
              width={200}
              testId="wos-page-class"
            />
          </Row>
          <Row label="Mod tags in the panel">
            <Toggle
              checked={Boolean(s.showTags)}
              onChange={(v) => void set('showTags', v)}
              label="Mod tags in the panel"
              testId="wos-page-tags"
            />
          </Row>
        </Card>
      </CardGrid>
      <Card
        title="Reveal pool"
        count={pool?.itemLabel ? rows.length : undefined}
        hint={
          pool?.itemLabel
            ? `${pool.itemLabel}. Weights are community estimates.`
            : 'Scan an item or pick an item type to see its pool'
        }
        actions={
          <>
            <TextInput
              value={search}
              onChange={setSearch}
              placeholder="Search mods"
              width={200}
              testId="wos-search"
            />
            <Select
              value={kind}
              options={KINDS}
              onChange={(v) => setKind(v as Kind)}
              width={200}
              testId="wos-kind"
            />
          </>
        }
        testId="wos-pool"
      >
        <Box sx={{ display: 'flex', gap: 1.5, px: 1, height: 24, alignItems: 'center' }}>
          <Typography variant="caption" color="text.secondary" sx={{ width: 44 }}>
            Tier
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
            Mod
          </Typography>
          {(
            [
              ['Level', LEVEL_W],
              ['Weight', WEIGHT_W],
              ['Share', SHARE_W],
            ] as const
          ).map(([label, w]) => (
            <Typography
              key={label}
              variant="caption"
              color="text.secondary"
              sx={{ width: w, textAlign: 'right' }}
            >
              {label}
            </Typography>
          ))}
        </Box>
        <Box sx={{ height: POOL_H, overflowY: 'auto' }} data-testid="wos-pool-list">
          {pool?.warning ? (
            <Empty fill>{pool.warning}</Empty>
          ) : !pool?.itemLabel ? (
            <Empty fill>No item yet</Empty>
          ) : rows.length === 0 ? (
            <Empty fill>Nothing matches this search.</Empty>
          ) : (
            rows.map((c) => <PoolRow key={c.id} c={c} />)
          )}
        </Box>
      </Card>
      <Typography variant="caption" data-testid="wos-credit">
        Mods and pools come from the game files through RePoE. Weights and tiers per item type come from
        PoE2DB (poe2db.tw), community data under CC BY-NC-SA 3.0.
      </Typography>
    </Page>
  );
}
