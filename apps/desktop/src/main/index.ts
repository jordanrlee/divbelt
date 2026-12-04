import type { BrowserWindow } from 'electron';
import {
  app,
  clipboard,
  crashReporter,
  dialog,
  globalShortcut,
  ipcMain,
  safeStorage,
  screen,
  shell,
} from 'electron';
import { mkdirSync, readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  APPEARANCE_ID,
  createEventBus,
  readAppearance,
  TEXT_ZOOM,
  type GameEvents,
  type GameWindowState,
} from '@divbelt/core';
import { detectGameFolder } from '@divbelt/client-log';
import { RepoeStore } from '@divbelt/data/store';
import { EconomyService } from '@divbelt/economy';
import type { MainServices } from '@divbelt/plugin-api';
import {
  exportBackup,
  importBackup,
  kvStore,
  openDb,
  parseBackup,
  resetNamespace,
  resetPluginTables,
} from '@divbelt/storage';
import { CHANNEL_PREFIX, type MainApi, type MainEvents, type StatusInfo } from '@divbelt/plugin-api';
import { ItemCapture, type KeySender } from './capture';
import { ClientLogService } from './clientlog';
import { DEFAULT_GAME_TITLE, GameWindowTracker } from './game-window';
import { HotkeyService } from './hotkeys';
import { IconCache } from './icons';
import { createFakeKeySender, createNativeKeySender } from './keys';
import { LogHub } from './log';
import { OcrWorker, powershellWorker } from './ocr';
import { OverlayModel } from './overlay-model';
import appIcon from '../../build/icon.png?asset';
import windowIcon from '../../build/icon.ico?asset';
import { moveLegacyDocuments, resolvePaths } from './paths';
import { createOcr } from './screen';
import { createGameCapture, decodeImage, electronCodec } from './screen-electron';
import { PluginHost } from './plugins';
import { addCoreTools, itemEvent } from './mcp/core-tools';
import { EventFeed } from './mcp/feed';
import { guardServices } from './mcp/guard';
import { McpHost } from './mcp/host';
import { ToolRegistry } from './mcp/registry';
import { MAIN_PLUGINS } from './registry';
import { createBuilds } from './builds';
import { CustomIcons } from './custom-icons';
import { TreeSource } from '@divbelt/tree/node';
import { CrashLog, installCrashHandlers } from './crash';
import { TestUpdaterBackend, UPDATE_FEED, Updater } from './updater';
import { createGggAccount, GGG_CLIENT_ID, GGG_CONTACT, GGG_REDIRECT_PORT } from './ggg-account';
import { createEconomyApi, createHttpClients, DataService, fileSnapshotCache, testFetch } from './services';
import { APP_ID, SettingsService } from './settings';

/** The Claude tool, whose settings turn the MCP server on and off. */
const CLAUDE_ID = 'claude';
import { appVersion, createAppWindow, createOverlayWindow, createTray } from './windows';

const harness = process.env.DIVBELT_HARNESS === '1';
const testMode = process.env.DIVBELT_TEST === '1';
// the MCP bridge starts the app this way: in the tray, without the window
const background = process.argv.includes('--background');

// the profile override comes first because the single-instance lock is keyed on it
const paths = resolvePaths();
const primary = testMode || app.requestSingleInstanceLock();
app.setAppUserModelId('org.divbelt.desktop');

