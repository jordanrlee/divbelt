// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Trunc } from '../src';
import { renderWithTheme } from '../src/testing';

describe('Trunc', () => {
  it('renders every variant as a block, so a caption truncates too', () => {
    renderWithTheme(
      <>
        <Trunc variant="caption">a caption that is far too long</Trunc>
        <Trunc>a body line</Trunc>
      </>,
    );
    for (const text of ['a caption that is far too long', 'a body line']) {
      const el = screen.getByText(text);
      expect(getComputedStyle(el).display).toBe('block');
      expect(getComputedStyle(el).textOverflow).toBe('ellipsis');
    }
  });
});
