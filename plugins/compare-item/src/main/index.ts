import { slotLabel, type BuildSnapshot, type SlotId } from '@divbelt/build';
import type { GameData } from '@divbelt/data';
import { parseItem, type Item } from '@divbelt/item-parser';
import { definePlugin, ToolError, z, type MainContext } from '@divbelt/plugin-api';
import { manifest, PLUGIN } from '../shared/manifest';
import { detectSlots, PAGE_SLOTS } from '../shared/slots';
import type { BaseKind, CompareResult, ItemLabel, SavedWorn, SlotComparison } from '../shared/types';
import { compareSides, sideFromBuild, sideFromItem, type Side } from './compare';

interface StoredWorn {
  raw: string;
  savedAt: number;
}
type WornStore = Partial<Record<SlotId, StoredWorn>>;

const WORN_KEY = 'worn';
const NO_ITEM = 'No item under the cursor. Hover an item, then press the hotkey.';
const NOT_ITEM = 'The copied text is not an item. Hover an item, then press the hotkey.';

const empty = (id: number, state: CompareResult['state'], message: string | null = null): CompareResult => ({
  id,
  state,
  message,
  hovered: null,
  itemClass: null,
  base: null,
  baseLabel: null,
  hint: null,
  slots: [],
  preferred: 0,
});

const labelOf = (item: Item): ItemLabel => ({
  name: item.name,
  baseType: item.baseType,
  rarity: item.rarity,
});

const tryParse = (raw: string): Item | null => {
  try {
    return parseItem(raw);
  } catch {
    return null;
  }
};

/** A build for display, such as "Blood Mage, level 95". */
export function buildLabel(b: BuildSnapshot): string {
  const who = b.ascendancy || b.className || 'Build';
  return `${b.character ? `${b.character}, ` : ''}${who}, level ${b.level}`;
}

