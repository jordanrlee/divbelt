import { ToolError, z, type MainContext } from '@divbelt/plugin-api';
import { checkLength, SEARCH_LIMIT } from '../shared/compose';
import {
  activePreset,
  addPreset,
  LABEL_MAX,
  NAME_MAX,
  PRESET_MAX,
  setSlot,
  SLOT_COUNT,
  type PresetState,
} from '../shared/presets';
import type { PresetStore } from './presets-store';

const SYNTAX = `The game's stash and vendor search takes up to ${SEARCH_LIMIT} characters: words in quotes match item text, a space means AND, "|" inside one quoted part means OR, and "!" in front of a part means NOT. Example: "movem|\\d\\d% inc.*spee" "!y: n".`;

/** Registers the Regex tools; `changed` tells the page and the panel. */
export function addRegexTools(ctx: MainContext, store: PresetStore, changed: (s: PresetState) => void): void {
  ctx.tool(
    {
      name: 'list',
      title: 'List search presets',
      description: `The player's stash search presets: each preset has ${SLOT_COUNT} slots with a label and a search text, and the active preset's slots paste with hotkeys. ${SYNTAX}`,
      input: z.object({}),
      access: 'read',
    },
    () => {
      const s = store.get();
      return {
        activeId: s.activeId,
        limit: SEARCH_LIMIT,
        presets: s.presets.map((p) => ({
          id: p.id,
          name: p.name,
          active: p.id === s.activeId,
          slots: p.slots.map((x, i) => ({
            slot: i + 1,
            label: x.label,
            search: x.regex,
            characters: checkLength(x.regex).length,
          })),
        })),
      };
    },
  );

  ctx.tool(
    {
      name: 'save',
      title: 'Save a search preset slot',
      description: `Writes a label and a search text into one slot of a preset. Leave out presetId for the active preset, or give newPreset to make a new preset first (the active preset stays the same). The player pastes it into the game with the slot's hotkey; no tool pastes it. ${SYNTAX}`,
      input: z.object({
        presetId: z.string().max(80).optional().describe('A preset id from regex_list'),
        newPreset: z.string().min(1).max(NAME_MAX).optional().describe('Name of a new preset to make'),
        slot: z.number().int().min(1).max(SLOT_COUNT),
        label: z.string().max(LABEL_MAX),
        search: z.string().max(SEARCH_LIMIT * 4),
      }),
      access: 'change',
    },
    ({ presetId, newPreset, slot, label, search }) => {
      if (presetId && newPreset) throw new ToolError('Give presetId or newPreset, not both.');
      const text = search.replace(/[\r\n]+/g, ' ').trim();
      const len = checkLength(text);
      if (len.over)
        throw new ToolError(
          `The search has ${len.length} characters; the game takes ${SEARCH_LIMIT}. Make it shorter.`,
        );
      let s = store.get();
      let id = presetId ?? activePreset(s).id;
      if (newPreset) {
        if (s.presets.length >= PRESET_MAX) throw new ToolError(`There are already ${PRESET_MAX} presets.`);
        id = store.newId();
        // a new preset does not change which preset the hotkeys paste from
        s = { ...addPreset(s, id, newPreset), activeId: s.activeId };
      } else if (!s.presets.some((p) => p.id === id)) {
        throw new ToolError(`There is no preset "${id}". regex_list lists them.`);
      }
      const next = setSlot(s, id, slot - 1, { label: label.trim(), regex: text });
      store.update(() => next);
      changed(next);
      const p = next.presets.find((x) => x.id === id)!;
      return {
        presetId: id,
        message: `Saved slot ${slot} of "${p.name}" (${len.length} of ${SEARCH_LIMIT} characters).`,
      };
    },
  );
}
