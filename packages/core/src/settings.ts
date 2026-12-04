interface FieldBase {
  key: string;
  label: string;
  hint?: string;
}

export type SettingField =
  | (FieldBase & { type: 'boolean'; default: boolean })
  | (FieldBase & { type: 'number'; default: number; min: number; max: number; step?: number; unit?: string })
  | (FieldBase & { type: 'string'; default: string; placeholder?: string; maxLength?: number })
  | (FieldBase & {
      type: 'select';
      default: string;
      options: ReadonlyArray<{ value: string; label: string }>;
    })
  | (FieldBase & { type: 'path'; default: string; placeholder?: string })
  | (FieldBase & { type: 'hotkey'; default: string | null });

export interface SettingsSection {
  id: string;
  title: string;
  fields: SettingField[];
}

export interface SettingsSchema {
  sections: SettingsSection[];
}

export type SettingValue = boolean | number | string | null;
export type SettingsValues = Record<string, SettingValue>;

export function allFields(schema: SettingsSchema): SettingField[] {
  return schema.sections.flatMap((s) => s.fields);
}

export function defaultsOf(schema: SettingsSchema): SettingsValues {
  return Object.fromEntries(allFields(schema).map((f) => [f.key, f.default]));
}

/** Returns the value when it is valid for the field, else the field default. */
export function coerceSetting(field: SettingField, value: unknown): SettingValue {
  switch (field.type) {
    case 'boolean':
      return typeof value === 'boolean' ? value : field.default;
    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return field.default;
      return Math.min(field.max, Math.max(field.min, value));
    }
    case 'string':
    case 'path': {
      if (typeof value !== 'string') return field.default;
      const max = field.type === 'string' ? field.maxLength : undefined;
      return max !== undefined ? value.slice(0, max) : value;
    }
    case 'select':
      return typeof value === 'string' && field.options.some((o) => o.value === value)
        ? value
        : field.default;
    case 'hotkey':
      return value === null || typeof value === 'string' ? value : field.default;
  }
}

/** Merges stored values over the schema defaults, dropping unknown keys and invalid values. */
export function resolveSettings(schema: SettingsSchema, stored: Record<string, unknown>): SettingsValues {
  const out: SettingsValues = {};
  for (const f of allFields(schema))
    out[f.key] = f.key in stored ? coerceSetting(f, stored[f.key]) : f.default;
  return out;
}
