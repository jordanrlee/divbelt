import type { ComponentType } from 'react';

export * from './ipc';
export type {
  ClaudeCodeRun,
  DesktopInstall,
  McpActivity,
  McpState,
  McpToolInfo,
  ToolAccess,
  ToolNeed,
} from './tools';

export interface PanelProps {
  pluginId: string;
  panelId: string;
  /** Data the opener passed. */
  props: unknown;
  openCount: number;
  close(): void;
  /** Gives keyboard focus back to the game. */
  focusGame(): void;
}

export interface PageProps {
  pluginId: string;
  pageId: string;
}

/** Props of a layer the app window draws above its pages, such as a guided tour. */
export interface AppLayerProps {
  pluginId: string;
  /** The page the app window shows, such as "home" or "tool:notes/notes". */
  page: string;
  navigate(page: string): void;
}

export interface UiPlugin {
  id: string;
  panels?: Record<string, ComponentType<PanelProps>>;
  pages?: Record<string, ComponentType<PageProps>>;
  /** Drawn once in the app window above every page while the plugin is on. */
  layer?: ComponentType<AppLayerProps>;
}

export const defineUi = <T extends UiPlugin>(p: T): T => p;
