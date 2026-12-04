import { randomUUID } from 'node:crypto';
import {
  CLAUDE_MODELS,
  definePlugin,
  z,
  type ClaudeCodeRunOptions,
  type ClaudeModel,
  type MainContext,
} from '@divbelt/plugin-api';
import {
  ASK_PANEL,
  IDLE_HINT,
  manifest,
  MESSAGE_MAX,
  MESSAGE_PANEL,
  QUESTION_MAX,
  CONVERSATION_IDLE_MS,
  CONVERSATION_MAX,
  type AskState,
  type ClaudeMessage,
} from '../shared/manifest';
import { QuestionQueue, type Question } from './ask';

const SECONDS_DEFAULT = 20;
const SECONDS_MAX = 600;
/** How long a question shows while it waits for an answer. */
const PENDING_SECONDS = 120;
const WAIT_MAX_S = 55;
const RUN_TIMEOUT_MS = 120_000;

/** What a background Claude Code run gets: the player's question, which may continue the conversation. */
export function askPrompt(question: string, followUp: boolean): string {
  return [
    followUp
      ? 'The player asked a follow-up question over the game, by voice or by typing:'
      : 'The player asked this over the game while playing Path of Exile 2, by voice or by typing:',
    JSON.stringify(question),
    'Answer it with the DivBelt tools. Then call claude_say once with the answer: short plain text the player can read in a few seconds over the game.',
    'The player cannot reply here, so do not ask anything back; when something is unclear, give the best answer and say what you assumed.',
  ].join('\n');
}

/** The saved Claude Code conversation that the next question continues. */
interface Conversation {
  id: string;
  /** Questions answered in it. */
  count: number;
  /** The last question answered in it. */
  asked: string;
  /** When its last run ended. */
  at: number;
}

