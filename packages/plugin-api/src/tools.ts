import type { z } from 'zod';

/** Schemas for tool inputs; plugins take zod from here so every tool uses one version. */
export { z } from 'zod';

/** What a tool may do: read app data, or also change it. Claude never gets a tool that acts in the game. */
export type ToolAccess = 'read' | 'change';

/** A tool a plugin gives to Claude through the app's MCP server. */
export interface ToolDef<S extends z.ZodObject = z.ZodObject> {
  /** Lower case words joined by "_"; the host adds the plugin id in front, such as "pob_edit". */
  name: string;
  /** A short title for people, such as "Edit a build". */
  title: string;
  /** What the tool does and returns, written for the model. */
  description: string;
  input: S;
  access: ToolAccess;
  /** True when a call can remove data the player made. */
  destructive?: boolean;
  /** True when the same call twice has the same effect as once. */
  idempotent?: boolean;
  /** More than app data: "clipboard" lets the call write one line to the clipboard. The player turns each need on separately. */
  needs?: ToolNeed[];
}

export type ToolNeed = 'clipboard';

export type ToolFn<S extends z.ZodObject> = (input: z.infer<S>) => unknown;

/** A failure the model should read as it is, such as "This build is no longer saved." */
export class ToolError extends Error {}

/** Names a tool may have before the host adds the plugin id. */
export const TOOL_NAME = /^[a-z][a-z0-9_]{1,40}$/;

/** Text from other people, such as a whisper or build notes, marked so the model treats it as data. */
export interface QuotedText {
  from: string;
  text: string;
}

export const quoted = (from: string, text: string): QuotedText => ({ from, text });

/** The app's MCP server as the Claude tool's page sees it. */
export interface McpApi {
  state(): McpState;
  /** Turns one tool on or off by its full name. */
  setToolEnabled(name: string, enabled: boolean): void;
  /** Makes a new connection token; every open connection closes. */
  newToken(): void;
  onChange(fn: () => void): () => void;
  /** Where Claude Code is installed on this computer; null when the app finds none. */
  claudeCode(): string | null;
  /** Runs Claude Code once in the background with the prompt, with DivBelt's tools only; resolves when it ends. */
  runClaudeCode(prompt: string, timeoutMs: number, options?: ClaudeCodeRunOptions): Promise<ClaudeCodeRun>;
  /** Writes the Claude Desktop extension and opens it in Claude Desktop. */
  addToClaudeDesktop(): Promise<DesktopInstall>;
}

/** How opening the Claude Desktop extension went, with the file it wrote. */
export interface DesktopInstall {
  ok: boolean;
  path: string;
  text: string;
}

/** The models a background Claude Code run may use, by Claude Code's own model alias. */
export const CLAUDE_MODELS = ['haiku', 'sonnet', 'opus'] as const;
export type ClaudeModel = (typeof CLAUDE_MODELS)[number];

export interface ClaudeCodeRunOptions {
  /** The model of the run; Claude Code's own default when absent. */
  model?: ClaudeModel;
  /** A saved conversation (a UUID): `resume` continues it, otherwise the run starts it; none saved when absent. */
  session?: { id: string; resume: boolean };
}

/** How a background Claude Code run ended: its final text, or why it failed. */
export interface ClaudeCodeRun {
  ok: boolean;
  text: string;
  /** True when the run could not continue the conversation, because Claude Code has no record of it. */
  sessionMissing?: boolean;
}

export interface McpToolInfo {
  name: string;
  title: string;
  description: string;
  pluginId: string;
  access: ToolAccess;
  needs: ToolNeed[];
  enabled: boolean;
}

export interface McpActivity {
  at: number;
  tool: string;
  /** The arguments, cut to a short line. */
  args: string;
  ok: boolean;
  /** The answer or the failure, cut to a short line. */
  result: string;
  ms: number;
  client: string;
}

export interface McpState {
  on: boolean;
  access: ToolAccess;
  /** True while Claude may write a line to the clipboard with a tool that needs it. */
  clipboard: boolean;
  clients: Array<{ name: string; version: string; since: number }>;
  tools: McpToolInfo[];
  activity: McpActivity[];
  /** What the player runs or pastes to connect a client. */
  setup: { claudeCode: string; desktopConfig: string };
  /** The last failure of the server, such as a pipe that could not open; null when it runs. */
  error: string | null;
}
