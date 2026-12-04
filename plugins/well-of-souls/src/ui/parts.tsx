import { Box, ButtonBase, Typography } from '@mui/material';
import { Chip, Empty, RADIUS, Trunc, type Tone } from '@divbelt/ui';
import { DEFENCE_NAMES } from '../shared/item';
import { FAMILY_NAMES, type Bone, type ChoiceView, type Omen, type ScanView } from '../shared/types';

export const PLUGIN = 'well-of-souls';

/** Fixed row height of one choice, so a scan never moves the layout; the mod text gets two lines. */
export const CHOICE_H = 96;
const MOD_LINE = 19;
export const CHOICE_GAP = 6;
export const CHOICES_H = CHOICE_H * 3 + CHOICE_GAP * 2;

export const ESTIMATE_NOTE = 'Reveal weights are community estimates.';

const BONE_LABEL: Record<Bone, string> = { gnawed: 'Gnawed', preserved: 'Preserved', ancient: 'Ancient' };
const OMEN_LABEL: Record<Omen, string> = {
  none: 'Any',
  amanamu: 'Liege',
  ulaman: 'Sovereign',
  kurgal: 'Blackblooded',
};

/** A share in percent with digits that suit its size. */
export function shareText(share: number | null): string {
  if (share === null) return '';
  if (share >= 10) return `${share.toFixed(1)}%`;
  if (share >= 0.1) return `${share.toFixed(2)}%`;
  return share > 0 ? '<0.1%' : '0%';
}

export const tierTone = (tier: number | null): Tone =>
  tier === null ? 'dim' : tier === 1 ? 'good' : tier <= 3 ? 'accent' : 'dim';

/** One line about the item: defences and type, item level when read, and the bone it takes. */
export function itemLine(v: ScanView): string {
  const parts: string[] = [];
  const defence = v.defence ? DEFENCE_NAMES[v.defence] : undefined;
  const label = [defence, v.itemLabel].filter(Boolean).join(' ');
  if (label) parts.push(v.classSource === 'mods' ? `${label} (from the mods)` : label);
  if (v.item?.itemLevel) parts.push(`item level ${v.item.itemLevel}`);
  if (v.bonePart) parts.push(`${BONE_LABEL[v.bone]} ${v.bonePart}`);
  return parts.join(', ');
}

/** The third line of a choice: weight in its pool, mod level and tags. */
export function choiceDetail(c: ChoiceView, showTags: boolean, itemKnown: boolean): string {
  if (!c.matched) return 'No known mod matched this text';
  const parts = [
    c.weight === null
      ? itemKnown
        ? 'Not in the pool with these options'
        : 'No weight without the item type'
      : `Weight ${c.weight.toLocaleString('en-US')} in the ${c.exclusive ? 'desecrated-only' : 'base'} pool`,
    `mod level ${c.level}`,
  ];
  if (showTags && c.tags.length) parts.push(c.tags.join(', '));
  return parts.join(' · ');
}

