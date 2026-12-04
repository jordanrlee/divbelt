import { defineUi } from '@divbelt/plugin-api/ui';
import { ChatPage } from './ChatPage';
import { ChatPanel } from './ChatPanel';
import { ToastPanel } from './ToastPanel';

export default defineUi({
  id: 'chat-log',
  panels: { panel: ChatPanel, toast: ToastPanel },
  pages: { chat: ChatPage },
});
