import type { PanelSpec } from '@divbelt/core';
import type { PluginInfo } from '@divbelt/plugin-api/ui';
import { invoke } from '@divbelt/ui';
import { useEffect, useState } from 'react';

/** The enabled tools, loaded once; empty until the list arrives. */
export function useTools(): PluginInfo[] {
  const [tools, setTools] = useState<PluginInfo[]>([]);
  useEffect(() => {
    let alive = true;
    void Promise.resolve(invoke('plugins:list')).then(
      (list) => alive && Array.isArray(list) && setTools(list.filter((p) => p.enabled && !p.error)),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);
  return tools;
}

/** The panel spec for a qualified panel id, "<tool>/<panel>". */
export function findPanelSpec(tools: readonly PluginInfo[], panelId: string): PanelSpec | undefined {
  for (const t of tools)
    for (const s of t.manifest.panels ?? []) if (`${t.manifest.id}/${s.id}` === panelId) return s;
  return undefined;
}

/** True when the overlay should keep the keyboard after opening this panel. */
export const keepsKeyboard = (spec: PanelSpec | undefined): boolean =>
  !spec || spec.transient === true || spec.takesFocus === true;

/** The pages of the enabled tools, as app page values and labels. */
export function toolPages(tools: readonly PluginInfo[]): Array<{ value: string; label: string }> {
  return tools.flatMap((t) =>
    (t.manifest.pages ?? []).map((pg) => ({
      value: `tool:${t.manifest.id}/${pg.id}`,
      label: pg.title === t.manifest.name ? pg.title : `${t.manifest.name}: ${pg.title}`,
    })),
  );
}
