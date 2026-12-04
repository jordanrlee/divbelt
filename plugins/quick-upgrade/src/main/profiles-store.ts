import type { KvStore } from '@divbelt/storage';
import { cleanProfile, defaultProfile, defaultProfiles, uniqueName } from '../shared/profiles';
import type { Profile } from '../shared/types';

const KEY = 'profiles';

/** The weight profiles in the plugin store; the defaults until the user edits one. */
export class ProfileStore {
  private counter = 0;

  constructor(
    private readonly store: KvStore,
    private readonly now: () => number = Date.now,
  ) {}

  list(): Profile[] {
    const saved = this.store.get<unknown>(KEY, null);
    if (!Array.isArray(saved)) return defaultProfiles();
    return saved
      .filter((p): p is Profile => Boolean(p) && typeof (p as Profile).id === 'string')
      .map((p) => cleanProfile(p));
  }

  private write(list: Profile[]): Profile[] {
    this.store.set(KEY, list);
    return list;
  }

  private newId(): string {
    return `custom-${this.now().toString(36)}-${(this.counter++).toString(36)}`;
  }

  /** Replaces a profile's name and weights; the id, icon and builtin flag stay. */
  save(edit: Profile): Profile[] {
    const list = this.list();
    const i = list.findIndex((p) => p.id === edit.id);
    if (i < 0) return list;
    const old = list[i]!;
    list[i] = cleanProfile({ ...edit, id: old.id, icon: old.icon, builtin: old.builtin });
    return this.write(list);
  }

  /** Adds an empty profile and returns its id. */
  add(): { profiles: Profile[]; id: string } {
    const list = this.list();
    const p = cleanProfile({
      id: this.newId(),
      name: uniqueName('New profile', list),
      description: 'Your own weights',
      icon: 'custom',
      builtin: false,
      stats: [],
    });
    return { profiles: this.write([...list, p]), id: p.id };
  }

  /** Copies a profile with all its weights and returns the copy's id. */
  duplicate(id: string): { profiles: Profile[]; id: string | null } {
    const list = this.list();
    const src = list.find((p) => p.id === id);
    if (!src) return { profiles: list, id: null };
    const copy = cleanProfile({
      ...structuredClone(src),
      id: this.newId(),
      name: uniqueName(`${src.name} copy`, list),
      builtin: false,
    });
    list.splice(list.indexOf(src) + 1, 0, copy);
    return { profiles: this.write(list), id: copy.id };
  }

  remove(id: string): Profile[] {
    return this.write(this.list().filter((p) => p.id !== id));
  }

  /** Puts a shipped profile back to its default name and weights. */
  reset(id: string): Profile[] {
    const list = this.list();
    const fresh = defaultProfile(id);
    const i = list.findIndex((p) => p.id === id);
    if (!fresh || i < 0) return list;
    list[i] = fresh;
    return this.write(list);
  }

  /** Restores every shipped profile, including removed ones, and keeps the user's own profiles. */
  resetAll(): Profile[] {
    const own = this.list().filter((p) => !p.builtin);
    this.store.delete(KEY);
    return own.length ? this.write([...defaultProfiles(), ...own]) : defaultProfiles();
  }
}
