import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { expect, type Page } from '@playwright/test';

export interface DesktopConfig {
  mcpServers: { divbelt: { command: string; args: string[]; env: Record<string, string> } };
}

/** Starts the bridge exactly as the Claude Desktop config on the page says, as an MCP client over stdio. */
export async function connectLikeClaude(
  config: DesktopConfig,
  env: Record<string, string> = {},
): Promise<{ client: Client; bridgePid: number | null }> {
  const s = config.mcpServers.divbelt;
  const client = new Client({ name: 'e2e-claude', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: s.command,
    args: s.args,
    env: { ...env, ...s.env },
    stderr: 'pipe',
  });
  await client.connect(transport);
  return { client, bridgePid: transport.pid };
}

/** The Claude Desktop config the Claude page shows. */
export async function desktopConfig(page: Page): Promise<DesktopConfig> {
  await page.getByTestId('nav-tool:claude/claude').click();
  return JSON.parse(await page.getByTestId('claude-setup-desktop').innerText()) as DesktopConfig;
}

/** Turns Claude access on with Read and change, as the player does on the Claude page. */
export async function allowClaudeChanges(page: Page): Promise<void> {
  await page.getByTestId('nav-tool:claude/claude').click();
  const toggle = page.getByTestId('claude-enabled');
  if (!(await toggle.isChecked())) await toggle.click();
  await page.getByTestId('claude-access-level').locator('..').getByRole('combobox').click();
  await page.getByRole('option', { name: 'Read and change' }).click();
  // the menu fades out; wait so it is not in the next screenshot
  await expect(page.locator('.MuiPopover-root')).toHaveCount(0);
}

export const textOf = (r: Awaited<ReturnType<Client['callTool']>>): string =>
  (r.content as Array<{ text: string }>)[0]!.text;

/** Calls a tool and parses its JSON answer; a failed call throws its sentence. */
export async function callJson<T>(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const r = await client.callTool({ name, arguments: args });
  if (r.isError) throw new Error(textOf(r));
  return JSON.parse(textOf(r)) as T;
}
