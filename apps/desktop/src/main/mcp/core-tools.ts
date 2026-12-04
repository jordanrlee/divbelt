import { quoted, ToolError, type PluginInfo, type StatusInfo } from '@divbelt/plugin-api';
import { z } from 'zod';
import type { EventFeed } from './feed';
import type { ToolRegistry } from './registry';

export interface CoreToolDeps {
  status(): StatusInfo;
  plugins(): PluginInfo[];
  showAppPage(page: string): void;
  panels(): Array<{ id: string; title: string; pluginId: string; open: boolean }>;
  openPanel(id: string): void;
  closePanel(id: string): void;
  feed: EventFeed;
}

/** Event kinds Claude can read or wait on. */
export const EVENT_KINDS = ['zone', 'level', 'build', 'item', 'economy', 'game'] as const;

const WAIT_MAX_S = 55;

/** Tools of the app itself: status, pages, overlay panels and the event feed. */
export function addCoreTools(reg: ToolRegistry, d: CoreToolDeps): void {
  reg.add(
    'app',
    {
      name: 'status',
      title: 'App status',
      description:
        'The state of DivBelt and the game: game window found and focused, current zone and area level, economy league, game data status, and the enabled tools with their pages and overlay panels.',
      input: z.object({}),
      access: 'read',
    },
    () => {
      const s = d.status();
      return {
        game: { found: s.game.found, focused: s.game.focused, fullscreen: s.game.fullscreen },
        zone: s.clientLog.zone,
        areaLevel: s.clientLog.areaLevel,
        clientLog: s.clientLog.status,
        league: s.economy.league,
        economy: { fetchedAt: s.economy.fetchedAt, stale: s.economy.stale, error: s.economy.error },
        data: { version: s.data.version, error: s.data.error },
        tools: d
          .plugins()
          .filter((p) => p.enabled && !p.error)
          .map((p) => ({
            id: p.manifest.id,
            name: p.manifest.name,
            pages: (p.manifest.pages ?? []).map((g) => `tool:${p.manifest.id}/${g.id}`),
            panels: (p.manifest.panels ?? []).map((g) => `${p.manifest.id}/${g.id}`),
          })),
      };
    },
  );

  reg.add(
    'app',
    {
      name: 'show_page',
      title: 'Show a page',
      description:
        'Shows the DivBelt window on a page: "home", "settings", or a tool page such as "tool:pob/pob" (app_status lists them). Use it to show the player a result.',
      input: z.object({ page: z.string().min(1).max(80) }),
      access: 'change',
      idempotent: true,
    },
    ({ page }) => {
      const pages = new Set(['home', 'settings']);
      for (const p of d.plugins())
        if (p.enabled && !p.error)
          for (const g of p.manifest.pages ?? []) pages.add(`tool:${p.manifest.id}/${g.id}`);
      if (!pages.has(page)) throw new ToolError(`There is no page "${page}". app_status lists the pages.`);
      d.showAppPage(page);
      return `Showing ${page}.`;
    },
  );

  reg.add(
    'overlay',
    {
      name: 'list_panels',
      title: 'List overlay panels',
      description: 'Every overlay panel of the enabled tools, with its id, title and whether it is open now.',
      input: z.object({}),
      access: 'read',
    },
    () => d.panels(),
  );

  const panelInput = z.object({
    panel: z.string().min(3).max(80).describe('A panel id such as "notes/panel"'),
  });
  const findPanel = (id: string) => {
    const p = d.panels().find((x) => x.id === id);
    if (!p) throw new ToolError(`There is no panel "${id}". overlay_list_panels lists them.`);
    return p;
  };
  reg.add(
    'overlay',
    {
      name: 'open_panel',
      title: 'Open an overlay panel',
      description: 'Opens an overlay panel over the game, such as "notes/panel" or "pob/panel".',
      input: panelInput,
      access: 'change',
      idempotent: true,
    },
    ({ panel }) => {
      const p = findPanel(panel);
      d.openPanel(p.id);
      return `Opened ${p.title}.`;
    },
  );
  reg.add(
    'overlay',
    {
      name: 'close_panel',
      title: 'Close an overlay panel',
      description: 'Closes an overlay panel.',
      input: panelInput,
      access: 'change',
      idempotent: true,
    },
    ({ panel }) => {
      const p = findPanel(panel);
      d.closePanel(p.id);
      return `Closed ${p.title}.`;
    },
  );

  const kinds = z.array(z.enum(EVENT_KINDS)).max(EVENT_KINDS.length).default([]);
  const kindHelp =
    'Kinds: zone (zone change), level (character level-up), build (active build changed), item (the player copied an item with a hotkey), economy (prices updated), game (game window found, lost, focused).';
  reg.add(
    'events',
    {
      name: 'recent',
      title: 'Recent events',
      description: `Game and app events after a cursor, oldest first. Pass the "cursor" of the last answer as "since" to get only new events. ${kindHelp}`,
      input: z.object({
        since: z.number().int().min(0).default(0),
        kinds,
        limit: z.number().int().min(1).max(200).default(50),
      }),
      access: 'read',
    },
    ({ since, kinds: k, limit }) => ({
      cursor: d.feed.cursor(),
      events: d.feed.recent(since, k, limit),
    }),
  );
  reg.add(
    'events',
    {
      name: 'wait',
      title: 'Wait for an event',
      description: `Waits for the next game or app event after "since" (default: now), up to ${WAIT_MAX_S} seconds. Answers the event and a new cursor, or null at the time limit. ${kindHelp}`,
      input: z.object({
        since: z.number().int().min(0).optional(),
        kinds,
        timeoutSeconds: z.number().int().min(1).max(WAIT_MAX_S).default(30),
      }),
      access: 'read',
    },
    async ({ since, kinds: k, timeoutSeconds }) => {
      const event = await d.feed.wait(k, since ?? d.feed.cursor(), timeoutSeconds * 1000);
      return { cursor: event?.seq ?? d.feed.cursor(), event };
    },
  );
}

/** Feed data for an item the player copied; the text is theirs, but it can hold other people's words. */
export const itemEvent = (raw: string) => quoted('item copied by the player', raw);
