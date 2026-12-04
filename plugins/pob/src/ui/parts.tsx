import { Box, ButtonBase, Tooltip, Typography } from '@mui/material';
import { slotLabel, type BuildItem, type BuildSkill, type BuildSnapshot, type SlotId } from '@divbelt/build';
import {
  Card,
  Chip,
  Empty,
  ItemName,
  Label,
  matchesSearch,
  ModLine,
  rarityColor,
  SearchField,
  searchWords,
  Trunc,
} from '@divbelt/ui';
import { useState } from 'react';
import {
  cleanNotes,
  equipmentSlots,
  formatNumber,
  formatStat,
  itemRarity,
  RESISTS,
  resistTone,
  STAT_GROUPS,
  statRows,
  type StatFormat,
  type StatGroup,
} from '../shared/stats';
import type { CalcResult } from '../shared/types';

export const PLUGIN = 'pob';

const TILE_H = 64;
const TONE = { good: 'var(--ek-good)', warn: 'var(--ek-warn)', crit: 'var(--ek-crit)' } as const;

const tileSx = {
  height: TILE_H,
  px: 1.5,
  py: 1,
  borderRadius: 'var(--ek-r-inner)',
  bgcolor: 'var(--ek-well)',
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
} as const;

const gridSx = {
  display: 'grid',
  gap: 1,
  gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))' },
} as const;

/** One stat tile: dim label, value, and the stored value under a live one, on a line that is always reserved. */
function Tile({
  label,
  value,
  title,
  color,
  sub,
  testId,
}: {
  label: string;
  value: string;
  title: string;
  color?: string;
  sub: string | null;
  testId: string;
}) {
  return (
    <Box sx={tileSx} data-testid={testId}>
      <Trunc variant="caption" color="text.secondary">
        {label}
      </Trunc>
      <Tooltip title={title} placement="top-start" enterDelay={600}>
        <Typography
          variant="body1"
          noWrap
          data-testid={`${testId}-value`}
          sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color }}
        >
          {value}
        </Typography>
      </Tooltip>
      <Typography
        variant="caption"
        color="text.secondary"
        noWrap
        data-testid={`${testId}-calc`}
        sx={{ visibility: sub === null ? 'hidden' : 'visible', fontVariantNumeric: 'tabular-nums' }}
      >
        {sub ?? 'Stored'}
      </Typography>
    </Box>
  );
}

const exact = (v: number | undefined, live: boolean) =>
  v === undefined ? (live ? 'Path of Building has no value for this' : 'Not stored in the build') : String(v);

/**
 * The key stats in a fixed grid: the same tiles in the same places for every build.
 * With live numbers the tiles show them, and the value stored in the build goes on the line below.
 */
export function StatGrid({
  stats,
  live,
}: {
  stats: Record<string, number>;
  live: Record<string, number> | null;
}) {
  const shown = live ?? stats;
  const sub = (key: string, format: StatFormat) => (live ? `Stored ${formatStat(stats[key], format)}` : null);
  const tiles = (g: StatGroup) => (
    <Box key={g.label}>
      <Label>{g.label}</Label>
      <Box sx={gridSx}>
        {g.tiles.map((t) => (
          <Tile
            key={t.key}
            label={t.label}
            value={formatStat(shown[t.key], t.format)}
            title={exact(shown[t.key], live !== null)}
            sub={sub(t.key, t.format)}
            testId={`pob-stat-${t.key}`}
          />
        ))}
      </Box>
    </Box>
  );
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }} data-testid="pob-stats">
      {STAT_GROUPS.slice(0, 2).map(tiles)}
      <Box>
        <Label>Resistances</Label>
        <Box sx={gridSx}>
          {RESISTS.map((r) => {
            const v = shown[r.key];
            const over = shown[r.over] ?? 0;
            return (
              <Tile
                key={r.key}
                label={r.label}
                value={
                  v === undefined
                    ? '-'
                    : `${formatNumber(v, 0)}%${over > 0 ? ` (+${formatNumber(over, 0)})` : ''}`
                }
                title={
                  v === undefined
                    ? exact(v, live !== null)
                    : over > 0
                      ? `${v}%, capped, ${over}% over the cap`
                      : `${v}%`
                }
                color={v === undefined ? undefined : TONE[resistTone(v, over)]}
                sub={sub(r.key, 'pct')}
                testId={`pob-stat-${r.key}`}
              />
            );
          })}
        </Box>
      </Box>
      {STAT_GROUPS.slice(2)
        .filter(
          (g) => !g.optional || g.tiles.some((t) => shown[t.key] !== undefined || stats[t.key] !== undefined),
        )
        .map(tiles)}
    </Box>
  );
}

