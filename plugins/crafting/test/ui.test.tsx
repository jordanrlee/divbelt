// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '@divbelt/ui/testing';
import { pct, tierTag, tries } from '../src/shared/format';
import type { Hovered } from '../src/shared/types';
import { CalculatorPage } from '../src/ui/CalculatorPage';
import { OddsPanel } from '../src/ui/OddsPanel';
import { SimulatorPage } from '../src/ui/SimulatorPage';
import { craft } from './data';
import { craftingBridge, ring } from './ui-bridge';
import { snapshot } from '../src/main/service';

const page = { pluginId: 'crafting', pageId: 'simulator' };

describe('format', () => {
  it('writes chances, uses and tier tags', () => {
    expect(pct(1 / 18)).toBe('5.56%');
    expect(pct(1 / 3)).toBe('33.3%');
    expect(pct(1)).toBe('100%');
    expect(pct(0)).toBe('0%');
    expect(pct(0.00001)).toBe('<0.01%');
    expect(tries(1 / 18)).toBe('18');
    expect(tries(0)).toBe('');
    expect(tierTag('suffix', 3)).toBe('S3');
  });
});

describe('SimulatorPage', () => {
  it('starts a base from the search and shows the transmutation odds', async () => {
    const { saved } = craftingBridge();
    renderWithTheme(<SimulatorPage {...page} />);
    expect(await screen.findByText(/Search for a base on the right/)).toBeTruthy();
    fireEvent.change(screen.getByTestId('craft-search'), { target: { value: 'iron r' } });
    fireEvent.click(await within(screen.getByTestId('craft-bases')).findByText('Iron Ring'));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.history[0]).toMatchObject({ base: 'Iron Ring', itemLevel: 82, rarity: 'normal' });
    expect(await screen.findByText('Iron Ring')).toBeTruthy();
    const outcomes = await screen.findByTestId('craft-outcomes');
    expect(within(outcomes).getAllByTestId('craft-outcome').length).toBeGreaterThan(10);
    expect(within(screen.getByTestId('craft-odds-card')).getByText('Estimate')).toBeTruthy();
  });

  it('uses a currency, logs it and undoes it', async () => {
    const { saved } = craftingBridge({ session: { history: [ring()], seed: 3 } });
    renderWithTheme(<SimulatorPage {...page} />);
    const use = await screen.findByTestId('craft-use');
    await waitFor(() => expect((use as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(use);
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.history).toHaveLength(2);
    expect(saved[0]!.history[1]!.rarity).toBe('magic');
    expect(saved[0]!.seed).toBe(4);
    expect(
      await within(screen.getByTestId('craft-history')).findByText(/^Orb of Transmutation: added/),
    ).toBeTruthy();
    expect(await screen.findAllByTestId('craft-mod')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('craft-undo'));
    await waitFor(() => expect(saved).toHaveLength(2));
    expect(saved[1]!.history).toHaveLength(1);
  });

  it('shows why a currency does not fit and the omens of the picked currency', async () => {
    craftingBridge({ session: { history: [ring()] } });
    renderWithTheme(<SimulatorPage {...page} />);
    const rows = await screen.findAllByTestId('craft-currency-row');
    fireEvent.click(rows.find((r) => r.textContent === 'Exalted Orb')!);
    await waitFor(() =>
      expect(screen.getByTestId('craft-odds-card').textContent).toContain('Exalted Orb needs a rare item.'),
    );
    expect(within(screen.getByTestId('craft-omens')).getByText('Omen of Greater Exaltation')).toBeTruthy();
    expect((screen.getByTestId('craft-use') as HTMLButtonElement).disabled).toBe(true);
  });

  it('pastes an item and reveals a desecrated mod from three options', async () => {
    const { saved } = craftingBridge();
    renderWithTheme(<SimulatorPage {...page} />);
    fireEvent.click(await screen.findByTestId('craft-paste'));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.name).toBe('Grim Coil');
    expect(await screen.findByText('Grim Coil')).toBeTruthy();
    expect(await screen.findAllByTestId('craft-mod')).toHaveLength(4);
  });

  it('reveals through the Well of Souls', async () => {
    const hidden = {
      ...ring(),
      rarity: 'rare' as const,
      mods: [
        { modId: 'IncreasedLife1', affix: 'prefix' as const, values: [10] },
        {
          modId: null,
          affix: 'suffix' as const,
          values: [],
          desecrated: true,
          hidden: { bone: 'preserved' as const, minLevel: 0 },
        },
      ],
    };
    const { saved } = craftingBridge({ session: { history: [hidden] } });
    renderWithTheme(<SimulatorPage {...page} />);
    const rows = await screen.findAllByTestId('craft-currency-row');
    fireEvent.click(rows.find((r) => r.textContent === 'Well of Souls')!);
    const use = screen.getByTestId('craft-use');
    await waitFor(() => expect((use as HTMLButtonElement).disabled).toBe(false));
    expect(use.textContent).toBe('Reveal');
    fireEvent.click(use);
    const options = await screen.findAllByTestId('craft-option');
    expect(options).toHaveLength(3);
    expect(getComputedStyle(screen.getByTestId('craft-reroll')).visibility).toBe('hidden');
    fireEvent.click(options[0]!);
    await waitFor(() => expect(saved.at(-1)!.history).toHaveLength(2));
    expect(saved.at(-1)!.log[0]).toMatch(/^Well of Souls: revealed /);
  });
});

