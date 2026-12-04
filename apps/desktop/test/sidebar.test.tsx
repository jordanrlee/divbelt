// @vitest-environment jsdom
import { renderWithTheme } from '@divbelt/ui/testing';
import { fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { groupTools, Sidebar, type ToolNavItem } from '../src/renderer/app/Sidebar';

const tool = (key: string, label: string, group: ToolNavItem['group'], pinned = false): ToolNavItem => ({
  key: `tool:${key}`,
  label,
  icon: null,
  group,
  pinned,
});

const TOOLS: ToolNavItem[] = [
  tool('trade-links/links', 'Trade links', 'trade'),
  tool('pob/pob', 'Path of Building', 'build'),
  tool('price-check/prices', 'Prices', 'trade'),
  tool('economy/economy', 'Economy', 'trade'),
  tool('help/help', 'Help', 'utilities', true),
];

beforeEach(() => localStorage.clear());

describe('groupTools', () => {
  it('orders groups as defined, sorts each by label and leaves out empty groups and pinned pages', () => {
    const groups = groupTools(TOOLS.filter((t) => !t.pinned));
    expect(groups.map((g) => g.id)).toEqual(['build', 'trade']);
    expect(groups[1]!.items.map((t) => t.label)).toEqual(['Economy', 'Prices', 'Trade links']);
  });
});

describe('Sidebar', () => {
  it('shows pinned pages in the fixed footer, not in the tool list', () => {
    renderWithTheme(<Sidebar tools={TOOLS} page="home" onPick={() => {}} />);
    expect(within(screen.getByTestId('nav-tools')).queryByTestId('nav-tool:help/help')).toBeNull();
    expect(screen.getByTestId('nav-tool:help/help')).toBeTruthy();
    expect(screen.getByTestId('nav-settings')).toBeTruthy();
  });

  it('collapses a group, shows its count and keeps the state for the next start', () => {
    const view = renderWithTheme(<Sidebar tools={TOOLS} page="home" onPick={() => {}} />);
    const header = screen.getByTestId('nav-group-trade');
    expect(header.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(header);
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(header.textContent).toContain('3');
    view.unmount();
    renderWithTheme(<Sidebar tools={TOOLS} page="home" onPick={() => {}} />);
    expect(screen.getByTestId('nav-group-trade').getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByTestId('nav-group-build').getAttribute('aria-expanded')).toBe('true');
  });

  it('opens the group of a page that is opened from elsewhere', () => {
    localStorage.setItem('divbelt.nav.collapsed', JSON.stringify(['trade']));
    const pick = vi.fn();
    function Harness() {
      const [page, setPage] = useState('home');
      return (
        <>
          <button onClick={() => setPage('tool:price-check/prices')}>elsewhere</button>
          <Sidebar tools={TOOLS} page={page} onPick={pick} />
        </>
      );
    }
    renderWithTheme(<Harness />);
    expect(screen.queryByTestId('nav-tool:price-check/prices')).toBeNull();
    fireEvent.click(screen.getByText('elsewhere'));
    expect(screen.getByTestId('nav-group-trade').getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByTestId('nav-tool:price-check/prices'));
    expect(pick).toHaveBeenCalledWith('tool:price-check/prices');
  });
});
