import AddRounded from '@mui/icons-material/AddRounded';
import CreateNewFolderRounded from '@mui/icons-material/CreateNewFolderRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DriveFileMoveRounded from '@mui/icons-material/DriveFileMoveRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import FileDownloadRounded from '@mui/icons-material/FileDownloadRounded';
import FileUploadRounded from '@mui/icons-material/FileUploadRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import StarBorderRounded from '@mui/icons-material/StarBorderRounded';
import StarRounded from '@mui/icons-material/StarRounded';
import { Box, Button, ButtonBase, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Empty, IconAction, Label, Page, TextInput, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useMemo, useState, type ReactNode } from 'react';
import { folderScope, folderTree } from '../shared/folders';
import type { Folder, LinkList, Outcome, TradeLink } from '../shared/types';
import { linkLeague } from '../shared/url';
import { ConfirmDialog, ExportDialog, FolderDialog, ImportDialog, LinkDialog, MoveDialog } from './dialogs';
import { Note } from './Modal';
import { PLUGIN } from './plugin';

/** Which links the list shows: everything, favorites, links outside folders, or one folder. */
type View = 'all' | 'favorites' | 'loose' | number;

type DialogState =
  | { kind: 'link'; link: TradeLink | null }
  | { kind: 'move'; link: TradeLink }
  | { kind: 'delete-link'; link: TradeLink }
  | { kind: 'folder'; folder: Folder | null; parentId: number | null }
  | { kind: 'delete-folder'; folder: Folder }
  | { kind: 'import' }
  | { kind: 'export' };

const LIST_HEIGHT = 'max(360px, calc(100vh - 220px))';