const SLOT_ROW = 36;
const EQUIP_H = 360;

const itemTitle = (it: BuildItem) => it.name || it.base;

/** Worn items by slot on the left; the picked item with its mods on the right. */
export function EquipmentCard({ build }: { build: BuildSnapshot }) {
  const slots = equipmentSlots(build);
  const [picked, setPicked] = useState<SlotId | null>(null);
  const shown = picked && build.equipment[picked] ? picked : (slots.find((s) => build.equipment[s]) ?? null);
  const item = shown ? build.equipment[shown] : undefined;
  const count = slots.filter((s) => build.equipment[s]).length;
  return (
    <Card title="Equipment" count={count} hint="Items of the active item set" testId="pob-equipment">
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr)' },
        }}
      >
        <Box sx={{ height: EQUIP_H, overflowY: 'auto' }} data-testid="pob-slots">
          {slots.map((s) => {
            const it = build.equipment[s];
            const on = s === shown;
            return (
              <ButtonBase
                key={s}
                disabled={!it}
                onClick={() => setPicked(s)}
                data-testid={`pob-slot-${s}`}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  width: '100%',
                  height: SLOT_ROW,
                  px: 1.5,
                  borderRadius: 'var(--ek-r-inner)',
                  bgcolor: on ? 'var(--ek-obs3)' : 'transparent',
                  '&:hover': { bgcolor: on ? 'var(--ek-obs3)' : 'var(--ek-well)' },
                }}
              >
                <Typography
                  variant="caption"
                  color="text.secondary"
                  noWrap
                  sx={{ width: 96, flexShrink: 0, textAlign: 'left' }}
                >
                  {slotLabel(s)}
                </Typography>
                <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                  {it ? (
                    <Trunc variant="body2" color={rarityColor(itemRarity(it))} sx={{ fontWeight: 700 }}>
                      {itemTitle(it)}
                    </Trunc>
                  ) : (
                    <Typography variant="body2" color="text.secondary" noWrap>
                      Empty
                    </Typography>
                  )}
                </Box>
              </ButtonBase>
            );
          })}
        </Box>
        <Box
          data-testid="pob-item"
          sx={{
            height: EQUIP_H,
            overflowY: 'auto',
            bgcolor: 'var(--ek-well)',
            borderRadius: 'var(--ek-r-inner)',
            p: 2,
          }}
        >
          {item ? <ItemDetail item={item} /> : <Empty fill>This build wears no items.</Empty>}
        </Box>
      </Box>
    </Card>
  );
}

