import type { CurrencyUnit } from '@divbelt/economy';
import { invoke, usePlugin, usePluginData, useSettings } from '@divbelt/ui';
import { useEffect, useState } from 'react';
import type { Overview, ViewPrefs } from '../shared/types';

export const PLUGIN = 'economy';

/** The overview, reloaded when prices or their status change. */
export const useOverview = () => usePluginData<Overview>(PLUGIN, 'overview', [], ['prices', 'status']);

/** A clock that ticks, so age text stays current. */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

/** The unit to show and a setter that saves it as the tool setting. */
export function useUnit(
  overview: Overview | null,
): [CurrencyUnit | 'auto', (u: CurrencyUnit | 'auto') => void] {
  const [values, set] = useSettings(PLUGIN);
  const saved = values?.unit;
  const unit =
    typeof saved === 'string' && saved !== 'app'
      ? (saved as CurrencyUnit | 'auto')
      : (overview?.unit ?? 'auto');
  return [unit, (u) => void set('unit', u)];
}

/** View choices that persist between opens: group, sort and chart range. */
export function useView(overview: Overview | null): [ViewPrefs | null, (patch: Partial<ViewPrefs>) => void] {
  const api = usePlugin(PLUGIN);
  const [local, setLocal] = useState<ViewPrefs | null>(null);
  const view = local ?? overview?.view ?? null;
  return [
    view,
    (patch) => {
      if (view) setLocal({ ...view, ...patch });
      void api.invoke<ViewPrefs>('set-view', patch).then(setLocal, () => undefined);
    },
  ];
}

const icons = new Map<string, Promise<string | null>>();

/** Item art as a data URL, fetched once per address for the window. */
export function useIcon(url: string | null): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    let job = icons.get(url);
    if (!job) {
      job = (invoke('plugin:invoke', PLUGIN, 'icon', [url]) as Promise<string | null>).catch(() => null);
      icons.set(url, job);
    }
    void job.then((v) => alive && setSrc(v));
    return () => {
      alive = false;
    };
  }, [url]);
  return url ? src : null;
}
