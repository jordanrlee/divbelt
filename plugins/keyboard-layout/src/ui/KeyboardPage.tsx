import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import { Box, Button, Dialog, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  Chip,
  Empty,
  IconAction,
  Label,
  matchesSearch,
  Page,
  SearchField,
  Select,
  TextInput,
  Trunc,
  usePlugin,
} from '@divbelt/ui';
import { useState } from 'react';
import {
  ACTION_MAX,
  bindingRows,
  comboId,
  comboLabel,
  keyMap,
  NOTE_MAX,
  rowCombo,
  type BindingRow,
  type GameBinding,
  type KeyboardState,
  type Layer,
} from '../shared/bindings';
import { INPUTS } from '../shared/layout';
import { Diagram, LayerSwitch, Legend, PLUGIN, toolText, useKeyboardState, useToolNames } from './diagram';

const LIST_HEIGHT = 420;
const ROW = 48;

interface Draft {
  key: string;
  layer: Layer;
  action: string;
  note: string;
}

const EMPTY: Draft = { key: '', layer: '', action: '', note: '' };

const KEY_OPTIONS = [
  { value: '', label: 'Pick a key' },
  ...INPUTS.map((i) => ({ value: i.id, label: i.name })),
];

/** The Keyboard page: the diagram, the binding editor and the list of every binding. */
export function KeyboardPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const state = useKeyboardState();
  const names = useToolNames();
  const [layer, setLayer] = useState<Layer>('');
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<GameBinding | null>(null);
  const rows = state ? bindingRows(state) : [];

  const load = (b: GameBinding) => {
    setDraft({ key: b.key, layer: b.layer, action: b.action, note: b.note });
    setEditing(comboId(b.key, b.layer));
  };
  const pick = (key: string) => {
    const found = state?.game.find((g) => g.key === key && g.layer === layer);
    if (found) return load(found);
    setDraft({ ...EMPTY, key, layer });
    setEditing(null);
  };
  const clear = () => {
    setDraft(EMPTY);
    setEditing(null);
  };
  const save = async () => {
    const saved = await api.invoke<GameBinding | null>('save', draft, editing ?? undefined);
    if (saved) load(saved);
  };
  const remove = (b: GameBinding) => {
    setConfirm(null);
    const combo = comboId(b.key, b.layer);
    if (combo === editing) clear();
    void api.invoke('remove', combo);
  };
  const openHotkeys = () => void api.invoke('open-hotkeys');

  return (
    <Page
      title="Keyboard"
      sub="Your game bindings and tool hotkeys on one keyboard and mouse"
      actions={
        <>
          <LayerSwitch value={layer} onChange={setLayer} />
          <IconAction title="Show or hide the keyboard panel" onClick={() => void api.invoke('toggle-panel')}>
            <VisibilityRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <Card
        title="Diagram"
        hint="Click a key to edit its game binding on the shown modifiers"
        actions={<Legend />}
      >
        <Diagram state={state} layer={layer} names={names} picked={draft.key || null} onPick={pick} />
      </Card>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 360px' } }}>
        <BindingList
          rows={rows}
          loaded={state !== null}
          names={names}
          onEdit={load}
          onRemove={setConfirm}
          onOpenHotkeys={openHotkeys}
        />
        <Editor
          draft={draft}
          editing={editing}
          state={state}
          names={names}
          onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
          onSave={() => void save()}
          onClear={clear}
          onRemove={() => {
            const b = state?.game.find((g) => comboId(g.key, g.layer) === editing);
            if (b) setConfirm(b);
          }}
          onOpenHotkeys={openHotkeys}
        />
      </Box>
      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        slotProps={{ paper: { sx: { borderRadius: 'var(--ek-r-panel)', width: 420, p: 2.5 } } }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Typography variant="h3" sx={{ flex: 1 }}>
            Remove binding
          </Typography>
          <IconAction title="Close" onClick={() => setConfirm(null)}>
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
        <Trunc color="text.secondary">
          {confirm ? `Remove "${confirm.action}" from ${comboLabel(confirm.key, confirm.layer)}?` : ''}
        </Trunc>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
          <Button variant="outlined" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => confirm && remove(confirm)}
            data-testid="kb-confirm-remove"
          >
            Remove
          </Button>
        </Box>
      </Dialog>
    </Page>
  );
}

