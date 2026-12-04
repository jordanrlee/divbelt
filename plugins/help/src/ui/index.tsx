import { defineUi } from '@divbelt/plugin-api/ui';
import { HelpPage } from './HelpPage';
import { HelpLayer } from './HelpLayer';

export default defineUi({
  id: 'help',
  pages: { help: HelpPage },
  layer: HelpLayer,
});