describe('CalculatorPage', () => {
  it('asks for an item first', async () => {
    craftingBridge();
    renderWithTheme(<CalculatorPage pluginId="crafting" pageId="calculator" />);
    expect(await screen.findByText('Start an item on the Crafting simulator page first.')).toBeTruthy();
  });

  it('ranks next steps for a target and simulates a plan', async () => {
    const strength = { family: craft.mod('Strength1')!.family, minLevel: 1 };
    const { saved } = craftingBridge({
      session: {
        history: [ring()],
        targets: [strength],
        plan: [{ action: 'transmute' }, { action: 'augment' }],
      },
    });
    renderWithTheme(<CalculatorPage pluginId="crafting" pageId="calculator" />);
    expect(await screen.findAllByTestId('calc-target')).toHaveLength(1);
    const rows = await screen.findAllByTestId('calc-row');
    const transmute = rows.find((r) => within(r).queryByText('Orb of Transmutation'))!;
    // strength 1000 of 17200: 5.81% per use, 17 uses expected
    expect(within(transmute).getAllByText('5.81%')).toHaveLength(2);
    expect(within(transmute).getByText('17')).toBeTruthy();
    expect(screen.getAllByTestId('calc-step')).toHaveLength(2);
    fireEvent.click(screen.getByTestId('calc-run'));
    await waitFor(() =>
      expect(getComputedStyle(screen.getByTestId('calc-summary')).visibility).toBe('visible'),
    );
    expect(within(screen.getByTestId('calc-plan')).getByText('500 simulated runs, seed 1')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove the target' })[0]!);
    await waitFor(() => expect(saved.at(-1)!.targets).toEqual([]));
  });
});

describe('OddsPanel', () => {
  const props = { pluginId: 'crafting', panelId: 'odds', props: null, openCount: 1, focusGame: vi.fn() };
  const rare = {
    ...ring(),
    rarity: 'rare' as const,
    mods: [{ modId: 'IncreasedLife1', affix: 'prefix' as const, values: [12] }],
  };
  const hovered: Hovered = {
    id: 1,
    status: 'done',
    error: null,
    name: 'Grim Coil',
    snapshot: snapshot(craft, rare),
    unmatched: ['Grants 3 Mana per Enemy Hit'],
  };

  it('shows the hovered item and the exalted orb odds first', async () => {
    craftingBridge({ hovered });
    const close = vi.fn();
    renderWithTheme(<OddsPanel {...props} close={close} />);
    expect(await screen.findByText('Grim Coil')).toBeTruthy();
    expect(screen.getByTestId('odds-unmatched').textContent).toBe(
      '1 mod line did not match and are left out.',
    );
    await waitFor(() => expect(screen.getAllByTestId('craft-outcome').length).toBeGreaterThan(5));
    expect((screen.getByTestId('odds-action') as HTMLInputElement).value).toBe('exalt');
    fireEvent.click(screen.getByTestId('odds-close'));
    expect(close).toHaveBeenCalledOnce();
  });

  it('switches to a newer pushed result', async () => {
    const { bridge } = craftingBridge({ hovered });
    renderWithTheme(<OddsPanel {...props} close={vi.fn()} />);
    await screen.findByText('Grim Coil');
    act(() =>
      bridge.emitPlugin('crafting', 'hovered', {
        ...hovered,
        id: 2,
        status: 'error',
        error: 'No item under the cursor.',
        snapshot: null,
      }),
    );
    expect(await screen.findByText('No item under the cursor.')).toBeTruthy();
  });
});
