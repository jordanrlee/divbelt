// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { matchesSearch, SearchField, searchWords } from '../src';
import { renderWithTheme } from '../src/testing';

function Harness({ onEnter, onOuterKey }: { onEnter?: () => void; onOuterKey?: () => void }) {
  const [q, setQ] = useState('');
  return (
    <div onKeyDown={onOuterKey}>
      <SearchField value={q} onChange={setQ} placeholder="Search stats" testId="s" onEnter={onEnter} />
      <span data-testid="q">{q}</span>
    </div>
  );
}

describe('SearchField', () => {
  it('types, clears with the button and with Escape, and names itself by its placeholder', () => {
    const outer = vi.fn();
    const enter = vi.fn();
    renderWithTheme(<Harness onEnter={enter} onOuterKey={outer} />);
    const input = screen.getByLabelText('Search stats');
    expect(input).toBe(screen.getByTestId('s'));
    const clear = screen.getByTestId('s-clear');
    const shown = () => getComputedStyle(clear.closest('.MuiInputAdornment-root')!).visibility;
    expect(shown()).toBe('hidden');
    fireEvent.change(input, { target: { value: 'life' } });
    expect(screen.getByTestId('q').textContent).toBe('life');
    expect(shown()).toBe('visible');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(enter).toHaveBeenCalledTimes(1);
    fireEvent.click(clear);
    expect(screen.getByTestId('q').textContent).toBe('');
    fireEvent.change(input, { target: { value: 'mana' } });
    outer.mockClear();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.getByTestId('q').textContent).toBe('');
    expect(outer).not.toHaveBeenCalled();
    // an empty field lets Escape through, so a dialog around it still closes
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(outer).toHaveBeenCalledTimes(1);
  });
});

describe('matchesSearch', () => {
  it('needs every word in any of the texts, in any case', () => {
    expect(searchWords('  Fire  RES ')).toEqual(['fire', 'res']);
    expect(matchesSearch('', 'anything')).toBe(true);
    expect(matchesSearch('fire res', 'Fire resistance')).toBe(true);
    expect(matchesSearch('fire res', 'Fire damage', 'FireResist')).toBe(true);
    expect(matchesSearch('cold res', 'Fire resistance', null, undefined)).toBe(false);
    expect(matchesSearch(['life'], 'Maximum Life')).toBe(true);
  });
});
