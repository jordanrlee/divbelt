import type { SettingsSchema } from '@divbelt/core';
import { APP_SETTINGS } from '../../../shared/app-settings';

/** The app settings the form renders; the league has its own picker, so it is left out here. */
export const APP_SCHEMA_VIEW: SettingsSchema = {
  sections: APP_SETTINGS.sections
    .map((s) => ({ ...s, fields: s.fields.filter((f) => f.key !== 'league') }))
    .filter((s) => s.fields.length > 0),
};
