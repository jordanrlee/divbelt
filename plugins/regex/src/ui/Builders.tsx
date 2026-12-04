import { Box, Checkbox, Typography } from '@mui/material';
import { Select, TextInput, Trunc } from '@divbelt/ui';
import { useState } from 'react';
import {
  MAX_TIER,
  WAYSTONE_HEADERS,
  type RelicInput,
  type StashInput,
  type TabletInput,
  type WaystoneHeader,
  type WaystoneInput,
} from '../shared/builders';
import type { Catalog } from '../shared/catalog';
import { STASH_PROPERTIES } from '../shared/stash';
import { Check, ExtraText, Field, MinInput, ModeSelect, RarityPicker } from './fields';
import { ModList } from './ModList';

const column = { display: 'flex', flexDirection: 'column', gap: 2 } as const;
const line = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2 } as const;

/** Stash and vendor: rarity, common item properties with minimums, and extra words. */
export function StashBuilder({ value, onChange }: { value: StashInput; onChange: (v: StashInput) => void }) {
  const pick = (id: string) => value.properties.find((p) => p.key === id);
  const [words, setWords] = useState(value.words.join(', '));
  return (
    <Box sx={column}>
      <RarityPicker value={value.rarity} onChange={(rarity) => onChange({ ...value, rarity })} />
      <Field label="Properties">
        <Box
          data-testid="regex-properties"
          sx={{
            height: 320,
            overflowY: 'auto',
            bgcolor: 'var(--ek-well)',
            borderRadius: 'var(--ek-r-inner)',
            py: 0.5,
          }}
        >
          {STASH_PROPERTIES.map((prop) => {
            const p = pick(prop.id);
            return (
              <Box key={prop.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, height: 36, pr: 1 }}>
                <Checkbox
                  size="small"
                  checked={!!p}
                  onChange={(_e, on) =>
                    onChange({
                      ...value,
                      properties: on
                        ? [...value.properties, { key: prop.id, min: null }]
                        : value.properties.filter((x) => x.key !== prop.id),
                    })
                  }
                  slotProps={{ input: { 'aria-label': prop.label } as Record<string, string> }}
                />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc variant="body2">{prop.label}</Trunc>
                </Box>
                <Typography variant="caption" sx={{ width: 72, color: 'text.secondary', flexShrink: 0 }}>
                  {prop.group}
                </Typography>
                <MinInput
                  value={p?.min ?? null}
                  onChange={(min) =>
                    onChange({
                      ...value,
                      properties: value.properties.map((x) => (x.key === prop.id ? { ...x, min } : x)),
                    })
                  }
                  label={`Minimum ${prop.label.toLowerCase()}`}
                  hidden={!p || !prop.withMin}
                  testId={`regex-min-${prop.id}`}
                />
              </Box>
            );
          })}
        </Box>
      </Field>
      <Box sx={line}>
        <ModeSelect
          value={value.mode}
          onChange={(mode) => onChange({ ...value, mode })}
          testId="regex-stash-mode"
        />
        <Box sx={{ flex: 1, minWidth: 200 }}>
          <TextInput
            value={words}
            onChange={(t) => {
              setWords(t);
              onChange({ ...value, words: t.split(',') });
            }}
            placeholder="More words, separated by commas"
            width="100%"
            maxLength={250}
            testId="regex-words"
          />
        </Box>
      </Box>
      <ExtraText value={value.extra} onChange={(extra) => onChange({ ...value, extra })} />
    </Box>
  );
}

const TIERS = Array.from({ length: MAX_TIER }, (_v, i) => ({ value: String(i + 1), label: `Tier ${i + 1}` }));
const CORRUPTED = [
  { value: 'any', label: 'Corrupted or not' },
  { value: 'yes', label: 'Only corrupted' },
  { value: 'no', label: 'Only not corrupted' },
];

