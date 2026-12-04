import type {
  EventBus,
  GameEvents,
  PluginManifest,
  SettingsValues,
  Unsubscribe,
  ZoneChange,
} from '@divbelt/core';
import type { BuildSnapshot } from '@divbelt/build';
import type { GameData } from '@divbelt/data';
import type { CurrencyUnit, EconomyStatus, PriceEntry, PriceIndex, PricePoint } from '@divbelt/economy';
import type { HttpClient } from '@divbelt/net';
import type { TreeData } from '@divbelt/tree/node';
import type { Db, KvStore, Migration } from '@divbelt/storage';
import type { z } from 'zod';
import type { McpApi, ToolDef, ToolFn } from './tools';

export interface Logger {
  debug(msg: string, extra?: unknown): void;
  info(msg: string, extra?: unknown): void;
  warn(msg: string, extra?: unknown): void;
  error(msg: string, extra?: unknown): void;
}

export interface EconomyApi {
  /** The league the user picked in the app settings. */
  league(): string;
  baseCurrency(): CurrencyUnit | 'auto';
  prices(opts?: { refresh?: boolean }): Promise<PriceIndex>;
  status(): EconomyStatus;
  /** Daily prices of one entry in divine orbs from poe.ninja, oldest first; cached for an hour. */
  history(entry: PriceEntry): Promise<PricePoint[]>;
}

/** Pixels of a capture: rows top to bottom, 4 bytes per pixel in B, G, R, A order. */
export interface GameImage {
  width: number;
  height: number;
  bgra: Uint8Array;
  /** Physical pixels per game window unit; 1.25 at 125% Windows display scaling. */
  scale: number;
}

export interface OcrWord {
  text: string;
  /** Position and size in pixels of the image that was read. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrLine {
  text: string;
  words: OcrWord[];
}

/** The build the user imported last, shared by every tool. */
export interface BuildsApi {
  active(): BuildSnapshot | null;
  /** Stores the build for every tool and fires "build:changed"; null clears it. */
  setActive(build: BuildSnapshot | null): void;
}

export interface GggAccountStatus {
  /** False until the app has a GGG OAuth client id; sign-in is off then. */
  available: boolean;
  signedIn: boolean;
  account: string | null;
  scopes: string[];
}

/** The user's Path of Exile account through GGG's OAuth API; read-only. */
export interface GggAccountApi {
  status(): GggAccountStatus;
  /** Opens GGG's sign-in page in the browser and resolves once the user approves. */
  signIn(): Promise<GggAccountStatus>;
  signOut(): Promise<void>;
  /** A GET on api.pathofexile.com with the user's token, such as "/character/poe2"; rejects when signed out. */
  get<T>(path: string): Promise<T>;
}

/** GGG's passive tree export, shared by every tool; checked for a new copy at most once a day. */
export interface PassiveTreeApi {
  /** The tree from the cache or from GGG; `refresh` always asks GGG; rejects with a sentence when none exists. */
  load(opts?: { refresh?: boolean }): Promise<TreeData>;
}

export interface MainServices {
  http: HttpClient;
  builds: BuildsApi;
  passiveTree: PassiveTreeApi;
  ggg: GggAccountApi;
  /** Game data from RePoE; loads on first use and is cached for the session. */
  data(): Promise<GameData>;
  economy: EconomyApi;
  /** Sends one Ctrl+C (or Ctrl+Alt+C) to the game and returns the item text, or null. */
  captureItem(opts?: { advanced?: boolean }): Promise<string | null>;
  clipboard: { readText(): Promise<string>; writeText(text: string): Promise<void> };
  /** Sends one paste into the focused game input; one key press per call. */
  pasteToGame(text: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  /** Asks the user for a folder with the system dialog; null when they cancel. */
  pickFolder(opts?: { title?: string; defaultPath?: string }): Promise<string | null>;
  currentZone(): ZoneChange | null;
  /** The game's install folder, from the followed Client.txt or the usual install folders; null when not found. */
  gameFolder(): Promise<string | null>;
  /** Opens any tool's overlay panel by qualified id, such as "notes/panel". */
  openPanel(panelId: string, props?: unknown): void;
  /** Every overlay panel of every enabled tool. */
  listPanels(): Array<{ id: string; title: string; pluginId: string }>;
  /** Shows the app window, optionally on a page such as "tool:notes/notes" or "settings". */
  showAppPage(page?: string): void;
  /** Every hotkey of every enabled tool, as the user bound them. */
  hotkeyBindings(): Array<{ id: string; label: string; hotkey: string | null; pluginId: string }>;
  /** Item art as a data URL, from a game art path ("Art/2DItems/...") or a GGG CDN URL; null when unavailable. */
  icon(path: string): Promise<string | null>;
  /** The same item art as BGRA pixels, for matching against captures; null when unavailable. */
  iconPixels(path: string): Promise<GameImage | null>;
  /**
   * The game window, or a region of it in game window units, as the player sees it without the overlay;
   * null when the game window is not found. Reads the screen only; sends nothing to the game.
   */
  captureGame(region?: { x: number; y: number; width: number; height: number }): Promise<GameImage | null>;
  /** Text lines read with the OCR engine of Windows; `scale` enlarges the image first, which helps small text. */
  ocr(
    image: GameImage,
    opts?: { region?: { x: number; y: number; width: number; height: number }; scale?: number },
  ): Promise<OcrLine[]>;
  /** The app's MCP server, for the Claude tool's page. */
  mcp: McpApi;
}

export interface MainContext {
  pluginId: string;
  bus: EventBus<GameEvents>;
  log: Logger;
  /** Key/value data owned by this plugin. */
  store: KvStore;
  /** The shared database; plugins name their tables "<plugin>_<table>". */
  db: Db;
  settings: { get(): SettingsValues; onChange(fn: (v: SettingsValues) => void): Unsubscribe };
  hotkeys: { on(localId: string, fn: () => void): Unsubscribe };
  overlay: {
    open(panelLocalId: string, props?: unknown): void;
    close(panelLocalId: string): void;
    toggle(panelLocalId: string): void;
    isOpen(panelLocalId: string): boolean;
  };
  /** Exposes a method the plugin's UI calls with `invoke`. */
  handle(method: string, fn: (...args: never[]) => unknown): void;
  /** Gives Claude a tool; it exists while the plugin is on. Tool calls can never send input to the game. */
  tool<S extends z.ZodObject>(def: ToolDef<S>, fn: ToolFn<S>): void;
  /** Pushes an event to the plugin's UI in every window. */
  emit(name: string, payload?: unknown): void;
  services: MainServices;
  /** The app's data and cache folders, and the user's Documents folder. */
  paths: { userData: string; cache: string; documents: string };
}

export interface MainPlugin {
  manifest: PluginManifest;
  migrations?: Migration[];
  activate(ctx: MainContext): void | Promise<void>;
  deactivate?(): void | Promise<void>;
}

export const definePlugin = <T extends MainPlugin>(p: T): T => p;
export * from './ui';
export * from './tools';
