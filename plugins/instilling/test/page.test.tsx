// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { InstillingPage } from '../src/ui/InstillingPage';
import { matchNotables } from '../src/ui/RecipeDialog';
import { chrono, k, paragon, snap, stateView } from './views';

const render = () => renderWithTheme(<InstillingPage pluginId="instilling" pageId="instilling" />);

function fake(over: Record<string, (...a: never[]) => unknown> = {}) {
  return installFakeBridge(
    {},
    {
      state: () => stateView(),
      notables: () => snap.notables,
      'set-owned': vi.fn(),
      'clear-owned': vi.fn(),
      'remove-recipe': vi.fn(),
      'refresh-prices': vi.fn(),
      'toggle-panel': vi.fn(),
      find: () => ({ problem: null, loading: false, hits: [] }),
      place: () => null,
      'save-recipe': vi.fn(() => ({ problem: null })),
      ...over,
    },
  );
}

/** Opens a kit Select by its test id and clicks an option. */
function pick(testId: string, option: string) {
  const input = screen.getByTestId(testId);
  fireEvent.mouseDown(input.parentElement!.querySelector('[role="combobox"]')!);
  fireEvent.click(within(screen.getByRole('listbox')).getByText(option));
}

describe('InstillingPage', () => {
  it('shows emotions with prices and saves typed counts', async () => {
    const bridge = fake();
    render();
    const row = await screen.findByTestId(`inst-emotion-row-${k.Ire}`);
    expect(within(screen.getByTestId('inst-finder')).getByText('Find a notable')).toBeTruthy();
    expect(within(row).getByText('Diluted Liquid Ire')).toBeTruthy();
    expect(within(row).getByText('ex')).toBeTruthy();
    expect(within(screen.getByTestId(`inst-emotion-row-${k.Guilt}`)).getByText('No price')).toBeTruthy();
    expect(screen.getByText('Prices for Test league')).toBeTruthy();
    const field = screen.getByTestId(`inst-owned-${k.Ire}`) as HTMLInputElement;
    expect(field.value).toBe('2');
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '15x' } });
    await waitFor(() => expect(bridge.methods['set-owned']).toHaveBeenLastCalledWith(k.Ire, 15));
    expect(field.value).toBe('15');
    fireEvent.click(screen.getByTestId('inst-clear'));
    await waitFor(() => expect(bridge.methods['clear-owned']).toHaveBeenCalled());
  });

  it('lists recipes, filters them and shows the picked one in full', async () => {
    fake();
    render();
    const row = await screen.findByTestId(`inst-recipe-${paragon.hash}`);
    expect(within(row).getByText('Ready')).toBeTruthy();
    const detail = screen.getByTestId('inst-detail');
    expect(within(detail).getByText('+5% to Quality of all Skills')).toBeTruthy();
    expect(within(detail).getByText('Ire, Ire, Envy')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Chronomancy' }));
    expect(within(detail).getByText(chrono.lines[0]!)).toBeTruthy();
    expect(getComputedStyle(within(detail).getByText('Cost of what is missing')).visibility).toBe('visible');

    fireEvent.change(screen.getByTestId('inst-search'), { target: { value: 'skill effect' } });
    expect(screen.queryByTestId(`inst-recipe-${paragon.hash}`)).toBeNull();
    expect(screen.getByTestId(`inst-recipe-${chrono.hash}`)).toBeTruthy();
    fireEvent.change(screen.getByTestId('inst-search'), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('inst-ready-only'));
    expect(screen.queryByTestId(`inst-recipe-${chrono.hash}`)).toBeNull();
    fireEvent.change(screen.getByTestId('inst-search'), { target: { value: 'nothing like this' } });
    expect(screen.getByText('No recipe matches.')).toBeTruthy();
  });

  it('marks the recipe the active build anoints and names it in the card hint', async () => {
    fake();
    render();
    expect(await screen.findByTestId(`inst-build-${paragon.hash}`)).toBeTruthy();
    expect(screen.queryByTestId(`inst-build-${chrono.hash}`)).toBeNull();
    expect(screen.getByText('1 you can make now; your build anoints Paragon')).toBeTruthy();
  });

  it('says plainly that game data has no recipes when the list is empty', async () => {
    fake({ state: () => stateView({ recipes: [] }) });
    render();
    expect(await screen.findByText(/No recipes tracked yet/)).toBeTruthy();
  });

  it('removes a recipe and refreshes prices', async () => {
    const bridge = fake();
    render();
    fireEvent.click(await screen.findByTestId(`inst-remove-${paragon.hash}`));
    await waitFor(() => expect(bridge.methods['remove-recipe']).toHaveBeenCalledWith('a'));
    fireEvent.click(screen.getByTestId('inst-refresh'));
    await waitFor(() => expect(bridge.methods['refresh-prices']).toHaveBeenCalled());
  });

  it('adds a recipe from a notable and three emotions', async () => {
    const bridge = fake({ state: () => stateView({ recipes: [] }) });
    render();
    fireEvent.click(await screen.findByTestId('inst-add'));
    const dialog = await screen.findByTestId('inst-dialog');
    expect(within(dialog).getByText('Pick a notable to see what it grants.')).toBeTruthy();
    expect((screen.getByTestId('inst-dialog-save') as HTMLButtonElement).disabled).toBe(true);

    const input = screen.getByTestId('inst-notable');
    fireEvent.change(input, { target: { value: 'quality of all' } });
    fireEvent.click(await screen.findByRole('option', { name: /Paragon/ }));
    expect(within(screen.getByTestId('inst-notable-lines')).getByText('+5 to all Attributes')).toBeTruthy();

    pick('inst-emotion-0', 'Liquid Envy');
    pick('inst-emotion-1', 'Diluted Liquid Ire');
    pick('inst-emotion-2', 'Diluted Liquid Ire');
    fireEvent.click(screen.getByTestId('inst-dialog-save'));
    await waitFor(() =>
      expect(bridge.methods['save-recipe']).toHaveBeenCalledWith({
        id: null,
        notable: paragon.hash,
        emotions: [k.Envy, k.Ire, k.Ire],
      }),
    );
    await waitFor(() => expect(screen.queryByTestId('inst-dialog')).toBeNull());
  });

  it('edits a recipe, shows known combinations and keeps the dialog open on a problem', async () => {
    const bridge = fake({
      'save-recipe': vi.fn(() => ({ problem: 'These emotions already give Paragon.' })),
    });
    render();
    fireEvent.click(await screen.findByTestId(`inst-edit-${chrono.hash}`));
    await screen.findByTestId('inst-dialog');
    await waitFor(() =>
      expect((screen.getByTestId('inst-notable') as HTMLInputElement).value).toBe('Chronomancy'),
    );
    pick('inst-emotion-0', 'Diluted Liquid Ire');
    pick('inst-emotion-1', 'Diluted Liquid Ire');
    pick('inst-emotion-2', 'Liquid Envy');
    expect(screen.getByTestId('inst-dialog-note').textContent).toBe('These emotions already give Paragon.');
    fireEvent.click(screen.getByTestId('inst-dialog-save'));
    await waitFor(() => expect(bridge.methods['save-recipe']).toHaveBeenCalled());
    expect(screen.getByTestId('inst-dialog')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('inst-dialog')).toBeNull());
  });
});

describe('matchNotables', () => {
  it('puts name matches before effect matches', () => {
    const list = matchNotables(snap.notables, 'freeze');
    expect(list[0]!.name).toBe('Brain Freeze');
    expect(matchNotables(snap.notables, 'skill effect duration').map((n) => n.name)).toEqual(['Chronomancy']);
    expect(matchNotables(snap.notables, '')).toHaveLength(snap.notables.length);
  });
});
