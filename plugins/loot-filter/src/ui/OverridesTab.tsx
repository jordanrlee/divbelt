import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { Autocomplete, Box, ButtonBase, TextField, Typography } from '@mui/material';
import type { Visibility } from '@divbelt/filter';
import { Card, Chip, Empty, IconAction, Select, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import { patchStyle } from '../shared/style';
import type { BaseOption, BaseOverride, Profile, SampleRarity, StylePatch } from '../shared/types';
import { Ground, LabelPreview, PLUGIN, VirtualList } from './parts';
import { StyleEditor } from './StyleEditor';

const LIST_HEIGHT = 420;
const ROW = 52;
const KEEP = 'keep';

const VIS_OPTIONS = [
  { value: KEEP, label: 'Filter decides' },
  { value: 'Show', label: 'Show' },
  { value: 'Minimal', label: 'Minimal' },
  { value: 'Hide', label: 'Hide' },
];

const visLabel = (v: Visibility | null) =>
  v === null ? 'Filter decides' : v === 'Hide' ? 'Hidden' : 'Shown';

const rarityOf = (cls: string | undefined): SampleRarity =>
  cls && /currency|essence|omen|rune|fragment|soul core|catalyst/i.test(cls)
    ? 'currency'
    : cls && /gem/i.test(cls)
      ? 'gem'
      : 'normal';

/** Overrides for single bases, layered on top of the base filter in every rule that could catch them. */
export function OverridesTab({ profile }: { profile: Profile }) {
  const api = usePlugin(PLUGIN);
  const bases = usePluginData<BaseOption[]>(PLUGIN, 'bases');
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState<BaseOption | null>(null);
  const classOf = new Map((bases.data ?? []).map((b) => [b.name, b.itemClass]));
  const list = profile.overrides;
  const current = list.find((o) => o.baseType === picked) ?? list[0] ?? null;
  const save = (o: BaseOverride) => void api.invoke('set-override', o);

  const add = () => {
    if (!adding) return;
    if (!list.some((o) => o.baseType === adding.name))
      save({ baseType: adding.name, visibility: 'Show', style: {} });
    setPicked(adding.name);
    setAdding(null);
  };

  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
      <Card
        title="Base overrides"
        count={list.length}
        hint="Each override wins over the filter for one base, in this profile only"
      >
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1.5 }}>
          <Autocomplete
            size="small"
            options={bases.data ?? []}
            value={adding}
            onChange={(_e, v) => setAdding(v)}
            getOptionLabel={(o) => o.name}
            isOptionEqualToValue={(a, b) => a.name === b.name}
            filterOptions={(opts, { inputValue }) => {
              const q = inputValue.trim().toLowerCase();
              return (q ? opts.filter((o) => o.name.toLowerCase().includes(q)) : opts).slice(0, 50);
            }}
            renderOption={(props, o) => (
              <Box component="li" {...props} key={o.name}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc>{o.name}</Trunc>
                  <Trunc variant="caption" color="text.secondary">
                    {o.itemClass}
                  </Trunc>
                </Box>
              </Box>
            )}
            renderInput={(params) => (
              <TextField
                {...params}
                placeholder={bases.error ? 'Game data is missing' : 'Find a base'}
                slotProps={{
                  ...params.slotProps,
                  htmlInput: { ...params.slotProps.htmlInput, 'data-testid': 'loot-filter-base-input' },
                }}
              />
            )}
            sx={{ flex: 1 }}
            noOptionsText="No base with that name"
          />
          <IconAction
            title="Add the override"
            onClick={add}
            disabled={!adding}
            testId="loot-filter-add-override"
          >
            <AddRounded fontSize="small" />
          </IconAction>
        </Box>
        {list.length === 0 ? (
          <Empty>No overrides yet. Find a base to show, hide or restyle it everywhere.</Empty>
        ) : (
          <VirtualList
            items={list}
            rowHeight={ROW}
            height={LIST_HEIGHT - 56}
            testId="loot-filter-overrides"
            render={(o) => (
              <ButtonBase
                // a div, because a row holds its own sound button
                component="div"
                onClick={() => setPicked(o.baseType)}
                aria-selected={current?.baseType === o.baseType}
                data-testid="loot-filter-override"
                sx={{
                  width: '100%',
                  height: '100%',
                  px: 1.5,
                  gap: 1,
                  justifyContent: 'flex-start',
                  borderRadius: 'var(--ek-r-inner)',
                  bgcolor: current?.baseType === o.baseType ? 'var(--ek-obs3)' : 'transparent',
                  '&:hover': {
                    bgcolor: current?.baseType === o.baseType ? 'var(--ek-obs3)' : 'var(--ek-obs2)',
                  },
                }}
              >
                <Box sx={{ width: 230, flexShrink: 0, display: 'flex', overflow: 'hidden' }}>
                  <LabelPreview
                    style={patchStyle({}, o.style)}
                    name={o.baseType}
                    rarity={rarityOf(classOf.get(o.baseType))}
                    hidden={o.visibility === 'Hide'}
                  />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                  <Trunc variant="caption" color="text.secondary">
                    {classOf.get(o.baseType) ?? 'Unknown class'}
                  </Trunc>
                </Box>
                <Box sx={{ width: 112, display: 'flex', justifyContent: 'flex-end', flexShrink: 0 }}>
                  <Chip tone={o.visibility === 'Hide' ? 'dim' : o.visibility ? 'good' : 'dim'}>
                    {visLabel(o.visibility)}
                  </Chip>
                </Box>
              </ButtonBase>
            )}
          />
        )}
      </Card>
      {current ? (
        <Card
          title={current.baseType}
          hint={classOf.get(current.baseType) ?? 'Base override'}
          testId="loot-filter-override-card"
          actions={
            <IconAction
              title="Remove the override"
              onClick={() => void api.invoke('remove-override', current.baseType)}
              testId="loot-filter-remove-override"
            >
              <DeleteOutlineRounded fontSize="small" />
            </IconAction>
          }
        >
          <Ground height={80}>
            <LabelPreview
              style={patchStyle({}, current.style)}
              name={current.baseType}
              rarity={rarityOf(classOf.get(current.baseType))}
              scale={0.75}
              hidden={current.visibility === 'Hide'}
            />
          </Ground>
          <Box sx={{ height: 48, display: 'flex', alignItems: 'center', gap: 1.5, mt: 1 }}>
            <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
              Visibility
            </Typography>
            <Select
              value={current.visibility ?? KEEP}
              options={VIS_OPTIONS}
              width={160}
              testId="loot-filter-override-visibility"
              onChange={(v) => save({ ...current, visibility: v === KEEP ? null : (v as Visibility) })}
            />
          </Box>
          <StyleEditor
            style={patchStyle({}, current.style)}
            testId="loot-filter-override-style"
            onPatch={(p: StylePatch) => {
              const style: StylePatch = { ...current.style };
              for (const [k, v] of Object.entries(p)) {
                if (v === null) delete style[k];
                else style[k] = v;
              }
              save({ ...current, style });
            }}
          />
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
            Unset values keep the filter's own style for this base.
          </Typography>
        </Card>
      ) : (
        <Card title="Override" hint="Pick or add an override to edit it">
          <Empty>Nothing picked.</Empty>
        </Card>
      )}
    </Box>
  );
}
