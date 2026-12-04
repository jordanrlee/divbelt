// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { characterId, newRecord } from '../src/shared/progress';
import { RUN_ID, type PageState, type ProgressRecord, type UserSteps } from '../src/shared/types';
import { CampaignPage, recordLabel } from '../src/ui/CampaignPage';
import { act1Index } from './helpers';

const route = act1Index().route;

const ann = (): ProgressRecord => ({
  ...newRecord(characterId('Ann'), 0, 'Ann'),
  characterClass: 'Warrior',
  level: 12,
  visited: ['G1_1', 'G1_town', 'G1_2'],
  current: { name: 'Clearfell', areaId: 'G1_2', areaLevel: 2, zoneKey: 'G1_2', at: 1 },
  lastZoneKey: 'G1_2',
});

/** A fake main side that keeps user steps in memory and pushes "changed" like the real one. */
function fakeCampaign(records: ProgressRecord[], active: string, steps: UserSteps = {}) {
  let userSteps = { ...steps };
  const bridge = installFakeBridge(
    {},
    {
      state: (): PageState => ({ problem: null, route, records, active, userSteps }),
      reset: vi.fn(),
      'toggle-panel': vi.fn(),
      'set-steps': vi.fn((key: string, lines: string[]) => {
        userSteps = { ...userSteps, [key]: lines };
        queueMicrotask(() => bridge.emitPlugin('campaign', 'changed', null));
        return lines;
      }),
    },
  );
  return bridge;
}

const render = () => renderWithTheme(<CampaignPage pluginId="campaign" pageId="campaign" />);