/** The app page: folders on the left, the links of the chosen folder on the right. */
export function LinksPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const list = usePluginData<LinkList>(PLUGIN, 'list', [], ['changed']);
  const [view, setView] = useState<View>('all');
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const folders = useMemo(() => list.data?.folders ?? [], [list.data]);
  const links = useMemo(() => list.data?.links ?? [], [list.data]);
  const tree = useMemo(() => folderTree(folders), [folders]);
  const paths = useMemo(() => new Map(tree.map((e) => [e.folder.id, e.path])), [tree]);
  const current = typeof view === 'number' ? (folders.find((f) => f.id === view) ?? null) : null;
  const activeView: View = typeof view === 'number' && !current ? 'all' : view;

  const inView = (v: View) => {
    if (v === 'all') return links;
    if (v === 'favorites') return links.filter((l) => l.favorite);
    if (v === 'loose') return links.filter((l) => l.folderId === null);
    const scope = folderScope(folders, v);
    return links.filter((l) => l.folderId !== null && scope.has(l.folderId));
  };
  const q = query.trim().toLowerCase();
  const shown = inView(activeView).filter(
    (l) =>
      !q ||
      l.name.toLowerCase().includes(q) ||
      l.url.toLowerCase().includes(q) ||
      (l.folderId !== null && (paths.get(l.folderId) ?? '').toLowerCase().includes(q)),
  );

  const run = async (p: Promise<unknown>) => {
    const out = (await p) as Outcome<unknown> | boolean | undefined;
    setError(typeof out === 'object' && out && !out.ok ? out.error : null);
  };
  const close = () => setDialog(null);

  return (
    <Page
      title="Trade links"
      sub="Trade searches you saved, sorted into folders"
      actions={
        <>
          <IconAction title="Import links" onClick={() => setDialog({ kind: 'import' })} testId="tl-import">
            <FileUploadRounded fontSize="small" />
          </IconAction>
          <IconAction title="Export links" onClick={() => setDialog({ kind: 'export' })} testId="tl-export">
            <FileDownloadRounded fontSize="small" />
          </IconAction>
          <Button
            variant="contained"
            startIcon={<AddRounded />}
            onClick={() => setDialog({ kind: 'link', link: null })}
            data-testid="tl-add"
          >
            Add link
          </Button>
        </>
      }
    >
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '260px 1fr' }, gap: 2 }}>
        <Box
          component="nav"
          aria-label="Folders"
          sx={{
            bgcolor: 'background.paper',
            borderRadius: 'var(--ek-r-panel)',
            p: 1.5,
            height: LIST_HEIGHT,
            overflowY: 'auto',
          }}
          data-testid="tl-folders"
        >
          <NavRow
            label="All links"
            count={links.length}
            selected={activeView === 'all'}
            onClick={() => setView('all')}
          />
          <NavRow
            label="Favorites"
            count={inView('favorites').length}
            selected={activeView === 'favorites'}
            onClick={() => setView('favorites')}
          />
          <NavRow
            label="Not in a folder"
            count={inView('loose').length}
            selected={activeView === 'loose'}
            onClick={() => setView('loose')}
          />
          <Box sx={{ display: 'flex', alignItems: 'center', mt: 1.5, pl: 1.5, height: 36 }}>
            <Box sx={{ flex: 1 }}>
              <Label>Folders</Label>
            </Box>
            <IconAction
              title="New folder"
              onClick={() => setDialog({ kind: 'folder', folder: null, parentId: null })}
              testId="tl-folder-add"
            >
              <CreateNewFolderRounded fontSize="small" />
            </IconAction>
          </Box>
          {tree.length === 0 && (
            <Typography variant="caption" component="div" sx={{ px: 1.5, color: 'text.secondary' }}>
              No folders yet
            </Typography>
          )}
          {tree.map((e) => (
            <NavRow
              key={e.folder.id}
              label={e.folder.name}
              depth={e.depth}
              count={inView(e.folder.id).length}
              selected={activeView === e.folder.id}
              onClick={() => setView(e.folder.id)}
              testId="tl-folder"
              actions={
                <>
                  <Box sx={{ visibility: e.depth === 0 ? 'visible' : 'hidden' }}>
                    <IconAction
                      title="New subfolder"
                      disabled={e.depth !== 0}
                      onClick={() => setDialog({ kind: 'folder', folder: null, parentId: e.folder.id })}
                    >
                      <AddRounded fontSize="small" />
                    </IconAction>
                  </Box>
                  <IconAction
                    title="Rename folder"
                    onClick={() => setDialog({ kind: 'folder', folder: e.folder, parentId: null })}
                  >
                    <EditRounded fontSize="small" />
                  </IconAction>
                  <IconAction
                    title="Delete folder"
                    onClick={() => setDialog({ kind: 'delete-folder', folder: e.folder })}
                  >
                    <DeleteOutlineRounded fontSize="small" />
                  </IconAction>
                </>
              }
            />
          ))}
        </Box>

        <Box
          sx={{
            bgcolor: 'background.paper',
            borderRadius: 'var(--ek-r-panel)',
            p: 2,
            height: LIST_HEIGHT,
            display: 'flex',
            flexDirection: 'column',
            gap: 1.5,
            minWidth: 0,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="h3">{viewTitle(activeView, current, paths)}</Trunc>
            </Box>
            <TextInput
              value={query}
              onChange={setQuery}
              placeholder="Search links"
              width={260}
              testId="tl-search"
            />
          </Box>
          <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }} data-testid="tl-links">
            {list.data && shown.length === 0 && (
              <Empty>
                {links.length === 0
                  ? 'No links yet. Add one by hand, import a list, or hover an item in the game and press the save hotkey (Ctrl+Shift+L by default).'
                  : q
                    ? 'No link matches your search.'
                    : 'No links here yet.'}
              </Empty>
            )}
            {shown.map((l) => (
              <LinkRow
                key={l.id}
                link={l}
                folder={l.folderId !== null ? (paths.get(l.folderId) ?? null) : null}
                onFavorite={() => void run(api.invoke('update-link', l.id, { favorite: !l.favorite }))}
                onOpen={() => void run(api.invoke('open-link', l.id))}
                onEdit={() => setDialog({ kind: 'link', link: l })}
                onMove={() => setDialog({ kind: 'move', link: l })}
                onDelete={() => setDialog({ kind: 'delete-link', link: l })}
              />
            ))}
          </Box>
          <Note text={error ?? list.error} testId="tl-page-error" />
        </Box>
      </Box>

      {dialog?.kind === 'link' && (
        <LinkDialog
          link={dialog.link}
          folders={folders}
          folderId={typeof activeView === 'number' ? activeView : null}
          onClose={close}
        />
      )}
      {dialog?.kind === 'move' && <MoveDialog link={dialog.link} folders={folders} onClose={close} />}
      {dialog?.kind === 'folder' && (
        <FolderDialog folder={dialog.folder} folders={folders} parentId={dialog.parentId} onClose={close} />
      )}
      {dialog?.kind === 'delete-link' && (
        <ConfirmDialog
          title="Delete link"
          text={`Delete "${dialog.link.name}"? This cannot be undone.`}
          action="Delete"
          onConfirm={() => void run(api.invoke('delete-link', dialog.link.id))}
          onClose={close}
        />
      )}
      {dialog?.kind === 'delete-folder' && (
        <ConfirmDialog
          title="Delete folder"
          text={`Delete "${dialog.folder.name}" and its subfolders? Their links stay and move up one level.`}
          action="Delete"
          onConfirm={() => {
            if (view === dialog.folder.id) setView('all');
            void run(api.invoke('delete-folder', dialog.folder.id));
          }}
          onClose={close}
        />
      )}
      {dialog?.kind === 'import' && <ImportDialog onClose={close} />}
      {dialog?.kind === 'export' && <ExportDialog onClose={close} />}
    </Page>
  );
}

