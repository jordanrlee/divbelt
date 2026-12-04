import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type {
  BridgeApi,
  EventChannel,
  MainApi,
  MainChannel,
  MainEvents,
  OverlayState,
  StatusInfo,
} from '@divbelt/plugin-api/ui';
import type { SettingsValues } from '@divbelt/core';

declare global {
  interface Window {
    divbelt?: BridgeApi;
  }
}

/** The preload bridge; throws a clear error when a page runs outside the app. */
export function bridge(): BridgeApi {
  const b = window.divbelt;
  if (!b) throw new Error('The DivBelt bridge is missing: this page must run inside the app.');
  return b;
}

export const invoke = <C extends MainChannel>(channel: C, ...args: Parameters<MainApi[C]>) =>
  bridge().invoke(channel, ...args);

export function useEvent<E extends EventChannel>(channel: E, fn: (payload: MainEvents[E]) => void): void {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => bridge().on(channel, (p) => ref.current(p)), [channel]);
}

/** Loads a value from the main process once, then keeps it current from an event channel. */
export function useLive<T, E extends EventChannel>(
  load: () => Promise<T>,
  channel: E,
  pick: (payload: MainEvents[E]) => T | undefined,
): T | null {
  const [value, setValue] = useState<T | null>(null);
  const loadRef = useRef(load);
  useEffect(() => {
    let alive = true;
    void loadRef.current().then((v) => alive && setValue(v));
    return () => {
      alive = false;
    };
  }, []);
  useEvent(channel, (p) => {
    const v = pick(p);
    if (v !== undefined) setValue(v);
  });
  return value;
}

export function useSettings(
  pluginId: string,
): [SettingsValues | null, (key: string, value: unknown) => Promise<void>] {
  const values = useLive(
    () => invoke('settings:get', pluginId),
    'settings:changed',
    (p) => (p.pluginId === pluginId ? p.values : undefined),
  );
  const set = useCallback(
    async (key: string, value: unknown) => {
      await invoke('settings:set', pluginId, key, value);
    },
    [pluginId],
  );
  return [values, set];
}

export const useStatus = (): StatusInfo | null =>
  useLive(
    () => invoke('app:status'),
    'status:changed',
    (p) => p,
  );

let overlayState: OverlayState | null = null;
const overlayListeners = new Set<() => void>();
let overlayWired = false;
function wireOverlay(): void {
  if (overlayWired) return;
  overlayWired = true;
  void invoke('overlay:get').then((s) => {
    overlayState = s;
    overlayListeners.forEach((f) => f());
  });
  bridge().on('overlay:state', (s) => {
    overlayState = s;
    overlayListeners.forEach((f) => f());
  });
}

/** The overlay's panels and game window, shared by every component that reads it. */
export function useOverlayState(): OverlayState | null {
  return useSyncExternalStore(
    (cb) => {
      wireOverlay();
      overlayListeners.add(cb);
      return () => overlayListeners.delete(cb);
    },
    () => overlayState,
  );
}

export interface PluginBridge {
  invoke<T = unknown>(method: string, ...args: unknown[]): Promise<T>;
}

/** Calls into a plugin's main part. */
export function usePlugin(pluginId: string): PluginBridge {
  return {
    invoke: <T>(method: string, ...args: unknown[]) =>
      invoke('plugin:invoke', pluginId, method, args) as Promise<T>,
  };
}

/** Listens to events a plugin's main part emits. */
export function usePluginEvent<T = unknown>(pluginId: string, name: string, fn: (payload: T) => void): void {
  useEvent('plugin:event', (e) => {
    if (e.pluginId === pluginId && e.name === name) fn(e.payload as T);
  });
}

/** Loads data from a plugin method and reloads when any of the named events arrive. */
export function usePluginData<T>(
  pluginId: string,
  method: string,
  args: unknown[] = [],
  reloadOn: string[] = [],
): {
  data: T | null;
  error: string | null;
  reload: () => void;
} {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const key = JSON.stringify(args);
  useEffect(() => {
    let alive = true;
    invoke('plugin:invoke', pluginId, method, JSON.parse(key) as unknown[]).then(
      (d) => alive && (setData(d as T), setError(null)),
      (e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      alive = false;
    };
  }, [pluginId, method, key, tick]);
  useEvent('plugin:event', (e) => {
    if (e.pluginId === pluginId && reloadOn.includes(e.name)) setTick((t) => t + 1);
  });
  return { data, error, reload: () => setTick((t) => t + 1) };
}
