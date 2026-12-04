import { Box, Tab, Tabs, Tooltip, Typography } from '@mui/material';
import type { ModKind } from '@divbelt/item-parser';
import { Chip, Empty, ItemName, Label, matchesSearch, SearchField, Trunc, useSettings } from '@divbelt/ui';
import { useState, type ReactNode } from 'react';
import {
  DEFAULT_DISPLAY,
  type CorruptionFacts,
  type DisplayOptions,
  type Fact,
  type InfoResult,
  type ModRow,
  type UniqueFacts,
  type UniqueLine,
} from '../shared/types';

export const PLUGIN = 'item-info';

const KIND_COLOR: Record<ModKind, string> = {
  explicit: 'var(--ek-item-magic)',
  implicit: 'var(--ek-item-magic)',
  unique: 'var(--ek-item-magic)',
  enchant: 'var(--ek-item-magic)',
  crafted: 'var(--ek-item-magic)',
  rune: 'var(--ek-item-rune)',
  fractured: 'var(--ek-item-fractured)',
  desecrated: 'var(--ek-item-desecrated)',
};

const KIND_LABEL: Record<ModKind, string> = {
  explicit: 'Explicit',
  implicit: 'Implicit',
  unique: 'Unique',
  enchant: 'Enchant',
  crafted: 'Crafted',
  rune: 'Rune',
  fractured: 'Fractured',
  desecrated: 'Desecrated',
};

const KIND_SHORT: Record<ModKind, string> = {
  explicit: 'Mod',
  implicit: 'Imp',
  unique: 'Uni',
  enchant: 'Ench',
  crafted: 'Craft',
  rune: 'Rune',
  fractured: 'Frac',
  desecrated: 'Des',
};

/** The short tag before a mod line, such as "P1" for a tier 1 prefix. */
export function affixTag(row: Pick<ModRow, 'affix' | 'tier' | 'kind'>): string {
  if (row.affix) return `${row.affix === 'prefix' ? 'P' : 'S'}${row.tier ?? ''}`;
  return KIND_SHORT[row.kind];
}

/** The tooltip of the tag: kind, affix type, tier and name in words. */
export function affixTitle(row: Pick<ModRow, 'affix' | 'tier' | 'kind' | 'name'>): string {
  const parts = [KIND_LABEL[row.kind]];
  if (row.affix) parts.push(row.affix);
  if (row.tier !== null) parts.push(`tier ${row.tier}`);
  const head = parts
    .join(' ')
    .replace(/^Explicit (prefix|suffix)/, (_m, a: string) => a[0]!.toUpperCase() + a.slice(1));
  return row.name ? `${head}, ${row.name}` : head;
}

// keeps the caption line height when there is no text
const NBSP = String.fromCharCode(0xa0);

const pct = (share: number) => `${Math.round(share * 100)}%`;

/** Display settings with their defaults filled in. */
export function useDisplay(): DisplayOptions {
  const [values] = useSettings(PLUGIN);
  const pick = (k: keyof DisplayOptions) =>
    typeof values?.[k] === 'boolean' ? (values[k] as boolean) : DEFAULT_DISPLAY[k];
  return {
    showBaseFacts: pick('showBaseFacts'),
    showTierTables: pick('showTierTables'),
    showRollShare: pick('showRollShare'),
  };
}

