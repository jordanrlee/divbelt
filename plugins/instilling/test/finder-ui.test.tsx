// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { parseTree, treeWindow } from '@divbelt/tree';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { BuildReach, FinderResult, NotableHit, NotablePlace } from '../src/shared/types';
import { NotableFinder, reachText } from '../src/ui/NotableFinder';
import gggTree from './fixtures/ggg-tree.json';

const tree = parseTree(gggTree);
const div = (value: number) => ({ amount: String(value), unit: 'divine' as const, value });

const fury: NotableHit = {
  hash: 750,
  name: 'Tribal Fury',
  lines: ['Strikes deal Splash Damage'],
  recipe: [
    { key: 'Iso', name: 'Concentrated Liquid Isolation', icon: null, price: div(1.5) },
    { key: 'Ire', name: 'Diluted Liquid Ire', icon: null, price: { amount: '1', unit: 'exalted', value: 1 } },
    { key: 'Iso', name: 'Concentrated Liquid Isolation', icon: null, price: div(1.5) },
  ],
  total: div(3),
  onBuild: false,
};
const split: NotableHit = {
  hash: 13980,
  name: 'Split the Earth',
  lines: ['10% chance for Mace Slam Skills you use yourself to cause an additional Aftershock'],
  recipe: null,
  total: null,
  onBuild: true,
};

function fake(reach: BuildReach = { kind: 'none' }) {
  const find = vi.fn((q: string): FinderResult => ({
    problem: null,
    loading: false,
    hits: q.toLowerCase().includes('splash') ? [fury, split] : q ? [fury] : [],
  }));
  const place = vi.fn((hash: number | null): NotablePlace | null =>
    hash === null ? null : { view: treeWindow(tree, hash)!, reach },
  );
  return installFakeBridge({}, { find, place });
}

describe('NotableFinder', () => {
  it('asks for a search, then shows the ranked hits and the first one in full', async () => {
    const bridge = fake();
    renderWithTheme(<NotableFinder />);
    expect(screen.getByText('Type a notable name or part of what it does.')).toBeTruthy();
    fireEvent.change(screen.getByTestId('inst-find'), { target: { value: 'Strikes deal splash damage' } });
    const list = screen.getByTestId('inst-find-list');
    await waitFor(() => expect(within(list).getAllByRole('button')).toHaveLength(2));
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Tribal Fury', 'Split the Earth']);
    expect(bridge.methods.find).toHaveBeenLastCalledWith('Strikes deal splash damage');
    const detail = screen.getByTestId('inst-find-detail');
    expect(within(detail).getByText('Strikes deal Splash Damage')).toBeTruthy();
    expect(within(detail).getAllByText('Concentrated Liquid Isolation')).toHaveLength(2);
    expect(within(detail).getByText('Diluted Liquid Ire')).toBeTruthy();
    expect(within(screen.getByTestId('inst-find-total')).getByText('3')).toBeTruthy();
    expect(within(screen.getByTestId('inst-find-part-1')).getByText('ex')).toBeTruthy();
    const map = await screen.findByTestId('inst-find-tree');
    expect(map.querySelector('[data-node="750"]')!.getAttribute('data-state')).toBe('target');
    expect(within(detail).getByText(reachText({ kind: 'none' }))).toBeTruthy();
  });

  it('shows a notable without a recipe and the build mark when picked', async () => {
    fake({ kind: 'path', build: 'Hexa', points: 7 });
    renderWithTheme(<NotableFinder />);
    fireEvent.change(screen.getByTestId('inst-find'), { target: { value: 'splash' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Split the Earth' }));
    const detail = screen.getByTestId('inst-find-detail');
    await waitFor(() => expect(within(detail).getByText('Split the Earth')).toBeTruthy());
    expect(within(detail).getByText('Amulets cannot be instilled with this notable.')).toBeTruthy();
    expect(within(detail).getByText('Build')).toBeTruthy();
    await waitFor(() => expect(within(detail).getByText('7 points from Hexa')).toBeTruthy());
    expect(within(screen.getByTestId('inst-hit-13980')).getByText('No recipe')).toBeTruthy();
  });

  it('says when nothing matches and when the tree is missing', async () => {
    const bridge = fake();
    renderWithTheme(<NotableFinder />);
    bridge.methods.find = () => ({ problem: null, loading: false, hits: [] });
    fireEvent.change(screen.getByTestId('inst-find'), { target: { value: 'zzz' } });
    expect(await screen.findByText('No notable matches.')).toBeTruthy();
    bridge.methods.find = () => ({
      problem: 'The passive tree could not be loaded.',
      loading: false,
      hits: [],
    });
    fireEvent.change(screen.getByTestId('inst-find'), { target: { value: 'zz' } });
    expect(await screen.findByText('The passive tree could not be loaded.')).toBeTruthy();
  });

  it('words the build distance plainly', () => {
    expect(reachText({ kind: 'path', build: 'Hexa', points: 1 })).toBe('1 point from Hexa');
    expect(reachText({ kind: 'allocated', build: 'Hexa' })).toBe('Hexa already allocates this notable');
    expect(reachText({ kind: 'unreachable', build: 'Hexa' })).toBe('Hexa has no path to this notable');
  });
});