/** One revealed choice in three fixed lines: tier, side and share; the mod; weight and tags. */
export function ChoiceRow({
  choice: c,
  index,
  showTags,
  itemKnown,
}: {
  choice: ChoiceView;
  index: number;
  showTags: boolean;
  itemKnown: boolean;
}) {
  const tier = c.tier === null ? 'Tier ?' : c.tiers ? `Tier ${c.tier} of ${c.tiers}` : `Tier ${c.tier}`;
  return (
    <Box
      data-testid={`wos-choice-${index}`}
      sx={{
        height: CHOICE_H,
        flexShrink: 0,
        px: 1.5,
        py: 0.75,
        bgcolor: 'var(--ek-well)',
        borderRadius: `${RADIUS.inner}px`,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        minWidth: 0,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 22 }}>
        <Chip tone={c.matched ? tierTone(c.tier) : 'dim'}>{c.matched ? tier : 'Not recognized'}</Chip>
        <Typography variant="caption" color="text.secondary" noWrap sx={{ flex: 1, minWidth: 0 }}>
          {c.matched
            ? [
                c.side === 'prefix' ? 'Prefix' : c.side === 'suffix' ? 'Suffix' : '',
                c.family !== 'none' ? FAMILY_NAMES[c.family] : '',
              ]
                .filter(Boolean)
                .join(', ')
            : ''}
        </Typography>
        <Typography
          variant="body2"
          data-testid={`wos-share-${index}`}
          sx={{
            width: 64,
            flexShrink: 0,
            textAlign: 'right',
            fontWeight: 800,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {shareText(c.share)}
        </Typography>
      </Box>
      <Box sx={{ height: MOD_LINE * 2, display: 'flex', alignItems: 'center', minWidth: 0 }}>
        <Trunc
          variant="body2"
          lines={2}
          color={c.matched ? 'text.primary' : 'text.secondary'}
          sx={{ fontWeight: 700, lineHeight: `${MOD_LINE}px` }}
        >
          {c.matched ? c.text : c.read || 'Nothing was read'}
        </Trunc>
      </Box>
      <Trunc variant="caption" color="text.secondary">
        {choiceDetail(c, showTags, itemKnown)}
      </Trunc>
    </Box>
  );
}

/** The three choices, or the scan state in the same fixed area. */
export function Choices({ view, showTags }: { view: ScanView | null; showTags: boolean }) {
  if (!view || view.status !== 'ok' || !view.choices.length)
    return (
      <Box data-testid="wos-state" sx={{ height: CHOICES_H, flexShrink: 0 }}>
        <Empty fill>{view?.message ?? 'Loading'}</Empty>
      </Box>
    );
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: `${CHOICE_GAP}px`,
        height: CHOICES_H,
        flexShrink: 0,
      }}
    >
      {view.choices.slice(0, 3).map((c, i) => (
        <ChoiceRow key={i} choice={c} index={i} showTags={showTags} itemKnown={view.itemLabel !== null} />
      ))}
    </Box>
  );
}

/** A row of pill buttons where the picked one is filled. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  testId,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string; title: string; disabled?: boolean }>;
  onChange: (v: T) => void;
  label: string;
  testId: string;
}) {
  return (
    <Box role="radiogroup" aria-label={label} data-testid={testId} sx={{ display: 'flex', gap: 0.5 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <ButtonBase
            key={o.value}
            role="radio"
            aria-checked={on}
            title={o.title}
            disabled={o.disabled}
            data-testid={`${testId}-${o.value}`}
            onClick={() => onChange(o.value)}
            sx={{
              height: 28,
              px: 1.25,
              borderRadius: `${RADIUS.control}px`,
              fontSize: 12,
              fontWeight: 700,
              color: on ? 'var(--ek-bone)' : 'var(--ek-ash)',
              bgcolor: on ? 'var(--ek-obs4)' : 'var(--ek-obs2)',
              '&:hover': { bgcolor: on ? 'var(--ek-obs4)' : 'var(--ek-obs3)' },
              '&.Mui-disabled': { opacity: 0.4 },
            }}
          >
            {o.label}
          </ButtonBase>
        );
      })}
    </Box>
  );
}

export const boneOptions = (noAncient: boolean) =>
  (['gnawed', 'preserved', 'ancient'] as const).map((b) => ({
    value: b,
    label: BONE_LABEL[b],
    title:
      b === 'gnawed'
        ? 'Gnawed bone: items of item level 64 or lower'
        : b === 'preserved'
          ? 'Preserved bone: every tier the item level allows'
          : 'Ancient bone: mods of mod level 40 or higher',
    disabled: b === 'ancient' && noAncient,
  }));

export const omenOptions = (['none', 'amanamu', 'ulaman', 'kurgal'] as const).map((o) => ({
  value: o,
  label: OMEN_LABEL[o],
  title:
    o === 'none'
      ? 'No omen: every named family can be offered'
      : `Omen of the ${OMEN_LABEL[o]}: only ${FAMILY_NAMES[o]} named mods`,
}));
