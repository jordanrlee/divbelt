import { qualify } from '@divbelt/core';
import { invoke, useLive } from '@divbelt/ui';
import { slotHotkeyId } from '../shared/presets';

export const PLUGIN = 'regex';

/** The current hotkey of each slot, kept live as the user rebinds them. */
export function useSlotHotkeys(): (index: number) => string | null {
  const state = useLive(
    () => invoke('hotkeys:get'),
    'hotkeys:state',
    (p) => p,
  );
  return (index) =>
    state?.bindings.find((b) => b.id === qualify(PLUGIN, slotHotkeyId(index)))?.hotkey ?? null;
}
