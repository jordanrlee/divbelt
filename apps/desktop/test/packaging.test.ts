import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

describe('packaging', () => {
  it('bundles every workspace package, since they ship TypeScript source', () => {
    // anything in dependencies stays outside the bundle and must run as plain JavaScript
    const external = Object.keys(pkg.dependencies ?? {}).filter((n) => n.startsWith('@divbelt/'));
    expect(external).toEqual([]);
    const plugins = Object.keys(pkg.devDependencies ?? {}).filter((n) => n.startsWith('@divbelt/plugin-'));
    expect(plugins.length).toBeGreaterThan(20);
  });

  it('ships koffi outside the bundle with its native file unpacked, for the Path of Building host', () => {
    // the host process loads koffi by path, so it must be a real module in the package
    expect(pkg.dependencies?.koffi).toMatch(/^\d+\.\d+\.\d+$/);
    const builder = readFileSync(new URL('../electron-builder.yml', import.meta.url), 'utf8');
    expect(builder).toMatch(/asarUnpack:\s*\n\s*- '\*\*\/\*\.node'/);
  });
});
