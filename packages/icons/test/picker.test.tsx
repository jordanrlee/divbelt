// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { CustomIcon, IconUpload } from '@divbelt/plugin-api/ui';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IconPicker, MAX_SHOWN, resetIconStore } from '../src';

const SVG = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=';
const icon = (name: string): CustomIcon => ({ name, src: SVG, addedAt: 1 });

afterEach(() => resetIconStore());

const setup = (mine: CustomIcon[] = []) => {
  const add = vi.fn((files: IconUpload[]) => ({
    added: files.filter((f) => f.fileName.endsWith('.svg')).map((f) => f.fileName.replace(/\.svg$/, '')),
    rejected: files
      .filter((f) => !f.fileName.endsWith('.svg'))
      .map((f) => ({ fileName: f.fileName, reason: 'Use an SVG, PNG or WebP image.' })),
  }));
  const remove = vi.fn();
  const bridge = installFakeBridge({ 'icons:custom': () => mine, 'icons:add': add, 'icons:remove': remove });
  const onPick = vi.fn();
  renderWithTheme(<IconPicker anchor={document.body} onClose={vi.fn()} onPick={onPick} testId="ip" />);
  return { bridge, add, remove, onPick };
};

describe('IconPicker', () => {
  it('shows the picked Material icons first and caps a long list', async () => {
    setup();
    const grid = await screen.findByTestId('ip-grid');
    expect(within(grid).getAllByRole('button')[0]!.getAttribute('aria-label')).toBe('star');
    expect(within(grid).getAllByRole('button')).toHaveLength(MAX_SHOWN);
    expect(screen.getByTestId('ip-footer').textContent).toMatch(
      /^Showing 210 of 2,\d{3}\. Search to find more\.$/,
    );
  });

  it('finds icons by game words and by name, and loads lazy ones', async () => {
    const { onPick } = setup();
    fireEvent.change(await screen.findByTestId('ip-search'), { target: { value: 'divine' } });
    fireEvent.click(screen.getByTestId('ip-diamond'));
    expect(onPick).toHaveBeenCalledWith('diamond');
    fireEvent.change(screen.getByTestId('ip-search'), { target: { value: 'pentagon' } });
    expect(screen.getByTestId('ip-footer').textContent).toBe('Material · Apache License 2.0');
    const tile = screen.getByTestId('ip-pentagon');
    await waitFor(() => expect(tile.querySelector('svg')).toBeTruthy());
  });

  it('lists, picks and uploads custom icons', async () => {
    const { bridge, add, onPick } = setup([icon('boss')]);
    fireEvent.click(await screen.findByTestId('ip-pack-custom'));
    const img = (await screen.findByTestId('ip-custom-boss')).querySelector('img')!;
    expect(img.getAttribute('src')).toBe(SVG);
    fireEvent.click(screen.getByTestId('ip-custom-boss'));
    expect(onPick).toHaveBeenCalledWith('custom/boss');

    const files = [
      new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'skull.svg', { type: 'image/svg+xml' }),
      new File(['GIF89a'], 'old.gif', { type: 'image/gif' }),
    ];
    fireEvent.change(screen.getByTestId('ip-file'), { target: { files } });
    await waitFor(() => expect(add).toHaveBeenCalledOnce());
    expect(add.mock.calls[0]![0][0]).toMatchObject({ fileName: 'skull.svg' });
    expect(add.mock.calls[0]![0][0]!.dataUrl).toMatch(/^data:image\/svg\+xml;base64,/);
    expect((await screen.findByTestId('ip-upload-message')).textContent).toBe(
      'Added 1 icon.old.gif: Use an SVG, PNG or WebP image.',
    );
    act(() => bridge.emit('icons:changed', [icon('boss'), icon('skull')]));
    expect(await screen.findByTestId('ip-custom-skull')).toBeTruthy();
  });

  it('deletes a custom icon only on the second click', async () => {
    const { remove } = setup([icon('boss')]);
    fireEvent.click(await screen.findByTestId('ip-pack-custom'));
    const del = await screen.findByTestId('ip-custom-boss-delete');
    fireEvent.click(del);
    expect(remove).not.toHaveBeenCalled();
    expect(del.getAttribute('aria-label')).toBe('Click again to delete boss');
    fireEvent.click(del);
    await waitFor(() => expect(remove).toHaveBeenCalledWith('boss'));
  });

  it('says how to start when there are no custom icons', async () => {
    setup();
    fireEvent.click(await screen.findByTestId('ip-pack-custom'));
    expect(await screen.findByText('No icons yet. Upload your own images.')).toBeTruthy();
  });
});
