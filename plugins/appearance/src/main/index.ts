import { definePlugin } from '@divbelt/plugin-api';
import { manifest } from '../shared/manifest';

// the app window and overlay read the settings themselves, so the main part only declares them
export default definePlugin({
  manifest,
  activate() {},
});
