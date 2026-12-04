import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { buildCatalog, EMPTY_CATALOG, type Catalog } from '../shared/catalog';
import { manifest, PANEL } from '../shared/manifest';
import {
  activeSlotRegex,
  addPreset,
  deletePreset,
  renamePreset,
  setActive,
  setSlot,
  SLOT_COUNT,
  slotHotkeyId,
  type PresetState,
  type Slot,
} from '../shared/presets';
import type { CatalogResult, ViewState } from '../shared/types';
import { PresetStore } from './presets-store';
import { addRegexTools } from './tools';

const VIEW_KEY = 'view';

/** Wires presets, slot hotkeys, the overlay panel and the mod catalog to a plugin context. */
export function wire(ctx: MainContext): void {
  const store = new PresetStore(ctx.store);
  const changed = (s: PresetState) => {
    ctx.emit('changed', s);
    return s;
  };
  const str = (v: unknown) => (typeof v === 'string' ? v : '');

  let catalog: Promise<CatalogResult> | null = null;
  const loadCatalog = (): Promise<CatalogResult> =>
    (catalog ??= ctx.services.data().then(
      (d): CatalogResult => ({ catalog: buildCatalog(d.mods.all(), d.bases.all()), error: null }),
      (err: unknown) => {
        ctx.log.error('regex catalog failed', err);
        catalog = null;
        return {
          catalog: EMPTY_CATALOG as Catalog,
          error: 'Game data could not load. Check Status, then try again.',
        };
      },
    ));

  let pasting = false;
  const paste = async (text: string) => {
    const t = text.trim();
    if (!t || pasting) return;
    pasting = true;
    try {
      await ctx.services.pasteToGame(t);
    } catch (err) {
      ctx.log.error('regex paste failed', err);
    } finally {
      pasting = false;
    }
  };

  ctx.handle('state', () => store.get());
  ctx.handle('catalog', () => loadCatalog());
  ctx.handle('add-preset', (name: string) =>
    changed(store.update((s) => addPreset(s, store.newId(), str(name)))),
  );
  ctx.handle('rename-preset', (id: string, name: string) =>
    changed(store.update((s) => renamePreset(s, str(id), str(name)))),
  );
  ctx.handle('delete-preset', (id: string) => changed(store.update((s) => deletePreset(s, str(id)))));
  ctx.handle('activate', (id: string) => changed(store.update((s) => setActive(s, str(id)))));
  ctx.handle('set-slot', (presetId: string, index: number, slot: Slot) =>
    changed(store.update((s) => setSlot(s, str(presetId), Number(index), slot))),
  );
  ctx.handle('apply', (index: number) => paste(activeSlotRegex(store.get(), Number(index))));
  ctx.handle('copy', (text: string) => ctx.services.clipboard.writeText(str(text)));
  ctx.handle('view', (): ViewState => ({ compact: ctx.store.get<boolean>(VIEW_KEY, false) === true }));
  ctx.handle('set-compact', (on: boolean) => {
    ctx.store.set(VIEW_KEY, on === true);
    ctx.emit('view', { compact: on === true });
  });
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));

  for (let i = 0; i < SLOT_COUNT; i++)
    ctx.hotkeys.on(slotHotkeyId(i), () => void paste(activeSlotRegex(store.get(), i)));
  ctx.hotkeys.on('toggle', () => ctx.overlay.toggle(PANEL));
  addRegexTools(ctx, store, changed);
}

export default definePlugin({ manifest, activate: wire });
