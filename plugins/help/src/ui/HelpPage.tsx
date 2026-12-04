import ExploreRounded from '@mui/icons-material/ExploreRounded';
import { Box, Button, Tab, Tabs, Typography } from '@mui/material';
import type { HotkeysState, PageProps, PluginInfo } from '@divbelt/plugin-api/ui';
import { Card, Empty, invoke, Page, SearchField, Trunc, useLive } from '@divbelt/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { searchGuides, type Guide, type SearchHit } from '../shared/guides';
import { filterSheet, hotkeySheet, type SheetRow } from '../shared/hotkey-sheet';
import { ALL_GUIDES, GETTING_STARTED_GUIDE } from './guide-files';
import { clearWantedGuide, wantedGuide } from './guide-store';
import { Markdown } from './Markdown';
import { ReportTab } from './ReportTab';
import { requestTour } from './tour-store';

const TABS = ['Guides', 'Hotkeys', 'Report a problem'] as const;
type HelpTab = (typeof TABS)[number];

const LIST_HEIGHT = 'calc(100vh - 300px)';

/** Getting started, a guide per tool with search, the hotkey sheet and how to report a problem. */
export function HelpPage(_props: PageProps) {
  const [tab, setTab] = useState<HelpTab>('Guides');
  return (
    <Page
      title="Help"
      sub="Getting started, a guide for every tool and your hotkeys"
      actions={
        <Button
          variant="outlined"
          startIcon={<ExploreRounded />}
          onClick={requestTour}
          data-testid="help-tour"
        >
          Take the tour
        </Button>
      }
    >
      <Tabs
        value={tab}
        onChange={(_e, v: HelpTab) => setTab(v)}
        sx={{
          minHeight: 40,
          '& .MuiTab-root.Mui-selected': {
            bgcolor: 'var(--ek-obs3)',
            borderRadius: 'var(--ek-radius)',
            color: 'text.primary',
          },
        }}
      >
        {TABS.map((t) => (
          <Tab key={t} value={t} label={t} data-testid={`help-tab-${t.split(' ')[0]!.toLowerCase()}`} />
        ))}
      </Tabs>
      {tab === 'Guides' && <GuidesTab />}
      {tab === 'Hotkeys' && <HotkeysTab />}
      {tab === 'Report a problem' && <ReportTab />}
    </Page>
  );
}

function GuidesTab() {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string>(() => wantedGuide() ?? GETTING_STARTED_GUIDE.id);
  const list = useRef<HTMLDivElement>(null);
  // a guide asked for from a tool page is scrolled into the middle of the list
  useEffect(() => {
    clearWantedGuide();
    const box = list.current;
    const row = box?.querySelector('[aria-selected="true"]');
    if (!box || !row) return;
    const b = box.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    box.scrollTop += r.top - b.top - (b.height - r.height) / 2;
  }, []);
  const hits = useMemo(() => searchGuides(ALL_GUIDES, query), [query]);
  const searching = query.trim().length > 0;
  const guide: Guide = ALL_GUIDES.find((g) => g.id === picked) ?? GETTING_STARTED_GUIDE;
  const reader = useRef<HTMLDivElement>(null);
  const shown = useRef(picked);
  // a newly picked guide starts at its title when the page was scrolled past it
  useEffect(() => {
    if (shown.current === picked) return;
    shown.current = picked;
    const el = reader.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView?.({ block: 'start' });
  }, [picked]);
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '300px minmax(0, 1fr)', gap: 2, alignItems: 'start' }}>
      <Box
        component="section"
        sx={{
          bgcolor: 'background.paper',
          borderRadius: 'var(--ek-r-panel)',
          border: 1,
          borderColor: 'divider',
          p: 1.5,
          display: 'flex',
          flexDirection: 'column',
          gap: 1,
          position: 'sticky',
          top: 24,
        }}
      >
        <SearchField value={query} onChange={setQuery} placeholder="Search the guides" testId="help-search" />
        <Box sx={{ height: 20, px: 1 }}>
          <Typography variant="caption" component="div" noWrap data-testid="help-result-count">
            {searching
              ? hits.length === 1
                ? '1 guide'
                : `${hits.length} guides`
              : `${ALL_GUIDES.length - 1} tool guides`}
          </Typography>
        </Box>
        <Box
          role="listbox"
          ref={list}
          aria-label="Guides"
          sx={{ height: LIST_HEIGHT, minHeight: 240, overflowY: 'auto', mx: -0.5, px: 0.5 }}
          data-testid="help-guide-list"
        >
          {hits.length === 0 && <Empty>No guide has these words.</Empty>}
          {hits.map((h) => (
            <GuideRow
              key={h.guide.id}
              hit={h}
              selected={h.guide.id === guide.id}
              onPick={() => setPicked(h.guide.id)}
            />
          ))}
        </Box>
      </Box>
      <Box
        ref={reader}
        component="article"
        data-testid="help-guide"
        sx={{
          minWidth: 0,
          scrollMarginTop: 24,
          bgcolor: 'background.paper',
          borderRadius: 'var(--ek-r-panel)',
          border: 1,
          borderColor: 'divider',
          px: 3,
          pt: 2.5,
          pb: 3,
        }}
      >
        <Typography variant="h2" component="h2" sx={{ mb: 1 }}>
          {guide.title}
        </Typography>
        <Markdown blocks={guide.blocks} />
      </Box>
    </Box>
  );
}

