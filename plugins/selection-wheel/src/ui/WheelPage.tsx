import AddRounded from '@mui/icons-material/AddRounded';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import LibraryAddRounded from '@mui/icons-material/LibraryAddRounded';
import { Box, Button, ButtonBase, Dialog, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  CardGrid,
  Empty,
  IconAction,
  Page,
  Row,
  Select,
  TextInput,
  Trunc,
  usePlugin,
  usePluginData,
  useSettings,
  type Option,
} from '@divbelt/ui';
import { useState } from 'react';
import {
  addItem,
  addLayout,
  defaultAction,
  deleteLayout,
  displayLabel,
  displayName,
  FIXED_PAGES,
  freshId,
  ICON_NAMES,
  isSafeUrl,
  LABEL_MAX,
  LAYOUT_MAX,
  MAX_ITEMS,
  MIN_ITEMS,
  moveItem,
  NAME_MAX,
  removeItem,
  renameLayout,
  setActive,
  setItems,
  updateItem,
  URL_MAX,
  type ActionKind,
  type Layout,
  type WheelItem,
  type WheelState,
} from '../shared/layouts';
import { PLUGIN } from '../shared/manifest';
import { toolPages, useTools } from './common';
import { ICONS } from './icons';
import { WheelView } from './WheelView';

const ROW = 40;
const FIELD = 240;

interface PanelOption {
  id: string;
  title: string;
  pluginId: string;
}

const KINDS: Option[] = [
  { value: 'panel', label: 'Open a tool panel' },
  { value: 'page', label: 'Open an app page' },
  { value: 'url', label: 'Open a web link' },
];

const ICON_OPTIONS: Option[] = ICON_NAMES.map((n) => ({ value: n, label: ICONS[n].label }));

/** Keeps the current value in a list, under a plain name, when its tool or page is gone. */
const withCurrent = (options: Option[], value: string, missing: string): Option[] =>
  options.some((o) => o.value === value) ? options : [{ value, label: missing }, ...options];

