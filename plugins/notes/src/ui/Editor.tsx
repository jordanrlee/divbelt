import BarChartRounded from '@mui/icons-material/BarChartRounded';
import CheckBoxRounded from '@mui/icons-material/CheckBoxRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import FormatBoldRounded from '@mui/icons-material/FormatBoldRounded';
import FormatColorTextRounded from '@mui/icons-material/FormatColorTextRounded';
import HorizontalRuleRounded from '@mui/icons-material/HorizontalRuleRounded';
import InsertEmoticonRounded from '@mui/icons-material/InsertEmoticonRounded';
import ShowChartRounded from '@mui/icons-material/ShowChartRounded';
import TableChartRounded from '@mui/icons-material/TableChartRounded';
import TitleRounded from '@mui/icons-material/TitleRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import {
  Box,
  ButtonBase,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { Card, ColorPicker, Empty, IconAction, ITEM, TextInput } from '@divbelt/ui';
import { IconPicker } from '@divbelt/icons';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { toggleLine } from '../shared/checklist';
import { BODY_MAX, displayTitle, TITLE_MAX, type Note } from '../shared/types';
import {
  applyEdit,
  CHART_TEMPLATES,
  cycleHeading,
  insertBlock,
  insertInline,
  TABLE_TEMPLATE,
  toggleChecks,
  wrap,
  type ChartKind,
  type TextEdit,
} from './insert';
import { NoteView } from './NoteView';

const SAVE_DELAY = 300;
const ROWS = 16;

type Mode = 'write' | 'preview';
type Draft = { title: string; body: string };

