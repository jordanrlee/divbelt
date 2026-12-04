import { render, type RenderResult } from '@testing-library/react';
import type { BridgeApi, EventChannel, MainEvents } from '@divbelt/plugin-api/ui';
import type { ReactElement } from 'react';
import { ThemeRoot } from './theme/ThemeRoot';

type Handler = (...args: never[]) => unknown;

export interface FakeBridge {
  /** Calls made, as [channel, args]. */
  calls: Array<[string, unknown[]]>;
  /** Answers plugin:invoke calls by plugin method name. */
  methods: Record<string, Handler>;
  emit<E extends EventChannel>(channel: E, payload: MainEvents[E]): void;
  /** Pushes a plugin event, as ctx.emit does in the main process. */
  emitPlugin(pluginId: string, name: string, payload: unknown): void;
}

/** Installs a fake window.divbelt so UI code runs in jsdom tests. */
export function installFakeBridge(
  channels: Record<string, Handler> = {},
  methods: Record<string, Handler> = {},
): FakeBridge {
  const listeners = new Map<string, Set<(p: unknown) => void>>();
  const fake: FakeBridge = {
    calls: [],
    methods,
    emit(channel, payload) {
      for (const fn of listeners.get(channel) ?? []) fn(payload);
    },
    emitPlugin(pluginId, name, payload) {
      fake.emit('plugin:event', { pluginId, name, payload });
    },
  };
  const api: BridgeApi = {
    surface: 'app',
    invoke: (async (channel: string, ...args: unknown[]) => {
      fake.calls.push([channel, args]);
      if (channel === 'plugin:invoke') {
        const [, method, margs] = args as [string, string, unknown[]];
        const fn = fake.methods[method];
        if (!fn) throw new Error(`no fake for plugin method "${method}"`);
        return (fn as (...a: unknown[]) => unknown)(...margs);
      }
      const fn = channels[channel];
      return fn ? (fn as (...a: unknown[]) => unknown)(...args) : undefined;
    }) as BridgeApi['invoke'],
    on: (channel, fn) => {
      let set = listeners.get(channel);
      if (!set) listeners.set(channel, (set = new Set()));
      set.add(fn as (p: unknown) => void);
      return () => set.delete(fn as (p: unknown) => void);
    },
  };
  window.divbelt = api;
  return fake;
}

/** Renders inside the app theme. */
export function renderWithTheme(ui: ReactElement): RenderResult {
  return render(<ThemeRoot>{ui}</ThemeRoot>);
}