async function main(): Promise<void> {
  await app.whenReady();
  const logs = new LogHub();
  logs.toFile(paths.logs);
  const crashes = new CrashLog(
    join(paths.userData, 'crashes'),
    {
      version: appVersion(),
      electron: process.versions.electron ?? '',
      platform: `${process.platform} ${process.arch}`,
    },
    () => logs.recent(),
  );
  // native crash dumps stay in the app's own folder; nothing is uploaded
  crashReporter.start({ uploadToServer: false });
  const testUpdates = testMode ? new TestUpdaterBackend(join(paths.userData, 'update-install.json')) : null;
  const updater = new Updater({
    feed: UPDATE_FEED,
    packaged: app.isPackaged || testMode,
    enabled: () => settings.get(APP_ID).checkUpdates === true,
    backend: async () => testUpdates ?? (await import('electron-updater')).autoUpdater,
    log: logs.scope('updates'),
    onChange: (s) => send('update:state', s),
  });
  installCrashHandlers({
    crashes,
    log: logs.scope('crash'),
    onFatal: (report) => {
      dialog.showErrorBox(
        'DivBelt stopped',
        `DivBelt hit an error it could not recover from and must close. A crash report is in ${report ?? crashes.dir}.`,
      );
      app.exit(1);
    },
    on: (event, fn) => process.on(event, fn),
    onGone: (fn) => {
      app.on('render-process-gone', (_e, _wc, d) => fn('renderer', 'A window', d.reason));
      app.on('child-process-gone', (_e, d) => fn('process', `The ${d.type} process`, d.reason));
    },
  });
  const log = logs.scope('app');
  log.info(`DivBelt ${appVersion()} starting${harness ? ' (harness)' : ''}`);
  if (!process.env.DIVBELT_DOCUMENTS) {
    try {
      if (moveLegacyDocuments(paths.documents)) log.info('moved Documents/exilekit to Documents/DivBelt');
    } catch (err) {
      log.warn('could not move Documents/exilekit to Documents/DivBelt', err);
    }
  }

  const db = openDb(paths.db);
  const bus = createEventBus<GameEvents>((err, ev) =>
    logs.scope('bus').error(`listener for ${String(ev)} threw`, err),
  );
  const settings = new SettingsService(db);
  const http = createHttpClients(testMode ? testFetch(logs.scope('http')) : undefined);
  const data = new DataService(new RepoeStore(`${paths.cache}/repoe`, http.repoe), logs.scope('data'));
  const economy = new EconomyService(http.ninja, fileSnapshotCache(`${paths.cache}/economy`));
  const economyApi = createEconomyApi(economy, settings, logs.scope('economy'));
  economy.onUpdated((s) => bus.emit('economy:updated', { league: s.league, at: s.fetchedAt }));

  const windows = new Set<BrowserWindow>();
  const send = <E extends keyof MainEvents>(channel: E, payload: MainEvents[E]) => {
    for (const w of windows) if (!w.isDestroyed()) w.webContents.send(CHANNEL_PREFIX + channel, payload);
  };

  const customIcons = new CustomIcons(kvStore(db, 'icons/custom'));
  const iconsChanged = () => send('icons:changed', customIcons.list());

  const overlayModel = new OverlayModel({
    loadLayouts: () => Object.fromEntries(kvStore(db, 'layout').entries()) as never,
    saveLayout: (id, l) => (l ? kvStore(db, 'layout').set(id, l) : kvStore(db, 'layout').delete(id)),
  });

  const hotkeyStore = kvStore(db, 'hotkeys');
  const hotkeys = new HotkeyService(
    { register: (acc, fn) => safeRegister(acc, fn), unregister: (acc) => globalShortcut.unregister(acc) },
    { load: () => hotkeyStore.get('bindings', {}), save: (b) => hotkeyStore.set('bindings', b) },
    (id) => bus.emit('hotkey:fired', { id, at: Date.now() }),
  );
  function safeRegister(acc: string, fn: () => void): boolean {
    try {
      return globalShortcut.register(acc, fn);
    } catch (err) {
      log.warn(`hotkey ${acc} refused`, err);
      return false;
    }
  }

  const fakeKeysDir = process.env.DIVBELT_FAKE_KEYS;
  const keys: KeySender = fakeKeysDir
    ? createFakeKeySender(fakeKeysDir, clipboard)
    : await createNativeKeySender();
  const capture = new ItemCapture(keys, clipboard);
  // DIVBELT_CLIENT_LOG replaces log detection; tests use it to keep off the real game log.
  const logOverride = process.env.DIVBELT_CLIENT_LOG;
  const clientLog = new ClientLogService(
    bus,
    logs.scope('client-log'),
    false,
    logOverride ? () => Promise.resolve(logOverride) : undefined,
  );

  const overlayWin = createOverlayWindow();
  windows.add(overlayWin);
  let overlayFocused = false;
  let gameState: GameWindowState = { found: false, focused: false, bounds: null, fullscreen: false };
  const gameTracker = new GameWindowTracker(logs.scope('game'), {
    onChange: (s) => {
      const wasFocused = gameState.focused;
      gameState = s;
      applyStandalone();
      bus.emit('game:window', s);
      if (s.focused && !wasFocused && overlayFocused) overlayModel.closeTransient();
      applyFocusRules();
      applyMousePolicy();
    },
  });

  // debug mode: with no game window, the overlay covers the main screen so panels work without the game
  let standalone = false;
  const applyStandalone = () => {
    const values = settings.get(APP_ID);
    const want = values.debugMode === true && !gameState.found;
    hotkeys.setGameOnlyMode((values.hotkeysOnlyInGame as boolean) && !want);
    const area = screen.getPrimaryDisplay().workArea;
    overlayModel.setGame(
      want ? { ...gameState, bounds: { x: 0, y: 0, width: area.width, height: area.height } } : gameState,
    );
    if (want === standalone || overlayWin.isDestroyed()) return;
    standalone = want;
    log.info(want ? 'debug mode: overlay on the main screen' : 'debug mode: overlay follows the game');
    if (want) {
      overlayWin.setBounds(area);
      overlayWin.setAlwaysOnTop(true, 'screen-saver');
      overlayWin.showInactive();
      applyMousePolicy();
    } else if (!gameState.found) overlayWin.hide();
  };
  // the overlay library hides the overlay when it loses focus while the game has none; debug mode keeps it shown
  overlayWin.on('hide', () =>
    setImmediate(() => {
      if (standalone && !overlayWin.isDestroyed()) overlayWin.showInactive();
    }),
  );
  const focusOverlay = () => (standalone ? overlayWin.focus() : void gameTracker.activateOverlay());
  const focusGame = () => (standalone ? overlayWin.blur() : void gameTracker.focusGame());
  const applyFocusRules = () => {
    hotkeys.setGameFocused(gameState.focused || overlayFocused);
    const needsEscape = overlayModel.state().panels.some((p) => p.open && overlayModel.spec(p.id)?.transient);
    const live = needsEscape && (gameState.focused || overlayFocused);
    if (live && !globalShortcut.isRegistered('Escape'))
      safeRegister('Escape', () => closeTransientAndFocusGame());
    if (!live && globalShortcut.isRegistered('Escape')) globalShortcut.unregister('Escape');
  };
  const applyMousePolicy = () => {
    if (overlayWin.isDestroyed()) return;
    if (overlayModel.interactivePanel) overlayWin.setIgnoreMouseEvents(false);
    else overlayWin.setIgnoreMouseEvents(true, { forward: true });
  };
  const closeTransientAndFocusGame = () => {
    overlayModel.closeTransient();
    if (overlayFocused) focusGame();
  };
  overlayWin.on('focus', () => {
    overlayFocused = true;
    applyFocusRules();
  });
  overlayWin.on('blur', () => {
    overlayFocused = false;
    applyFocusRules();
  });
  overlayModel.onChange((s) => {
    send('overlay:state', s);
    applyFocusRules();
    applyMousePolicy();
  });
  applyStandalone();
  overlayWin.webContents.once('did-finish-load', () => {
    const title = process.env.DIVBELT_GAME_TITLE || DEFAULT_GAME_TITLE;
    log.info(`waiting for the window "${title}"`);
    gameTracker
      .attach(overlayWin, title)
      .catch((err) => log.error('overlay could not attach to the game window', err));
  });

  const cursorInOverlay = () => {
    const b = standalone ? screen.getPrimaryDisplay().workArea : gameState.bounds;
    if (!b) return undefined;
    const p = screen.getCursorScreenPoint();
    return { x: p.x - b.x, y: p.y - b.y };
  };

  const icons = new IconCache(`${paths.cache}/icons`);
  const captureGame = createGameCapture(overlayWin, () => gameState);
  const ocrWorker = new OcrWorker(logs.scope('ocr'), powershellWorker(paths.cache));
  const ocr = createOcr((p) => ocrWorker.read(p), electronCodec, `${paths.cache}/ocr`);
  const gggAccount = createGggAccount({
    clientId: GGG_CLIENT_ID,
    contact: GGG_CONTACT,
    redirectPort: GGG_REDIRECT_PORT,
    version: appVersion(),
    openExternal: (url) => shell.openExternal(url),
    store: kvStore(db, 'account'),
    secrets: {
      available: () => safeStorage.isEncryptionAvailable(),
      seal: (text) => safeStorage.encryptString(text).toString('base64'),
      open: (sealed) => safeStorage.decryptString(Buffer.from(sealed, 'base64')),
    },
    bus,
  });
  const tools = new ToolRegistry();
  const feed = new EventFeed();
  const services: MainServices = {
    builds: createBuilds(kvStore(db, 'builds'), bus),
    passiveTree: new TreeSource(http.trade, `${paths.cache}/passive-tree`),
    ggg: gggAccount,
    icon: (path) => icons.get(path),
    iconPixels: async (path) => {
      const url = await icons.get(path);
      return url ? decodeImage(overlayWin, url) : null;
    },
    captureGame: (region) => captureGame(region),
    ocr: (image, opts) => ocr(image, opts),
    openPanel: (id, props) => {
      if (overlayModel.has(id)) overlayModel.open(id, props ?? null, cursorInOverlay());
    },
    listPanels: () =>
      host
        .list()
        .filter((p) => p.enabled && !p.error)
        .flatMap((p) =>
          (p.manifest.panels ?? []).map((s) => ({
            id: `${p.manifest.id}/${s.id}`,
            title: s.title,
            pluginId: p.manifest.id,
          })),
        ),
    showAppPage: (page) => showApp(page),
    // DIVBELT_GAME_FOLDER replaces detection; tests use it to keep off the real game install
    gameFolder: async () =>
      process.env.DIVBELT_GAME_FOLDER || (await detectGameFolder(clientLog.info().path)),
    hotkeyBindings: () =>
      hotkeys
        .state()
        .bindings.map((b) => ({ id: b.id, label: b.label, hotkey: b.hotkey, pluginId: b.pluginId })),
    http: http.trade,
    data: () => data.get(),
    economy: economyApi,
    captureItem: async (o) => {
      const text = await capture.capture(o?.advanced ?? false);
      if (text) bus.emit('item:captured', { raw: text, at: Date.now() });
      return text;
    },
    clipboard: { readText: () => clipboard.readText(), writeText: (t) => clipboard.writeText(t) },
    pasteToGame: (text) => capture.paste(text, true),
    openExternal: (url) => shell.openExternal(url),
    pickFolder: async (o) => {
      const r = await dialog.showOpenDialog(appWin ?? overlayWin, {
        title: o?.title ?? 'Choose a folder',
        defaultPath: o?.defaultPath,
        properties: ['openDirectory', 'createDirectory'],
      });
      return r.canceled ? null : (r.filePaths[0] ?? null);
    },
    get mcp() {
      return mcpHost;
    },
    currentZone: () => {
      const z = clientLog.info().zone;
      if (!z) return null;
      const out: GameEvents['zone:changed'] = { name: z.name, at: z.at };
      if (z.areaLevel !== null) out.areaLevel = z.areaLevel;
      if (z.areaId !== null) out.areaId = z.areaId;
      return out;
    },
  };

  // no tool call reaches game input, the clipboard, the screen, the browser, a dialog or the account
  guardServices(services, { clipboardWrite: () => claudeSettings().on && claudeSettings().clipboard });

  const host = new PluginHost({
    db,
    bus,
    logs,
    settings,
    hotkeys,
    overlay: overlayModel,
    services,
    tools,
    paths: { userData: paths.userData, cache: paths.cache, documents: paths.documents },
    broadcast: (pluginId, name, payload) => send('plugin:event', { pluginId, name, payload }),
    cursor: cursorInOverlay,
  });

  const claudeSettings = () => {
    const v = settings.get(CLAUDE_ID);
    return {
      on: host.isActive(CLAUDE_ID) && v.enabled === true,
      access: v.access === 'change' ? ('change' as const) : ('read' as const),
      clipboard: v.clipboard === true,
    };
  };
  const bridgeFile = join(app.getAppPath(), 'out', 'main', 'bridge.cjs').replace(
    /app\.asar([\\/])/,
    'app.asar.unpacked$1',
  );
  const mcpHost = new McpHost({
    registry: tools,
    userData: paths.userData,
    settings: claudeSettings,
    store: kvStore(db, 'app/mcp'),
    log: logs.scope('mcp'),
    launch: {
      exe: process.execPath,
      args: [
        bridgeFile,
        '--user-data',
        paths.userData,
        '--launch-exe',
        process.execPath,
        ...(app.isPackaged ? [] : ['--launch-arg', app.getAppPath()]),
      ],
    },
    version: appVersion(),
    desktop: {
      icon: () => {
        try {
          return readFileSync(appIcon);
        } catch {
          return null;
        }
      },
      // tests check the written extension; opening it would start the real Claude Desktop
      open: (file) => (testMode ? Promise.resolve('') : shell.openPath(file)),
    },
  });

  const status = (): StatusInfo => {
    const d = data.store.status;
    const e = economy.status();
    const c = clientLog.info();
    return {
      data: {
        version: d.version,
        fetchedAt: d.fetchedAt,
        source: d.source,
        error: d.error,
        loading: data.loading,
      },
      economy: {
        league: e.league ?? economyApi.league(),
        fetchedAt: e.fetchedAt,
        stale: e.stale,
        loading: e.loading,
        error: e.error,
      },
      clientLog: {
        status: c.status,
        path: c.path,
        zone: c.zone?.name ?? null,
        areaLevel: c.zone?.areaLevel ?? null,
      },
      game: gameState,
    };
  };
  const pushStatus = () => send('status:changed', status());
  bus.on('zone:changed', pushStatus);
  bus.on('clientlog:status', pushStatus);
  bus.on('game:window', pushStatus);
  settings.onChange((pluginId, values) => {
    send('settings:changed', { pluginId, values });
    if (pluginId === APP_ID) {
      applyStandalone();
      pushStatus();
      void updater.start();
      send('update:state', updater.state());
    }
    if (pluginId === APPEARANCE_ID) applyTextZoom();
  });
  hotkeys.onChange((s) => send('hotkeys:state', s));
  settings.onChange((pluginId) => {
    if (pluginId === CLAUDE_ID) mcpHost.settingsChanged();
  });
  bus.on('zone:changed', (z) => feed.push('zone', z));
  bus.on('character:level', (l) => feed.push('level', l));
  bus.on('build:changed', (b) => feed.push('build', { label: b.label }));
  bus.on('item:captured', (i) => feed.push('item', itemEvent(i.raw)));
  bus.on('economy:updated', (e) => feed.push('economy', e));
  bus.on('game:window', (g) => feed.push('game', { found: g.found, focused: g.focused }));
  addCoreTools(tools, {
    status,
    plugins: () => host.list(),
    showAppPage: (page) => showApp(page),
    panels: () => {
      const open = new Map(overlayModel.state().panels.map((p) => [p.id, p.open]));
      return services.listPanels().map((p) => ({ ...p, open: open.get(p.id) ?? false }));
    },
    openPanel: (id) => overlayModel.open(id, null, cursorInOverlay()),
    closePanel: (id) => overlayModel.close(id),
    feed,
  });
  logs.onEntry((e) => send('log:entry', e));

  let quitting = false;
  let appWin: BrowserWindow | null = null;
  // the text size zooms the app window only; the overlay keeps its own zoom
  const applyTextZoom = () =>
    appWin?.webContents.setZoomFactor(TEXT_ZOOM[readAppearance(settings.get(APPEARANCE_ID)).textSize]);
  const showApp = (page?: string) => {
    if (!appWin || appWin.isDestroyed()) {
      appWin = createAppWindow(windowIcon, (e) => {
        if (!quitting && (settings.get(APP_ID).closeToTray as boolean) && !testMode) {
          e.preventDefault();
          appWin?.hide();
        }
      });
      windows.add(appWin);
      appWin.webContents.on('did-finish-load', applyTextZoom);
      appWin.on('closed', () => {
        if (appWin) windows.delete(appWin);
        appWin = null;
      });
    }
    appWin.show();
    appWin.focus();
    if (page) send('app:navigate', { page });
  };

  const handlers: {
    [C in keyof MainApi]: (
      ...args: Parameters<MainApi[C]>
    ) => ReturnType<MainApi[C]> | Promise<Awaited<ReturnType<MainApi[C]>>>;
  } = {
    'app:info': () => ({
      version: appVersion(),
      electron: process.versions.electron,
      node: process.versions.node,
      chrome: process.versions.chrome,
      platform: `${process.platform} ${process.arch}`,
      userData: paths.userData,
      harness,
      crashes: { dir: crashes.dir, count: crashes.list().length },
      updates: updater.describe(),
    }),
    'app:status': status,
    'app:leagues': async () => (await economy.leagues()).map((l) => ({ id: l.id, text: l.text })),
    'app:logs': () => logs.recent(),
    'app:open-crashes': () => {
      mkdirSync(crashes.dir, { recursive: true });
      void shell.openPath(crashes.dir);
    },
    'app:open-external': (url) => {
      if (/^https:\/\//.test(url)) void shell.openExternal(url);
    },
    'app:export-backup': async () => {
      const r = await dialog.showSaveDialog({
        defaultPath: `divbelt-backup-${new Date().toISOString().slice(0, 10)}.json`,
        filters: [{ name: 'Backup', extensions: ['json'] }],
      });
      if (r.canceled || !r.filePath) return { saved: false, path: null, rows: 0 };
      const b = exportBackup(db);
      await writeFile(r.filePath, JSON.stringify(b, null, 2));
      return { saved: true, path: r.filePath, rows: b.rows.length };
    },
    'app:import-backup': async () => {
      const r = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Backup', extensions: ['json'] }],
      });
      if (r.canceled || !r.filePaths[0]) return { restored: false, rows: 0, error: null };
      try {
        const rows = importBackup(db, parseBackup(JSON.parse(await readFile(r.filePaths[0], 'utf8'))));
        settings.reloadAll();
        iconsChanged();
        return { restored: true, rows, error: null };
      } catch (err) {
        return { restored: false, rows: 0, error: err instanceof Error ? err.message : String(err) };
      }
    },
    'app:reset': (scope) => {
      if (scope === 'layout') overlayModel.resetLayouts();
      else if (scope === 'all') {
        for (const ns of ['settings', 'layout', 'hotkeys', 'data', 'app', 'icons']) resetNamespace(db, ns);
        resetPluginTables(db);
        overlayModel.resetLayouts();
        hotkeys.resetAll();
        settings.reloadAll();
        iconsChanged();
      } else settings.reset(scope);
    },
    'app:refresh-data': () => {
      void data.refresh().then(pushStatus, pushStatus);
      void economyApi.prices({ refresh: true }).then(pushStatus, pushStatus);
      pushStatus();
    },
    'app:show-window': (page) => showApp(page),
    'update:get': () => updater.state(),
    'update:install': () => void quit(true),
    'plugins:list': () => host.list(),
    'plugins:set-enabled': async (id, enabled) => {
      await host.setEnabled(id, enabled);
      if (id === CLAUDE_ID) mcpHost.settingsChanged();
    },
    'plugin:invoke': (id, method, args) => host.invoke(id, method, args),
    'settings:get': (id) => settings.get(id),
    'settings:set': (id, key, value) => settings.set(id, key, value),
    'settings:reset': (id) => settings.reset(id),
    'hotkeys:get': () => hotkeys.state(),
    'hotkeys:set': (id, hk) => hotkeys.set(id, hk),
    'hotkeys:reset': () => hotkeys.resetAll(),
    'hotkeys:suspend': (on) => hotkeys.setSuspended(on),
    'overlay:get': () => overlayModel.state(),
    'overlay:open': (id, props) => overlayModel.open(id, props, cursorInOverlay()),
    'overlay:close': (id) => {
      overlayModel.close(id);
      if (overlayFocused && !overlayModel.anyOpen()) focusGame();
    },
    'overlay:toggle': (id) => overlayModel.toggle(id, cursorInOverlay()),
    'overlay:layout': (id, layout) => overlayModel.setLayout(id, layout),
    'overlay:interactive': (id) => {
      if (overlayModel.setInteractive(id)) applyMousePolicy();
    },
    'overlay:focus-game': () => focusGame(),
    'overlay:editing': (on) => overlayModel.setEditing(on),
    'icons:custom': () => customIcons.list(),
    'icons:add': (files) => {
      const r = customIcons.add(files);
      if (r.added.length) iconsChanged();
      return r;
    },
    'icons:remove': (name) => {
      if (customIcons.remove(name)) iconsChanged();
    },
  };
  for (const [channel, fn] of Object.entries(handlers)) {
    ipcMain.handle(CHANNEL_PREFIX + channel, async (_e, ...args: unknown[]) => {
      try {
        return await (fn as (...a: unknown[]) => unknown)(...args);
      } catch (err) {
        logs.scope('ipc').warn(`${channel} failed`, err);
        throw err;
      }
    });
  }
  if (testMode) registerTestHooks();

  // panels that need the keyboard take focus as they open
  const openedFocus = new Set<string>();
  overlayModel.onChange((s) => {
    for (const p of s.panels) {
      if (p.open && overlayModel.spec(p.id)?.takesFocus && !openedFocus.has(`${p.id}#${p.openCount}`)) {
        openedFocus.add(`${p.id}#${p.openCount}`);
        focusOverlay();
      }
    }
  });

  await host.load(MAIN_PLUGINS);
  const appSettings = settings.get(APP_ID);
  void clientLog.start(appSettings.clientLogPath as string, appSettings.includeHideouts as boolean);
  settings.onChange((id, v) => {
    if (id === APP_ID) void clientLog.start(v.clientLogPath as string, v.includeHideouts as boolean);
  });
  void data.get().then(pushStatus, pushStatus);
  await mcpHost.start();

  const tray = testMode
    ? null
    : createTray(
        windowIcon,
        () => showApp(),
        () => quit(),
      );
  if (!background || testMode) showApp();
  log.info('ready');
  void updater.start();

  /** Closes everything and exits; installs a downloaded update first, restarting into it when asked. */
  async function quit(restart = false): Promise<void> {
    quitting = true;
    feed.close();
    await mcpHost.stop();
    await host.disposeAll();
    hotkeys.dispose();
    globalShortcut.unregisterAll();
    clientLog.stop();
    ocrWorker.dispose();
    tray?.destroy();
    db.close();
    updater.installOnExit(restart);
    app.exit(0);
  }
  app.on('before-quit', (e) => {
    if (quitting) return;
    e.preventDefault();
    void quit();
  });
  app.on('second-instance', () => showApp());

  function registerTestHooks(): void {
    (globalThis as Record<string, unknown>).__divbeltTest = {
      fireHotkey: (id: string) => hotkeys.fire(id),
      deliverUpdate: (version: string) => testUpdates?.deliver(version),
      feedLog: (lines: string[]) => clientLog.feed(lines),
      gameState: () => gameState,
      pasted: () => (keys as { pasted?: string[] }).pasted ?? [],
      overlayBounds: () => overlayWin.getBounds(),
      overlayVisible: () => overlayWin.isVisible(),
      interactivePanel: () => overlayModel.interactivePanel,
      hotkeys: () => hotkeys.state(),
      plugins: () => host.list(),
      mcpCall: (name: string, args: unknown) => mcpHost.call(name, args, 'test'),
      feedEvent: (kind: string, data: unknown) => feed.push(kind, data),
      clipboard: () => clipboard.readText(),
      captureOverlay: async () => (await overlayWin.webContents.capturePage()).toPNG().toString('base64'),
      captureGame: async (region?: { x: number; y: number; width: number; height: number }) => {
        const img = await captureGame(region);
        if (!img) return null;
        // the color at the image center, so tests can check what was captured
        const i = (Math.floor(img.height / 2) * img.width + Math.floor(img.width / 2)) * 4;
        return {
          width: img.width,
          height: img.height,
          scale: img.scale,
          center: [img.bgra[i + 2], img.bgra[i + 1], img.bgra[i]],
        };
      },
      iconPixels: async (path: string) => {
        const url = await icons.get(path);
        const img = url ? await decodeImage(overlayWin, url) : null;
        if (!img) return null;
        // the alpha of the top-left pixel and the center color, so tests can check the decode
        const i = (Math.floor(img.height / 2) * img.width + Math.floor(img.width / 2)) * 4;
        return {
          width: img.width,
          height: img.height,
          corner: img.bgra[3],
          center: [img.bgra[i + 2], img.bgra[i + 1], img.bgra[i]],
        };
      },
      ocrGame: async (region?: { x: number; y: number; width: number; height: number }) => {
        const img = await captureGame(region);
        return img ? ocr(img, { scale: 2 }) : null;
      },
    };
  }
}

// a second launch only wakes the running app through 'second-instance'
if (!primary) app.exit(0);
else
  main().catch((err) => {
    console.error('DivBelt failed to start', err);
    app.exit(1);
  });