/** The item info body: name and art, base facts, mod lines and the tier table of the selected mod. */
export function InfoView({
  result,
  display,
  actions,
  title = 'Item info',
}: {
  result: InfoResult | null;
  display: DisplayOptions;
  actions?: ReactNode;
  title?: string;
}) {
  const r = result;
  const rows = r ? (r.source === 'base' ? r.pool : r.mods) : [];
  const first = rows.findIndex((m) => m.tiers.length > 0);
  const [picked, setPicked] = useState<{ id: number; index: number } | null>(null);
  const [tab, setTab] = useState<{ id: number; value: View } | null>(null);
  const [search, setSearch] = useState<{ id: number; value: string } | null>(null);
  const query = r && search?.id === r.id ? search.value : '';
  const hits = rows.map((m, i) => ({ m, i })).filter(({ m }) => matchesSearch(query, m.text, m.name));
  const selected = picked && r && picked.id === r.id ? picked.index : first;
  const done = r?.state === 'done';
  const tabbed = done && r.corruption !== null;
  const shown: View = tabbed && tab?.id === r.id ? tab.value : 'mods';
  const sel = selected >= 0 ? rows[selected] : undefined;
  const sub =
    r?.state === 'done'
      ? [r.itemClass, r.itemLevel !== null ? `item level ${r.itemLevel}` : '', r.corrupted ? 'corrupted' : '']
          .filter(Boolean)
          .join(', ')
      : '';

  return (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2, gap: 1.5 }}
      data-testid="info-view"
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 72, flexShrink: 0 }}>
        <Box
          sx={{
            width: 64,
            height: 64,
            flexShrink: 0,
            bgcolor: 'var(--ek-well)',
            borderRadius: 'var(--ek-r-inner)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {r?.icon && (
            <Box
              component="img"
              src={r.icon}
              alt=""
              sx={{ maxWidth: 56, maxHeight: 56, objectFit: 'contain' }}
              data-testid="info-art"
            />
          )}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {r?.state === 'done' ? (
            <ItemName
              name={r.baseType ? r.name : null}
              baseType={r.baseType || r.name || ''}
              rarity={r.rarity}
            />
          ) : (
            <Typography variant="h3" noWrap>
              {title}
            </Typography>
          )}
          <Trunc variant="caption">{sub || NBSP}</Trunc>
        </Box>
        {actions && (
          <Box sx={{ display: 'flex', gap: 0.5, flexShrink: 0, alignSelf: 'flex-start' }}>{actions}</Box>
        )}
      </Box>

      {r?.state !== 'done' && (
        <Box
          sx={{
            minHeight: 56,
            display: 'flex',
            alignItems: 'center',
            bgcolor: 'var(--ek-well)',
            borderRadius: 'var(--ek-r-inner)',
            px: 2,
          }}
        >
          {!r && (
            <Typography variant="body2" color="text.secondary">
              Hover an item in the game and press the hotkey.
            </Typography>
          )}
          {r?.state === 'loading' && (
            <Typography variant="body2" color="text.secondary" data-testid="info-loading">
              Reading the item
            </Typography>
          )}
          {r?.state === 'error' && (
            <Typography variant="body2" sx={{ color: 'var(--ek-crit)' }} data-testid="info-error">
              {r.error}
            </Typography>
          )}
        </Box>
      )}

      {done && display.showBaseFacts && r.base && <BaseBox base={r.base} />}

      {tabbed && (
        <Tabs
          value={shown}
          onChange={(_e, v: View) => setTab({ id: r.id, value: v })}
          aria-label="Item info view"
          sx={{ minHeight: 40, flexShrink: 0 }}
        >
          <Tab value="mods" label="Mods" data-testid="info-tab-mods" sx={TAB} />
          <Tab value="corruption" label="Corruption" data-testid="info-tab-corruption" sx={TAB} />
        </Tabs>
      )}

      {done && shown === 'corruption' && r.corruption && <CorruptionView facts={r.corruption} />}

      {done && shown === 'mods' && r.source === 'unique' && r.unique && <UniqueView facts={r.unique} />}

      {done && shown === 'mods' && r.source !== 'unique' && (
        <Box sx={{ flex: 1, minHeight: 96, display: 'flex', flexDirection: 'column' }}>
          <Label>{r.source === 'base' ? 'Mods this base can roll' : 'Mods'}</Label>
          {r.source === 'base' && (
            <Box sx={{ mb: 1, flexShrink: 0 }}>
              <SearchField
                value={query}
                onChange={(value) => setSearch({ id: r.id, value })}
                placeholder="Search the mods"
                testId="info-mod-search"
              />
            </Box>
          )}
          <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }} data-testid="info-mods">
            {rows.length === 0 && <Empty>No mods</Empty>}
            {rows.length > 0 && hits.length === 0 && <Empty>Nothing matches the search.</Empty>}
            {hits.map(({ m, i }) => (
              <ModRowLine
                key={i}
                row={m}
                selected={i === selected && display.showTierTables}
                showShare={display.showRollShare && r.source === 'item'}
                countOnly={r.source === 'base'}
                onSelect={
                  display.showTierTables && m.tiers.length
                    ? () => setPicked({ id: r.id, index: i })
                    : undefined
                }
              />
            ))}
          </Box>
        </Box>
      )}

      {done && shown === 'mods' && r.source !== 'unique' && display.showTierTables && (
        <TierBox row={sel ?? null} />
      )}
    </Box>
  );
}

type View = 'mods' | 'corruption';

// tab labels line up with the chips of the rows below
const TAB = { minWidth: 0, px: 1, mr: 2 } as const;

const LINE_TAG: Record<UniqueLine['kind'], { short: string; title: string }> = {
  implicit: { short: 'Imp', title: 'Implicit' },
  explicit: { short: 'Mod', title: 'Explicit' },
  skill: { short: 'Skill', title: 'Granted skill' },
};

