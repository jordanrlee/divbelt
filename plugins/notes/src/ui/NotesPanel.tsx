import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Trunc, usePlugin, usePluginData, useSettings } from '@divbelt/ui';
import { progress } from '../shared/checklist';
import { displayTitle, type DockSide, type Note } from '../shared/types';
import { NoteView } from './NoteView';

const PLUGIN = 'notes';
const HEADER = 32;

/** The active note over the game: text lets clicks through, only checkboxes and the frame take the mouse. */
export function NotesPanel({ close, focusGame }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const { data: note } = usePluginData<Note | null>(PLUGIN, 'active', [], ['changed']);
  const [settings] = useSettings(PLUGIN);
  const size = typeof settings?.textSize === 'number' ? settings.textSize : 15;
  const framed = settings?.showFrame !== false;
  const dock: DockSide = settings?.dock === 'left' ? 'left' : 'right';
  const right = dock === 'right';
  const p = note ? progress(note.body) : { done: 0, total: 0 };

  const toggle = (line: number) => {
    if (!note) return;
    void api.invoke('toggle', note.id, line).finally(focusGame);
  };

  return (
    <Box
      data-testid="notes-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', fontSize: size }}
    >
      {framed && (
        <Box
          data-ek-hit
          data-testid="notes-frame"
          sx={{
            height: HEADER,
            flexShrink: 0,
            display: 'flex',
            flexDirection: right ? 'row-reverse' : 'row',
            alignItems: 'center',
            gap: 1,
            px: 1,
            bgcolor: 'var(--ek-well)',
          }}
        >
          <Box sx={{ flex: 1, minWidth: 0, textAlign: right ? 'right' : 'left' }}>
            <Trunc variant="body2" sx={{ fontWeight: 800 }}>
              {note ? displayTitle(note) : 'Notes'}
            </Trunc>
          </Box>
          <Typography
            variant="caption"
            data-testid="notes-progress"
            sx={{
              width: 44,
              flexShrink: 0,
              textAlign: 'center',
              fontVariantNumeric: 'tabular-nums',
              visibility: p.total > 0 ? 'visible' : 'hidden',
            }}
          >
            {`${p.done}/${p.total}`}
          </Typography>
          <IconAction title="Close" onClick={close} testId="notes-close">
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
      )}
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 1.5, py: 1 }}>
        {!note && (
          <Typography sx={{ fontSize: 'inherit', color: 'text.secondary', textAlign: dock }}>
            No notes yet. Add one on the Notes page.
          </Typography>
        )}
        {note && <NoteView body={note.body} right={right} onToggle={toggle} />}
      </Box>
    </Box>
  );
}
