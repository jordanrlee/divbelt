// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { Craft, CostView, ImportResult, ReplayView } from '../src/shared/types';
import { CraftsPage } from '../src/ui/CraftsPage';
import { ReplayPanel } from '../src/ui/ReplayPanel';
import { good } from './fixtures';

const craft = (id: number, over: Partial<Craft> = {}): Craft => ({ ...good(), id, example: false, ...over });

const cost = (): CostView => ({
  lines: [{ name: 'Exalted Orb', count: 3, value: 0.03 }],
  total: 0.03,
  missing: [],
  rates: { exalted: 100, chaos: 50 },
  unit: 'auto',
  league: 'Std',
  pending: false,
  error: null,
});

/** A fake main side that keeps crafts in memory and pushes "changed" like the real one. */
function fakeMain(initial: Craft[]) {
  let crafts = [...initial];
  const bridge = installFakeBridge(
    {},
    {
      list: () => crafts,
      cost: () => cost(),
      names: () => ({ bases: ['Sapphire Ring'], currencies: ['Exalted Orb'] }),
      save: vi.fn((id: number | null, c: Craft) => {
        const saved = { ...c, id: id ?? 100, example: false };
        crafts = id ? crafts.map((x) => (x.id === id ? saved : x)) : [...crafts, saved];
        changed();
        return { craft: saved };
      }),
      delete: vi.fn((id: number) => {
        crafts = crafts.filter((c) => c.id !== id);
        changed();
        return true;
      }),
      rate: vi.fn(),
      duplicate: vi.fn(),
      copy: vi.fn(() => true),
      'start-replay': vi.fn(() => true),
      import: vi.fn((files: Array<{ name: string }>): ImportResult[] =>
        files.map((f, i) => ({
          source: f.name || 'Pasted text',
          ok: i === 0,
          title: i === 0 ? 'Imported' : null,
          id: i === 0 ? 7 : null,
          errors: i === 0 ? [] : ['The file is not valid JSON: x', 'Second problem'],
        })),
      ),
      'export-folder': () => 'C:\\Docs\\DivBelt\\crafts',
      'pick-folder': vi.fn((): string | null => 'D:/Picked'),
      export: vi.fn(() => ({ ok: true, path: 'C:\\Docs\\DivBelt\\crafts\\ring.json', error: null })),
    },
  );
  const changed = () => queueMicrotask(() => bridge.emitPlugin('community-crafts', 'changed', null));
  return bridge;
}

const renderPage = () => renderWithTheme(<CraftsPage pluginId="community-crafts" pageId="crafts" />);