/** A unique's lines with their value ranges, then its flavour text. */
function UniqueView({ facts }: { facts: UniqueFacts }) {
  if (facts.missing) return <Empty>{facts.missing}</Empty>;
  const variants = facts.lines.some((l) => l.optional);
  return (
    <Box sx={{ flex: 1, minHeight: 96, overflowY: 'auto' }} data-testid="info-unique">
      {facts.lines.length === 0 && <Empty>No mods</Empty>}
      {facts.lines.map((l, i) => (
        <Box
          key={i}
          data-testid="info-unique-line"
          sx={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 1,
            px: 1,
            pt: l.continued ? 0 : '5px',
            pb: '5px',
          }}
        >
          <Box
            sx={{
              width: 52,
              flexShrink: 0,
              height: l.continued ? 'auto' : 22,
              display: 'flex',
              alignItems: 'center',
              visibility: l.continued ? 'hidden' : 'visible',
            }}
          >
            {!l.continued && <Chip title={LINE_TAG[l.kind].title}>{LINE_TAG[l.kind].short}</Chip>}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0, pt: l.continued ? 0 : '2px' }}>
            <Trunc variant="body2" color="var(--ek-item-magic)" lines={2}>
              {l.text}
            </Trunc>
          </Box>
          {variants && (
            <Tooltip title={l.optional ? 'Not on every copy: each copy has only some of these lines' : ''}>
              <Typography
                variant="caption"
                color="text.secondary"
                noWrap
                sx={{
                  width: 48,
                  flexShrink: 0,
                  lineHeight: '22px',
                  textAlign: 'right',
                  visibility: l.optional && !l.continued ? 'visible' : 'hidden',
                }}
              >
                Variant
              </Typography>
            </Tooltip>
          )}
        </Box>
      ))}
      {facts.flavour.length > 0 && (
        <Box sx={{ px: 1, pt: 1.5, pb: 0.5 }} data-testid="info-flavour">
          {facts.flavour.map((f, i) => (
            <Typography
              key={i}
              variant="body2"
              sx={{ color: 'var(--ek-item-unique)', fontStyle: 'italic', textAlign: 'center' }}
            >
              {f}
            </Typography>
          ))}
        </Box>
      )}
    </Box>
  );
}

/** The currency that corrupts the item or changes it once corrupted, and the enchantments a Vaal Orb adds. */
function CorruptionView({ facts }: { facts: CorruptionFacts }) {
  return (
    <Box
      sx={{ flex: 1, minHeight: 96, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.5 }}
      data-testid="info-corruption"
    >
      <Box>
        <Label>Currency</Label>
        {facts.sources.length === 0 && (
          <Empty>The game data names no corruption currency for this item.</Empty>
        )}
        {facts.sources.map((c) => (
          <Box key={c.name} data-testid="info-corruption-source" sx={{ px: 1, py: 0.75 }}>
            <Trunc variant="body2" color="var(--ek-item-currency)" sx={{ fontWeight: 700 }}>
              {c.name}
            </Trunc>
            <Trunc variant="caption" color="text.secondary" lines={2} sx={{ whiteSpace: 'pre-line' }}>
              {c.text}
            </Trunc>
          </Box>
        ))}
      </Box>
      <Box>
        <Label>Enchantments a Vaal Orb can add</Label>
        {facts.enchants.length === 0 && (
          <Empty>The game data lists no corruption enchantment for this item.</Empty>
        )}
        {facts.enchants.map((t) => (
          <Box
            key={t}
            data-testid="info-enchant"
            sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 32, px: 1 }}
          >
            <Box sx={{ width: 52, flexShrink: 0 }}>
              <Chip title="Corruption enchantment">Ench</Chip>
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="body2" color="var(--ek-item-magic)">
                {t}
              </Trunc>
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function BaseBox({ base }: { base: NonNullable<InfoResult['base']> }) {
  const facts: Fact[] = [
    { label: 'Item class', value: base.itemClass },
    ...(base.requirements ? [{ label: 'Requires', value: base.requirements, wide: true }] : []),
    { label: 'Drop level', value: String(base.dropLevel) },
    { label: 'Size', value: base.size },
    ...base.properties,
  ];
  return (
    <Box
      sx={{ bgcolor: 'var(--ek-well)', borderRadius: 'var(--ek-r-inner)', px: 1.5, py: 1, flexShrink: 0 }}
      data-testid="info-base"
    >
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gridAutoFlow: 'row dense', columnGap: 2 }}>
        {facts.map((f) => (
          <Box
            key={f.label}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              height: 22,
              minWidth: 0,
              gridColumn: f.wide ? '1 / -1' : undefined,
            }}
          >
            <Typography variant="caption" color="text.secondary" noWrap sx={{ width: 112, flexShrink: 0 }}>
              {f.label}
            </Typography>
            <Trunc variant="caption" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              {f.value}
            </Trunc>
          </Box>
        ))}
      </Box>
      {base.implicits.map((t, i) => (
        <Box key={i} sx={{ height: 22, display: 'flex', alignItems: 'center' }}>
          <Trunc variant="body2" color="var(--ek-item-magic)">
            {t}
          </Trunc>
        </Box>
      ))}
      {base.description && (
        <Box sx={{ height: 22, display: 'flex', alignItems: 'center' }}>
          <Trunc variant="caption">{base.description}</Trunc>
        </Box>
      )}
    </Box>
  );
}