function BindingList({
  rows,
  loaded,
  names,
  onEdit,
  onRemove,
  onOpenHotkeys,
}: {
  rows: BindingRow[];
  loaded: boolean;
  names: Record<string, string>;
  onEdit: (b: GameBinding) => void;
  onRemove: (b: GameBinding) => void;
  onOpenHotkeys: () => void;
}) {
  const [query, setQuery] = useState('');
  const shown = rows.filter((r) =>
    r.kind === 'game'
      ? matchesSearch(query, rowCombo(r), r.binding.action, r.binding.note)
      : matchesSearch(query, rowCombo(r), r.tool.label, names[r.tool.pluginId]),
  );
  return (
    <Card
      title="Bindings"
      count={rows.length}
      hint="Your game bindings and every tool hotkey"
      actions={
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Find a binding"
          testId="kb-search"
          width={200}
        />
      }
    >
      <Box sx={{ height: LIST_HEIGHT, overflowY: 'auto' }} data-testid="kb-list">
        {loaded && rows.length === 0 && (
          <Empty>No bindings yet. Click a key on the diagram to add one.</Empty>
        )}
        {rows.length > 0 && shown.length === 0 && <Empty>Nothing matches the search.</Empty>}
        {shown.map((r) => (
          <Box
            key={`${r.kind}-${r.kind === 'tool' ? r.tool.id : r.combo}`}
            data-testid={r.kind === 'game' ? `kb-row-${r.combo}` : `kb-tool-row-${r.tool.id}`}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              height: ROW,
              px: 1.5,
              borderRadius: 'var(--ek-r-inner)',
              bgcolor: r.conflict ? 'color-mix(in srgb, var(--ek-crit) 12%, transparent)' : 'transparent',
              '&:hover': {
                bgcolor: r.conflict
                  ? 'color-mix(in srgb, var(--ek-crit) 18%, transparent)'
                  : 'var(--ek-well)',
              },
            }}
          >
            <Box sx={{ width: 120, flexShrink: 0 }}>
              <Trunc
                variant="body2"
                color={r.conflict ? 'var(--ek-crit)' : 'text.primary'}
                sx={{ fontWeight: 800 }}
              >
                {rowCombo(r)}
              </Trunc>
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="body2" sx={{ fontWeight: 600 }}>
                {r.kind === 'game' ? r.binding.action : r.tool.label}
              </Trunc>
              {(r.kind === 'tool' || r.binding.note) && (
                <Trunc variant="caption" color="text.secondary">
                  {r.kind === 'game' ? (r.binding.note ?? '') : (names[r.tool.pluginId] ?? 'Tool')}
                </Trunc>
              )}
            </Box>
            <Box sx={{ width: 64, flexShrink: 0, display: 'flex', justifyContent: 'flex-end' }}>
              {r.kind === 'game' ? (
                <Chip>Game</Chip>
              ) : (
                <Chip tone="accent" title={toolText(r.tool, names)}>
                  Tool
                </Chip>
              )}
            </Box>
            <Box sx={{ width: 72, flexShrink: 0, display: 'flex', justifyContent: 'flex-end' }}>
              {r.kind === 'game' ? (
                <>
                  <IconAction title="Edit" onClick={() => onEdit(r.binding)} testId={`kb-edit-${r.combo}`}>
                    <EditRounded fontSize="small" />
                  </IconAction>
                  <IconAction
                    title="Remove"
                    onClick={() => onRemove(r.binding)}
                    testId={`kb-remove-${r.combo}`}
                  >
                    <DeleteOutlineRounded fontSize="small" />
                  </IconAction>
                </>
              ) : (
                <IconAction
                  title="Change in Settings, Hotkeys"
                  onClick={onOpenHotkeys}
                  testId={`kb-hotkeys-${r.tool.id}`}
                >
                  <OpenInNewRounded fontSize="small" />
                </IconAction>
              )}
            </Box>
          </Box>
        ))}
      </Box>
    </Card>
  );
}

