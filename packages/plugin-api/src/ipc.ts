import type { GameWindowState, HotkeyConflict, PluginManifest, Rect, SettingsValues } from '@divbelt/core';

/** Where and how an overlay panel shows; persisted per panel. */
export interface PanelLayout {
  rect: Rect;
  opacity: number;
  scale: number;
}

export interface PanelState {
  /** Qualified panel id, such as "notes/panel". */
  id: string;
  open: boolean;
  layout: PanelLayout;
  /** Data the opener passed, such as the captured item for a price check. */
  props: unknown;
  /** Increases each time the panel opens, so the UI can reset transient state. */
  openCount: number;
}

export interface OverlayState {
  game: GameWindowState;
  panels: PanelState[];
  /** Move mode: every open panel shows its frame and can be dragged. */
  editing: boolean;
}

export interface HotkeyBinding {
  /** Qualified id, such as "price-check/check". */
  id: string;
  pluginId: string;
  label: string;
  hotkey: string | null;
  defaultHotkey: string | null;
  gameOnly: boolean;
}

export interface HotkeysState {
  bindings: HotkeyBinding[];
  conflicts: HotkeyConflict[];
  /** Hotkeys the OS refused, such as one another app already holds. */
  failed: string[];
}

export interface LogEntry {
  at: number;
  level: 'debug' | 'info' | 'warn' | 'error';
  scope: string;
  message: string;
}

export interface AppInfo {
  version: string;
  electron: string;
  node: string;
  chrome: string;
  platform: string;
  userData: string;
  harness: boolean;
  /** The folder of local crash reports and how many it holds. */
  crashes: { dir: string; count: number };
  /** What the update check does in this build, in one sentence. */
  updates: string;
}

/** The update state the user sees. */
export interface UpdateState {
  /** What the update check does now, in one sentence. */
  text: string;
  /** The downloaded version that installs when the app quits, or null. */
  ready: string | null;
}

export interface StatusInfo {
  data: {
    version: string | null;
    fetchedAt: number | null;
    source: string;
    error: string | null;
    loading: boolean;
  };
  economy: {
    league: string | null;
    fetchedAt: number | null;
    stale: boolean;
    loading: boolean;
    error: string | null;
  };
  clientLog: { status: string; path: string | null; zone: string | null; areaLevel: number | null };
  game: GameWindowState;
}

export interface PluginInfo {
  manifest: PluginManifest;
  enabled: boolean;
  error: string | null;
}

/** An icon the user uploaded; `src` is an image data URL. */
export interface CustomIcon {
  name: string;
  src: string;
  addedAt: number;
}

/** One file the user picked to add as an icon. */
export interface IconUpload {
  fileName: string;
  dataUrl: string;
}

export interface IconUploadResult {
  /** The names the new icons got. */
  added: string[];
  rejected: Array<{ fileName: string; reason: string }>;
}

/** Calls the renderers make to the main process, by channel. */
export interface MainApi {
  'app:info': () => AppInfo;
  'app:status': () => StatusInfo;
  'app:leagues': () => Array<{ id: string; text: string }>;
  'app:logs': () => LogEntry[];
  'app:open-external': (url: string) => void;
  'app:open-crashes': () => void;
  'app:export-backup': () => { saved: boolean; path: string | null; rows: number };
  'app:import-backup': () => { restored: boolean; rows: number; error: string | null };
  'app:reset': (scope: 'all' | 'layout' | string) => void;
  'app:refresh-data': () => void;
  'app:show-window': (page?: string) => void;
  'update:get': () => UpdateState;
  /** Quits, installs the downloaded update and starts the new version. */
  'update:install': () => void;
  'plugins:list': () => PluginInfo[];
  'plugins:set-enabled': (pluginId: string, enabled: boolean) => void;
  'plugin:invoke': (pluginId: string, method: string, args: unknown[]) => unknown;
  'settings:get': (pluginId: string) => SettingsValues;
  'settings:set': (pluginId: string, key: string, value: unknown) => SettingsValues;
  'settings:reset': (pluginId: string) => SettingsValues;
  'hotkeys:get': () => HotkeysState;
  'hotkeys:set': (id: string, hotkey: string | null) => HotkeysState;
  'hotkeys:reset': () => HotkeysState;
  'hotkeys:suspend': (suspended: boolean) => void;
  'overlay:get': () => OverlayState;
  'overlay:open': (panelId: string, props?: unknown) => void;
  'overlay:close': (panelId: string) => void;
  'overlay:toggle': (panelId: string) => void;
  'overlay:layout': (panelId: string, layout: Partial<PanelLayout>) => void;
  'overlay:interactive': (panelId: string | null) => void;
  'overlay:focus-game': () => void;
  'overlay:editing': (on: boolean) => void;
  'icons:custom': () => CustomIcon[];
  'icons:add': (files: IconUpload[]) => IconUploadResult;
  'icons:remove': (name: string) => void;
}

/** Events the main process pushes to renderers. */
export interface MainEvents {
  'overlay:state': OverlayState;
  'settings:changed': { pluginId: string; values: SettingsValues };
  'hotkeys:state': HotkeysState;
  'status:changed': StatusInfo;
  'log:entry': LogEntry;
  'plugin:event': { pluginId: string; name: string; payload: unknown };
  'app:navigate': { page: string };
  'icons:changed': CustomIcon[];
  'update:state': UpdateState;
}

export type MainChannel = keyof MainApi;
export type EventChannel = keyof MainEvents;

/** The API the preload script exposes on window.divbelt. */
export interface BridgeApi {
  invoke<C extends MainChannel>(
    channel: C,
    ...args: Parameters<MainApi[C]>
  ): Promise<Awaited<ReturnType<MainApi[C]>>>;
  on<E extends EventChannel>(channel: E, fn: (payload: MainEvents[E]) => void): () => void;
  /** Which window this page runs in. */
  surface: 'app' | 'overlay';
}

export const CHANNEL_PREFIX = 'divbelt:';