describe('CraftsPage', () => {
  it('lists crafts, filters them, and shows the detail with its cost', async () => {
    fakeMain([craft(1, { title: 'Ring' }), craft(2, { title: 'Belt', tags: ['belt'], rating: null })]);
    renderPage();
    expect(await screen.findByTestId('cc-row-1')).toBeTruthy();
    expect(within(screen.getByTestId('cc-detail')).getAllByText('Belt').length).toBeGreaterThan(0);
    expect(within(screen.getByTestId('cc-materials')).getByText('Exalted Orb')).toBeTruthy();
    await waitFor(() =>
      expect(within(screen.getByTestId('cc-total')).getByText(/Prices from poe.ninja/)).toBeTruthy(),
    );
    expect(within(screen.getByTestId('cc-steps')).getByText('Use an Exalted Orb')).toBeTruthy();
    expect(within(screen.getByTestId('cc-step-0')).getByText('25%')).toBeTruthy();

    fireEvent.change(screen.getByTestId('cc-search'), { target: { value: 'belt' } });
    await waitFor(() => expect(screen.queryByTestId('cc-row-1')).toBeNull());
    fireEvent.change(screen.getByTestId('cc-search'), { target: { value: 'nothing' } });
    expect(await screen.findByText('No craft matches the search.')).toBeTruthy();
  });

  it('shows a plain message when the prices call fails', async () => {
    const bridge = fakeMain([craft(1)]);
    bridge.methods.cost = () => {
      throw new Error('network down');
    };
    renderPage();
    const total = await screen.findByTestId('cc-total');
    await waitFor(() => expect(total.textContent).toContain('Prices could not load: network down'));
  });

  it('reloads the cost when prices arrive', async () => {
    const bridge = fakeMain([craft(1)]);
    bridge.methods.cost = () => ({
      ...cost(),
      rates: null,
      lines: [{ name: 'Exalted Orb', count: 3, value: null }],
      total: 0,
      missing: ['Exalted Orb'],
      pending: true,
      error: null,
    });
    renderPage();
    const total = await screen.findByTestId('cc-total');
    await waitFor(() => expect(total.textContent).toContain('Prices are still loading from poe.ninja.'));
    bridge.methods.cost = () => cost();
    act(() => bridge.emitPlugin('community-crafts', 'prices', null));
    await waitFor(() => expect(total.textContent).toContain('Prices from poe.ninja, Std'));
    expect(within(screen.getByTestId('cc-material-0')).getByText('ex')).toBeTruthy();
  });

  it('rates, replays, copies and deletes after a confirm', async () => {
    const bridge = fakeMain([craft(1)]);
    renderPage();
    await screen.findByTestId('cc-detail');
    fireEvent.click(screen.getByRole('button', { name: 'Rate 2 of 5' }));
    expect(bridge.methods.rate).toHaveBeenCalledWith(1, 2);
    fireEvent.click(screen.getByRole('button', { name: 'Rate 4 of 5' }));
    expect(bridge.methods.rate).toHaveBeenCalledWith(1, null);
    fireEvent.click(screen.getByTestId('cc-replay'));
    expect(bridge.methods['start-replay']).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByTestId('cc-copy'));
    expect(await screen.findByText('Craft copied as JSON')).toBeTruthy();

    fireEvent.click(screen.getByTestId('cc-delete'));
    expect(await screen.findByText('Delete "Ring" from the library?')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('cc-confirm')).toBeNull());
    expect(bridge.methods.delete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('cc-delete'));
    fireEvent.click(await screen.findByTestId('cc-confirm-ok'));
    await waitFor(() => expect(bridge.methods.delete).toHaveBeenCalledWith(1));
    expect(
      await screen.findByText('No crafts yet. Import a file or add one with the plus button.'),
    ).toBeTruthy();
  });

  it('creates a craft and shows validation problems first', async () => {
    const bridge = fakeMain([]);
    renderPage();
    fireEvent.click(await screen.findByTestId('cc-new'));
    fireEvent.click(await screen.findByTestId('cc-ed-save'));
    expect(await screen.findByText('The craft "title" is empty.')).toBeTruthy();
    expect(bridge.methods.save).not.toHaveBeenCalled();

    fireEvent.change(screen.getByTestId('cc-ed-title'), { target: { value: 'New ring' } });
    fireEvent.change(screen.getByTestId('cc-ed-base'), { target: { value: 'Sapphire Ring' } });
    fireEvent.change(screen.getByTestId('cc-ed-material-0'), { target: { value: 'Exalted Orb' } });
    fireEvent.change(screen.getByTestId('cc-ed-count-0'), { target: { value: '2' } });
    fireEvent.change(screen.getByTestId('cc-ed-action-0'), { target: { value: 'Exalt it' } });
    fireEvent.change(screen.getByTestId('cc-ed-result-0'), { target: { value: 'Better' } });
    fireEvent.change(screen.getByTestId('cc-ed-chance-0'), { target: { value: '50' } });
    fireEvent.change(screen.getByTestId('cc-ed-tags'), { target: { value: 'Ring, cheap' } });
    fireEvent.click(screen.getByTestId('cc-ed-save'));
    await waitFor(() => expect(bridge.methods.save).toHaveBeenCalledOnce());
    expect(bridge.methods.save).toHaveBeenCalledWith(
      null,
      expect.objectContaining({
        title: 'New ring',
        target: { base: 'Sapphire Ring', itemLevel: 75, mods: [] },
        materials: [{ name: 'Exalted Orb', count: 2 }],
        steps: [{ action: 'Exalt it', currency: null, result: 'Better', chance: 50, note: null }],
        tags: ['ring', 'cheap'],
      }),
    );
    await waitFor(() => expect(screen.queryByTestId('cc-editor')).toBeNull());
    expect(await screen.findByTestId('cc-row-100')).toBeTruthy();
  });

  it('imports several files and reports each result', async () => {
    const bridge = fakeMain([]);
    renderPage();
    fireEvent.click(await screen.findByTestId('cc-import-open'));
    const input = (await screen.findByTestId('cc-import-input')) as HTMLInputElement;
    const files = [
      new File([JSON.stringify(good())], 'ring.json', { type: 'application/json' }),
      new File(['{ bad'], 'bad.json', { type: 'application/json' }),
    ];
    fireEvent.change(input, { target: { files } });
    await waitFor(() => expect(screen.getAllByTestId('cc-import-result')).toHaveLength(2));
    expect(bridge.methods.import).toHaveBeenCalledWith([
      { name: 'ring.json', text: JSON.stringify(good()) },
      { name: 'bad.json', text: '{ bad' },
    ]);
    expect(screen.getByText('Added "Imported"')).toBeTruthy();
    expect(screen.getByText('The file is not valid JSON: x And 1 more.')).toBeTruthy();

    fireEvent.change(screen.getByTestId('cc-import-text'), { target: { value: '{"schemaVersion":1}' } });
    fireEvent.click(screen.getByTestId('cc-import-paste'));
    await waitFor(() =>
      expect(bridge.methods.import).toHaveBeenLastCalledWith([{ name: '', text: '{"schemaVersion":1}' }]),
    );
    fireEvent.click(screen.getByTestId('cc-import-close'));
    await waitFor(() => expect(screen.queryByTestId('cc-import')).toBeNull());
  });

  it('exports to the default folder', async () => {
    const bridge = fakeMain([craft(1)]);
    renderPage();
    fireEvent.click(await screen.findByTestId('cc-export'));
    const folder = (await screen.findByTestId('cc-export-folder')) as HTMLInputElement;
    await waitFor(() => expect(folder.value).toBe('C:\\Docs\\DivBelt\\crafts'));
    fireEvent.click(screen.getByTestId('cc-export-save'));
    expect(await screen.findByText('Saved to C:\\Docs\\DivBelt\\crafts\\ring.json')).toBeTruthy();
    expect(bridge.methods.export).toHaveBeenCalledWith(1, 'C:\\Docs\\DivBelt\\crafts');
  });
});

