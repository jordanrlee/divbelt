import { defineUi } from '@divbelt/plugin-api/ui';
import { RegexPage } from './RegexPage';
import { RegexPanel } from './RegexPanel';

export default defineUi({ id: 'regex', panels: { panel: RegexPanel }, pages: { builder: RegexPage } });
