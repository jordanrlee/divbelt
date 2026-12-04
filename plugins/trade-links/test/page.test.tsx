// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { LinkList, TradeLink } from '../src/shared/types';
import { LinksPage } from '../src/ui/LinksPage';

const url = (id: string) => `https://www.pathofexile.com/trade2/search/poe2/Standard/${id}`;

const link = (id: number, name: string, over: Partial<TradeLink> = {}): TradeLink => ({
  id,
  name,
  url: url(String(id)),
  spec: null,
  folderId: null,
  favorite: false,
  createdAt: 0,
  usedAt: null,
  ...over,
});

const data = (): LinkList => ({
  folders: [
    { id: 1, name: 'Gear', parentId: null },
    { id: 2, name: 'Boots', parentId: 1 },
    { id: 3, name: 'Maps', parentId: null },
  ],
  links: [
    link(10, 'Fast boots', { folderId: 2, favorite: true }),
    link(11, 'Life rings', { folderId: 1 }),
    link(12, 'Waystones', { folderId: 3 }),
    link(13, 'Loose link'),
  ],
});

const page = { pluginId: 'trade-links', pageId: 'links' };
const names = () =>
  screen.queryAllByTestId('tl-link').map((r) => within(r).getAllByText(/./)[0]!.textContent);

