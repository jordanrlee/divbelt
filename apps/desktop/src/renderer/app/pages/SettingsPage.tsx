import { Box, Button, Tab, Tabs, Typography } from '@mui/material';
import type { HotkeysState, PluginInfo } from '@divbelt/plugin-api/ui';
import {
  Card,
  CardGrid,
  Chip,
  Empty,
  HotkeyInput,
  invoke,
  matchesSearch,
  Page,
  ResetButton,
  Row,
  SearchField,
  Select,
  SettingsForm,
  Toggle,
  Trunc,
  useLive,
  useSettings,
} from '@divbelt/ui';
import type { SettingsSchema } from '@divbelt/core';
import { useEffect, useState } from 'react';
import { APP_SCHEMA_VIEW } from './app-schema';

const TABS = ['General', 'Hotkeys', 'Tools', 'Backup'] as const;

/** App settings, hotkeys, per-tool settings and backups. */
export function SettingsPage({
  plugins,
  onPluginsChanged,
}: {
  plugins: PluginInfo[];
  onPluginsChanged: () => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('General');
  return (
    <Page title="Settings" sub="Everything saves as you change it">
      <Tabs
        value={tab}
        onChange={(_e, v) => setTab(v)}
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
          <Tab key={t} value={t} label={t} data-testid={`settings-tab-${t.toLowerCase()}`} />
        ))}
      </Tabs>
      {tab === 'General' && <GeneralTab />}
      {tab === 'Hotkeys' && <HotkeysTab plugins={plugins} />}
      {tab === 'Tools' && <ToolsTab plugins={plugins} onChanged={onPluginsChanged} />}
      {tab === 'Backup' && <BackupTab />}
    </Page>
  );
}

function GeneralTab() {
  const [values, set] = useSettings('app');
  const schema = APP_SCHEMA_VIEW;
  const [leagues, setLeagues] = useState<Array<{ id: string; text: string }>>([]);
  useEffect(() => {
    void invoke('app:leagues').then(setLeagues, () => setLeagues([]));
  }, []);
  if (!values) return null;
  return (
    <>
      <Card title="League" hint="Prices and trade searches use this league">
        <Row label="League" hint="Automatic picks the current softcore challenge league">
          <Select
            testId="league-select"
            value={String(values.league ?? '')}
            onChange={(v) => void set('league', v)}
            width={280}
            options={[
              { value: '', label: 'Automatic' },
              ...leagues.map((l) => ({ value: l.id, label: l.text })),
            ]}
          />
        </Row>
      </Card>
      <SettingsForm schema={schema} values={values} onChange={(k, v) => void set(k, v)} />
    </>
  );
}