const viewTitle = (v: View, folder: Folder | null, paths: Map<number, string>): string =>
  v === 'all'
    ? 'All links'
    : v === 'favorites'
      ? 'Favorites'
      : v === 'loose'
        ? 'Not in a folder'
        : (paths.get(folder!.id) ?? '');

/** One entry of the folder list; its actions show on hover and keep their slots. */
function NavRow({
  label,
  count,
  selected,
  onClick,
  depth = 0,
  actions,
  testId,
}: {
  label: string;
  count: number;
  selected: boolean;
  onClick: () => void;
  depth?: number;
  actions?: ReactNode;
  testId?: string;
}) {
  return (
    <Box
      data-testid={testId}
      sx={{
        display: 'flex',
        alignItems: 'center',
        height: 40,
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-obs2)' },
        '& .tl-nav-actions': { visibility: 'hidden' },
        '&:hover .tl-nav-actions, &:focus-within .tl-nav-actions': { visibility: 'visible' },
      }}
    >
      <ButtonBase
        onClick={onClick}
        aria-current={selected ? 'true' : undefined}
        sx={{
          flex: 1,
          minWidth: 0,
          height: '100%',
          justifyContent: 'flex-start',
          gap: 1,
          pl: 1.5 + depth * 2,
          pr: 1,
          borderRadius: 'var(--ek-r-inner)',
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
          <Trunc
            variant="body2"
            sx={{ fontWeight: selected ? 700 : 400 }}
            color={selected ? 'text.primary' : undefined}
          >
            {label}
          </Trunc>
        </Box>
        <Typography
          variant="caption"
          sx={{
            width: 32,
            textAlign: 'right',
            fontVariantNumeric: 'tabular-nums',
            color: 'text.secondary',
            flexShrink: 0,
          }}
        >
          {count}
        </Typography>
      </ButtonBase>
      {actions && (
        <Box className="tl-nav-actions" sx={{ display: 'flex', flexShrink: 0, pr: 0.5 }}>
          {actions}
        </Box>
      )}
    </Box>
  );
}

/** One saved link: favorite star, name with folder and league, and its actions. */
function LinkRow({
  link,
  folder,
  onFavorite,
  onOpen,
  onEdit,
  onMove,
  onDelete,
}: {
  link: TradeLink;
  folder: string | null;
  onFavorite: () => void;
  onOpen: () => void;
  onEdit: () => void;
  onMove: () => void;
  onDelete: () => void;
}) {
  const detail = [folder, linkLeague(link.url), link.spec ? 'From an item' : null].filter(Boolean).join(', ');
  return (
    <Box
      data-testid="tl-link"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        height: 52,
        px: 0.5,
        borderRadius: 'var(--ek-r-inner)',
        '&:hover': { bgcolor: 'var(--ek-obs2)' },
      }}
    >
      <IconAction
        title={link.favorite ? 'Remove from favorites' : 'Add to favorites'}
        onClick={onFavorite}
        testId="tl-star"
      >
        {link.favorite ? (
          <StarRounded fontSize="small" sx={{ color: 'var(--ek-warn)' }} />
        ) : (
          <StarBorderRounded fontSize="small" />
        )}
      </IconAction>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" sx={{ fontWeight: 700 }}>
          {link.name}
        </Trunc>
        <Trunc variant="caption" color="text.secondary">
          {detail}
        </Trunc>
      </Box>
      <IconAction title="Open on trade site" onClick={onOpen} testId="tl-open">
        <OpenInNewRounded fontSize="small" />
      </IconAction>
      <IconAction title="Edit" onClick={onEdit} testId="tl-edit">
        <EditRounded fontSize="small" />
      </IconAction>
      <IconAction title="Move to folder" onClick={onMove} testId="tl-move">
        <DriveFileMoveRounded fontSize="small" />
      </IconAction>
      <IconAction title="Delete" onClick={onDelete} testId="tl-delete">
        <DeleteOutlineRounded fontSize="small" />
      </IconAction>
    </Box>
  );
}
