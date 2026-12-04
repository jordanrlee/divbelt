import type { BuildSnapshot } from '@divbelt/build';
import type { EventBus, GameEvents } from '@divbelt/core';
import type { BuildsApi } from '@divbelt/plugin-api';
import type { KvStore } from '@divbelt/storage';

const KEY = 'active';

/** A short name for a build, such as "Blood Mage, level 95". */
export function buildLabel(b: BuildSnapshot): string {
  const who = b.ascendancy || b.className || 'Build';
  return b.character ? `${b.character}, ${who}, level ${b.level}` : `${who}, level ${b.level}`;
}

/** Keeps the active build in the app's storage and tells every tool when it changes. */
export function createBuilds(
  store: KvStore,
  bus: EventBus<GameEvents>,
  now: () => number = Date.now,
): BuildsApi {
  let current = store.get<BuildSnapshot | null>(KEY, null);
  if (current && (typeof current !== 'object' || typeof current.level !== 'number')) current = null;
  return {
    active: () => current,
    setActive: (build) => {
      current = build;
      if (build) store.set(KEY, build);
      else store.delete(KEY);
      bus.emit('build:changed', { at: now(), label: build ? buildLabel(build) : null });
    },
  };
}
