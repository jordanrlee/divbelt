import type { MainServices } from '@divbelt/plugin-api';
import { isAppPage, isSafeUrl, type RunResult, type WheelAction } from '../shared/layouts';
import { PLUGIN } from '../shared/manifest';

export type LaunchServices = Pick<MainServices, 'openPanel' | 'listPanels' | 'showAppPage' | 'openExternal'>;

/** The overlay panels a slice can open: every enabled tool's panels except the wheel itself. */
export const launchablePanels = (services: Pick<MainServices, 'listPanels'>) =>
  services.listPanels().filter((p) => p.pluginId !== PLUGIN);

/** Runs one slice action; refuses panels that are gone, unknown pages and links that are not https. */
export async function runAction(
  services: LaunchServices,
  action: WheelAction | undefined,
): Promise<RunResult> {
  if (!action) return { ok: false, reason: 'no-slice' };
  switch (action.kind) {
    case 'panel':
      if (!launchablePanels(services).some((p) => p.id === action.panelId))
        return { ok: false, reason: 'no-panel' };
      services.openPanel(action.panelId);
      return { ok: true, kind: 'panel' };
    case 'page':
      if (!isAppPage(action.page)) return { ok: false, reason: 'bad-page' };
      services.showAppPage(action.page);
      return { ok: true, kind: 'page' };
    case 'url':
      if (!isSafeUrl(action.url)) return { ok: false, reason: 'bad-url' };
      try {
        await services.openExternal(action.url);
        return { ok: true, kind: 'url' };
      } catch {
        return { ok: false, reason: 'failed' };
      }
  }
}
