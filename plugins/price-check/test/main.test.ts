import type { MainContext } from '@divbelt/plugin-api';
import { toolSink } from '@divbelt/plugin-api/testing';
import { describe, expect, it, vi } from 'vitest';
import plugin from '../src/main/index';

describe('price check main', () => {
  it('gives Claude a read tool that prices item text and never copies in the game', async () => {
    const tools = toolSink();
    const captureItem = vi.fn();
    const ctx = {
      services: {
        captureItem,
        data: vi.fn(async () => ({})),
        economy: { prices: vi.fn(), league: () => 'Dawn', baseCurrency: () => 'divine' },
      },
      settings: { get: () => ({ listings: 10, minPercent: 80 }) },
      hotkeys: { on: () => () => undefined },
      handle: () => undefined,
      tool: tools.tool,
      emit: vi.fn(),
      overlay: { open: vi.fn() },
      log: { error: vi.fn(), warn: vi.fn() },
    } as unknown as MainContext;
    await plugin.activate(ctx);
    expect(tools.names()).toEqual(['item']);
    expect(tools.def('item').access).toBe('read');
    await expect(tools.call('item', { text: 'these words are not an item' })).rejects.toThrow(
      'That is not an item.',
    );
    expect(captureItem).not.toHaveBeenCalled();
  });
});