/** Wires the compare and save hotkeys, the compare panel and the worn items page. */
export function activateCompareItem(ctx: MainContext): void {
  const s = ctx.services;
  let current: CompareResult | null = null;
  let lastText: string | null = null;
  let counter = 0;

  const publish = (r: CompareResult) => {
    if (current && r.id < current.id) return;
    current = r;
    ctx.emit('result', r);
  };
  const open = (id: number) => ctx.overlay.open('compare', { id });
  const worn = (): WornStore => ctx.store.get<WornStore>(WORN_KEY, {});
  const hotkey = (local: string): string => {
    try {
      const b = s.hotkeyBindings().find((h) => h.pluginId === PLUGIN && h.id.endsWith(local));
      if (b?.hotkey) return b.hotkey;
    } catch {
      // the binding list is optional
    }
    return manifest.hotkeys!.find((h) => h.id === local)!.default ?? 'the hotkey';
  };
  const gameData = async (): Promise<GameData | null> => {
    try {
      return await s.data();
    } catch (err) {
      ctx.log.warn('game data unavailable; stats match by text', err);
      return null;
    }
  };

  const compareText = async (text: string, id: number): Promise<CompareResult> => {
    const item = tryParse(text);
    if (!item) return empty(id, 'error', NOT_ITEM);
    const data = await gameData();
    const mode = ctx.settings.get().comparisonBase === 'saved' ? 'saved' : 'build';
    const build = mode === 'build' ? s.builds.active() : null;
    const base: BaseKind = build ? 'build' : 'saved';
    const saved = worn();
    const wornSlots = build ? (Object.keys(build.equipment) as SlotId[]) : (Object.keys(saved) as SlotId[]);
    const slots = detectSlots(item.itemClass, item.kind, wornSlots);
    const result: CompareResult = {
      ...empty(id, 'done'),
      hovered: labelOf(item),
      itemClass: item.itemClass,
      base,
      baseLabel: build ? buildLabel(build) : 'Saved worn items',
    };
    if (!slots.length) {
      return {
        ...result,
        state: 'error',
        message: `Compare works on gear, flasks and charms, not on ${item.itemClass ? item.itemClass.toLowerCase() : 'this item'}.`,
      };
    }
    const hovered = sideFromItem(item);
    if (!build && !wornSlots.length)
      result.hint =
        mode === 'build'
          ? `Import a build in Path of Building or Build import, or save your worn items with ${hotkey('save-worn')}.`
          : `Hover each item you wear and press ${hotkey('save-worn')} to save it as worn.`;
    result.slots = slots.map((slot): SlotComparison => {
      const label = slotLabel(slot);
      let side: Side | null = null;
      if (build) {
        const b = build.equipment[slot];
        if (b) side = sideFromBuild(b, slot, data);
      } else {
        const raw = saved[slot]?.raw;
        const parsed = raw ? tryParse(raw) : null;
        if (parsed) side = sideFromItem(parsed);
      }
      const hint =
        side || result.hint
          ? null
          : build
            ? `The build has nothing in the ${label.toLowerCase()} slot; import a newer build in Path of Building or Build import.`
            : `Nothing is saved for the ${label.toLowerCase()} slot; hover the item you wear there and press ${hotkey('save-worn')}.`;
      return { slot, label, worn: side?.label ?? null, hint, rows: compareSides(hovered, side, data) };
    });
    result.preferred = Math.max(
      0,
      result.slots.findIndex((c) => c.worn !== null),
    );
    return result;
  };

  const run = async (text: string) => {
    const id = ++counter;
    try {
      publish(await compareText(text, id));
    } catch (err) {
      ctx.log.error('compare failed', err);
      publish(empty(id, 'error', 'The comparison failed. See Logs for details.'));
    }
    return id;
  };

  const compare = async () => {
    const id = ++counter;
    const text = await s.captureItem();
    if (!text) {
      lastText = null;
      publish(empty(id, 'error', NO_ITEM));
      open(id);
      return;
    }
    lastText = text;
    publish(empty(id, 'loading'));
    open(id);
    await run(text);
  };

  const refresh = () => {
    if (lastText && current && current.state === 'done') void run(lastText);
  };

  const saveWorn = async () => {
    const id = ++counter;
    const text = await s.captureItem();
    const item = text ? tryParse(text) : null;
    if (!text || !item) {
      publish(empty(id, 'error', text ? NOT_ITEM : NO_ITEM));
      open(id);
      return;
    }
    const slots = detectSlots(item.itemClass, item.kind);
    if (!slots.length) {
      publish({
        ...empty(id, 'error', `Only gear, flasks and charms can be saved as worn.`),
        hovered: labelOf(item),
        itemClass: item.itemClass,
      });
      open(id);
      return;
    }
    const store = worn();
    const slot =
      slots.find((x) => store[x]?.raw === text) ??
      slots.find((x) => !store[x]) ??
      [...slots].sort((a, b) => (store[a]?.savedAt ?? 0) - (store[b]?.savedAt ?? 0))[0]!;
    store[slot] = { raw: text, savedAt: Date.now() };
    ctx.store.set(WORN_KEY, store);
    ctx.emit('worn-changed');
    publish({
      ...empty(id, 'saved', `Saved as your worn ${slotLabel(slot).toLowerCase()}.`),
      hovered: labelOf(item),
      itemClass: item.itemClass,
    });
    open(id);
  };

  const listSaved = (): SavedWorn[] => {
    const store = worn();
    return PAGE_SLOTS.flatMap((slot) => {
      const entry = store[slot];
      const item = entry ? tryParse(entry.raw) : null;
      return entry && item
        ? [{ slot, label: slotLabel(slot), item: labelOf(item), savedAt: entry.savedAt }]
        : [];
    });
  };
  const changed = () => {
    ctx.emit('worn-changed');
    refresh();
  };

  ctx.hotkeys.on('compare', () => void compare());
  ctx.hotkeys.on('save-worn', () => void saveWorn());
  ctx.bus.on('build:changed', refresh);
  ctx.settings.onChange(refresh);
  ctx.handle('current', () => current);
  ctx.handle('saved', listSaved);
  ctx.handle('hotkeys', () => ({ compare: hotkey('compare'), save: hotkey('save-worn') }));
  ctx.handle('active-build', () => {
    const b = s.builds.active();
    return b ? buildLabel(b) : null;
  });
  ctx.handle('clear', (slot: SlotId) => {
    const store = worn();
    if (!store[slot]) return;
    delete store[slot];
    ctx.store.set(WORN_KEY, store);
    changed();
  });
  ctx.handle('clear-all', () => {
    ctx.store.set(WORN_KEY, {});
    changed();
  });
  ctx.tool(
    {
      name: 'with_worn',
      title: 'Compare an item with worn gear',
      description:
        "Compares item text the player gives you with the item worn in the same slot: the active build's gear, or the worn items the player saved. Answers every stat of both items and the difference, per slot that fits.",
      input: z.object({ text: z.string().min(10).max(20_000) }),
      access: 'read',
    },
    async ({ text }) => {
      const r = await compareText(text, 0);
      if (r.state === 'error') throw new ToolError(r.message ?? 'The items could not be compared.');
      return {
        item: r.hovered,
        itemClass: r.itemClass,
        comparedWith: r.baseLabel,
        hint: r.hint,
        slots: r.slots,
      };
    },
  );
  ctx.handle('compare-text', async (text: string) => {
    lastText = text;
    const id = await run(text);
    open(id);
  });
}

export default definePlugin({ manifest, activate: activateCompareItem });
