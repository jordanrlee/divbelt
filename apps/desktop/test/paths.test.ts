import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: {}, dialog: {} }));
const { legacyDataDir, moveLegacyData, moveLegacyDocuments } = await import('../src/main/paths');

function oldProfile(): { appData: string; to: string } {
  const appData = mkdtempSync(join(tmpdir(), 'db-appdata-'));
  const from = legacyDataDir(appData);
  mkdirSync(join(from, 'logs'), { recursive: true });
  writeFileSync(join(from, 'exilekit.db'), 'db');
  writeFileSync(join(from, 'exilekit.db-wal'), 'wal');
  writeFileSync(join(from, 'mcp-token'), 'token');
  writeFileSync(join(from, 'logs', 'exilekit.log'), 'log');
  return { appData, to: join(appData, 'DivBelt') };
}

describe('moveLegacyData', () => {
  it('moves the ExileKit folder to the DivBelt folder and renames its files', () => {
    const { appData, to } = oldProfile();
    expect(moveLegacyData(appData, to)).toBe(true);
    expect(readFileSync(join(to, 'divbelt.db'), 'utf8')).toBe('db');
    expect(readFileSync(join(to, 'divbelt.db-wal'), 'utf8')).toBe('wal');
    expect(readFileSync(join(to, 'mcp-token'), 'utf8')).toBe('token');
    expect(readFileSync(join(to, 'logs', 'divbelt.log'), 'utf8')).toBe('log');
    expect(existsSync(join(to, 'exilekit.db'))).toBe(false);
    expect(existsSync(join(appData, '@exilekit'))).toBe(false);
  });

  it('leaves both folders alone when the DivBelt folder exists', () => {
    const { appData, to } = oldProfile();
    mkdirSync(to);
    writeFileSync(join(to, 'divbelt.db'), 'new');
    expect(moveLegacyData(appData, to)).toBe(false);
    expect(readFileSync(join(to, 'divbelt.db'), 'utf8')).toBe('new');
    expect(readFileSync(join(legacyDataDir(appData), 'exilekit.db'), 'utf8')).toBe('db');
  });

  it('does nothing on a new install', () => {
    const appData = mkdtempSync(join(tmpdir(), 'db-appdata-'));
    expect(moveLegacyData(appData, join(appData, 'DivBelt'))).toBe(false);
    expect(existsSync(join(appData, 'DivBelt'))).toBe(false);
  });
});

describe('moveLegacyDocuments', () => {
  it('moves Documents/exilekit to Documents/DivBelt once', () => {
    const docs = mkdtempSync(join(tmpdir(), 'db-docs-'));
    mkdirSync(join(docs, 'exilekit', 'crafts'), { recursive: true });
    writeFileSync(join(docs, 'exilekit', 'crafts', 'ring.json'), '{}');
    expect(moveLegacyDocuments(docs)).toBe(true);
    expect(readFileSync(join(docs, 'DivBelt', 'crafts', 'ring.json'), 'utf8')).toBe('{}');
    expect(moveLegacyDocuments(docs)).toBe(false);
  });
});
