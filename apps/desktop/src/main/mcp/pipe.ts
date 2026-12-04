import { createHash } from 'node:crypto';
import { join } from 'node:path';

/** The named pipe of one app profile; the bridge and the app derive it from the same data folder. */
export const pipeName = (userData: string): string =>
  `\\\\.\\pipe\\divbelt-mcp-${createHash('sha256').update(userData.toLowerCase()).digest('hex').slice(0, 16)}`;

/** The file that holds the connection token of a profile. */
export const tokenPath = (userData: string): string => join(userData, 'mcp-token');

/** The line the app sends after a good token, before the MCP messages start. */
export const READY_LINE = 'divbelt-mcp-ready';
