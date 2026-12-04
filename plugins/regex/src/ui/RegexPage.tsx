import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import SaveRounded from '@mui/icons-material/SaveRounded';
import { Box, Button, Tab, Tabs, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, CardGrid, Empty, IconAction, Page, Select, usePlugin, usePluginData } from '@divbelt/ui';
import { useMemo, useState } from 'react';
import {
  buildRelic,
  buildStash,
  buildTablet,
  buildWaystone,
  DEFAULT_RELIC,
  DEFAULT_STASH,
  DEFAULT_TABLET,
  DEFAULT_WAYSTONE,
} from '../shared/builders';
import { EMPTY_CATALOG } from '../shared/catalog';
import { checkLength } from '../shared/compose';
import { activePreset, SLOT_COUNT, type PresetState } from '../shared/presets';
import type { CatalogResult } from '../shared/types';
import { RelicBuilder, StashBuilder, TabletBuilder, WaystoneBuilder } from './Builders';
import { PLUGIN } from './common';
import { PresetsCard } from './PresetsCard';

const TABS = [
  { id: 'stash', label: 'Stash and vendor', hint: 'Find items by rarity, properties and mod words' },
  { id: 'waystone', label: 'Waystones', hint: 'Pick mods to want and mods to avoid' },
  { id: 'tablet', label: 'Tablets', hint: 'Pick tablet types and mods' },
  { id: 'relic', label: 'Relics', hint: 'Pick relic mods' },
] as const;

type TabId = (typeof TABS)[number]['id'];

/** The builders, the live result with its length check, and the preset slots. */
export function RegexPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const [tab, setTab] = useState<TabId>('stash');
  const [stash, setStash] = useState(DEFAULT_STASH);
  const [waystone, setWaystone] = useState(DEFAULT_WAYSTONE);
  const [tablet, setTablet] = useState(DEFAULT_TABLET);
  const [relic, setRelic] = useState(DEFAULT_RELIC);
  const cat = usePluginData<CatalogResult>(PLUGIN, 'catalog');
  const catalog = cat.data?.catalog ?? EMPTY_CATALOG;
  const { data: state } = usePluginData<PresetState>(PLUGIN, 'state', [], ['changed']);

  const result = useMemo(() => {
    if (tab === 'stash') return buildStash(stash);
    if (tab === 'waystone') return buildWaystone(waystone, catalog.waystone);
    if (tab === 'tablet') return buildTablet(tablet, catalog.tablet, catalog.tabletTypes);
    return buildRelic(relic, catalog.relic);
  }, [tab, stash, waystone, tablet, relic, catalog]);

  const current = TABS.find((t) => t.id === tab)!;
  const needsData = tab !== 'stash';
  const dataNote = cat.error ?? cat.data?.error ?? null;

  return (
    <Page title="Regex" sub="Build game search text and keep it in preset slots">
      <Tabs value={tab} onChange={(_e, v: TabId) => setTab(v)} aria-label="Builder">
        {TABS.map((t) => (
          <Tab key={t.id} value={t.id} label={t.label} data-testid={`regex-tab-${t.id}`} />
        ))}
      </Tabs>
      <CardGrid cols="2:1">
        <Card title={current.label} hint={current.hint} testId="regex-builder">
          {needsData && dataNote && (
            <Typography variant="body2" sx={{ color: 'var(--ek-crit)', mb: 2 }}>
              {dataNote}
            </Typography>
          )}
          {needsData && !cat.data && !dataNote && <Empty>Loading game data</Empty>}
          {tab === 'stash' && <StashBuilder value={stash} onChange={setStash} />}
          {tab === 'waystone' && cat.data && (
            <WaystoneBuilder value={waystone} onChange={setWaystone} catalog={catalog} />
          )}
          {tab === 'tablet' && cat.data && (
            <TabletBuilder value={tablet} onChange={setTablet} catalog={catalog} />
          )}
          {tab === 'relic' && cat.data && (
            <RelicBuilder value={relic} onChange={setRelic} catalog={catalog} />
          )}
        </Card>
        <ResultCard
          text={result}
          state={state}
          label={current.label}
          onCopy={() => void api.invoke('copy', result)}
          onSave={(index, label) =>
            state && void api.invoke('set-slot', state.activeId, index, { label, regex: result })
          }
        />
      </CardGrid>
      {state && <PresetsCard state={state} />}
    </Page>
  );
}

function ResultCard({
  text,
  state,
  label,
  onCopy,
  onSave,
}: {
  text: string;
  state: PresetState | null;
  label: string;
  onCopy: () => void;
  onSave: (index: number, label: string) => void;
}) {
  const [slot, setSlot] = useState('0');
  const len = checkLength(text);
  const preset = state ? activePreset(state) : null;
  const options = Array.from({ length: SLOT_COUNT }, (_v, i) => {
    const l = preset?.slots[i]?.label;
    return { value: String(i), label: l ? `Slot ${i + 1}: ${l}` : `Slot ${i + 1}` };
  });
  const save = () => {
    const i = Number(slot);
    onSave(i, preset?.slots[i]?.label || label);
  };
  return (
    <Card
      title="Result"
      hint="Paste it into the game search box"
      testId="regex-result-card"
      actions={
        <IconAction title="Copy" onClick={onCopy} disabled={!text} testId="regex-copy">
          <ContentCopyRounded fontSize="small" />
        </IconAction>
      }
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Box
          data-testid="regex-result"
          sx={{
            height: 160,
            overflowY: 'auto',
            p: 1.5,
            bgcolor: 'var(--ek-well)',
            borderRadius: 'var(--ek-r-inner)',
            fontFamily: 'var(--ek-mono)',
            fontSize: 13,
            wordBreak: 'break-all',
            whiteSpace: 'pre-wrap',
            color: text ? 'text.primary' : 'text.secondary',
          }}
        >
          {text || 'Pick something to search for'}
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 20 }}>
          <Typography
            variant="caption"
            data-testid="regex-length"
            noWrap
            sx={{
              flexShrink: 0,
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 700,
              color: len.over ? 'var(--ek-crit)' : 'text.secondary',
            }}
          >
            {`${len.length} / ${len.limit}`}
          </Typography>
          <Typography
            variant="caption"
            data-testid="regex-warning"
            noWrap
            title={`Too long: the game search box takes at most ${len.limit} characters`}
            sx={{ minWidth: 0, color: 'var(--ek-crit)', visibility: len.over ? 'visible' : 'hidden' }}
          >
            Too long: the game search box takes at most {len.limit} characters
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Select value={slot} options={options} onChange={setSlot} width={200} testId="regex-save-slot" />
          <Button
            variant="contained"
            size="small"
            startIcon={<SaveRounded />}
            disabled={!text || !preset}
            onClick={save}
            data-testid="regex-save"
            sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            Save to slot
          </Button>
        </Box>
      </Box>
    </Card>
  );
}
