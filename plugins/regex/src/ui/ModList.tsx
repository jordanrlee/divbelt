import BlockRounded from '@mui/icons-material/BlockRounded';
import { Box, Checkbox, IconButton, Tooltip, Typography } from '@mui/material';
import { Empty, TextInput, Trunc } from '@divbelt/ui';
import { useState } from 'react';
import type { Choice } from '../shared/builders';
import type { ModOption } from '../shared/catalog';
import { MinInput } from './fields';

/** The mod line with its roll range in place of the first "#". */
export const shownText = (o: ModOption): string =>
  o.range
    ? o.text.replace('#', o.range[0] === o.range[1] ? String(o.range[0]) : `(${o.range[0]}-${o.range[1]})`)
    : o.text;

/** A filterable, scrolling list of mods to want and, when allowed, to avoid. */
export function ModList({
  options,
  picks,
  avoid,
  onChange,
  allowAvoid,
  testId,
}: {
  options: readonly ModOption[];
  picks: readonly Choice[];
  avoid: readonly string[];
  onChange: (picks: Choice[], avoid: string[]) => void;
  allowAvoid?: boolean;
  testId?: string;
}) {
  const [filter, setFilter] = useState('');
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = options.filter((o) => {
    const t = shownText(o).toLowerCase();
    return words.every((w) => t.includes(w));
  });
  const pick = (key: string) => picks.find((p) => p.key === key);
  const unpicked = (key: string) => picks.filter((p) => p.key !== key);
  const unavoided = (key: string) => avoid.filter((k) => k !== key);
  const toggle = (key: string, on: boolean) =>
    onChange(on ? [...picks, { key, min: null }] : unpicked(key), on ? unavoided(key) : [...avoid]);
  const toggleAvoid = (key: string) => {
    const on = !avoid.includes(key);
    onChange(on ? unpicked(key) : [...picks], on ? [...avoid, key] : unavoided(key));
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <TextInput
        value={filter}
        onChange={setFilter}
        placeholder="Filter mods"
        width="100%"
        testId={`${testId}-filter`}
      />
      <Box
        data-testid={testId}
        sx={{
          height: 320,
          overflowY: 'auto',
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-r-inner)',
          py: 0.5,
        }}
      >
        {shown.length === 0 && <Empty>No mods match the filter.</Empty>}
        {shown.map((o) => {
          const p = pick(o.key);
          const avoided = avoid.includes(o.key);
          const text = shownText(o);
          return (
            <Box key={o.key} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, height: 36, pr: 1 }}>
              <Checkbox
                size="small"
                checked={!!p}
                onChange={(_e, v) => toggle(o.key, v)}
                slotProps={{ input: { 'aria-label': text } as Record<string, string> }}
              />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Trunc variant="body2" color={avoided ? 'text.secondary' : undefined}>
                  {text}
                </Trunc>
              </Box>
              <Typography variant="caption" sx={{ width: 44, color: 'text.secondary', flexShrink: 0 }}>
                {o.affix === 'prefix' ? 'Prefix' : 'Suffix'}
              </Typography>
              <MinInput
                value={p?.min ?? null}
                onChange={(min) =>
                  onChange(
                    picks.map((x) => (x.key === o.key ? { ...x, min } : x)),
                    [...avoid],
                  )
                }
                label={`Minimum for ${text}`}
                hidden={!p || o.numberFirst === null}
              />
              {allowAvoid && (
                <Tooltip title={avoided ? 'Stop avoiding this mod' : 'Avoid items with this mod'}>
                  <IconButton
                    size="small"
                    aria-label={`Avoid ${text}`}
                    aria-pressed={avoided}
                    onClick={() => toggleAvoid(o.key)}
                    sx={{
                      color: avoided ? 'var(--ek-bone)' : 'text.secondary',
                      bgcolor: avoided ? 'var(--ek-obs3)' : 'transparent',
                    }}
                  >
                    <BlockRounded fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
