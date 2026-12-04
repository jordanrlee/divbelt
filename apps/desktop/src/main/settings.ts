import {
  coerceSetting,
  defaultsOf,
  resolveSettings,
  type SettingField,
  type SettingsSchema,
  type SettingsValues,
} from '@divbelt/core';
import { kvStore, type Db } from '@divbelt/storage';

import { APP_ID, APP_SETTINGS } from '../shared/app-settings';

export { APP_ID, APP_SETTINGS };

type Listener = (pluginId: string, values: SettingsValues) => void;

/** Settings per plugin, stored as key/value rows and resolved against each schema. */
export class SettingsService {
  private readonly schemas = new Map<string, SettingsSchema>();
  private readonly listeners = new Set<Listener>();

  constructor(private readonly db: Db) {
    this.register(APP_ID, APP_SETTINGS);
  }

  register(pluginId: string, schema: SettingsSchema | undefined): void {
    this.schemas.set(pluginId, schema ?? { sections: [] });
  }

  schema(pluginId: string): SettingsSchema {
    return this.schemas.get(pluginId) ?? { sections: [] };
  }

  get(pluginId: string): SettingsValues {
    const stored = Object.fromEntries(kvStore(this.db, ns(pluginId)).entries());
    return resolveSettings(this.schema(pluginId), stored);
  }

  /** Stores one value after validating it; an unknown key throws. */
  set(pluginId: string, key: string, value: unknown): SettingsValues {
    const field = this.field(pluginId, key);
    if (!field) throw new Error(`Unknown setting "${pluginId}.${key}"`);
    const v = coerceSetting(field, value);
    const kv = kvStore(this.db, ns(pluginId));
    if (v === field.default) kv.delete(key);
    else kv.set(key, v);
    const values = this.get(pluginId);
    for (const fn of this.listeners) fn(pluginId, values);
    return values;
  }

  reset(pluginId: string): SettingsValues {
    kvStore(this.db, ns(pluginId)).clear();
    const values = defaultsOf(this.schema(pluginId));
    for (const fn of this.listeners) fn(pluginId, values);
    return values;
  }

  onChange(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Tells listeners that stored values changed outside `set`, such as after a restore. */
  reloadAll(): void {
    for (const id of this.schemas.keys()) {
      const values = this.get(id);
      for (const fn of this.listeners) fn(id, values);
    }
  }

  private field(pluginId: string, key: string): SettingField | undefined {
    return this.schema(pluginId)
      .sections.flatMap((s) => s.fields)
      .find((f) => f.key === key);
  }
}

const ns = (pluginId: string) => `settings/${pluginId}`;