function ModRowLine({
  row,
  selected,
  showShare,
  countOnly,
  onSelect,
}: {
  row: ModRow;
  selected: boolean;
  showShare: boolean;
  countOnly: boolean;
  onSelect?: () => void;
}) {
  const right = countOnly
    ? `${row.tiers.length} ${row.tiers.length === 1 ? 'tier' : 'tiers'}`
    : (row.range ?? '');
  return (
    <Box
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-pressed={onSelect ? selected : undefined}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (onSelect && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelect();
        }
      }}
      data-testid="info-mod"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        height: 32,
        px: 1,
        borderRadius: 'var(--ek-r-inner)',
        cursor: onSelect ? 'pointer' : 'default',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': onSelect ? { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-obs2)' } : undefined,
        outline: 'none',
        '&:focus-visible': { bgcolor: 'var(--ek-obs3)' },
      }}
    >
      <Box sx={{ width: 52, flexShrink: 0 }}>
        <Chip title={affixTitle(row)}>{affixTag(row)}</Chip>
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" color={KIND_COLOR[row.kind]}>
          {row.text}
        </Trunc>
      </Box>
      <Typography
        variant="caption"
        noWrap
        sx={{ width: 84, flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
        title={right}
      >
        {right}
      </Typography>
      {showShare && (
        <Tooltip title={row.share === null ? '' : 'Share of the roll range'}>
          <Typography
            variant="caption"
            noWrap
            data-testid="info-share"
            sx={{
              width: 40,
              flexShrink: 0,
              textAlign: 'right',
              fontWeight: 800,
              fontVariantNumeric: 'tabular-nums',
              color: row.share !== null && row.share >= 0.8 ? 'var(--ek-good)' : 'text.primary',
            }}
          >
            {row.share === null ? '' : pct(row.share)}
          </Typography>
        </Tooltip>
      )}
    </Box>
  );
}

function TierBox({ row }: { row: ModRow | null }) {
  return (
    <Box sx={{ flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
      <Label>Tiers on this base</Label>
      <Box
        sx={{
          height: 176,
          overflowY: 'auto',
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-r-inner)',
          py: 0.5,
        }}
        data-testid="info-tiers"
      >
        {!row && (
          <Box sx={{ px: 1.5, py: 1, color: 'text.secondary', fontSize: 13 }}>
            Select a mod to see its tiers
          </Box>
        )}
        {row?.tiers.map((t) => (
          <Box
            key={t.tier}
            data-testid={t.current ? 'info-tier-current' : 'info-tier'}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              height: 24,
              px: 1.5,
              mx: 0.5,
              borderRadius: '8px',
              bgcolor: t.current ? 'var(--ek-obs3)' : 'transparent',
              color: t.reachable === false ? 'text.secondary' : 'text.primary',
            }}
          >
            <Typography
              variant="caption"
              sx={{ width: 28, flexShrink: 0, fontWeight: 800, color: 'inherit' }}
            >
              {`T${t.tier}`}
            </Typography>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="caption" color="inherit">
                {t.name || 'Unnamed'}
              </Trunc>
            </Box>
            <Tooltip title={t.reachable === false ? 'Needs a higher item level' : 'Item level needed'}>
              <Typography
                variant="caption"
                noWrap
                sx={{
                  width: 64,
                  flexShrink: 0,
                  textAlign: 'right',
                  fontVariantNumeric: 'tabular-nums',
                  color: 'inherit',
                }}
              >
                {`Level ${t.level}`}
              </Typography>
            </Tooltip>
            <Typography
              variant="caption"
              noWrap
              title={t.range}
              sx={{
                width: 96,
                flexShrink: 0,
                textAlign: 'right',
                fontVariantNumeric: 'tabular-nums',
                fontWeight: 700,
                color: 'inherit',
              }}
            >
              {t.range}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
