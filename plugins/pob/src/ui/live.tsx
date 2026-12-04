import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Button, Typography } from '@mui/material';
import {
  Card,
  Empty,
  IconAction,
  matchesSearch,
  NumberSlider,
  Row,
  SearchField,
  searchWords,
  Select,
  TextInput,
  Toggle,
  Trunc,
} from '@divbelt/ui';
import { useState } from 'react';
import { editCount } from '../shared/edits';
import type { EditPatch } from '../shared/edits';
import { dateTime, formatStat, statLabel, STAT_GROUPS, type StatFormat } from '../shared/stats';
import type { ConfigValue, EngineStatus, LiveConfig, LiveState, LiveView } from '../shared/types';

const BODY_H = 420;
const CONFIG_ROW = 48;
const CONTROL_W = 168;
const CELL_W = 84;

/** The engine and live state in one line, with the one button that moves it on. */
export function EngineLine({
  engine,
  enabled,
  auto,
  live,
  busy,
  onSetup,
  onRecalc,
  onOpenSettings,
}: {
  engine: EngineStatus;
  enabled: boolean;
  auto: boolean;
  live: LiveState | null;
  busy: boolean;
  onSetup: () => void;
  onRecalc: () => void;
  onOpenSettings: () => void;
}) {
  let text = engine.message;
  let crit = false;
  let action: { label: string; onClick: () => void; contained?: boolean } | null = null;
  if (engine.phase === 'missing') action = { label: 'Open settings', onClick: onOpenSettings };
  else if (!enabled) action = { label: 'Set up', onClick: onSetup, contained: true };
  else if (engine.phase === 'error') {
    crit = true;
    action = { label: 'Try again', onClick: onRecalc };
  } else if (engine.phase === 'preparing' || engine.phase === 'starting') action = null;
  else if (live?.error) {
    text = live.error;
    crit = true;
    action = { label: 'Try again', onClick: onRecalc };
  } else if (live?.running) text = 'Path of Building is calculating.';
  else if (live?.view) {
    const n = editCount(live.edits);
    const stale = JSON.stringify(live.view.edits) !== JSON.stringify(live.edits);
    text = stale
      ? 'Recalculate to see your changes.'
      : `Live from ${live.view.engine}, ${dateTime(live.view.at)}${n ? `, with ${n === 1 ? '1 change' : `${n} changes`}` : ''}.`;
    if (!auto) action = { label: 'Recalculate', onClick: onRecalc, contained: stale };
  } else if (!auto) {
    text = 'Recalculate to see what Path of Building calculates.';
    action = { label: 'Recalculate', onClick: onRecalc, contained: true };
  }
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 32, mb: 0.5 }}>
      <Box sx={{ flex: 1, minWidth: 0 }} data-testid="pob-calc-line">
        <Trunc variant="caption" color={crit ? 'var(--ek-crit)' : 'text.secondary'}>
          {text}
        </Trunc>
      </Box>
      <Button
        size="small"
        variant={action?.contained ? 'contained' : 'text'}
        onClick={action?.onClick}
        disabled={busy || !action}
        data-testid="pob-engine-action"
        sx={{ flexShrink: 0, width: 132, visibility: action ? 'visible' : 'hidden' }}
      >
        {action?.label ?? 'Set up'}
      </Button>
    </Box>
  );
}

const WHAT_IF: Array<{ key: string; format: StatFormat }> = [
  'FullDPS',
  'TotalDPS',
  'CombinedDPS',
  'Life',
  'EnergyShield',
  'Mana',
  'Spirit',
  'Armour',
  'Evasion',
  'TotalEHP',
].map((key) => ({
  key,
  format: STAT_GROUPS.flatMap((g) => g.tiles).find((t) => t.key === key)?.format ?? 'int',
}));

