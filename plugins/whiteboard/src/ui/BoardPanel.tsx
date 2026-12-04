import AddRounded from '@mui/icons-material/AddRounded';
import CreateRounded from '@mui/icons-material/CreateRounded';
import DeleteSweepRounded from '@mui/icons-material/DeleteSweepRounded';
import RedoRounded from '@mui/icons-material/RedoRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Select, invoke, usePluginData, usePluginEvent } from '@divbelt/ui';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  PEN_COLORS,
  PEN_WIDTHS,
  addStroke,
  canRedo,
  canUndo,
  clearStrokes,
  createHistory,
  eraseStrokes,
  redo,
  undo,
  type History,
  type PenColor,
  type Stroke,
} from '../shared/model';
import type { Board, BoardSummary } from '../shared/types';
import { BoardCanvas, type Tool } from './BoardCanvas';
import { COLOR_LABEL, COLOR_VAR, WIDTH_LABEL } from './palette';
import { EraserIcon, ToolButton } from './ToolButton';

const PLUGIN = 'whiteboard';
const SAVE_DELAY = 400;

const call = <T,>(method: string, ...args: unknown[]) =>
  invoke('plugin:invoke', PLUGIN, method, args) as Promise<T>;

/** The whiteboard overlay: a toolbar over a canvas that saves to the open board. */
export function BoardPanel({ close, openCount }: PanelProps) {
  const list = usePluginData<BoardSummary[]>(PLUGIN, 'list', [], ['boards']);
  const [board, setBoard] = useState<{ id: string; name: string } | null>(null);
  const [history, setHistory] = useState<History>(() => createHistory());
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState<PenColor>('bone');
  const [width, setWidth] = useState<number>(PEN_WIDTHS[1]);
  const rootRef = useRef<HTMLDivElement>(null);
  const saved = useRef<readonly Stroke[]>(history.strokes);
  const pending = useRef<{
    id: string;
    strokes: readonly Stroke[];
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);

  const flush = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    void call('save', p.id, p.strokes);
  }, []);

  const load = useCallback(
    (method: 'open' | 'create', arg?: string) => {
      flush();
      void call<Board>(method, arg).then((b) => {
        saved.current = b.strokes;
        setBoard({ id: b.id, name: b.name });
        setHistory(createHistory(b.strokes));
      });
    },
    [flush],
  );

  useEffect(() => {
    load('open');
    return flush;
  }, [load, flush]);

  useEffect(() => {
    rootRef.current?.focus();
  }, [openCount]);

  useEffect(() => {
    if (!board || history.strokes === saved.current) return;
    saved.current = history.strokes;
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { id: board.id, strokes: history.strokes, timer: setTimeout(flush, SAVE_DELAY) };
  }, [board, history.strokes, flush]);

  usePluginEvent<string>(PLUGIN, 'removed', (id) => {
    if (id !== board?.id) return;
    if (pending.current?.id === id) {
      clearTimeout(pending.current.timer);
      pending.current = null;
    }
    load('open');
  });

  usePluginEvent<string>(PLUGIN, 'show', (id) => {
    if (id !== board?.id) load('open', id);
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (!rootRef.current?.contains(e.target as Node)) return;
    const key = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') {
      e.preventDefault();
      flush();
      close();
    } else if (mod && key === 'z') {
      e.preventDefault();
      setHistory(e.shiftKey ? redo : undo);
    } else if (mod && key === 'y') {
      e.preventDefault();
      setHistory(redo);
    }
  };

  const known = list.data ?? [];
  // the current board shows even before the list reloads
  const boards = board && !known.some((b) => b.id === board.id) ? [...known, board] : known;
  const empty = history.strokes.length === 0;

  return (
    <Box
      ref={rootRef}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      data-testid="whiteboard-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', outline: 'none' }}
    >
      <Box
        sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 52, px: 1.5, flexShrink: 0 }}
        data-testid="whiteboard-toolbar"
      >
        <Box sx={{ display: 'flex', gap: 0.5 }}>
          <ToolButton title="Pen" selected={tool === 'pen'} onClick={() => setTool('pen')} testId="tool-pen">
            <CreateRounded fontSize="small" />
          </ToolButton>
          <ToolButton
            title="Eraser"
            selected={tool === 'eraser'}
            onClick={() => setTool('eraser')}
            testId="tool-eraser"
          >
            <EraserIcon fontSize="small" />
          </ToolButton>
        </Box>
        <Box sx={{ display: 'flex', gap: 0.5 }}>
          {PEN_COLORS.map((c) => (
            <ToolButton
              key={c}
              title={COLOR_LABEL[c]}
              selected={color === c}
              onClick={() => {
                setColor(c);
                setTool('pen');
              }}
              testId={`color-${c}`}
            >
              <Box sx={{ width: 16, height: 16, borderRadius: '50%', bgcolor: `var(${COLOR_VAR[c]})` }} />
            </ToolButton>
          ))}
        </Box>
        <Box sx={{ display: 'flex', gap: 0.5 }}>
          {PEN_WIDTHS.map((w) => (
            <ToolButton
              key={w}
              title={WIDTH_LABEL[w] ?? `${w} px`}
              selected={width === w}
              onClick={() => {
                setWidth(w);
                setTool('pen');
              }}
              testId={`width-${w}`}
            >
              <Box sx={{ width: w + 2, height: w + 2, borderRadius: '50%', bgcolor: 'currentColor' }} />
            </ToolButton>
          ))}
        </Box>
        <Box sx={{ display: 'flex', gap: 0.5 }}>
          <ToolButton
            title="Undo (Ctrl+Z)"
            disabled={!canUndo(history)}
            onClick={() => setHistory(undo)}
            testId="whiteboard-undo"
          >
            <UndoRounded fontSize="small" />
          </ToolButton>
          <ToolButton
            title="Redo (Ctrl+Y)"
            disabled={!canRedo(history)}
            onClick={() => setHistory(redo)}
            testId="whiteboard-redo"
          >
            <RedoRounded fontSize="small" />
          </ToolButton>
          <ToolButton
            title="Clear board"
            disabled={empty}
            onClick={() => setHistory(clearStrokes)}
            testId="whiteboard-clear"
          >
            <DeleteSweepRounded fontSize="small" />
          </ToolButton>
        </Box>
        <Box sx={{ flex: 1 }} />
        <Select
          value={board?.id ?? ''}
          options={boards.map((b) => ({ value: b.id, label: b.name }))}
          onChange={(id) => id !== board?.id && load('open', id)}
          width={200}
          testId="whiteboard-board"
        />
        <IconAction title="New board" onClick={() => load('create')} testId="whiteboard-new">
          <AddRounded fontSize="small" />
        </IconAction>
      </Box>
      <Box
        sx={{
          position: 'relative',
          flex: 1,
          minHeight: 0,
          mx: 1.5,
          mb: 1.5,
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-r-inner)',
          overflow: 'hidden',
        }}
      >
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            visibility: empty && board ? 'visible' : 'hidden',
          }}
        >
          Draw with the left mouse button. Escape closes the whiteboard.
        </Typography>
        <BoardCanvas
          strokes={history.strokes}
          tool={tool}
          color={color}
          width={width}
          onStroke={(s) => setHistory((h) => addStroke(h, s))}
          onErase={(ids) => setHistory((h) => eraseStrokes(h, ids))}
          onPointerDown={() => rootRef.current?.focus()}
        />
      </Box>
    </Box>
  );
}