describe('LinksPage', () => {
  it('lists links and filters by folder, favorites and search', async () => {
    installFakeBridge({}, { list: data });
    renderWithTheme(<LinksPage {...page} />);
    expect(await screen.findByText('Fast boots')).toBeTruthy();
    expect(names()).toEqual(['Fast boots', 'Life rings', 'Waystones', 'Loose link']);
    expect(screen.getByText('Gear / Boots, Standard')).toBeTruthy();

    const folders = screen.getByTestId('tl-folders');
    fireEvent.click(within(folders).getByText('Gear'));
    expect(names()).toEqual(['Fast boots', 'Life rings']);
    fireEvent.click(within(folders).getByText('Boots'));
    expect(names()).toEqual(['Fast boots']);
    fireEvent.click(within(folders).getByText('Favorites'));
    expect(names()).toEqual(['Fast boots']);
    fireEvent.click(within(folders).getByText('Not in a folder'));
    expect(names()).toEqual(['Loose link']);

    fireEvent.click(within(folders).getByText('All links'));
    fireEvent.change(screen.getByTestId('tl-search'), { target: { value: 'maps' } });
    expect(names()).toEqual(['Waystones']);
    fireEvent.change(screen.getByTestId('tl-search'), { target: { value: 'zzz' } });
    expect(screen.getByText('No link matches your search.')).toBeTruthy();
  });

  it('toggles favorites and opens links', async () => {
    const update = vi.fn(() => ({ ok: true, value: null }));
    const open = vi.fn(() => ({ ok: true, value: null }));
    installFakeBridge({}, { list: data, 'update-link': update, 'open-link': open });
    renderWithTheme(<LinksPage {...page} />);
    await screen.findByText('Fast boots');
    const rows = screen.getAllByTestId('tl-link');
    expect(within(rows[0]!).getByRole('button', { name: 'Remove from favorites' })).toBeTruthy();
    fireEvent.click(within(rows[1]!).getByRole('button', { name: 'Add to favorites' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith(11, { favorite: true }));
    fireEvent.click(within(rows[2]!).getByTestId('tl-open'));
    await waitFor(() => expect(open).toHaveBeenCalledWith(12));
  });

  it('adds a custom link and shows why one is refused', async () => {
    const add = vi
      .fn()
      .mockReturnValueOnce({ ok: false, error: 'Trade links start with https://www.pathofexile.com/trade2/' })
      .mockReturnValueOnce({ ok: true, value: link(20, 'Rings') });
    installFakeBridge({}, { list: data, 'add-link': add });
    renderWithTheme(<LinksPage {...page} />);
    await screen.findByText('Fast boots');
    fireEvent.click(screen.getByTestId('tl-add'));
    const dialog = await screen.findByTestId('tl-link-dialog');
    fireEvent.change(within(dialog).getByTestId('tl-link-name'), { target: { value: 'Rings' } });
    fireEvent.change(within(dialog).getByTestId('tl-link-url'), { target: { value: 'https://example.com' } });
    fireEvent.click(within(dialog).getByTestId('tl-link-save'));
    expect(await within(dialog).findByText(/Trade links start with/)).toBeTruthy();
    fireEvent.change(within(dialog).getByTestId('tl-link-url'), { target: { value: url('r') } });
    fireEvent.click(within(dialog).getByTestId('tl-link-save'));
    await waitFor(() => expect(screen.queryByTestId('tl-link-dialog')).toBeNull());
    expect(add).toHaveBeenLastCalledWith({ name: 'Rings', url: url('r'), folderId: null });
  });

  it('moves a link and deletes one after asking', async () => {
    const update = vi.fn(() => ({ ok: true, value: null }));
    const del = vi.fn(() => true);
    installFakeBridge({}, { list: data, 'update-link': update, 'delete-link': del });
    renderWithTheme(<LinksPage {...page} />);
    await screen.findByText('Fast boots');
    fireEvent.click(within(screen.getAllByTestId('tl-link')[3]!).getByTestId('tl-move'));
    const move = await screen.findByTestId('tl-move-dialog');
    fireEvent.click(within(move).getByText('Maps'));
    await waitFor(() => expect(update).toHaveBeenCalledWith(13, { folderId: 3 }));

    fireEvent.click(within(screen.getAllByTestId('tl-link')[0]!).getByTestId('tl-delete'));
    fireEvent.click(await screen.findByTestId('tl-confirm'));
    await waitFor(() => expect(del).toHaveBeenCalledWith(10));
  });

  it('closes a dialog with its X and with Escape', async () => {
    installFakeBridge({}, { list: data });
    renderWithTheme(<LinksPage {...page} />);
    await screen.findByText('Fast boots');
    fireEvent.click(screen.getByTestId('tl-add'));
    fireEvent.click(within(await screen.findByTestId('tl-link-dialog')).getByTestId('tl-modal-close'));
    await waitFor(() => expect(screen.queryByTestId('tl-link-dialog')).toBeNull());
    fireEvent.click(screen.getByTestId('tl-folder-add'));
    fireEvent.keyDown(await screen.findByTestId('tl-folder-dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('tl-folder-dialog')).toBeNull());
  });

  it('creates a folder', async () => {
    const add = vi.fn(() => ({ ok: true, value: { id: 4, name: 'Jewels', parentId: null } }));
    installFakeBridge({}, { list: data, 'add-folder': add });
    renderWithTheme(<LinksPage {...page} />);
    await screen.findByText('Fast boots');
    fireEvent.click(screen.getByTestId('tl-folder-add'));
    const dialog = await screen.findByTestId('tl-folder-dialog');
    fireEvent.change(within(dialog).getByTestId('tl-folder-name'), { target: { value: 'Jewels' } });
    fireEvent.click(within(dialog).getByTestId('tl-folder-save'));
    await waitFor(() => expect(add).toHaveBeenCalledWith('Jewels', null));
  });

  it('imports pasted links and shows what was added and skipped', async () => {
    const importer = vi.fn(() => ({
      ok: true,
      value: {
        added: [{ name: 'Rings', url: url('r') }],
        skipped: [{ name: 'Entry 2', reason: 'It has no link.' }],
      },
    }));
    installFakeBridge({}, { list: data, import: importer });
    renderWithTheme(<LinksPage {...page} />);
    await screen.findByText('Fast boots');
    fireEvent.click(screen.getByTestId('tl-import'));
    const dialog = await screen.findByTestId('tl-import-dialog');
    fireEvent.change(within(dialog).getByTestId('tl-import-text'), {
      target: { value: '[{"name":"Rings"}]' },
    });
    fireEvent.click(within(dialog).getByTestId('tl-import-run'));
    await waitFor(() => expect(importer).toHaveBeenCalledWith('[{"name":"Rings"}]'));
    expect(await within(dialog).findByText('Added 1')).toBeTruthy();
    expect(within(dialog).getByText('Skipped 1')).toBeTruthy();
    expect(within(dialog).getByText('Entry 2: It has no link.')).toBeTruthy();
  });

  it('shows the export text and copies it', async () => {
    const copy = vi.fn();
    installFakeBridge({}, { list: data, export: () => '{"links":[]}', 'copy-export': copy });
    renderWithTheme(<LinksPage {...page} />);
    await screen.findByText('Fast boots');
    fireEvent.click(screen.getByTestId('tl-export'));
    const dialog = await screen.findByTestId('tl-export-dialog');
    await waitFor(() =>
      expect((within(dialog).getByTestId('tl-export-text') as HTMLTextAreaElement).value).toBe(
        '{"links":[]}',
      ),
    );
    fireEvent.click(within(dialog).getByTestId('tl-export-copy'));
    expect(await within(dialog).findByText('Copied')).toBeTruthy();
    expect(copy).toHaveBeenCalledOnce();
  });
});