const folderDefault = 'C:\\Docs\\DivBelt\\crafts';

describe('export folder', () => {
  it('takes a chosen folder and keeps the typed one when the user cancels', async () => {
    const bridge = fakeMain([craft(1)]);
    renderPage();
    fireEvent.click(await screen.findByTestId('cc-export'));
    const folder = (await screen.findByTestId('cc-export-folder')) as HTMLInputElement;
    await waitFor(() => expect(folder.value).toBe(folderDefault));
    fireEvent.click(screen.getByTestId('cc-export-choose'));
    await waitFor(() => expect(folder.value).toBe('D:/Picked'));
    expect(bridge.methods['pick-folder']).toHaveBeenCalledWith(folderDefault);

    bridge.methods['pick-folder'] = vi.fn(() => null);
    fireEvent.change(folder, { target: { value: 'E:/Typed' } });
    fireEvent.click(screen.getByTestId('cc-export-choose'));
    await waitFor(() => expect(bridge.methods['pick-folder']).toHaveBeenCalledWith('E:/Typed'));
    expect(folder.value).toBe('E:/Typed');
    fireEvent.click(screen.getByTestId('cc-export-save'));
    await waitFor(() => expect(bridge.methods.export).toHaveBeenCalledWith(1, 'E:/Typed'));
  });
});

const view = (step: number): ReplayView => ({
  id: 1,
  title: 'Ring',
  steps: [
    { action: 'Transmute it', currency: 'Orb of Transmutation', result: 'Magic', chance: null, note: null },
    { action: 'Exalt it', currency: 'Exalted Orb', result: 'Rare', chance: 25, note: 'Be patient' },
  ],
  step,
});
const panelProps = { pluginId: 'community-crafts', panelId: 'replay', props: null, openCount: 1 };

describe('ReplayPanel', () => {
  it('shows the current step large and the next one dim', async () => {
    installFakeBridge({ 'settings:get': () => ({ textSize: 18 }) }, { replay: () => view(0) });
    renderWithTheme(<ReplayPanel {...panelProps} close={vi.fn()} focusGame={vi.fn()} />);
    expect(await screen.findByText('Transmute it')).toBeTruthy();
    expect(screen.getByText('Orb of Transmutation')).toBeTruthy();
    expect(screen.getByTestId('cc-replay-progress').textContent).toBe('1 of 2');
    expect(screen.getByText('Next: Exalt it')).toBeTruthy();
    expect(getComputedStyle(screen.getByTestId('cc-replay-chance')).visibility).toBe('hidden');
    expect((screen.getByTestId('cc-replay-back') as HTMLButtonElement).disabled).toBe(true);
  });

  it('marks only the frame and the controls as taking the mouse', async () => {
    installFakeBridge({}, { replay: () => view(0) });
    renderWithTheme(<ReplayPanel {...panelProps} close={vi.fn()} focusGame={vi.fn()} />);
    await screen.findByText('Transmute it');
    const hits = Array.from(document.querySelectorAll('[data-ek-hit]')).map((e) =>
      e.getAttribute('data-testid'),
    );
    expect(hits).toEqual(['cc-replay-frame', 'cc-replay-back', 'cc-replay-next', 'cc-replay-done']);
    expect(screen.getByText('Transmute it').closest('[data-ek-hit]')).toBeNull();
  });

  it('steps through the plugin, follows pushed steps and gives focus back', async () => {
    const step = vi.fn();
    const done = vi.fn();
    const focusGame = vi.fn();
    const bridge = installFakeBridge({}, { replay: () => view(0), step, done });
    renderWithTheme(<ReplayPanel {...panelProps} close={vi.fn()} focusGame={focusGame} />);
    fireEvent.click(await screen.findByTestId('cc-replay-next'));
    await waitFor(() => expect(step).toHaveBeenCalledWith(1));
    await waitFor(() => expect(focusGame).toHaveBeenCalled());

    act(() => bridge.emitPlugin('community-crafts', 'replay', view(1)));
    expect(await screen.findByText('Exalt it')).toBeTruthy();
    expect(screen.getByText('This is the last step.')).toBeTruthy();
    expect(screen.getByText('25% chance')).toBeTruthy();
    expect((screen.getByTestId('cc-replay-next') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('cc-replay-done'));
    await waitFor(() => expect(done).toHaveBeenCalled());
  });

  it('says when no replay runs and closes from the frame', async () => {
    const close = vi.fn();
    installFakeBridge({}, { replay: () => null });
    renderWithTheme(<ReplayPanel {...panelProps} close={close} focusGame={vi.fn()} />);
    expect(
      await screen.findByText('No replay is running. Start one from the Community crafts page.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByTestId('cc-replay-close'));
    expect(close).toHaveBeenCalledOnce();
  });
});
