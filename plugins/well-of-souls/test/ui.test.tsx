// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { buildPoolView, buildView, emptyView, readItem } from '../src/shared/scan';
import { DEFAULT_SETTINGS, type ScanRead, type ScanView, type WosSettings } from '../src/shared/types';
import { ResultPanel } from '../src/ui/ResultPanel';
import { choiceDetail, shareText } from '../src/ui/parts';
import { WellPage } from '../src/ui/WellPage';
import { realIndex } from './data';

const ix = realIndex();
const read: ScanRead = {
  at: Date.UTC(2026, 0, 1, 12, 30),
  choices: ['+38% to Fire Resistance', '+56 to maximum Energy Shield', 'garbled text 12'],
  item: readItem(ix, 'Item Class: Body Armours\nItem Level: 82\nEnergy Shield: 312'),
  itemText: 'Item Level: 82\nEnergy Shield: 312',
};

function fake(view: (s: WosSettings) => ScanView = (s) => buildView(ix, read, s), settings = {}) {
  let values: WosSettings = { ...DEFAULT_SETTINGS, ...settings };
  const set = vi.fn((_id: string, key: string, v: unknown) => {
    values = { ...values, [key]: v };
    bridge.emitPlugin('well-of-souls', 'scan', null);
  });
  const bridge = installFakeBridge(
    { 'settings:get': () => values, 'settings:set': set },
    {
      view: () => view(values),
      pool: () => buildPoolView(ix, read, values),
      meta: () => ({ hotkey: 'Ctrl+Shift+W' }),
    },
  );
  return { bridge, set };
}

const props = { pluginId: 'well-of-souls', panelId: 'panel', props: null, openCount: 1 };

