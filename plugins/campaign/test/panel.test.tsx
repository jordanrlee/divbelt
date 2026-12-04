// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { PanelView } from '../src/shared/types';
import { CampaignPanel } from '../src/ui/CampaignPanel';

const view = (over: Partial<PanelView> = {}): PanelView => ({
  problem: null,
  character: { name: 'Ann', className: 'Warrior', level: 12 },
  zone: {
    name: 'Ogham Village',
    inRoute: true,
    areaLevel: 13,
    facts: ['Waypoint here', 'Boss fight here'],
    steps: ['A bundled step'],
    userSteps: ['My own step'],
    extras: [],
  },
  levelsBelow: null,
  next: { name: 'The Manor Ramparts', waypoint: true, actTitle: 'Act 1' },
  act: { title: 'Act 1', visited: 12, total: 15, levelText: 'Area levels 1 to 15' },
  ...over,
});

const props = { pluginId: 'campaign', panelId: 'panel', props: null, openCount: 1 };
const render = (close = vi.fn()) =>
  renderWithTheme(<CampaignPanel {...props} close={close} focusGame={vi.fn()} />);

describe('CampaignPanel', () => {
  it('shows the zone, levels, steps, next zone and act progress', async () => {
    installFakeBridge({}, { panel: () => view() });
    render();
    expect(await screen.findByText('Ogham Village')).toBeTruthy();
    expect(screen.getByTestId('campaign-act').textContent).toBe('Act 1');
    expect(screen.getByTestId('campaign-area-level').textContent).toBe('Area level 13');
    expect(screen.getByTestId('campaign-char-level').textContent).toBe('Ann, level 12');
    expect(screen.getByText('Waypoint here')).toBeTruthy();
    expect(screen.getByText('A bundled step')).toBeTruthy();
    expect(screen.getByText('My own step')).toBeTruthy();
    expect(screen.getByTestId('campaign-next').textContent).toContain('The Manor Ramparts');
    expect(screen.getByTestId('campaign-next').textContent).toContain('Waypoint');
    expect(screen.getByTestId('campaign-progress').textContent).toContain('12 of 15 zones visited');
    expect(getComputedStyle(screen.getByTestId('campaign-warn')).visibility).toBe('hidden');
  });

  it('warns in text when the area is far above the character', async () => {
    installFakeBridge({}, { panel: () => view({ levelsBelow: 6 }) });
    render();
    const warn = await screen.findByText('You are 6 levels below this area');
    expect(getComputedStyle(warn).visibility).toBe('visible');
  });

  it('lets clicks through except on the close button', async () => {
    const close = vi.fn();
    installFakeBridge({}, { panel: () => view() });
    render(close);
    await screen.findByText('Ogham Village');
    const hits = Array.from(document.querySelectorAll('[data-ek-hit]'));
    expect(hits).toHaveLength(1);
    expect(hits[0]!.contains(screen.getByTestId('campaign-close'))).toBe(true);
    fireEvent.click(screen.getByTestId('campaign-close'));
    expect(close).toHaveBeenCalledOnce();
  });

  it('names the next act when the next zone is in it and reloads on change', async () => {
    const bridge = installFakeBridge({}, { panel: () => view() });
    render();
    await screen.findByText('Ogham Village');
    bridge.methods.panel = () =>
      view({ next: { name: 'Vastiri Outskirts', waypoint: false, actTitle: 'Act 2' } });
    act(() => bridge.emitPlugin('campaign', 'changed', null));
    await waitFor(() =>
      expect(screen.getByTestId('campaign-next').textContent).toContain('Vastiri Outskirts, Act 2'),
    );
  });

  it('says when the zone is outside the campaign, or why there is no route', async () => {
    installFakeBridge(
      {},
      {
        panel: () =>
          view({
            zone: {
              ...view().zone!,
              name: 'Canal Hideout',
              inRoute: false,
              facts: [],
              steps: [],
              userSteps: [],
            },
          }),
      },
    );
    const { unmount } = render();
    expect(await screen.findByText('Not a campaign zone.')).toBeTruthy();
    unmount();

    installFakeBridge(
      {},
      { panel: () => view({ problem: 'The route is loading.', zone: null, act: null, next: null }) },
    );
    render();
    expect(await screen.findByText('The route is loading.')).toBeTruthy();
    expect(screen.queryByText('Enter a zone to start.')).toBeNull();
  });

  it('shows the extras of the zone first and toggles one from its own hit area', async () => {
    const extras = [
      {
        id: 'a1-king-in-the-mists',
        kind: 'spirit' as const,
        reward: '+30 Spirit and an Uncut Spirit Gem',
        how: 'Call The King in the Mists at the large altar.',
        optional: true,
        done: false,
      },
      {
        id: 'a1-ominous-altars',
        kind: 'loot' as const,
        reward: 'A Ruby, Sapphire or Topaz Charm',
        how: 'Speak to Finn.',
        optional: false,
        done: true,
      },
    ];
    const setExtra = vi.fn();
    installFakeBridge(
      {},
      { panel: () => view({ zone: { ...view().zone!, name: 'Freythorn', extras } }), 'set-extra': setExtra },
    );
    render();
    const box = await screen.findByTestId('campaign-panel-extras');
    expect(box.textContent).toContain('Extras here, 1 of 2 done');
    const king = screen.getByTestId('campaign-panel-extra-a1-king-in-the-mists');
    expect(king.textContent).toContain('+30 Spirit and an Uncut Spirit Gem');
    expect(king.textContent).toContain('Optional');
    expect(screen.getByTestId('campaign-panel-extra-a1-ominous-altars').textContent).not.toContain(
      'Optional',
    );
    const steps = screen.getByTestId('campaign-steps');
    expect(steps.firstElementChild).toBe(box);
    const hits = Array.from(document.querySelectorAll('[data-ek-hit]'));
    expect(hits).toHaveLength(3);
    fireEvent.click(screen.getByTestId('campaign-panel-extra-toggle-a1-king-in-the-mists'));
    fireEvent.click(screen.getByTestId('campaign-panel-extra-toggle-a1-ominous-altars'));
    await waitFor(() => expect(setExtra).toHaveBeenCalledTimes(2));
    expect(setExtra).toHaveBeenNthCalledWith(1, 'a1-king-in-the-mists', true);
    expect(setExtra).toHaveBeenNthCalledWith(2, 'a1-ominous-altars', false);
  });

  it('asks the user to add steps when a zone has none', async () => {
    installFakeBridge({}, { panel: () => view({ zone: { ...view().zone!, steps: [], userSteps: [] } }) });
    render();
    expect(
      await screen.findByText('No steps for this zone. Add your own on the Campaign page.'),
    ).toBeTruthy();
  });
});