function HotkeysTab({ plugins }: { plugins: PluginInfo[] }) {
  const state = useLive<HotkeysState, 'hotkeys:state'>(
    () => invoke('hotkeys:get'),
    'hotkeys:state',
    (s) => s,
  );
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  if (!state) return null;
  const names = new Map(plugins.map((p) => [p.manifest.id, p.manifest.name]));
  const conflicted = new Set(state.conflicts.flatMap((c) => c.ids));
  const groups = [...new Set(state.bindings.map((b) => b.pluginId))];
  const shown = state.bindings.filter((b) =>
    matchesSearch(query, b.label, names.get(b.pluginId) ?? b.pluginId),
  );
  const shownGroups = groups.filter((g) => shown.some((b) => b.pluginId === g));
  return (
    <>
      <Card
        title="Hotkeys"
        hint="Click a box and press the keys. Backspace clears it, Escape cancels."
        actions={<ResetButton onReset={() => void invoke('hotkeys:reset')} label="Reset all" />}
      >
        {state.conflicts.length > 0 && (
          <Typography variant="body2" sx={{ color: 'var(--ek-crit)', mb: 1 }} data-testid="hotkey-conflicts">
            {state.conflicts.map((c) => `${c.hotkey} is used ${c.ids.length} times`).join('. ')}. Both stay
            off until you change one.
          </Typography>
        )}
        {error && (
          <Typography variant="body2" sx={{ color: 'var(--ek-crit)', mb: 1 }}>
            {error}
          </Typography>
        )}
        {groups.length > 0 && (
          <Box sx={{ maxWidth: 360, mb: 1 }}>
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Find a hotkey or tool"
              testId="hotkey-search"
            />
          </Box>
        )}
        {groups.length === 0 && <Empty>No tool has hotkeys yet.</Empty>}
        {groups.length > 0 && shownGroups.length === 0 && <Empty>Nothing matches the search.</Empty>}
        {shownGroups.map((g) => (
          <Box key={g} sx={{ mb: 1 }}>
            <Typography variant="caption" component="div" sx={{ fontWeight: 700, pt: 1 }}>
              {names.get(g) ?? g}
            </Typography>
            {shown
              .filter((b) => b.pluginId === g)
              .map((b) => (
                <Row
                  key={b.id}
                  label={b.label}
                  hint={b.defaultHotkey ? `Default ${b.defaultHotkey}` : 'No default'}
                  testId={`hotkey-${b.id}`}
                >
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    <Box
                      sx={{
                        width: 96,
                        display: 'flex',
                        justifyContent: 'flex-end',
                        visibility: state.failed.includes(b.id) ? 'visible' : 'hidden',
                      }}
                    >
                      <Chip tone="warn" title="Another app holds this key">
                        In use
                      </Chip>
                    </Box>
                    <HotkeyInput
                      value={b.hotkey}
                      conflict={conflicted.has(b.id)}
                      testId={`hotkey-input-${b.id}`}
                      onChange={(v) =>
                        void invoke('hotkeys:set', b.id, v).then(
                          () => setError(null),
                          (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
                        )
                      }
                    />
                  </Box>
                </Row>
              ))}
          </Box>
        ))}
      </Card>
    </>
  );
}

function ToolsTab({ plugins, onChanged }: { plugins: PluginInfo[]; onChanged: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <CardGrid cols={1}>
      <Card title="Tools" count={plugins.length} hint="Turn tools on or off and change their settings">
        {plugins.map((p) => (
          <Box key={`${p.manifest.id}-${p.error ?? ''}`}>
            <Row
              label={p.manifest.name}
              hint={p.error ?? p.manifest.description}
              testId={`tool-${p.manifest.id}`}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Button
                  size="small"
                  sx={{ width: 96, visibility: p.manifest.settings?.sections.length ? 'visible' : 'hidden' }}
                  onClick={() => setOpen(open === p.manifest.id ? null : p.manifest.id)}
                >
                  {open === p.manifest.id ? 'Hide' : 'Settings'}
                </Button>
                <Toggle
                  checked={p.enabled && !p.error}
                  label={`Turn ${p.manifest.name} on or off`}
                  testId={`tool-toggle-${p.manifest.id}`}
                  onChange={(v) => void invoke('plugins:set-enabled', p.manifest.id, v).then(onChanged)}
                />
              </Box>
            </Row>
            {open === p.manifest.id && p.manifest.settings && (
              <PluginSettings pluginId={p.manifest.id} schema={p.manifest.settings} />
            )}
          </Box>
        ))}
      </Card>
    </CardGrid>
  );
}

function PluginSettings({ pluginId, schema }: { pluginId: string; schema: SettingsSchema }) {
  const [values, set] = useSettings(pluginId);
  if (!values) return null;
  return (
    <Box sx={{ bgcolor: 'var(--ek-well)', borderRadius: 'var(--ek-r-inner)', p: 2, mb: 1.5 }}>
      <SettingsForm
        schema={schema}
        values={values}
        onChange={(k, v) => void set(k, v)}
        testIdPrefix={`${pluginId}-setting`}
      />
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1.5 }}>
        <ResetButton onReset={() => void invoke('settings:reset', pluginId)} />
      </Box>
    </Box>
  );
}

function BackupTab() {
  const [msg, setMsg] = useState<string>('');
  return (
    <CardGrid cols={2}>
      <Card title="Back up" hint="Settings, layouts, hotkeys, presets, notes and links in one file">
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant="contained"
            data-testid="backup-export"
            onClick={() =>
              void invoke('app:export-backup').then((r) =>
                setMsg(r.saved ? `Saved ${r.rows} entries to ${r.path ?? ''}` : ''),
              )
            }
          >
            Save a backup
          </Button>
          <Button
            variant="outlined"
            data-testid="backup-import"
            onClick={() =>
              void invoke('app:import-backup').then((r) =>
                setMsg(
                  r.error ? `Restore failed: ${r.error}` : r.restored ? `Restored ${r.rows} entries` : '',
                ),
              )
            }
          >
            Restore a backup
          </Button>
        </Box>
        <Box sx={{ minHeight: 24, mt: 1.5 }}>
          <Trunc variant="caption">{msg || ' '}</Trunc>
        </Box>
      </Card>
      <Card title="Reset" hint="Undo changes; game data and price caches stay">
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            onClick={() => void invoke('app:reset', 'layout').then(() => setMsg('Panel positions reset'))}
          >
            Reset panel positions
          </Button>
          <Button
            variant="outlined"
            color="error"
            onClick={() => void invoke('app:reset', 'all').then(() => setMsg('Everything reset'))}
            data-testid="reset-all"
          >
            Reset everything
          </Button>
        </Box>
      </Card>
    </CardGrid>
  );
}