/** The layout editor: pick a layout, edit its slices, and see the wheel as it will look. */
export function WheelPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const loaded = usePluginData<WheelState>(PLUGIN, 'state');
  const panels = usePluginData<PanelOption[]>(PLUGIN, 'panels');
  const tools = useTools();
  const [settings] = useSettings(PLUGIN);
  const [state, setState] = useState<WheelState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slice, setSlice] = useState(0);
  const [confirm, setConfirm] = useState<Layout | null>(null);

  if (!state && loaded.data) setState(loaded.data);

  const commit = (next: WheelState) => {
    setState(next);
    void api.invoke('save', next);
  };

  if (!state)
    return (
      <Page title="Selection wheel" sub="A radial launcher that opens at the mouse cursor">
        <Empty>{loaded.error ? 'The layouts could not load.' : 'Loading layouts'}</Empty>
      </Page>
    );

  const layout =
    state.layouts.find((l) => l.id === editingId) ?? state.layouts.find((l) => l.id === state.activeId)!;
  const items = layout.items;
  const sel = Math.min(slice, items.length - 1);
  const item = items[sel]!;
  const inUse = layout.id === state.activeId;
  const panelList = panels.data ?? [];

  const edit = (next: WheelItem[]) => commit(setItems(state, layout.id, next));
  const patch = (p: Partial<WheelItem>) => edit(updateItem(items, sel, p));
  const move = (i: number, d: -1 | 1) => {
    edit(moveItem(items, i, d));
    if (i === sel) setSlice(Math.max(0, Math.min(items.length - 1, i + d)));
  };
  const newLayout = () => {
    const id = freshId(state, Date.now());
    commit(addLayout(state, id, `Layout ${state.layouts.length + 1}`));
    setEditingId(id);
    setSlice(0);
  };
  const remove = (l: Layout) => {
    setConfirm(null);
    commit(deleteLayout(state, l.id));
    setEditingId(null);
    setSlice(0);
  };

  return (
    <Page
      title="Selection wheel"
      sub="A radial launcher that opens at the mouse cursor"
      actions={
        <>
          <Select
            value={layout.id}
            options={state.layouts.map((l) => ({
              value: l.id,
              label: l.id === state.activeId ? `${displayName(l)} (in use)` : displayName(l),
            }))}
            onChange={(id) => {
              setEditingId(id);
              setSlice(0);
            }}
            testId="wheel-layout"
          />
          <IconAction
            title={inUse ? 'The wheel uses this layout' : 'Use this layout in the wheel'}
            onClick={() => commit(setActive(state, layout.id))}
            testId="wheel-use"
          >
            <CheckCircleRounded fontSize="small" sx={{ color: inUse ? 'text.primary' : 'text.secondary' }} />
          </IconAction>
          <IconAction
            title="Add a layout"
            onClick={newLayout}
            disabled={state.layouts.length >= LAYOUT_MAX}
            testId="wheel-add-layout"
          >
            <LibraryAddRounded fontSize="small" />
          </IconAction>
          <IconAction
            title="Delete this layout"
            onClick={() => setConfirm(layout)}
            disabled={state.layouts.length <= 1}
            testId="wheel-delete-layout"
          >
            <DeleteOutlineRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <CardGrid cols={2}>
        <Card
          title="Slices"
          count={items.length}
          hint="2 to 8 slices; the first one sits at the top"
          testId="wheel-slices"
          actions={
            <IconAction
              title="Add a slice"
              onClick={() => {
                edit(addItem(items));
                setSlice(items.length);
              }}
              disabled={items.length >= MAX_ITEMS}
              testId="wheel-add-slice"
            >
              <AddRounded fontSize="small" />
            </IconAction>
          }
        >
          <Row label="Layout name">
            <TextInput
              value={layout.name}
              onChange={(name) => commit(renameLayout(state, layout.id, name))}
              placeholder="Untitled layout"
              width={FIELD}
              maxLength={NAME_MAX}
              testId="wheel-layout-name"
            />
          </Row>
          <Box sx={{ height: ROW * MAX_ITEMS, overflowY: 'auto', my: 1 }} data-testid="wheel-slice-list">
            {items.map((it, i) => (
              <SliceRow
                key={i}
                index={i}
                item={it}
                selected={i === sel}
                count={items.length}
                onPick={() => setSlice(i)}
                onMove={(d) => move(i, d)}
                onDelete={() => {
                  edit(removeItem(items, i));
                  if (sel >= i && sel > 0) setSlice(sel - 1);
                }}
              />
            ))}
          </Box>
          <SliceEditor
            key={`${layout.id}:${sel}`}
            index={sel}
            item={item}
            panels={panelList}
            pages={[...FIXED_PAGES, ...toolPages(tools)]}
            onPatch={patch}
          />
        </Card>
        <Card title="Preview" hint="Hover to see the fill; click a slice to edit it" testId="wheel-preview">
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }}>
            <WheelView
              items={items}
              iconsOnly={settings?.iconsOnly === true}
              selected={sel}
              onPick={setSlice}
              hub={(hovered) => (
                <Typography
                  noWrap
                  sx={{
                    width: '100%',
                    fontSize: 13,
                    fontWeight: 800,
                    color: hovered ? 'text.primary' : 'text.secondary',
                  }}
                >
                  {hovered ? displayLabel(hovered) : displayName(layout)}
                </Typography>
              )}
            />
          </Box>
        </Card>
      </CardGrid>
      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        slotProps={{ paper: { sx: { borderRadius: 'var(--ek-r-panel)', width: 400, p: 2.5 } } }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Typography variant="h3" sx={{ flex: 1 }}>
            Delete layout
          </Typography>
          <IconAction title="Close" onClick={() => setConfirm(null)}>
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
        <Trunc color="text.secondary">{confirm ? `Delete "${displayName(confirm)}" for good?` : ''}</Trunc>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
          <Button variant="outlined" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => confirm && remove(confirm)}
            data-testid="wheel-confirm-delete"
          >
            Delete
          </Button>
        </Box>
      </Dialog>
    </Page>
  );
}