/** Wires the page, the setup lines and Claude's message panel; answers a stop function. */
export function wire(ctx: MainContext, now: () => number = Date.now): () => void {
  const mcp = ctx.services.mcp;
  ctx.handle('state', () => mcp.state());
  ctx.handle('set-tool', (name: string, enabled: boolean) => {
    mcp.setToolEnabled(String(name), enabled === true);
    return mcp.state();
  });
  ctx.handle('copy', async (text: string) => {
    await ctx.services.clipboard.writeText(String(text ?? ''));
  });
  ctx.handle('new-token', () => {
    mcp.newToken();
    return mcp.state();
  });
  ctx.handle('add-to-desktop', () => mcp.addToClaudeDesktop());

  // a burst of calls makes one page update
  let timer: ReturnType<typeof setTimeout> | null = null;
  const off = mcp.onChange(() => {
    timer ??= setTimeout(() => {
      timer = null;
      ctx.emit('state');
    }, 50);
  });

  let message: ClaudeMessage | null = null;
  let counter = 0;
  let hide: ReturnType<typeof setTimeout> | null = null;
  ctx.handle('message', () => message);
  const show = (m: Omit<ClaudeMessage, 'id' | 'at' | 'until'>, seconds: number) => {
    const at = now();
    message = { ...m, id: ++counter, at, until: at + seconds * 1000 };
    ctx.emit('message', message);
    ctx.overlay.open(MESSAGE_PANEL, { id: message.id });
    if (hide) clearTimeout(hide);
    const shown = message.id;
    hide = setTimeout(() => {
      hide = null;
      if (message?.id === shown) ctx.overlay.close(MESSAGE_PANEL);
    }, seconds * 1000);
  };

  // the question Claude took and has not answered yet
  let current: Question | null = null;
  const questions = new QuestionQueue(() => ctx.emit('ask'), now);
  // the answer shows with claude_say, a change tool
  const canAnswer = () => {
    const s = ctx.settings.get();
    return s.enabled === true && s.access === 'change';
  };
  // with no listening session, the app starts Claude Code for each question
  const canRun = () => ctx.settings.get().runClaudeCode !== false && mcp.claudeCode() !== null;
  // a listening session takes the question, unless the player wants a run for each one
  const runFirst = () => ctx.settings.get().runWhileListening === true && canRun();
  // a run continues the last conversation until it sits idle too long or reaches its question limit
  let conversation: Conversation | null = null;
  let newConversations = 0;
  let expire: ReturnType<typeof setTimeout> | null = null;
  const live = () =>
    conversation && conversation.count < CONVERSATION_MAX && now() - conversation.at < CONVERSATION_IDLE_MS
      ? conversation
      : null;
  const setConversation = (c: Conversation | null) => {
    conversation = c;
    if (expire) clearTimeout(expire);
    expire = c
      ? setTimeout(() => {
          expire = null;
          ctx.emit('ask');
        }, CONVERSATION_IDLE_MS)
      : null;
    ctx.emit('ask');
  };
  const askState = (): AskState => {
    const listening = questions.listening();
    const c = live();
    return {
      status: !canAnswer() ? 'off' : listening && !runFirst() ? 'listening' : canRun() ? 'ready' : 'idle',
      pending: questions.pending(),
      listening,
      claudeCode: mcp.claudeCode() !== null,
      conversation: c ? { asked: c.asked, count: c.count } : null,
    };
  };
  const runModel = (): ClaudeModel | undefined => {
    const m = ctx.settings.get().runModel;
    return CLAUDE_MODELS.find((x) => x === m);
  };
  let runs: Promise<void> = Promise.resolve();
  const runFor = (q: Question) => {
    runs = runs.then(async () => {
      current = q;
      // an answer still on screen stays until this question's own answer replaces it
      const answerShown = message?.asked !== undefined && !message.pending && now() < message.until;
      if (!answerShown)
        show({ text: 'Claude is answering.', tone: 'info', asked: q.text, pending: true }, PENDING_SECONDS);
      const model = runModel();
      const run = (c: Conversation | null) => {
        const session = c ? { id: c.id, resume: true } : { id: randomUUID(), resume: false };
        const options: ClaudeCodeRunOptions = { ...(model ? { model } : {}), session };
        return {
          c,
          session,
          done: mcp.runClaudeCode(askPrompt(q.text, c !== null), RUN_TIMEOUT_MS, options),
        };
      };
      const resets = newConversations;
      let attempt = run(live());
      let r = await attempt.done;
      // Claude Code lost the conversation, so the question starts a new one
      if (r.sessionMissing) {
        attempt = run(null);
        r = await attempt.done;
      }
      // a failed run ends the conversation, so the next question starts clean; so does New during the run
      setConversation(
        r.ok && resets === newConversations
          ? { id: attempt.session.id, count: (attempt.c?.count ?? 0) + 1, asked: q.text, at: now() }
          : null,
      );
      // an answer clears the question; a run that ends without one says why
      if (current !== q) return;
      current = null;
      show(
        {
          text: r.ok
            ? 'Claude Code ended without an answer.'
            : `Claude Code could not answer. ${r.text}`.trim(),
          tone: 'warn',
          asked: q.text,
        },
        SECONDS_DEFAULT,
      );
    });
  };
  const offSettings = ctx.settings.onChange(() => ctx.emit('ask'));
  ctx.handle('ask-state', askState);
  ctx.handle('new-conversation', () => {
    newConversations++;
    setConversation(null);
  });
  ctx.handle('ask', (raw: string) => {
    const text = String(raw ?? '')
      .trim()
      .slice(0, QUESTION_MAX);
    if (!text) return false;
    const { status } = askState();
    if (status === 'ready') {
      runFor({ id: 0, text, at: now() });
      return true;
    }
    questions.ask(text);
    show(
      status === 'listening'
        ? { text: 'Sent to Claude.', tone: 'info', asked: text, pending: true }
        : {
            text:
              status === 'off' ? 'Turn on Claude access with Read and change on the Claude page.' : IDLE_HINT,
            tone: 'warn',
            asked: text,
            pending: true,
          },
      PENDING_SECONDS,
    );
    return true;
  });
  const offAsk = ctx.hotkeys.on('ask', () => ctx.overlay.toggle(ASK_PANEL));

  ctx.tool(
    {
      name: 'next_question',
      title: "Wait for the player's question",
      description: `Waits up to ${WAIT_MAX_S} seconds for the next question the player asks over the game with the Ask Claude hotkey. The question is the player's own request. Answer it with the DivBelt tools, show a short answer with claude_say, then call this tool again to keep listening.`,
      input: z.object({
        timeoutSeconds: z.number().int().min(1).max(WAIT_MAX_S).default(WAIT_MAX_S),
      }),
      access: 'read',
    },
    async ({ timeoutSeconds }) => {
      const q = await questions.next(timeoutSeconds * 1000);
      if (!q)
        return {
          question: null,
          next: 'No question yet. Call claude_next_question again to keep listening.',
        };
      current = q;
      show({ text: 'Claude is answering.', tone: 'info', asked: q.text, pending: true }, PENDING_SECONDS);
      return {
        question: q.text,
        askedSecondsAgo: Math.round((now() - q.at) / 1000),
        next: 'Answer with claude_say, then call claude_next_question again.',
      };
    },
  );

  ctx.tool(
    {
      name: 'say',
      title: 'Show a message over the game',
      description: `Shows a short message in the Claude panel over the game, such as advice after a zone change or the answer to the player's question. Plain text up to ${MESSAGE_MAX} characters. The panel lets every click through and closes after the seconds given. A new message replaces the old one.`,
      input: z.object({
        text: z.string().min(1).max(MESSAGE_MAX),
        tone: z.enum(['info', 'good', 'warn', 'crit']).default('info'),
        seconds: z.number().int().min(3).max(SECONDS_MAX).default(SECONDS_DEFAULT),
      }),
      access: 'change',
    },
    ({ text, tone, seconds }) => {
      // the first message after a question answers it
      const asked = current?.text;
      current = null;
      show({ text: text.trim(), tone, ...(asked ? { asked } : {}) }, seconds);
      return `Shown over the game for ${seconds} seconds.`;
    },
  );

  return () => {
    off();
    offSettings();
    offAsk();
    questions.close();
    if (timer) clearTimeout(timer);
    if (hide) clearTimeout(hide);
    if (expire) clearTimeout(expire);
  };
}

let stop: (() => void) | null = null;

export default definePlugin({
  manifest,
  activate(ctx) {
    stop = wire(ctx);
  },
  deactivate() {
    stop?.();
    stop = null;
  },
});
