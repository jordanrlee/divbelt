import { defineUi } from '@divbelt/plugin-api/ui';
import { EconomyPage } from './EconomyPage';
import { EconomyPanel } from './EconomyPanel';

export default defineUi({ id: 'economy', panels: { panel: EconomyPanel }, pages: { economy: EconomyPage } });