function ItemDetail({ item }: { item: BuildItem }) {
  const facts = [
    item.itemLevel !== null ? `Item level ${item.itemLevel}` : null,
    item.quality ? `Quality +${item.quality}%` : null,
    item.levelReq !== null ? `Requires level ${item.levelReq}` : null,
  ].filter((x): x is string => x !== null);
  const mods = (lines: string[], kind: 'enchant' | 'rune' | 'implicit' | 'explicit') =>
    lines.map((text, i) => <ModLine key={`${kind}-${i}`} mod={{ text, kind }} />);
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
      <ItemName name={item.name || null} baseType={item.base} rarity={itemRarity(item)} />
      {(facts.length > 0 || item.properties.length > 0) && (
        <Box>
          {[...item.properties, ...facts].map((p, i) => (
            <Typography key={i} variant="body2" color="text.secondary" sx={{ lineHeight: 1.45 }}>
              {p}
            </Typography>
          ))}
        </Box>
      )}
      {item.socketed.length > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.45 }}>
          {`Socketed: ${item.socketed.join(', ')}`}
        </Typography>
      )}
      {(item.enchants.length > 0 || item.runes.length > 0) && (
        <Box>
          {mods(item.enchants, 'enchant')}
          {mods(item.runes, 'rune')}
        </Box>
      )}
      {item.implicits.length > 0 && <Box>{mods(item.implicits, 'implicit')}</Box>}
      {item.explicits.length > 0 && <Box>{mods(item.explicits, 'explicit')}</Box>}
      {item.corrupted && (
        <Typography variant="body2" sx={{ color: 'var(--ek-item-corrupted)', fontWeight: 700 }}>
          Corrupted
        </Typography>
      )}
    </Box>
  );
}

const GEM_ROW = 26;
const GROUP_HEAD = 32;
const LIST_H = 360;

const sourceText = (source: string) =>
  /^Tree/i.test(source) ? 'From the passive tree' : /^Item/i.test(source) ? 'From an item' : '';

const groupName = (g: BuildSkill) =>
  g.label || g.gems.find((x) => !x.support)?.name || g.gems[0]?.name || 'Skill group';

/** Skill groups with their gems; supports are dimmer than the skills they support. */
export function SkillsCard({ skills }: { skills: BuildSkill[] }) {
  return (
    <Card title="Skills" count={skills.length} hint="Skill groups and their gems" testId="pob-skills">
      <Box sx={{ height: LIST_H, overflowY: 'auto' }} data-testid="pob-skill-list">
        {skills.length === 0 && <Empty>This build has no skills.</Empty>}
        {skills.map((g, gi) => (
          <Box key={gi} sx={{ mb: 1, opacity: g.enabled ? 1 : 0.55 }} data-testid={`pob-skill-${gi}`}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: GROUP_HEAD, px: 1 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Trunc variant="body2" sx={{ fontWeight: 800 }}>
                  {groupName(g)}
                </Trunc>
              </Box>
              <Typography variant="caption" color="text.secondary" noWrap sx={{ flexShrink: 0 }}>
                {sourceText(g.source)}
              </Typography>
              <Box
                sx={{
                  width: 40,
                  flexShrink: 0,
                  display: 'flex',
                  justifyContent: 'flex-end',
                  visibility: g.enabled ? 'hidden' : 'visible',
                }}
              >
                <Chip title="This skill group is turned off in the build">Off</Chip>
              </Box>
            </Box>
            {g.gems.map((gem, i) => (
              <Box
                key={i}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  height: GEM_ROW,
                  pl: gem.support ? 3 : 1.5,
                  pr: 1,
                  opacity: gem.enabled ? 1 : 0.55,
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc
                    variant="body2"
                    color={gem.support ? 'text.secondary' : 'var(--ek-item-gem)'}
                    sx={{ fontWeight: gem.support ? 600 : 700 }}
                  >
                    {gem.name || 'Unknown gem'}
                  </Trunc>
                </Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  noWrap
                  sx={{ width: 120, flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
                >
                  {gem.quality ? `Level ${gem.level}, ${gem.quality}%` : `Level ${gem.level}`}
                </Typography>
              </Box>
            ))}
          </Box>
        ))}
      </Box>
    </Card>
  );
}

/** The build notes in a scrolling box, without color codes. */
export function NotesCard({ notes }: { notes: string }) {
  const text = cleanNotes(notes);
  return (
    <Card title="Notes" hint="Notes the build author wrote" testId="pob-notes">
      <Box
        data-testid="pob-notes-text"
        sx={{
          height: LIST_H,
          overflowY: 'auto',
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-r-inner)',
          p: 2,
        }}
      >
        {text ? (
          <Typography
            variant="body2"
            sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.6 }}
          >
            {text}
          </Typography>
        ) : (
          <Empty fill>This build has no notes.</Empty>
        )}
      </Box>
    </Card>
  );
}