/** What else sits on the draft's keys, as one line for the editor. */
function clashLine(
  draft: Draft,
  editing: string | null,
  state: KeyboardState | null,
  names: Record<string, string>,
) {
  if (!state || !draft.key) return null;
  const info = keyMap(state, draft.layer).get(draft.key);
  const tool = info?.tools[0];
  if (tool) return { tone: 'var(--ek-crit)', text: `Same keys as ${toolText(tool, names)}`, tool: true };
  const game = info?.game;
  if (game && comboId(game.key, game.layer) !== editing)
    return { tone: 'var(--ek-warn)', text: `Replaces "${game.action}"`, tool: false };
  return null;
}

function Editor({
  draft,
  editing,
  state,
  names,
  onChange,
  onSave,
  onClear,
  onRemove,
  onOpenHotkeys,
}: {
  draft: Draft;
  editing: string | null;
  state: KeyboardState | null;
  names: Record<string, string>;
  onChange: (patch: Partial<Draft>) => void;
  onSave: () => void;
  onClear: () => void;
  onRemove: () => void;
  onOpenHotkeys: () => void;
}) {
  const clash = clashLine(draft, editing, state, names);
  const ready = draft.key !== '' && draft.action.trim() !== '';
  return (
    <Card
      title={editing ? 'Edit binding' : 'Add binding'}
      hint="What a key does in the game"
      testId="kb-editor"
      actions={
        <Box sx={{ visibility: editing ? 'visible' : 'hidden' }}>
          <IconAction title="Remove" onClick={onRemove} disabled={!editing} testId="kb-editor-remove">
            <DeleteOutlineRounded fontSize="small" />
          </IconAction>
        </Box>
      }
      foot={
        <>
          <Button variant="outlined" onClick={onClear} data-testid="kb-clear">
            Clear
          </Button>
          <Button variant="contained" onClick={onSave} disabled={!ready} data-testid="kb-save">
            Save
          </Button>
        </>
      }
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Box>
          <Label>Key or mouse button</Label>
          <Select
            value={draft.key}
            options={KEY_OPTIONS}
            onChange={(key) => onChange({ key })}
            width={310}
            testId="kb-key"
          />
        </Box>
        <Box>
          <Label>Modifiers</Label>
          <LayerSwitch
            value={draft.layer}
            onChange={(l) => onChange({ layer: l })}
            testPrefix="kb-editor-layer"
          />
        </Box>
        <Box>
          <Label>What it does in the game</Label>
          <TextInput
            value={draft.action}
            onChange={(action) => onChange({ action })}
            placeholder="Such as Flask 1"
            width="100%"
            maxLength={ACTION_MAX}
            testId="kb-action"
            onEnter={() => ready && onSave()}
          />
        </Box>
        <Box>
          <Label>Note</Label>
          <TextInput
            value={draft.note}
            onChange={(note) => onChange({ note })}
            placeholder="Optional"
            width="100%"
            maxLength={NOTE_MAX}
            testId="kb-note"
            onEnter={() => ready && onSave()}
          />
        </Box>
        <Box
          sx={{
            height: 34,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            visibility: clash ? 'visible' : 'hidden',
          }}
          data-testid="kb-clash"
        >
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Trunc variant="caption" color={clash?.tone ?? 'text.secondary'} sx={{ fontWeight: 700 }}>
              {clash?.text ?? 'Nothing else on these keys'}
            </Trunc>
          </Box>
          <Box sx={{ flexShrink: 0, visibility: clash?.tool ? 'visible' : 'hidden' }}>
            <IconAction
              title="Change in Settings, Hotkeys"
              onClick={onOpenHotkeys}
              testId="kb-editor-hotkeys"
            >
              <OpenInNewRounded fontSize="small" />
            </IconAction>
          </Box>
        </Box>
      </Box>
    </Card>
  );
}
