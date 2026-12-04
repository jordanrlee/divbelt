// Bundles the MCP bridge on its own: Claude clients run it in node mode, so it must not load the app.
import { build } from 'rolldown';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

await build({
  input: `${root}src/main/mcp/bridge.ts`,
  platform: 'node',
  output: { file: `${root}out/main/bridge.cjs`, format: 'cjs' },
});
