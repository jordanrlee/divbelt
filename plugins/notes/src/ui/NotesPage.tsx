import AddRounded from '@mui/icons-material/AddRounded';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import { Box, Button, ButtonBase, Dialog, Tooltip, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, Empty, IconAction, Page, Select, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import { progress } from '../shared/checklist';
import { displayTitle, type Note, type NotesState } from '../shared/types';
import { Editor } from './Editor';

const PLUGIN = 'notes';
const LIST_HEIGHT = 440;
const ROW = 40;

/** The Notes page: the list of notes, an editor, and which note the overlay shows. */
export function NotesPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<NotesState>(PLUGIN, 'state', [], ['changed']);
  const [picked, setPicked] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<Note | null>(null);
  const notes = data?.notes ?? [];
  const selected = notes.find((n) => n.id === picked) ?? notes[0] ?? null;

  const add = async () => {
    const n = await api.invoke<Note>('create', '');
    setPicked(n.id);
  };
  const remove = (n: Note) => {
    setConfirm(null);
    void api.invoke('delete', n.id);
  };

  return (
    <Page
      title="Notes"
      sub="Notes and checklists to keep over the game"
      actions={
        <>
          <Typography variant="body2" color="text.secondary" noWrap>
            Overlay shows
          </Typography>
          <Select
            value={data?.activeId !== null && data?.activeId !== undefined ? String(data.activeId) : ''}
            options={
              notes.length
                ? notes.map((n) => ({ value: String(n.id), label: displayTitle(n) }))
                : [{ value: '', label: 'No notes yet' }]
            }
            onChange={(v) => void api.invoke('activate', Number(v))}
            disabled={notes.length === 0}
            testId="notes-active"
          />
          <IconAction title="Show or hide the notes panel" onClick={() => void api.invoke('toggle-panel')}>
            <VisibilityRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '300px 1fr' } }}>
        <Card
          title="Notes"
          count={notes.length}
          actions={
            <IconAction title="Add a note" onClick={() => void add()} testId="notes-add">
              <AddRounded fontSize="small" />
            </IconAction>
          }
        >
          <Box sx={{ height: LIST_HEIGHT, overflowY: 'auto' }} data-testid="notes-list">
            {data && notes.length === 0 && <Empty>No notes yet. Add one with the plus button.</Empty>}
            {notes.map((n, i) => (
              <NoteRow
                key={n.id}
                note={n}
                selected={n.id === selected?.id}
                shown={n.id === data?.activeId}
                first={i === 0}
                last={i === notes.length - 1}
                onPick={() => setPicked(n.id)}
                onMove={(d) => void api.invoke('move', n.id, d)}
                onDelete={() => setConfirm(n)}
              />
            ))}
          </Box>
        </Card>
        {selected ? (
          <Editor
            key={selected.id}
            note={selected}
            shown={selected.id === data?.activeId}
            onSave={(patch) => api.invoke('update', selected.id, patch)}
            onShow={() => void api.invoke('activate', selected.id)}
            onDelete={() => setConfirm(selected)}
          />
        ) : (
          <Card title="Editor" hint="Add a note to start writing">
            <Empty>Nothing to edit.</Empty>
          </Card>
        )}
      </Box>
      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        slotProps={{ paper: { sx: { borderRadius: 'var(--ek-r-panel)', width: 400, p: 2.5 } } }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Typography variant="h3" sx={{ flex: 1 }}>
            Delete note
          </Typography>
          <IconAction title="Close" onClick={() => setConfirm(null)}>
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
        <Trunc color="text.secondary">{confirm ? `Delete "${displayTitle(confirm)}" for good?` : ''}</Trunc>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
          <Button variant="outlined" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => confirm && remove(confirm)}
            data-testid="notes-confirm-delete"
          >
            Delete
          </Button>
        </Box>
      </Dialog>
    </Page>
  );
}

function NoteRow({
  note,
  selected,
  shown,
  first,
  last,
  onPick,
  onMove,
  onDelete,
}: {
  note: Note;
  selected: boolean;
  shown: boolean;
  first: boolean;
  last: boolean;
  onPick: () => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
}) {
  const p = progress(note.body);
  return (
    <Box
      data-testid={`notes-row-${note.id}`}
      sx={{
        display: 'flex',
        alignItems: 'center',
        height: ROW,
        pr: 0.5,
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-well)' },
        '&:hover .notes-row-tools': { visibility: 'visible' },
      }}
    >
      <ButtonBase
        onClick={onPick}
        aria-label={displayTitle(note)}
        sx={{ flex: 1, minWidth: 0, height: '100%', justifyContent: 'flex-start', gap: 1, pl: 1.5 }}
      >
        <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
          <Trunc
            variant="body2"
            color={selected ? 'text.primary' : 'text.secondary'}
            sx={{ fontWeight: selected ? 800 : 600 }}
          >
            {displayTitle(note)}
          </Trunc>
        </Box>
        <Typography
          variant="caption"
          sx={{
            width: 40,
            flexShrink: 0,
            textAlign: 'right',
            fontVariantNumeric: 'tabular-nums',
            visibility: p.total > 0 ? 'visible' : 'hidden',
          }}
        >
          {`${p.done}/${p.total}`}
        </Typography>
        <Tooltip title="Shown in the overlay">
          <VisibilityRounded
            fontSize="small"
            data-testid={`notes-shown-${note.id}`}
            sx={{ color: 'text.secondary', flexShrink: 0, visibility: shown ? 'visible' : 'hidden' }}
          />
        </Tooltip>
      </ButtonBase>
      <Box
        className="notes-row-tools"
        sx={{ display: 'flex', flexShrink: 0, visibility: selected ? 'visible' : 'hidden' }}
      >
        <IconAction
          title="Move up"
          onClick={() => onMove(-1)}
          disabled={first}
          testId={`notes-up-${note.id}`}
        >
          <ArrowUpwardRounded fontSize="small" />
        </IconAction>
        <IconAction
          title="Move down"
          onClick={() => onMove(1)}
          disabled={last}
          testId={`notes-down-${note.id}`}
        >
          <ArrowDownwardRounded fontSize="small" />
        </IconAction>
        <IconAction title="Delete" onClick={onDelete} testId={`notes-delete-${note.id}`}>
          <DeleteOutlineRounded fontSize="small" />
        </IconAction>
      </Box>
    </Box>
  );
}