const STAT_ROW = 28;
const VALUE_W = 132;

/** Every stat the build stored, with Path of Building's value next to it when there is one; searchable. */
export function AllStatsCard({
  stats,
  calc,
}: {
  stats: Record<string, number>;
  calc: Pick<CalcResult, 'stats' | 'skillDps'> | null;
}) {
  const [query, setQuery] = useState('');
  const words = searchWords(query);
  const allRows = statRows(stats, calc?.stats ?? null);
  const rows = allRows.filter((r) => matchesSearch(words, r.label, r.key));
  const skills = Object.entries(calc?.skillDps ?? {})
    .sort((a, b) => b[1] - a[1])
    .filter(([label]) => matchesSearch(words, `DPS of ${label}`));
  const show = calc ? 'visible' : 'hidden';
  const value = (v: number | undefined) => (v === undefined ? '-' : formatNumber(v, 2));
  const cell = (text: string, visibility: 'visible' | 'hidden' = 'visible', title?: string) => (
    <Typography
      variant="body2"
      noWrap
      title={title}
      sx={{
        width: VALUE_W,
        flexShrink: 0,
        textAlign: 'right',
        fontVariantNumeric: 'tabular-nums',
        visibility,
      }}
    >
      {text}
    </Typography>
  );
  return (
    <Card
      title="All stats"
      count={allRows.length}
      hint="Every stat Path of Building stored in the build"
      testId="pob-all-stats"
      actions={
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search stats"
          testId="pob-stat-search"
          width={280}
        />
      }
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 24, px: 1.5 }}>
        <Typography variant="caption" color="text.secondary" noWrap sx={{ flex: 1 }}>
          Stat
        </Typography>
        <Typography
          variant="caption"
          color="text.secondary"
          noWrap
          sx={{ width: VALUE_W, flexShrink: 0, textAlign: 'right' }}
        >
          Stored
        </Typography>
        <Typography
          variant="caption"
          color="text.secondary"
          noWrap
          sx={{ width: VALUE_W, flexShrink: 0, textAlign: 'right', visibility: show }}
        >
          Path of Building
        </Typography>
      </Box>
      <Box sx={{ height: LIST_H, overflowY: 'auto' }} data-testid="pob-stat-list">
        {allRows.length === 0 && <Empty>Path of Building stored no stats in this build.</Empty>}
        {allRows.length > 0 && rows.length === 0 && skills.length === 0 && (
          <Empty>No stat matches the search.</Empty>
        )}
        {skills.map(([label, dps]) => (
          <Box key={`skill-${label}`} sx={rowSx}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="body2">{`DPS of ${label}`}</Trunc>
            </Box>
            {cell('-')}
            {cell(formatNumber(dps, 1))}
          </Box>
        ))}
        {rows.map((r) => (
          <Box key={r.key} sx={rowSx} data-testid={`pob-row-${r.key}`}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="body2">{r.label}</Trunc>
            </Box>
            {cell(value(r.stored), 'visible', r.stored === undefined ? undefined : String(r.stored))}
            {cell(value(r.calc), show, r.calc === undefined ? undefined : String(r.calc))}
          </Box>
        ))}
      </Box>
    </Card>
  );
}

const rowSx = {
  display: 'flex',
  alignItems: 'center',
  gap: 1,
  height: STAT_ROW,
  px: 1.5,
  borderRadius: 'var(--ek-r-inner)',
  '&:nth-of-type(odd)': { bgcolor: 'var(--ek-well)' },
} as const;
