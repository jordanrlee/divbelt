import { invoke, usePluginData, usePluginEvent, useSettings } from '@divbelt/ui';
import { useCallback, useEffect, useState } from 'react';
import { EMPTY_SESSION, type Catalog, type PriceInfo, type Session } from '../shared/types';

export const PLUGIN = 'crafting';

export interface CraftSettings {
  itemLevel: number;
  hideBlocked: boolean;
  planRuns: number;
}

export function useCraftSettings(): CraftSettings {
  const [values] = useSettings(PLUGIN);
  const num = (k: string, d: number) => (typeof values?.[k] === 'number' ? (values[k] as number) : d);
  return {
    itemLevel: num('itemLevel', 82),
    hideBlocked: values?.hideBlocked === true,
    planRuns: num('planRuns', 10000),
  };
}

/** Calls a plugin method whenever its JSON arguments change; null while it loads or without arguments. */
export function useCall<T>(method: string, args: unknown[] | null): T | null {
  const key = args ? JSON.stringify(args) : null;
  const [got, setGot] = useState<{ key: string; value: T } | null>(null);
  useEffect(() => {
    if (key === null) return;
    let alive = true;
    invoke('plugin:invoke', PLUGIN, method, JSON.parse(key) as unknown[]).then(
      (value) => alive && setGot({ key, value: value as T }),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [method, key]);
  return got && got.key === key ? got.value : null;
}

export const useCatalog = (): Catalog | null => usePluginData<Catalog>(PLUGIN, 'catalog').data;

export const usePrices = (): PriceInfo | null => usePluginData<PriceInfo>(PLUGIN, 'prices').data;

/** The stored session, saved on every change and shared by both pages. */
export function useSession(): [Session | null, (next: Session) => void] {
  const loaded = usePluginData<Session>(PLUGIN, 'session');
  const [local, setLocal] = useState<Session | null>(null);
  usePluginEvent<Session>(PLUGIN, 'session', (s) => setLocal({ ...EMPTY_SESSION, ...s }));
  const save = useCallback((next: Session) => {
    setLocal(next);
    void invoke('plugin:invoke', PLUGIN, 'saveSession', [next]);
  }, []);
  const session = local ?? (loaded.data ? { ...EMPTY_SESSION, ...loaded.data } : null);
  return [session, save];
}