const cell = (text: string, opts: { color?: string; testId?: string; head?: boolean } = {}) => (
  <Typography
    variant={opts.head ? 'caption' : 'body2'}
    color={opts.color ?? (opts.head ? 'text.secondary' : undefined)}
    noWrap
    data-testid={opts.testId}
    sx={{ width: CELL_W, flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
  >
    {text}
  </Typography>
);

const signed = (v: number, format: StatFormat) =>
  v > 0 ? `+${formatStat(v, format)}` : formatStat(v, format);

/** Main skill and level, like the top of Path of Building, and what the changes do to the key stats. */
export function WhatIfCard({
  live,
  onEdit,
  onReset,
}: {
  live: LiveState | null;
  onEdit: (patch: EditPatch) => void;
  onReset: () => void;
}) {
  const view = live?.view ?? null;
  const edits = live?.edits ?? {};
  const n = editCount(edits);
  return (
    <Card
      title="Main skill and level"
      hint="The stats follow every change"
      testId="pob-what-if"
      actions={
        <Button size="small" disabled={n === 0} onClick={onReset} data-testid="pob-reset-edits">
          Put back as imported
        </Button>
      }
    >
      <Box sx={{ height: BODY_H, display: 'flex', flexDirection: 'column' }}>
        {view ? <WhatIfBody view={view} live={live!} onEdit={onEdit} /> : <Empty fill>{EMPTY_LIVE}</Empty>}
      </Box>
    </Card>
  );
}

const EMPTY_LIVE = 'Path of Building calculates the build here once it is set up.';

function WhatIfBody({
  view,
  live,
  onEdit,
}: {
  view: LiveView;
  live: LiveState;
  onEdit: (p: EditPatch) => void;
}) {
  const edits = live.edits;
  const group = edits.mainGroup ?? view.mainGroup;
  const groups = view.groups;
  const skills = groups.find((g) => g.index === group)?.skills ?? [];
  const skill = edits.mainSkill ?? (group === view.mainGroup ? view.mainSkill : 1);
  const level = edits.level ?? view.level;
  const rows = WHAT_IF.filter((r) => view.base[r.key] !== undefined || view.stats[r.key] !== undefined);
  return (
    <>
      <Row label="Main skill">
        <Select
          testId="pob-main-group"
          width={CONTROL_W + 40}
          value={String(group)}
          options={groups.map((g) => ({
            value: String(g.index),
            label: g.enabled ? g.label : `${g.label} (off)`,
          }))}
          onChange={(v) => onEdit({ mainGroup: Number(v) })}
        />
      </Row>
      <Row label="Active skill">
        <Select
          testId="pob-main-skill"
          width={CONTROL_W + 40}
          disabled={skills.length < 2}
          value={String(skill)}
          options={skills.map((s, i) => ({ value: String(i + 1), label: s }))}
          onChange={(v) => onEdit({ mainSkill: Number(v) })}
        />
      </Row>
      <Row label="Character level">
        <NumberSlider
          testId="pob-level"
          label="Character level"
          value={level}
          min={1}
          max={100}
          width={CONTROL_W + 40}
          onChange={(v) => onEdit({ level: v })}
        />
      </Row>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 28, px: 1.5, mt: 1 }}>
        <Typography variant="caption" color="text.secondary" noWrap sx={{ flex: 1 }}>
          Stat
        </Typography>
        {cell('As imported', { head: true })}
        {cell('Now', { head: true })}
        {cell('Change', { head: true })}
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }} data-testid="pob-what-if-list">
        {rows.map((r) => {
          const before = view.base[r.key];
          const now = view.stats[r.key];
          const diff = before !== undefined && now !== undefined ? now - before : 0;
          const tone =
            Math.abs(diff) < 1e-9 ? 'text.secondary' : diff > 0 ? 'var(--ek-good)' : 'var(--ek-crit)';
          return (
            <Box key={r.key} sx={rowSx} data-testid={`pob-what-if-${r.key}`}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Trunc variant="body2">{statLabel(r.key)}</Trunc>
              </Box>
              {cell(formatStat(before, r.format))}
              {cell(formatStat(now, r.format), { testId: `pob-what-if-${r.key}-now` })}
              {cell(Math.abs(diff) < 1e-9 ? '-' : signed(diff, r.format), {
                color: tone,
                testId: `pob-what-if-${r.key}-change`,
              })}
            </Box>
          );
        })}
      </Box>
    </>
  );
}

const rowSx = {
  display: 'flex',
  alignItems: 'center',
  gap: 1,
  height: 28,
  px: 1.5,
  borderRadius: 'var(--ek-r-inner)',
  '&:nth-of-type(odd)': { bgcolor: 'var(--ek-well)' },
} as const;

/** The config options Path of Building shows for this build, searchable, each with its control. */
export function ConfigCard({ live, onEdit }: { live: LiveState | null; onEdit: (patch: EditPatch) => void }) {
  const [query, setQuery] = useState('');
  // a change shows at once; the saved edits replace it as soon as they arrive
  const [pending, setPending] = useState<{ base: string; values: Record<string, ConfigValue> }>({
    base: '',
    values: {},
  });
  const view = live?.view ?? null;
  const saved = live?.edits.config ?? {};
  const base = JSON.stringify(saved);
  const edits = pending.base === base ? { ...saved, ...pending.values } : saved;
  const change = (v: string, value: ConfigValue) => {
    setPending((p) => ({ base, values: { ...(p.base === base ? p.values : {}), [v]: value } }));
    onEdit({ config: { [v]: value } });
  };
  const words = searchWords(query);
  const all = view?.config ?? [];
  const shown = all.filter((c) => matchesSearch(words, c.label, c.section));
  return (
    <Card
      title="Configuration"
      count={view ? all.length : undefined}
      hint="Shown for this build"
      testId="pob-config"
      actions={
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search options"
          testId="pob-config-search"
          width={220}
        />
      }
    >
      <Box sx={{ height: BODY_H, overflowY: 'auto' }} data-testid="pob-config-list">
        {!view && <Empty fill>{EMPTY_LIVE}</Empty>}
        {view && shown.length === 0 && <Empty>No option matches the search.</Empty>}
        {shown.map((c) => (
          <ConfigRow
            key={c.var}
            option={c}
            value={c.var in edits ? edits[c.var]! : c.value}
            changed={c.var in edits}
            onChange={(v) => change(c.var, v)}
          />
        ))}
      </Box>
    </Card>
  );
}

