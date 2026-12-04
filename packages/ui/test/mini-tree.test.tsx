// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TreeWindow } from '@divbelt/tree';
import { MiniTree } from '../src/kit/mini-tree';
import { renderWithTheme } from '../src/testing';

const view: TreeWindow = {
  cx: 0,
  cy: 0,
  halfWidth: 240,
  halfHeight: 100,
  nodes: [
    { id: 1, x: -100, y: 0, kind: 'normal', name: 'Strength', state: 'allocated' },
    { id: 2, x: 0, y: -50, kind: 'jewel', name: '', state: 'path' },
    { id: 3, x: 0, y: 0, kind: 'notable', name: 'Tribal Fury', state: 'target' },
    { id: 4, x: 100, y: 0, kind: 'mastery', name: 'Mastery', state: 'free' },
  ],
  edges: [
    { ax: -100, ay: 0, bx: 0, by: -50, arc: null, state: 'path' },
    { ax: 0, ay: -50, bx: 0, by: 0, arc: { cx: 0, cy: -25, r: 25 }, state: 'path' },
    { ax: 0, ay: 0, bx: 100, by: 0, arc: null, state: 'free' },
  ],
};

describe('MiniTree', () => {
  it('draws the window with the target ringed, arcs as arcs and masteries left out', () => {
    renderWithTheme(<MiniTree view={view} height={100} label="Tribal Fury on the tree" testId="mt" />);
    const svg = screen.getByRole('img', { name: 'Tribal Fury on the tree' });
    expect(svg.getAttribute('viewBox')).toBe('-240 -100 480 200');
    const box = screen.getByTestId('mt');
    expect(box.querySelector('[data-node="3"]')!.getAttribute('data-state')).toBe('target');
    expect(box.querySelector('[data-node="3"] title')!.textContent).toBe('Tribal Fury');
    expect(box.querySelector('[data-node="2"] path')).toBeTruthy();
    expect(box.querySelector('[data-node="4"]')).toBeNull();
    const paths = [...box.querySelectorAll('path[data-state]')].map((p) => p.getAttribute('d'));
    expect(paths[1]).toMatch(/A25 25 0 0 [01] 0 0$/);
    expect(box.querySelectorAll('path[data-state="path"]')).toHaveLength(2);
    // the ring around the target plus three nodes drawn as circles or diamonds
    expect(box.querySelectorAll('circle')).toHaveLength(3);
  });
});
