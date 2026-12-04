import { Box } from '@mui/material';
import type { PluginInfo } from '@divbelt/plugin-api/ui';
import { invoke, PageKeyContext, useEvent } from '@divbelt/ui';
import { useEffect, useState } from 'react';
import { ErrorBoundary } from '../shared/ErrorBoundary';
import { pluginIcon } from '../shared/icons';
import { UI_PLUGINS, uiPlugin } from '../registry';
import { AboutPage } from './pages/AboutPage';
import { HomePage } from './pages/HomePage';
import { LogsPage } from './pages/LogsPage';
import { SettingsPage } from './pages/SettingsPage';
import { Sidebar, type ToolNavItem } from './Sidebar';
import { UpdateReady } from './UpdateReady';

export function App() {
  const [page, setPage] = useState(() => location.hash.slice(1) || 'home');
  const [plugins, setPlugins] = useState<PluginInfo[]>([]);
  const reload = () => void invoke('plugins:list').then(setPlugins);
  useEffect(reload, []);
  useEvent('app:navigate', (e) => setPage(e.page));
  useEffect(() => {
    history.replaceState(null, '', `#${page}`);
  }, [page]);

  const pages: Array<ToolNavItem & { pluginId: string; pageId: string }> = plugins
    .filter((p) => p.enabled && !p.error)
    .flatMap((p) =>
      (p.manifest.pages ?? []).map((pg) => ({
        key: `tool:${p.manifest.id}/${pg.id}`,
        label: pg.title,
        icon: pluginIcon(pg.icon),
        pluginId: p.manifest.id,
        pageId: pg.id,
        group: pg.group ?? 'utilities',
        pinned: pg.pinned === true,
      })),
    );

  const on = new Set(plugins.filter((p) => p.enabled && !p.error).map((p) => p.manifest.id));
  const layers = UI_PLUGINS.filter((p) => p.layer && on.has(p.id));
  const active = pages.find((t) => t.key === page);
  const Page = active ? uiPlugin(active.pluginId)?.pages?.[active.pageId] : undefined;

  return (
    <Box sx={{ display: 'flex', height: '100vh', bgcolor: 'background.default' }}>
      <Sidebar tools={pages} page={page} onPick={setPage} notice={<UpdateReady />} />
      <Box component="main" sx={{ flex: 1, overflowY: 'auto', minWidth: 0 }}>
        <PageKeyContext.Provider value={page}>
          <ErrorBoundary scope={page} key={page}>
            {page === 'home' && <HomePage onNavigate={setPage} plugins={plugins} />}
            {page === 'settings' && <SettingsPage plugins={plugins} onPluginsChanged={reload} />}
            {page === 'logs' && <LogsPage />}
            {page === 'about' && <AboutPage />}
            {active && Page && <Page pluginId={active.pluginId} pageId={active.pageId} />}
            {page.startsWith('tool:') && !active && (
              <Box sx={{ p: 4, color: 'text.secondary' }}>
                This tool is turned off. Turn it on in Settings, Tools.
              </Box>
            )}
          </ErrorBoundary>
        </PageKeyContext.Provider>
      </Box>
      {layers.map((p) => {
        const Layer = p.layer!;
        return (
          <ErrorBoundary scope={`layer:${p.id}`} key={p.id}>
            <Layer pluginId={p.id} page={page} navigate={setPage} />
          </ErrorBoundary>
        );
      })}
    </Box>
  );
}