function ConfigRow({
  option,
  value,
  changed,
  onChange,
}: {
  option: LiveConfig;
  value: ConfigValue;
  changed: boolean;
  onChange: (v: ConfigValue) => void;
}) {
  const testId = `pob-config-${option.var}`;
  return (
    <Box
      data-testid={testId}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        height: CONFIG_ROW,
        px: 1.5,
        borderRadius: 'var(--ek-r-inner)',
        '&:hover': { bgcolor: 'var(--ek-well)' },
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" color="text.primary" sx={{ fontWeight: changed ? 800 : 600 }}>
          {option.label}
        </Trunc>
        <Trunc variant="caption" color="text.secondary">
          {changed ? `${option.section}, changed` : option.section}
        </Trunc>
      </Box>
      <Box
        sx={{
          width: CONTROL_W,
          flexShrink: 0,
          display: 'flex',
          justifyContent: 'flex-end',
          // the switch draws its track inside its padding; line its edge up with the fields
          mr: option.kind === 'check' ? -1 : 0,
        }}
      >
        {option.kind === 'check' ? (
          <Toggle
            checked={value === true}
            onChange={(v) => onChange(v)}
            label={option.label}
            testId={`${testId}-input`}
          />
        ) : option.kind === 'list' ? (
          <Select
            testId={`${testId}-input`}
            width={CONTROL_W}
            value={String(value ?? '')}
            options={(option.options ?? []).map((o) => ({ value: String(o.value), label: o.label }))}
            onChange={(v) => {
              const o = option.options?.find((x) => String(x.value) === v);
              onChange(o ? o.value : v);
            }}
          />
        ) : (
          <NumberField key={String(value)} value={value} onCommit={onChange} testId={`${testId}-input`} />
        )}
      </Box>
    </Box>
  );
}

/** A number that saves on Enter or when it loses focus; empty puts the build's own value back. */
function NumberField({
  value,
  onCommit,
  testId,
}: {
  value: ConfigValue;
  onCommit: (v: number | null) => void;
  testId: string;
}) {
  const start = typeof value === 'number' ? String(value) : '';
  const [draft, setDraft] = useState(start);
  const commit = () => {
    if (draft === start) return;
    const n = Number(draft);
    if (draft.trim() === '') onCommit(null);
    else if (Number.isFinite(n)) onCommit(n);
    else setDraft(start);
  };
  return (
    <Box onBlur={commit}>
      <TextInput
        value={draft}
        onChange={setDraft}
        onEnter={commit}
        width={120}
        testId={testId}
        maxLength={12}
      />
    </Box>
  );
}

/** Gem, skill group, passive and item changes, in the order Path of Building applies them; each one can go. */
export function ChangesCard({
  live,
  onEdit,
}: {
  live: LiveState | null;
  onEdit: (patch: EditPatch) => void;
}) {
  const list = live?.edits.changes ?? [];
  if (!list.length) return null;
  const errors = new Map((live?.view?.changeErrors ?? []).map((e) => [e.id, e.error]));
  return (
    <Card
      title="Changes"
      count={list.length}
      hint="Path of Building applies them in order on the build as imported"
      testId="pob-changes"
    >
      <Box sx={{ maxHeight: BODY_H, overflowY: 'auto' }}>
        {list.map((c) => {
          const error = errors.get(c.id);
          return (
            <Box
              key={c.id}
              data-testid={`pob-change-${c.id}`}
              sx={{ ...rowSx, height: 'auto', minHeight: 44, py: 0.5, gap: 1.5 }}
            >
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ width: 28, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}
              >
                {`#${c.id}`}
              </Typography>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Trunc variant="body2">{c.label}</Trunc>
                {error && (
                  <Trunc variant="caption" color="var(--ek-crit)">
                    {`No longer applies: ${error}`}
                  </Trunc>
                )}
              </Box>
              <IconAction
                title="Remove this change"
                onClick={() => onEdit({ changes: list.filter((x) => x.id !== c.id) })}
                testId={`pob-change-${c.id}-remove`}
              >
                <CloseRounded fontSize="small" />
              </IconAction>
            </Box>
          );
        })}
      </Box>
    </Card>
  );
}
