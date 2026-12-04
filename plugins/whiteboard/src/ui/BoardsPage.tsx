import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { Box, Button, Dialog, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, Empty, IconAction, Page, TextInput, Trunc, invoke, usePluginData } from '@divbelt/ui';
import { useRef, useState } from 'react';
import { NAME_MAX, type Board, type BoardSummary } from '../shared/types';
import { boardPng, downloadDataUrl, pngName } from './draw';

const PLUGIN = 'whiteboard';

const call = <T,>(method: string, ...args: unknown[]) =>
  invoke('plugin:invoke', PLUGIN, method, args) as Promise<T>;

const edited = (t: number) =>
  new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** The app page: every saved board with open, rename, export and delete. */
export function BoardsPage(_props: PageProps) {
  const list = usePluginData<BoardSummary[]>(PLUGIN, 'list', [], ['boards']);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [doomed, setDoomed] = useState<BoardSummary | null>(null);
  const cancelled = useRef(false);
  const boards = list.data ?? [];

  const commitRename = (b: BoardSummary) => {
    setEditing(null);
    if (cancelled.current) return;
    if (draft.trim() && draft.trim() !== b.name) void call('rename', b.id, draft).then(list.reload);
  };

  const exportPng = async (b: BoardSummary) => {
    const full = await call<Board | null>('get', b.id);
    const url = full && boardPng(full.strokes);
    if (url) downloadDataUrl(url, pngName(b.name));
  };

  return (
    <Page
      title="Whiteboard"
      sub="Boards you draw on over the game. The last board you used opens with the hotkey."
      actions={
        <Button
          variant="contained"
          startIcon={<AddRounded />}
          onClick={() => void call('create').then(list.reload)}
          data-testid="boards-new"
        >
          New board
        </Button>
      }
    >
      <Card title="Boards" count={boards.length} testId="boards-card">
        {list.data && boards.length === 0 && <Empty>No boards yet. Press New board or the hotkey.</Empty>}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {boards.map((b) => (
            <Box
              key={b.id}
              data-testid={`board-row-${b.name}`}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                height: 56,
                px: 1.5,
                borderRadius: 'var(--ek-r-inner)',
                bgcolor: 'var(--ek-well)',
              }}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                {editing === b.id ? (
                  <Box
                    onBlur={() => commitRename(b)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Escape') return;
                      e.stopPropagation();
                      cancelled.current = true;
                      setEditing(null);
                    }}
                  >
                    <TextInput
                      value={draft}
                      onChange={setDraft}
                      onEnter={() => commitRename(b)}
                      maxLength={NAME_MAX}
                      width="100%"
                      testId="board-name-input"
                    />
                  </Box>
                ) : (
                  <>
                    <Trunc sx={{ fontWeight: 700 }}>{b.name}</Trunc>
                    <Trunc variant="caption">{`${b.strokeCount} ${b.strokeCount === 1 ? 'stroke' : 'strokes'}, edited ${edited(b.updatedAt)}`}</Trunc>
                  </>
                )}
              </Box>
              <IconAction title="Open in the overlay" onClick={() => void call('show', b.id)}>
                <OpenInNewRounded fontSize="small" />
              </IconAction>
              <IconAction
                title="Rename"
                onClick={() => {
                  cancelled.current = false;
                  setDraft(b.name);
                  setEditing(b.id);
                }}
                testId={`board-rename-${b.name}`}
              >
                <EditRounded fontSize="small" />
              </IconAction>
              <IconAction
                title={b.strokeCount ? 'Export as PNG' : 'Nothing to export yet'}
                disabled={b.strokeCount === 0}
                onClick={() => void exportPng(b)}
                testId={`board-export-${b.name}`}
              >
                <DownloadRounded fontSize="small" />
              </IconAction>
              <IconAction title="Delete" onClick={() => setDoomed(b)} testId={`board-delete-${b.name}`}>
                <DeleteOutlineRounded fontSize="small" />
              </IconAction>
            </Box>
          ))}
        </Box>
      </Card>
      <Dialog open={doomed !== null} onClose={() => setDoomed(null)} maxWidth="xs" fullWidth>
        <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography variant="h3" sx={{ flex: 1 }} noWrap>
              Delete this board?
            </Typography>
            <IconAction title="Close" onClick={() => setDoomed(null)}>
              <CloseRounded fontSize="small" />
            </IconAction>
          </Box>
          <Typography variant="body2" color="text.secondary">
            {doomed ? `${doomed.name} and its drawing go away for good.` : ''}
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
            <Button variant="outlined" onClick={() => setDoomed(null)}>
              Keep
            </Button>
            <Button
              variant="contained"
              data-testid="board-delete-confirm"
              onClick={() => {
                const b = doomed;
                setDoomed(null);
                if (b) void call('remove', b.id).then(list.reload);
              }}
            >
              Delete
            </Button>
          </Box>
        </Box>
      </Dialog>
    </Page>
  );
}
