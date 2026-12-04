import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { normalizeHotkey } from '@divbelt/core';
import type { KeyboardState, ToolHotkey } from '../shared/bindings';
import { manifest } from '../shared/manifest';
import { BindingsStore } from './bindings-store';

const PANEL = 'panel';

/** Wires the bindings store, the hotkey list and the panel hotkey to a plugin context. */
export function wire(ctx: MainContext): void {
  const store = new BindingsStore(ctx.store);
  const tools = (): ToolHotkey[] =>
    ctx.services.hotkeyBindings().flatMap((b) => {
      const hotkey = normalizeHotkey(b.hotkey);
      return hotkey ? [{ id: b.id, pluginId: b.pluginId, label: b.label, hotkey }] : [];
    });
  const state = (): KeyboardState => ({ tools: tools(), game: store.list() });

  ctx.handle('state', state);
  ctx.handle('save', (binding: unknown, replaces?: unknown) => {
    const saved = store.save(binding, typeof replaces === 'string' ? replaces : undefined);
    if (saved) ctx.emit('changed');
    return saved;
  });
  ctx.handle('remove', (combo: unknown) => {
    if (typeof combo === 'string' && store.remove(combo)) ctx.emit('changed');
  });
  ctx.handle('open-hotkeys', () => ctx.services.showAppPage('settings'));
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));

  ctx.hotkeys.on('toggle', () => ctx.overlay.toggle(PANEL));
}

export default definePlugin({ manifest, activate: wire });
