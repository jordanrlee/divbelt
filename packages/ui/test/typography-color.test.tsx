// @vitest-environment jsdom
import { Typography } from '@mui/material';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';
import { resolveTextColor, theme } from '../src/theme/theme';
import { TEXT } from '../src/theme/tokens';

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

describe('Typography color prop', () => {
  it('resolves palette paths and CSS colors, and leaves other values alone', () => {
    expect(resolveTextColor(theme.palette, 'text.secondary')).toBe(TEXT.ash);
    expect(resolveTextColor(theme.palette, 'var(--ek-warn)')).toBe('var(--ek-warn)');
    expect(resolveTextColor(theme.palette, 'primary')).toBeNull();
    expect(resolveTextColor(theme.palette, 'text.nothing')).toBeNull();
    expect(resolveTextColor(theme.palette, undefined)).toBeNull();
  });

  it('draws body text with color="text.secondary" in the dim text color', () => {
    render(
      <ThemeProvider theme={theme}>
        <Typography variant="body2" color="text.secondary">
          Empty
        </Typography>
        <Typography variant="body2">Value</Typography>
      </ThemeProvider>,
    );
    expect(getComputedStyle(screen.getByText('Empty')).color).toBe(rgb(TEXT.ash));
    expect(getComputedStyle(screen.getByText('Value')).color).not.toBe(rgb(TEXT.ash));
  });
});

describe('Select placeholder', () => {
  it('shows dim placeholder text until an option is picked', async () => {
    const { Select } = await import('../src/kit/controls');
    const opts = [{ value: 'a', label: 'Alpha' }];
    const { rerender } = render(
      <ThemeProvider theme={theme}>
        <Select value="" options={opts} onChange={() => {}} testId="pick" placeholder="Pick one" />
      </ThemeProvider>,
    );
    expect(getComputedStyle(screen.getByTestId('pick-placeholder')).color).toBe(rgb(TEXT.ash));
    rerender(
      <ThemeProvider theme={theme}>
        <Select value="a" options={opts} onChange={() => {}} testId="pick" placeholder="Pick one" />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId('pick-placeholder')).toBeNull();
    expect(screen.getByText('Alpha')).toBeTruthy();
  });
});