describe('ResultPanel', () => {
  it('shows the item, the three choices with tier and share, and the estimate note', async () => {
    fake();
    renderWithTheme(<ResultPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    const first = await screen.findByTestId('wos-choice-0');
    expect(within(first).getByText('+(36-40)% to Fire Resistance')).toBeTruthy();
    expect(within(first).getByText('Tier 2 of 8')).toBeTruthy();
    expect(screen.getByTestId('wos-share-0').textContent).toMatch(/^\d+\.\d+%$/);
    expect(within(screen.getByTestId('wos-choice-2')).getByText('Not recognized')).toBeTruthy();
    expect(screen.getByTestId('wos-item').textContent).toBe(
      'Energy Shield Body Armour, item level 82, Preserved Rib',
    );
    expect(screen.getByTestId('wos-note').textContent).toBe('Reveal weights are community estimates.');
    expect(getComputedStyle(screen.getByTestId('wos-warning')).visibility).toBe('hidden');
  });

  it('lets only the controls take the mouse in the click-through panel', async () => {
    fake();
    renderWithTheme(<ResultPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    await screen.findByTestId('wos-choice-0');
    for (const id of ['wos-close', 'wos-bone-gnawed', 'wos-omen-kurgal'])
      expect(screen.getByTestId(id).closest('[data-ek-hit]')).not.toBeNull();
    expect(screen.getByTestId('wos-choice-0').closest('[data-ek-hit]')).toBeNull();
  });

  it('saves a picked bone and omen and shows the new lookup', async () => {
    const { set } = fake();
    renderWithTheme(<ResultPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    await screen.findByTestId('wos-choice-0');
    fireEvent.click(screen.getByTestId('wos-bone-gnawed'));
    await waitFor(() => expect(set).toHaveBeenCalledWith('well-of-souls', 'bone', 'gnawed'));
    await waitFor(() =>
      expect(screen.getByTestId('wos-bone-gnawed').getAttribute('aria-checked')).toBe('true'),
    );
    expect(screen.getByTestId('wos-warning').textContent).toMatch(/64 or lower/);
    expect(getComputedStyle(screen.getByTestId('wos-warning')).visibility).toBe('visible');
    fireEvent.click(screen.getByTestId('wos-omen-kurgal'));
    await waitFor(() => expect(set).toHaveBeenCalledWith('well-of-souls', 'omen', 'kurgal'));
  });

  it('shows the scan state in place of the choices, and closes', async () => {
    const close = vi.fn();
    fake((s) => emptyView('not-found', s));
    renderWithTheme(<ResultPanel {...props} close={close} focusGame={vi.fn()} />);
    expect((await screen.findByTestId('wos-state')).textContent).toMatch(
      /three revealed choices were not found/,
    );
    fireEvent.click(screen.getByTestId('wos-close'));
    expect(close).toHaveBeenCalledOnce();
  });
});

describe('WellPage', () => {
  it('shows the last scan, the options and the reveal pool of the item', async () => {
    fake();
    renderWithTheme(<WellPage pluginId="well-of-souls" pageId="well-of-souls" />);
    expect(await screen.findByText(/Press Ctrl\+Shift\+W while/)).toBeTruthy();
    const last = screen.getByTestId('wos-last');
    expect(await within(last).findByText('+(36-40)% to Fire Resistance')).toBeTruthy();
    const list = screen.getByTestId('wos-pool-list');
    await waitFor(() => expect(list.children.length).toBeGreaterThan(50));
    expect(screen.getByTestId('wos-pool').textContent).toContain('community estimates');
    expect(screen.getByTestId('wos-credit').textContent).toContain('PoE2DB (poe2db.tw)');
    expect(screen.getByTestId('wos-credit').textContent).toContain('CC BY-NC-SA 3.0');
  });

  it('filters the pool by search text and by kind', async () => {
    fake();
    renderWithTheme(<WellPage pluginId="well-of-souls" pageId="well-of-souls" />);
    const list = await screen.findByTestId('wos-pool-list');
    await waitFor(() => expect(list.children.length).toBeGreaterThan(50));
    fireEvent.change(screen.getByTestId('wos-search'), { target: { value: 'fire resistance' } });
    await waitFor(() => expect(list.children.length).toBeLessThan(15));
    for (const row of Array.from(list.children)) expect(row.textContent).toMatch(/Fire Resistance/);
    fireEvent.change(screen.getByTestId('wos-search'), { target: { value: 'zzz' } });
    expect(await within(list).findByText('Nothing matches this search.')).toBeTruthy();
    fireEvent.change(screen.getByTestId('wos-search'), { target: { value: '' } });
    fireEvent.mouseDown(screen.getByTestId('wos-kind').parentElement!.querySelector('[role="combobox"]')!);
    fireEvent.click(await screen.findByRole('option', { name: 'Desecrated-only mods' }));
    await waitFor(() => expect(list.children.length).toBeLessThan(20));
  });

  it('saves the item type picked on the page', async () => {
    const { set } = fake();
    renderWithTheme(<WellPage pluginId="well-of-souls" pageId="well-of-souls" />);
    await screen.findByTestId('wos-options');
    fireEvent.mouseDown(
      screen.getByTestId('wos-page-class').parentElement!.querySelector('[role="combobox"]')!,
    );
    fireEvent.click(await screen.findByRole('option', { name: 'Ring' }));
    await waitFor(() => expect(set).toHaveBeenCalledWith('well-of-souls', 'itemClass', 'Rings'));
  });

  it('says what to do before the first scan', async () => {
    installFakeBridge(
      { 'settings:get': () => DEFAULT_SETTINGS, 'settings:set': vi.fn() },
      {
        view: () => emptyView('idle', DEFAULT_SETTINGS),
        pool: () => buildPoolView(ix, null, DEFAULT_SETTINGS),
        meta: () => ({ hotkey: null }),
      },
    );
    renderWithTheme(<WellPage pluginId="well-of-souls" pageId="well-of-souls" />);
    expect(await screen.findByText(/Open the revealed choices in the game/)).toBeTruthy();
    expect(screen.getByText('No item yet')).toBeTruthy();
    expect(screen.getByText(/Set a hotkey in Settings/)).toBeTruthy();
  });
});

describe('formatting', () => {
  it('formats shares and choice details', () => {
    expect(shareText(12.345)).toBe('12.3%');
    expect(shareText(0.8438)).toBe('0.84%');
    expect(shareText(0.01)).toBe('<0.1%');
    expect(shareText(null)).toBe('');
    const c = buildView(ix, read, DEFAULT_SETTINGS).choices[0]!;
    expect(choiceDetail(c, true, true)).toBe(
      'Weight 1,000 in the base pool · mod level 71 · Elemental, Fire, Resistance',
    );
    expect(choiceDetail({ ...c, weight: null }, false, true)).toBe(
      'Not in the pool with these options · mod level 71',
    );
    expect(choiceDetail({ ...c, weight: null }, false, false)).toBe(
      'No weight without the item type · mod level 71',
    );
  });
});