describe('CampaignPage', () => {
  it('names records plainly', () => {
    expect(recordLabel(newRecord(RUN_ID, 0))).toBe('Current run');
    expect(recordLabel(ann())).toBe('Ann, Warrior, level 12');
  });

  it('shows the route of the active record with visited and current marks', async () => {
    fakeCampaign([newRecord(RUN_ID, 0), ann()], characterId('Ann'));
    render();
    const row = await screen.findByTestId('campaign-zone-G1_2');
    expect((screen.getByTestId('campaign-record') as HTMLInputElement).value).toBe(characterId('Ann'));
    expect(screen.getByText('Ann, Warrior, level 12')).toBeTruthy();
    expect(getComputedStyle(screen.getByTestId('campaign-visited-G1_2')).visibility).toBe('visible');
    expect(getComputedStyle(screen.getByTestId('campaign-visited-G1_3')).visibility).toBe('hidden');
    expect(getComputedStyle(screen.getByTestId('campaign-here-G1_2')).visibility).toBe('visible');
    expect(within(row).getByText('Clearfell')).toBeTruthy();
    expect(screen.getByText('2 of 15 zones visited. Area levels 1 to 15')).toBeTruthy();
    expect(within(screen.getByTestId('campaign-editor')).getByText('Clearfell')).toBeTruthy();
  });

  it('asks before resetting and resets the picked record', async () => {
    const bridge = fakeCampaign([newRecord(RUN_ID, 0), ann()], characterId('Ann'));
    render();
    await screen.findByTestId('campaign-zone-G1_2');
    fireEvent.click(screen.getByTestId('campaign-reset'));
    expect(await screen.findByText('Clear the visited zones of Ann, Warrior, level 12?')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bridge.methods.reset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('campaign-reset'));
    fireEvent.click(await screen.findByTestId('campaign-confirm-reset'));
    await waitFor(() => expect(bridge.methods.reset).toHaveBeenCalledWith(characterId('Ann')));
  });

  it('adds, edits and removes user steps for the picked zone', async () => {
    const bridge = fakeCampaign([ann()], characterId('Ann'), { G1_3: ['Old line'] });
    render();
    fireEvent.click(await screen.findByRole('button', { name: 'Mud Burrow' }));
    const editor = screen.getByTestId('campaign-editor');
    await waitFor(() => expect(within(editor).getByText('Mud Burrow')).toBeTruthy());
    expect(within(editor).getByText('Old line')).toBeTruthy();

    const input = screen.getByTestId('campaign-step-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'New line' } });
    fireEvent.click(screen.getByTestId('campaign-step-save'));
    await waitFor(() =>
      expect(bridge.methods['set-steps']).toHaveBeenLastCalledWith('G1_3', ['Old line', 'New line']),
    );
    expect(await within(editor).findByText('New line')).toBeTruthy();
    expect(input.value).toBe('');

    fireEvent.click(screen.getByTestId('campaign-step-edit-0'));
    expect(input.value).toBe('Old line');
    expect(getComputedStyle(screen.getByTestId('campaign-step-cancel').parentElement!).visibility).toBe(
      'visible',
    );
    fireEvent.change(input, { target: { value: 'Changed line' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() =>
      expect(bridge.methods['set-steps']).toHaveBeenLastCalledWith('G1_3', ['Changed line', 'New line']),
    );

    await within(editor).findByText('Changed line');
    fireEvent.click(screen.getByTestId('campaign-step-remove-1'));
    await waitFor(() =>
      expect(bridge.methods['set-steps']).toHaveBeenLastCalledWith('G1_3', ['Changed line']),
    );
  });

  it('lists the extras of the act, marks the current zone and toggles done for the picked record', async () => {
    const records = [{ ...ann(), extrasDone: ['a1-beira'] }];
    const bridge = fakeCampaign(records, characterId('Ann'));
    bridge.methods['set-extra'] = vi.fn();
    render();
    await screen.findByTestId('campaign-zone-G1_2');
    const card = screen.getByTestId('campaign-extras');
    expect(within(card).getByText('1 of 10 done in Act 1')).toBeTruthy();
    const king = screen.getByTestId('campaign-extra-a1-king-in-the-mists');
    expect(within(king).getByText('+30 Spirit and an Uncut Spirit Gem')).toBeTruthy();
    expect(within(king).getByText('Freythorn')).toBeTruthy();
    expect(within(king).getByText('Optional')).toBeTruthy();
    const beira = screen.getByTestId('campaign-extra-a1-beira');
    expect(getComputedStyle(within(beira).getByTestId('PlaceRoundedIcon')).visibility).toBe('visible');
    expect(getComputedStyle(within(king).getByTestId('PlaceRoundedIcon')).visibility).toBe('hidden');
    expect(getComputedStyle(screen.getByTestId('campaign-zone-extras-G1_12')).visibility).toBe('visible');
    expect(getComputedStyle(screen.getByTestId('campaign-zone-extras-G1_2')).visibility).toBe('visible');
    expect(getComputedStyle(screen.getByTestId('campaign-zone-extras-G1_1')).visibility).toBe('hidden');

    fireEvent.click(screen.getByTestId('campaign-extra-toggle-a1-king-in-the-mists'));
    fireEvent.click(screen.getByTestId('campaign-extra-toggle-a1-beira'));
    await waitFor(() => expect(bridge.methods['set-extra']).toHaveBeenCalledTimes(2));
    expect(bridge.methods['set-extra']).toHaveBeenNthCalledWith(
      1,
      'a1-king-in-the-mists',
      true,
      characterId('Ann'),
    );
    expect(bridge.methods['set-extra']).toHaveBeenNthCalledWith(2, 'a1-beira', false, characterId('Ann'));
  });

  it('filters the extras by kind', async () => {
    fakeCampaign([ann()], characterId('Ann'));
    render();
    await screen.findByTestId('campaign-extra-a1-beira');
    fireEvent.mouseDown(within(screen.getByTestId('campaign-extras')).getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'Spirit' }));
    await waitFor(() => expect(screen.queryByTestId('campaign-extra-a1-beira')).toBeNull());
    expect(screen.getByTestId('campaign-extra-a1-king-in-the-mists')).toBeTruthy();
  });

  it('switches acts and shows the bundled facts of a zone', async () => {
    fakeCampaign([newRecord(RUN_ID, 0)], RUN_ID);
    render();
    const first = await screen.findByTestId('campaign-zone-G1_1');
    act(() => fireEvent.click(first));
    const editor = screen.getByTestId('campaign-editor');
    expect(within(editor).getByText('The campaign starts here.')).toBeTruthy();
    expect(within(editor).getByText('Boss fight here')).toBeTruthy();
    expect(within(editor).getByText('No steps of your own yet.')).toBeTruthy();
  });
});
