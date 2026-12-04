// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { hexToHsv } from '@divbelt/core';
import { describe, expect, it, vi } from 'vitest';
import { ColorPicker, ITEM, SEVERITY } from '../src';
import { renderWithTheme } from '../src/testing';

const START = ITEM.unique.toUpperCase();

const open = (onSave = vi.fn(), onClose = vi.fn()) => {
  renderWithTheme(
    <ColorPicker anchor={document.body} open value={START} onSave={onSave} onClose={onClose} testId="cp" />,
  );
  return { onSave, onClose };
};

describe('ColorPicker', () => {
  it('saves the start color unchanged', () => {
    const { onSave } = open();
    fireEvent.click(screen.getByTestId('cp-save'));
    expect(onSave).toHaveBeenCalledWith(START);
  });

  it('picks a preset and a typed hex', () => {
    const { onSave } = open();
    fireEvent.click(screen.getByTestId('cp-preset-rare'));
    expect(screen.getByTestId('cp-preset-rare').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByTestId('cp-save'));
    expect(onSave).toHaveBeenLastCalledWith(ITEM.rare.toUpperCase());
    fireEvent.change(screen.getByTestId('cp-hex'), { target: { value: SEVERITY.good.slice(1, 4) } });
    fireEvent.click(screen.getByTestId('cp-save'));
    const short = SEVERITY.good.slice(1, 4).toUpperCase();
    expect(onSave).toHaveBeenLastCalledWith(`#${[...short].map((c) => c + c).join('')}`);
  });

  it('moves with the arrow keys', () => {
    const { onSave } = open();
    fireEvent.click(screen.getByTestId('cp-preset-good'));
    const before = hexToHsv(SEVERITY.good.toUpperCase());
    fireEvent.keyDown(screen.getByTestId('cp-hue'), { key: 'ArrowRight', shiftKey: true });
    fireEvent.keyDown(screen.getByTestId('cp-sv'), { key: 'ArrowDown' });
    fireEvent.click(screen.getByTestId('cp-save'));
    const after = hexToHsv(onSave.mock.lastCall![0] as string);
    expect(after.h).toBeCloseTo(before.h + 15, 0);
    expect(after.v).toBeCloseTo(before.v - 0.02, 1);
  });

  it('cancels without saving', () => {
    const { onSave, onClose } = open();
    fireEvent.click(screen.getByTestId('cp-cancel'));
    expect(onClose).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });
});
