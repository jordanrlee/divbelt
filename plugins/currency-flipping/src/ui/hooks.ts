import { invoke, usePluginData } from '@divbelt/ui';
import { useEffect, useState } from 'react';
import type { Overview } from '../shared/types';

export const PLUGIN = 'currency-flipping';

/** The overview, reloaded when rates, settings or a pair check change. */
export const useOverview = () => usePluginData<Overview>(PLUGIN, 'overview', [], ['prices', 'progress']);

/** A clock that ticks, so age text stays current. */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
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
