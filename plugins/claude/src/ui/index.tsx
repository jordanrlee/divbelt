import { defineUi } from '@divbelt/plugin-api/ui';
import { AskPanel } from './AskPanel';
import { ClaudePage } from './ClaudePage';
import { MessagePanel } from './MessagePanel';

export default defineUi({
  id: 'claude',
  pages: { claude: ClaudePage },
  panels: { message: MessagePanel, ask: AskPanel },
});