/** Edits one note; saves shortly after typing stops and takes outside changes while nothing is pending. */
export function Editor({
  note,
  shown,
  onSave,
  onShow,
  onDelete,
}: {
  note: Note;
  shown: boolean;
  onSave: (patch: Draft) => Promise<unknown>;
  onShow: () => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({ title: note.title, body: note.body });
  const [seen, setSeen] = useState<Draft>({ title: note.title, body: note.body });
  const [pending, setPending] = useState(false);
  const [mode, setMode] = useState<Mode>('write');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(draft);
  const save = useRef(onSave);
  const area = useRef<HTMLTextAreaElement>(null);
  const select = useRef<[number, number] | null>(null);
  useEffect(() => {
    save.current = onSave;
  });

  if (note.title !== seen.title || note.body !== seen.body) {
    setSeen({ title: note.title, body: note.body });
    if (!pending) setDraft({ title: note.title, body: note.body });
  }

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    void save.current(latest.current).finally(() => {
      if (!timer.current) setPending(false);
    });
  };
  const edit = (patch: Partial<Draft>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setDraft(next);
    setPending(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY);
  };

  useEffect(
    () => () => {
      // saves a pending edit when the editor closes or switches notes
      if (!timer.current) return;
      clearTimeout(timer.current);
      void save.current(latest.current);
    },
    [],
  );

  useLayoutEffect(() => {
    const el = area.current;
    if (!el || !select.current) return;
    el.setSelectionRange(...select.current);
    select.current = null;
  }, [draft.body]);

  /** Applies a toolbar edit through the browser's insert command, so Ctrl+Z undoes it. */
  const apply = (make: (value: string, s: number, e: number) => TextEdit) => {
    const el = area.current;
    if (!el) return;
    const before = el.value;
    const change = make(before, el.selectionStart, el.selectionEnd);
    const want = applyEdit(before, change);
    if (want.length > BODY_MAX) return;
    el.focus();
    el.setSelectionRange(change.from, change.to);
    const inserted =
      typeof document.execCommand === 'function' && document.execCommand('insertText', false, change.text);
    if (inserted && el.value === want) {
      el.setSelectionRange(change.selFrom, change.selTo);
      return;
    }
    select.current = [change.selFrom, change.selTo];
    edit({ body: want });
  };

  const keys = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      apply((v, s, en) => wrap(v, s, en, '**', '**', 'bold text'));
    }
  };

  return (
    <Card
      title={displayTitle(draft)}
      testId="notes-editor"
      actions={
        <>
          <IconAction
            title={shown ? 'Shown in the overlay' : 'Show in the overlay'}
            onClick={onShow}
            testId="notes-show"
          >
            <VisibilityRounded fontSize="small" sx={{ color: shown ? 'text.primary' : 'text.secondary' }} />
          </IconAction>
          <IconAction title="Delete" onClick={onDelete} testId="notes-editor-delete">
            <DeleteOutlineRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <TextInput
          value={draft.title}
          onChange={(title) => edit({ title })}
          placeholder="Title"
          width="100%"
          maxLength={TITLE_MAX}
          testId="notes-title"
        />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 40 }}>
          <Toolbar disabled={mode === 'preview'} apply={apply} refocus={() => area.current?.focus()} />
          <Tabs
            value={mode}
            onChange={(_e, v: Mode) => setMode(v)}
            aria-label="Editor view"
            sx={{ minHeight: 40, ml: 'auto', flexShrink: 0 }}
          >
            <Tab value="write" label="Write" data-testid="notes-mode-write" sx={TAB} />
            <Tab value="preview" label="Preview" data-testid="notes-mode-preview" sx={{ ...TAB, mr: 0 }} />
          </Tabs>
        </Box>
        <Box sx={{ position: 'relative' }}>
          <TextField
            value={draft.body}
            onChange={(e) => edit({ body: e.target.value })}
            onKeyDown={keys}
            placeholder={'Write here.\n- [ ] A checkbox\n- [x] A checked box'}
            multiline
            minRows={ROWS}
            maxRows={ROWS}
            fullWidth
            inputRef={area}
            sx={{ visibility: mode === 'preview' ? 'hidden' : 'visible' }}
            slotProps={{
              htmlInput: { maxLength: BODY_MAX, spellCheck: false, 'data-testid': 'notes-body' },
            }}
          />
          {mode === 'preview' && (
            <Box
              data-testid="notes-preview"
              sx={{
                position: 'absolute',
                inset: 0,
                overflowY: 'auto',
                px: 1.75,
                py: 1.25,
                fontSize: 15,
                borderRadius: 'var(--ek-radius)',
                bgcolor: 'var(--ek-well)',
                border: '1px solid var(--ek-line)',
              }}
            >
              {draft.body.trim() ? (
                <NoteView
                  body={draft.body}
                  interactive
                  onToggle={(line) => edit({ body: toggleLine(latest.current.body, line) })}
                />
              ) : (
                <Empty fill>Nothing to preview yet.</Empty>
              )}
            </Box>
          )}
        </Box>
        <Typography variant="caption" color="text.secondary" data-testid="notes-syntax">
          {'# heading · **bold** · {#E0A030}color{/} · :star: icon · - [ ] checkbox · | table | · --- line'}
        </Typography>
      </Box>
    </Card>
  );
}

const TAB = { minWidth: 0, px: 1, mr: 2 } as const;