function SliceRow({
  index,
  item,
  selected,
  count,
  onPick,
  onMove,
  onDelete,
}: {
  index: number;
  item: WheelItem;
  selected: boolean;
  count: number;
  onPick: () => void;
  onMove: (d: -1 | 1) => void;
  onDelete: () => void;
}) {
  const { Icon } = ICONS[item.icon];
  return (
    <Box
      data-testid={`wheel-row-${index + 1}`}
      sx={{
        display: 'flex',
        alignItems: 'center',
        height: ROW,
        pr: 0.5,
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-well)' },
        '&:hover .wheel-row-tools': { visibility: 'visible' },
      }}
    >
      <ButtonBase
        onClick={onPick}
        aria-label={`Slice ${index + 1}: ${displayLabel(item)}`}
        sx={{ flex: 1, minWidth: 0, height: '100%', justifyContent: 'flex-start', gap: 1.25, pl: 1.5 }}
      >
        <Typography
          variant="caption"
          sx={{ width: 14, flexShrink: 0, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
        >
          {index + 1}
        </Typography>
        <Icon fontSize="small" sx={{ flexShrink: 0, color: selected ? 'text.primary' : 'text.secondary' }} />
        <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
          <Trunc
            variant="body2"
            color={selected ? 'text.primary' : 'text.secondary'}
            sx={{ fontWeight: selected ? 800 : 600 }}
          >
            {displayLabel(item)}
          </Trunc>
        </Box>
      </ButtonBase>
      <Box
        className="wheel-row-tools"
        sx={{ display: 'flex', flexShrink: 0, visibility: selected ? 'visible' : 'hidden' }}
      >
        <IconAction
          title="Move up"
          onClick={() => onMove(-1)}
          disabled={index === 0}
          testId={`wheel-up-${index + 1}`}
        >
          <ArrowUpwardRounded fontSize="small" />
        </IconAction>
        <IconAction
          title="Move down"
          onClick={() => onMove(1)}
          disabled={index === count - 1}
          testId={`wheel-down-${index + 1}`}
        >
          <ArrowDownwardRounded fontSize="small" />
        </IconAction>
        <IconAction
          title="Delete slice"
          onClick={onDelete}
          disabled={count <= MIN_ITEMS}
          testId={`wheel-delete-${index + 1}`}
        >
          <DeleteOutlineRounded fontSize="small" />
        </IconAction>
      </Box>
    </Box>
  );
}

/** Edits the label, icon and action of one slice. */
function SliceEditor({
  index,
  item,
  panels,
  pages,
  onPatch,
}: {
  index: number;
  item: WheelItem;
  panels: PanelOption[];
  pages: Option[];
  onPatch: (p: Partial<WheelItem>) => void;
}) {
  const { Icon } = ICONS[item.icon];
  const a = item.action;
  const panelOptions = panels.length
    ? panels.map((p) => ({ value: p.id, label: p.title }))
    : [{ value: '', label: 'No tool panels' }];
  const badUrl = a.kind === 'url' && !isSafeUrl(a.url);
  return (
    <Box data-testid="wheel-editor">
      <Typography variant="caption" component="div" sx={{ color: 'text.secondary', fontWeight: 700, pt: 1 }}>
        {`Slice ${index + 1}`}
      </Typography>
      <Row label="Label" hint="Shown on the slice">
        <TextInput
          value={item.label}
          onChange={(label) => onPatch({ label })}
          placeholder="Untitled"
          width={FIELD}
          maxLength={LABEL_MAX}
          testId="wheel-label"
        />
      </Row>
      <Row label="Icon">
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Icon fontSize="small" sx={{ color: 'text.secondary' }} />
          <Select
            value={item.icon}
            options={ICON_OPTIONS}
            onChange={(v) => onPatch({ icon: v as WheelItem['icon'] })}
            width={FIELD - 28}
            testId="wheel-icon"
          />
        </Box>
      </Row>
      <Row label="Action">
        <Select
          value={a.kind}
          options={KINDS}
          onChange={(k) => onPatch({ action: defaultAction(k as ActionKind, panels[0]?.id ?? null) })}
          width={FIELD}
          testId="wheel-kind"
        />
      </Row>
      {a.kind === 'panel' && (
        <Row label="Panel" hint="Opens over the game">
          <Select
            value={a.panelId}
            options={withCurrent(panelOptions, a.panelId, 'A tool that is off')}
            onChange={(panelId) => onPatch({ action: { kind: 'panel', panelId } })}
            disabled={!panels.length}
            width={FIELD}
            testId="wheel-panel-target"
          />
        </Row>
      )}
      {a.kind === 'page' && (
        <Row label="Page" hint="Shows the app window">
          <Select
            value={a.page}
            options={withCurrent(pages, a.page, 'A page that is gone')}
            onChange={(page) => onPatch({ action: { kind: 'page', page } })}
            width={FIELD}
            testId="wheel-page-target"
          />
        </Row>
      )}
      {a.kind === 'url' && (
        <Row label="Link" hint={badUrl ? 'Use a link that starts with https://' : 'Opens in your browser'}>
          <TextInput
            value={a.url}
            onChange={(url) => onPatch({ action: { kind: 'url', url } })}
            placeholder="https://"
            width={FIELD}
            maxLength={URL_MAX}
            testId="wheel-url"
          />
        </Row>
      )}
    </Box>
  );
}