/** Waystones: tier, rarity, header minimums, wanted mods and mods to avoid. */
export function WaystoneBuilder({
  value,
  onChange,
  catalog,
}: {
  value: WaystoneInput;
  onChange: (v: WaystoneInput) => void;
  catalog: Catalog;
}) {
  return (
    <Box sx={column}>
      <RarityPicker value={value.rarity} onChange={(rarity) => onChange({ ...value, rarity })} />
      <Box sx={line}>
        <Field label="Lowest tier">
          <Select
            value={String(value.tierMin)}
            options={TIERS}
            onChange={(v) => onChange({ ...value, tierMin: Number(v) })}
            width={140}
            testId="regex-tier-min"
          />
        </Field>
        <Field label="Highest tier">
          <Select
            value={String(value.tierMax)}
            options={TIERS}
            onChange={(v) => onChange({ ...value, tierMax: Number(v) })}
            width={140}
            testId="regex-tier-max"
          />
        </Field>
        <Field label="Corruption">
          <Select
            value={value.corrupted}
            options={CORRUPTED}
            onChange={(v) => onChange({ ...value, corrupted: v === 'yes' || v === 'no' ? v : 'any' })}
            width={200}
          />
        </Field>
      </Box>
      <Check
        label="Delirious"
        checked={value.delirious}
        onChange={(delirious) => onChange({ ...value, delirious })}
      />
      <Field label="Header minimums">
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 1 }}>
          {(Object.keys(WAYSTONE_HEADERS) as WaystoneHeader[]).map((k) => (
            <Box key={k} sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 32 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Trunc variant="body2">{WAYSTONE_HEADERS[k].label}</Trunc>
              </Box>
              <MinInput
                value={value.headers[k] ?? null}
                onChange={(min) => onChange({ ...value, headers: { ...value.headers, [k]: min } })}
                label={`Minimum ${WAYSTONE_HEADERS[k].label.toLowerCase()} in percent`}
                testId={`regex-header-${k}`}
              />
            </Box>
          ))}
        </Box>
      </Field>
      <Field label="Mods: tick to want, block to avoid">
        <ModList
          options={catalog.waystone}
          picks={value.want}
          avoid={value.avoid}
          onChange={(want, avoid) => onChange({ ...value, want, avoid })}
          allowAvoid
          testId="regex-waystone-mods"
        />
      </Field>
      <ModeSelect value={value.wantMode} onChange={(wantMode) => onChange({ ...value, wantMode })} />
      <ExtraText value={value.extra} onChange={(extra) => onChange({ ...value, extra })} />
    </Box>
  );
}

/** Tablets: type, rarity, uses left and mods. */
export function TabletBuilder({
  value,
  onChange,
  catalog,
}: {
  value: TabletInput;
  onChange: (v: TabletInput) => void;
  catalog: Catalog;
}) {
  return (
    <Box sx={column}>
      <RarityPicker
        value={value.rarity}
        onChange={(rarity) => onChange({ ...value, rarity })}
        without={['unique']}
      />
      <Field label="Tablet type">
        <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1 }}>
          {catalog.tabletTypes.map((t) => (
            <Check
              key={t.tag}
              label={t.label}
              checked={value.types.includes(t.tag)}
              onChange={(on) =>
                onChange({
                  ...value,
                  types: on ? [...value.types, t.tag] : value.types.filter((x) => x !== t.tag),
                })
              }
            />
          ))}
        </Box>
      </Field>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 32 }}>
        <Typography variant="body2">Uses left, at least</Typography>
        <MinInput
          value={value.minUses}
          onChange={(minUses) => onChange({ ...value, minUses })}
          label="Minimum uses left"
          testId="regex-uses"
        />
      </Box>
      <Field label="Mods">
        <ModList
          options={catalog.tablet}
          picks={value.mods}
          avoid={[]}
          onChange={(mods) => onChange({ ...value, mods })}
          testId="regex-tablet-mods"
        />
      </Field>
      <ModeSelect value={value.mode} onChange={(mode) => onChange({ ...value, mode })} />
      <ExtraText value={value.extra} onChange={(extra) => onChange({ ...value, extra })} />
    </Box>
  );
}

/** Relics: mods with optional minimums. */
export function RelicBuilder({
  value,
  onChange,
  catalog,
}: {
  value: RelicInput;
  onChange: (v: RelicInput) => void;
  catalog: Catalog;
}) {
  return (
    <Box sx={column}>
      <Field label="Mods">
        <ModList
          options={catalog.relic}
          picks={value.mods}
          avoid={[]}
          onChange={(mods) => onChange({ ...value, mods })}
          testId="regex-relic-mods"
        />
      </Field>
      <ModeSelect value={value.mode} onChange={(mode) => onChange({ ...value, mode })} />
      <ExtraText value={value.extra} onChange={(extra) => onChange({ ...value, extra })} />
    </Box>
  );
}