/** Insert and format buttons above the note text. */
function Toolbar({
  disabled,
  apply,
  refocus,
}: {
  disabled: boolean;
  apply: (make: (value: string, s: number, e: number) => TextEdit) => void;
  /** Puts the cursor back in the note once a menu has closed. */
  refocus: () => void;
}) {
  const [color, setColor] = useState(ITEM.unique.toUpperCase());
  const [colorAt, setColorAt] = useState<HTMLElement | null>(null);
  const [chartAt, setChartAt] = useState<HTMLElement | null>(null);
  const [iconAt, setIconAt] = useState<HTMLElement | null>(null);

  const chart = (kind: ChartKind) => {
    setChartAt(null);
    apply((v, s, e) => insertBlock(v, s, e, CHART_TEMPLATES[kind]));
  };

  return (
    <Box
      role="toolbar"
      aria-label="Format and insert"
      data-testid="notes-toolbar"
      sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.25, minWidth: 0 }}
    >
      <IconAction
        title="Bold (Ctrl+B)"
        disabled={disabled}
        testId="notes-tool-bold"
        onClick={() => apply((v, s, e) => wrap(v, s, e, '**', '**', 'bold text'))}
      >
        <FormatBoldRounded fontSize="small" />
      </IconAction>
      <IconAction
        title="Heading: click again for a smaller one"
        disabled={disabled}
        testId="notes-tool-heading"
        onClick={() => apply((v, s) => cycleHeading(v, s))}
      >
        <TitleRounded fontSize="small" />
      </IconAction>
      <Tooltip title="Text color">
        <span>
          <ButtonBase
            aria-label="Text color"
            disabled={disabled}
            data-testid="notes-tool-color"
            onClick={(e) => setColorAt(e.currentTarget)}
            sx={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              flexDirection: 'column',
              color: 'text.secondary',
              opacity: disabled ? 0.38 : 1,
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <FormatColorTextRounded sx={{ fontSize: 18 }} />
            <Box sx={{ width: 16, height: 3, borderRadius: 2, bgcolor: color, mt: '1px' }} />
          </ButtonBase>
        </span>
      </Tooltip>
      <Divider />
      <IconAction
        title="Checkbox"
        disabled={disabled}
        testId="notes-tool-check"
        onClick={() => apply((v, s, e) => toggleChecks(v, s, e))}
      >
        <CheckBoxRounded fontSize="small" />
      </IconAction>
      <IconAction
        title="Table"
        disabled={disabled}
        testId="notes-tool-table"
        onClick={() => apply((v, s, e) => insertBlock(v, s, e, TABLE_TEMPLATE))}
      >
        <TableChartRounded fontSize="small" />
      </IconAction>
      <Tooltip title="Chart">
        <span>
          <ButtonBase
            aria-label="Chart"
            aria-haspopup="menu"
            disabled={disabled}
            data-testid="notes-tool-chart"
            onClick={(e) => setChartAt(e.currentTarget)}
            sx={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              color: 'text.secondary',
              opacity: disabled ? 0.38 : 1,
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <BarChartRounded fontSize="small" />
          </ButtonBase>
        </span>
      </Tooltip>
      <Tooltip title="Icon">
        <span>
          <ButtonBase
            aria-label="Icon"
            aria-haspopup="dialog"
            disabled={disabled}
            data-testid="notes-tool-icon"
            onClick={(e) => setIconAt(e.currentTarget)}
            sx={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              color: 'text.secondary',
              opacity: disabled ? 0.38 : 1,
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <InsertEmoticonRounded fontSize="small" />
          </ButtonBase>
        </span>
      </Tooltip>
      <IconAction
        title="Divider line"
        disabled={disabled}
        testId="notes-tool-divider"
        onClick={() => apply((v, s, e) => insertBlock(v, s, e, '---'))}
      >
        <HorizontalRuleRounded fontSize="small" />
      </IconAction>

      <ColorPicker
        anchor={colorAt}
        open={colorAt !== null}
        value={color}
        title="Text color"
        testId="notes-color"
        onClosed={refocus}
        onClose={() => setColorAt(null)}
        onSave={(hex) => {
          setColor(hex);
          setColorAt(null);
          apply((v, s, e) => wrap(v, s, e, `{${hex}}`, '{/}', 'colored text'));
        }}
      />
      <Menu
        anchorEl={chartAt}
        open={chartAt !== null}
        disableRestoreFocus
        disableEnforceFocus
        slotProps={{ paper: { sx: { mt: 0.75, minWidth: 180 } }, transition: { onExited: refocus } }}
        onClose={() => setChartAt(null)}
      >
        <MenuItem onClick={() => chart('bar')} data-testid="notes-chart-bar">
          <ListItemIcon>
            <BarChartRounded fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="Bar chart" secondary="Compare amounts" />
        </MenuItem>
        <MenuItem onClick={() => chart('line')} data-testid="notes-chart-line">
          <ListItemIcon>
            <ShowChartRounded fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="Line chart" secondary="Change over time" />
        </MenuItem>
      </Menu>
      <IconPicker
        anchor={iconAt}
        testId="notes-icons"
        onClosed={refocus}
        onClose={() => setIconAt(null)}
        onPick={(key) => {
          setIconAt(null);
          apply((_v, s, e) => insertInline(s, e, `:${key}:`));
        }}
      />
    </Box>
  );
}

const Divider = () => <Box sx={{ width: '1px', height: 20, bgcolor: 'var(--ek-line-strong)', mx: 0.5 }} />;