function GuideRow({ hit, selected, onPick }: { hit: SearchHit; selected: boolean; onPick: () => void }) {
  const s = hit.snippet;
  return (
    <Box
      role="option"
      aria-selected={selected}
      tabIndex={0}
      onClick={onPick}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick())}
      data-testid={`help-guide-${hit.guide.id}`}
      sx={{
        height: 56,
        px: 1.25,
        borderRadius: 'var(--ek-r-inner)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        cursor: 'pointer',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-obs2)' },
        outline: 'none',
        '&:focus-visible': { bgcolor: 'var(--ek-obs3)' },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc
            variant="body2"
            sx={{ fontWeight: 700, color: selected ? 'text.primary' : 'text.secondary' }}
          >
            {hit.guide.title}
          </Trunc>
        </Box>
        {hit.count > 0 && (
          <Typography variant="caption" sx={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
            {hit.count}
          </Typography>
        )}
      </Box>
      <Typography
        variant="caption"
        noWrap
        component="div"
        title={s ? `${s.before}${s.match}${s.after}` : hit.guide.summary}
      >
        {s ? (
          <>
            {s.before}
            <Box component="span" sx={{ color: 'text.primary', fontWeight: 700 }}>
              {s.match}
            </Box>
            {s.after}
          </>
        ) : (
          hit.guide.summary
        )}
      </Typography>
    </Box>
  );
}

function HotkeysTab() {
  const state = useLive<HotkeysState, 'hotkeys:state'>(
    () => invoke('hotkeys:get'),
    'hotkeys:state',
    (s) => s,
  );
  const [plugins, setPlugins] = useState<PluginInfo[] | null>(null);
  const [filter, setFilter] = useState('');
  useEffect(() => {
    let alive = true;
    void invoke('plugins:list').then((p) => alive && setPlugins(p));
    return () => {
      alive = false;
    };
  }, []);
  const groups = useMemo(() => {
    if (!state || !plugins) return [];
    const names = new Map(
      plugins.filter((p) => p.enabled && !p.error).map((p) => [p.manifest.id, p.manifest.name]),
    );
    return hotkeySheet(state, names);
  }, [state, plugins]);
  if (!state || !plugins) return null;
  const shown = filterSheet(groups, filter);
  return (
    <Card
      title="Your hotkeys"
      count={groups.reduce((n, g) => n + g.rows.length, 0)}
      hint="As you set them. Most work only while the game has focus."
      actions={
        <Button
          size="small"
          onClick={() => void invoke('app:show-window', 'settings')}
          data-testid="help-change-hotkeys"
        >
          Change in Settings
        </Button>
      }
      testId="help-hotkeys"
    >
      <Box sx={{ maxWidth: 360, mb: 2 }}>
        <SearchField
          value={filter}
          onChange={setFilter}
          placeholder="Find a hotkey"
          testId="help-hotkey-filter"
        />
      </Box>
      {shown.length === 0 && (
        <Empty>{groups.length === 0 ? 'No tool has hotkeys.' : 'No hotkey matches.'}</Empty>
      )}
      <Box sx={{ columnCount: { xs: 1, md: 2 }, columnGap: '32px' }}>
        {shown.map((g) => (
          <Box
            key={g.pluginId}
            sx={{ breakInside: 'avoid', pb: 1.5 }}
            data-testid={`help-hotkeys-${g.pluginId}`}
          >
            <Typography
              variant="caption"
              component="div"
              sx={{ fontWeight: 700, height: 28, lineHeight: '28px' }}
            >
              {g.name}
            </Typography>
            {g.rows.map((r) => (
              <HotkeyRow key={r.id} row={r} />
            ))}
          </Box>
        ))}
      </Box>
    </Card>
  );
}

const STATUS_NOTE: Record<SheetRow['status'], string> = {
  ok: '',
  unset: 'Not set',
  conflict: 'Off: another action uses these keys',
  failed: 'Off: another app holds these keys',
};

function HotkeyRow({ row }: { row: SheetRow }) {
  const off = row.status === 'conflict' || row.status === 'failed';
  const tip = [row.gameOnly ? 'Works while the game has focus' : 'Works anywhere', STATUS_NOTE[row.status]]
    .filter(Boolean)
    .join('. ');
  return (
    <Box
      sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 36, minWidth: 0 }}
      data-testid={`help-hotkey-${row.id}`}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2">{row.label}</Trunc>
      </Box>
      <Box
        title={tip}
        sx={{
          flexShrink: 0,
          width: 150,
          height: 26,
          px: 1.25,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 'var(--ek-r-inner)',
          bgcolor: row.hotkey ? 'var(--ek-obs3)' : 'transparent',
          color: off ? 'var(--ek-crit)' : row.hotkey ? 'text.primary' : 'text.secondary',
          fontSize: 12,
          fontWeight: 700,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {row.hotkey ?? 'Not set'}
      </Box>
    </Box>
  );
}
