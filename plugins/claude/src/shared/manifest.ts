import type { PluginManifest } from '@divbelt/core';

export const CLAUDE_ID = 'claude';
export const MESSAGE_PANEL = 'message';
export const ASK_PANEL = 'ask';

export type MessageTone = 'info' | 'good' | 'warn' | 'crit';

/** What Claude shows over the game. */
export interface ClaudeMessage {
  id: number;
  text: string;
  tone: MessageTone;
  at: number;
  /** When the panel closes on its own. */
  until: number;
  /** The player's question that this message answers or waits on. */
  asked?: string;
  /** The text is a status line while the question waits for an answer. */
  pending?: boolean;
}

export const MESSAGE_MAX = 600;
export const QUESTION_MAX = 500;
/** A run conversation ends after this long without a question; Claude's prompt cache lasts about as long. */
export const CONVERSATION_IDLE_MS = 5 * 60_000;
/** A run conversation ends after this many questions, so each follow-up stays cheap. */
export const CONVERSATION_MAX = 10;
/** The MCP prompt that starts a listening Claude Code session. */
export const LISTEN_COMMAND = '/mcp__divbelt__listen';
/** Why a question gets no answer when no session listens and the app cannot start Claude Code. */
export const IDLE_HINT = `Install Claude Code, or turn on Start Claude Code for each question, or run ${LISTEN_COMMAND} in Claude Code.`;

/** Whether a question the player asks now reaches Claude. */
export interface AskState {
  /**
   * off: Claude cannot answer over the game (access off or read only); listening: a Claude session waits for
   * questions; ready: the app starts Claude Code for each question; idle: nothing answers.
   */
  status: 'off' | 'listening' | 'ready' | 'idle';
  /** Questions no Claude session took yet. */
  pending: number;
  /** True while a Claude session waits for questions, also when each question starts a run instead. */
  listening: boolean;
  /** True when the app finds Claude Code on this computer. */
  claudeCode: boolean;
  /** The conversation the next run continues: its last question and how many questions it has. */
  conversation: { asked: string; count: number } | null;
}

export const manifest: PluginManifest = {
  id: CLAUDE_ID,
  name: 'Claude',
  description: 'Let Claude Desktop or Claude Code read and change DivBelt data, without any game input',
  icon: 'assistant',
  pages: [{ id: 'claude', title: 'Claude', icon: 'assistant', group: 'utilities' }],
  hotkeys: [{ id: 'ask', label: 'Ask Claude over the game', default: 'Alt+Q' }],
  panels: [
    {
      id: ASK_PANEL,
      title: 'Ask Claude',
      anchor: 'bottom',
      defaultSize: { width: 600, height: 134 },
      interactive: true,
      transient: true,
      takesFocus: true,
      resizable: true,
    },
    {
      id: MESSAGE_PANEL,
      title: 'Claude',
      anchor: 'top-right',
      // room for the longest message; the card is as tall as the message and the rest lets clicks through
      defaultSize: { width: 440, height: 280 },
      interactive: false,
      resizable: true,
      bare: true,
    },
  ],
  settings: {
    sections: [
      {
        id: 'access',
        title: 'Claude access',
        fields: [
          {
            key: 'enabled',
            type: 'boolean',
            label: 'Let Claude use DivBelt',
            hint: 'Claude Desktop and Claude Code see the DivBelt tools only while this is on. To connect Claude, open the Claude page in the Tools menu and use its Set up lines',
            default: false,
          },
          {
            key: 'access',
            type: 'select',
            label: 'Access',
            hint: 'Read only shows Claude your data; Read and change also lets it edit builds and notes',
            default: 'read',
            options: [
              { value: 'read', label: 'Read only' },
              { value: 'change', label: 'Read and change' },
            ],
          },
          {
            key: 'runClaudeCode',
            type: 'boolean',
            label: 'Start Claude Code for each question',
            hint: 'A question from the Ask Claude box starts Claude Code in the background with DivBelt tools only, unless a Claude Code session listens',
            default: true,
          },
          {
            key: 'runWhileListening',
            type: 'boolean',
            label: 'Start Claude Code even while a session listens',
            hint: 'Each question goes to a Claude Code run, and a listening session gets no questions. Runs take follow-up questions for 5 minutes; a listening session keeps one long conversation',
            default: false,
          },
          {
            key: 'runModel',
            type: 'select',
            label: 'Model for each question',
            hint: 'The model of the Claude Code run that answers a question. Haiku is the fastest and costs the least',
            default: 'default',
            options: [
              { value: 'default', label: 'Claude Code default' },
              { value: 'haiku', label: 'Haiku' },
              { value: 'sonnet', label: 'Sonnet' },
              { value: 'opus', label: 'Opus' },
            ],
          },
          {
            key: 'clipboard',
            type: 'boolean',
            label: 'Let Claude copy chat replies',
            hint: 'Claude may put one chat line on the clipboard; you send it in the game yourself',
            default: false,
          },
        ],
      },
    ],
  },
};
