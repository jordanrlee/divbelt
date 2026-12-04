import { strToU8, zipSync } from 'fflate';

export interface ExtensionInput {
  /** The installed bridge file, which the extension runs. */
  bridgeFile: string;
  /** Bridge arguments after the bridge file: the data folder and how to start the app. */
  bridgeArgs: string[];
  version: string;
  icon: Uint8Array | null;
}

/** The file name Claude Desktop installs from. */
export const EXTENSION_FILE = 'DivBelt.mcpb';

/** Builds a Claude Desktop extension (.mcpb) that runs the installed app's bridge with Claude Desktop's own Node. */
export function buildDesktopExtension(o: ExtensionInput): Uint8Array {
  const manifest = {
    manifest_version: '0.3',
    name: 'divbelt',
    display_name: 'DivBelt',
    version: o.version,
    description: 'Path of Exile 2 tools from the DivBelt app: builds, prices, items, notes and the overlay.',
    long_description:
      'Connects Claude to the DivBelt app on this computer. DivBelt starts in the tray when Claude needs it. Turn tools on or off on the Claude page of DivBelt. No tool presses a key or clicks in the game.',
    author: { name: 'DivBelt contributors' },
    ...(o.icon ? { icon: 'icon.png' } : {}),
    server: {
      type: 'node',
      entry_point: 'server/index.cjs',
      mcp_config: { command: 'node', args: ['${__dirname}/server/index.cjs', ...o.bridgeArgs] },
    },
    tools_generated: true,
    compatibility: { platforms: ['win32'] },
  };
  // the app's own bridge stays current with the app, so the extension never needs a rebuild
  const shim = `// Runs the bridge of the installed DivBelt app.\nrequire(${JSON.stringify(o.bridgeFile)});\n`;
  const files: Record<string, Uint8Array> = {
    'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
    'server/index.cjs': strToU8(shim),
  };
  if (o.icon) files['icon.png'] = o.icon;
  return zipSync(files);
}
