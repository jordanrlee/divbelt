import CloseRounded from '@mui/icons-material/CloseRounded';
import CheckBoxOutlineBlankRounded from '@mui/icons-material/CheckBoxOutlineBlankRounded';
import CheckBoxRounded from '@mui/icons-material/CheckBoxRounded';
import ContentPasteRounded from '@mui/icons-material/ContentPasteRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DeleteSweepRounded from '@mui/icons-material/DeleteSweepRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import SaveRounded from '@mui/icons-material/SaveRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import { Box, Button, ButtonBase, Dialog, InputBase, TextField, Tooltip, Typography } from '@mui/material';
import type { CurrencyUnit } from '@divbelt/economy';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  Empty,
  IconAction,
  matchesSearch,
  Page,
  SearchField,
  Select,
  Trunc,
  usePlugin,
  usePluginData,
} from '@divbelt/ui';
import { useState } from 'react';
import { dateTime, pricesText } from '../shared/format';
import { clampCount, rowValue } from '../shared/scan';
import type {
  LastAdd,
  Rates,
  ScanItem,
  ScanView,
  Snapshot,
  SnapshotSummary,
  StashView,
} from '../shared/types';
import { BuildGearCard } from './BuildGearCard';
import { HistoryChart } from './HistoryChart';
import { CountText, ItemLine, plural, PLUGIN, useNow, Value } from './parts';

const LIST_HEIGHT = 400;
const SNAP_HEIGHT = 320;
const ROW = 40;
const COUNT_W = 72;
const EACH_W = 84;
const VALUE_W = 96;
const ACTION_W = 34;

const SEARCH_W = 200;
const NO_MATCH = 'Nothing matches the search.';

const itemMatches = (query: string) => (it: ScanItem) => matchesSearch(query, it.name, it.baseType);

const dialogPaper = { paper: { sx: { borderRadius: 'var(--ek-r-panel)', p: 2.5 } } };

/** The Inventory value page: the current scan, adding item text, value history and saved snapshots. */
export function InventoryPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const scan = usePluginData<ScanView>(PLUGIN, 'state', [], ['scan']);
  const [confirm, setConfirm] = useState<
    { kind: 'clear' } | { kind: 'snapshot'; snap: SnapshotSummary } | null
  >(null);
  const [saveMsg, setSaveMsg] = useState('');
  const v = scan.data;
  const now = useNow();

  const saveSnapshot = () =>
    void api.invoke<SnapshotSummary | null>('save-snapshot').then(
      (s) => setSaveMsg(s ? `Saved a snapshot of ${s.rows} rows.` : 'Add items before you save a snapshot.'),
      (e: unknown) => setSaveMsg(e instanceof Error ? e.message : String(e)),
    );

  const onConfirm = () => {
    if (confirm?.kind === 'clear') void api.invoke('clear');
    if (confirm?.kind === 'snapshot') void api.invoke('delete-snapshot', confirm.snap.id);
    setConfirm(null);
  };

  return (
    <Page
      title="Inventory value"
      sub={
        v
          ? pricesText(v.league, v.prices, now)
          : scan.error
            ? `The scan could not be loaded: ${scan.error}`
            : 'Loading'
      }
      actions={
        <>
          <IconAction
            title="Refresh prices"
            onClick={() => void api.invoke('refresh-prices')}
            testId="inventory-refresh"
          >
            <RefreshRounded fontSize="small" />
          </IconAction>
          <IconAction title="Show or hide the overlay panel" onClick={() => void api.invoke('toggle-panel')}>
            <VisibilityRounded fontSize="small" />
          </IconAction>
          <Button
            variant="contained"
            startIcon={<SaveRounded />}
            disabled={!v || v.items.length === 0}
            onClick={saveSnapshot}
            data-testid="inventory-save"
          >
            Save snapshot
          </Button>
        </>
      }
    >
      <BuildGearCard rates={v?.rates ?? { exalted: 0, chaos: 0 }} unit={v?.unit ?? 'auto'} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' } }}>
        <ScanCard view={v} onClear={() => setConfirm({ kind: 'clear' })} saveMsg={saveMsg} />
        <AddCard last={v?.last ?? null} />
      </Box>
      <StashCard />
      <History
        unit={v?.unit ?? 'auto'}
        league={v?.league ?? null}
        onDelete={(snap) => setConfirm({ kind: 'snapshot', snap })}
      />
      <Dialog open={confirm !== null} onClose={() => setConfirm(null)} slotProps={dialogPaper}>
        <Box sx={{ width: 360 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
            <Typography variant="h3" sx={{ flex: 1 }} noWrap>
              {confirm?.kind === 'clear' ? 'Clear the scan' : 'Delete snapshot'}
            </Typography>
            <IconAction title="Close" onClick={() => setConfirm(null)} testId="inventory-dialog-close">
              <CloseRounded fontSize="small" />
            </IconAction>
          </Box>
          <Trunc color="text.secondary">
            {confirm?.kind === 'clear'
              ? 'Remove every item from the current scan?'
              : confirm?.kind === 'snapshot'
                ? `Delete the snapshot from ${dateTime(confirm.snap.takenAt)} for good?`
                : ''}
          </Trunc>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
            <Button variant="outlined" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button variant="contained" color="error" onClick={onConfirm} data-testid="inventory-confirm">
              {confirm?.kind === 'clear' ? 'Clear' : 'Delete'}
            </Button>
          </Box>
        </Box>
      </Dialog>
    </Page>
  );
}

/** Column heads above an item list, in the same slots as the rows. */
function ListHead({ editable }: { editable: boolean }) {
  const head = (text: string, width: number) => (
    <Typography
      variant="caption"
      color="text.secondary"
      sx={{ width, flexShrink: 0, textAlign: 'right' }}
      noWrap
    >
      {text}
    </Typography>
  );
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 24, px: 1.5 }}>
      <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }} noWrap>
        Item
      </Typography>
      {head('Count', COUNT_W)}
      {head('Each', EACH_W)}
      {head('Value', VALUE_W)}
      {editable && <Box sx={{ width: ACTION_W, flexShrink: 0 }} />}
    </Box>
  );
}

function ItemRow({
  item,
  rates,
  unit,
  onCount,
  onRemove,
}: {
  item: ScanItem;
  rates: Rates;
  unit: CurrencyUnit | 'auto';
  onCount?: (n: number) => void;
  onRemove?: () => void;
}) {
  return (
    <Box
      data-testid={`inventory-row-${item.id}`}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        height: ROW,
        px: 1.5,
        borderRadius: 'var(--ek-r-inner)',
        '&:nth-of-type(odd)': { bgcolor: 'var(--ek-well)' },
      }}
    >
      <ItemLine item={item} />
      {onCount ? (
        <CountInput
          key={`${item.id}-${item.count}`}
          count={item.count}
          label={item.baseType}
          onCommit={onCount}
        />
      ) : (
        <CountText count={item.count} width={COUNT_W} />
      )}
      <Value divine={item.unit} rates={rates} unit={unit} width={EACH_W} />
      <Value divine={item.unit === null ? null : rowValue(item)} rates={rates} unit={unit} width={VALUE_W} />
      {onRemove && (
        <Box sx={{ width: ACTION_W, flexShrink: 0 }}>
          <IconAction title="Remove" onClick={onRemove} testId={`inventory-remove-${item.id}`}>
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
      )}
    </Box>
  );
}

/** A stack count field that commits on Enter or when it loses focus. */
function CountInput({
  count,
  label,
  onCommit,
}: {
  count: number;
  label: string;
  onCommit: (n: number) => void;
}) {
  const [draft, setDraft] = useState(String(count));
  const commit = () => {
    const n = clampCount(Number(draft));
    setDraft(String(n));
    if (n !== count) onCommit(n);
  };
  return (
    <Tooltip title="Stack count">
      <InputBase
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
        inputProps={{ inputMode: 'numeric', 'aria-label': `Count of ${label}` }}
        sx={{
          width: COUNT_W,
          flexShrink: 0,
          height: 28,
          px: 1,
          fontSize: 13,
          bgcolor: 'var(--ek-control)',
          borderRadius: '8px',
          '& input': { textAlign: 'right', p: 0, fontVariantNumeric: 'tabular-nums' },
        }}
      />
    </Tooltip>
  );
}

function ScanCard({
  view,
  onClear,
  saveMsg,
}: {
  view: ScanView | null;
  onClear: () => void;
  saveMsg: string;
}) {
  const api = usePlugin(PLUGIN);
  const [query, setQuery] = useState('');
  const items = view?.items ?? [];
  const shown = items.filter(itemMatches(query));
  const rates = view?.rates ?? { exalted: 0, chaos: 0 };
  const unit = view?.unit ?? 'auto';
  return (
    <Card
      title="Current scan"
      count={items.length}
      hint="Hover an item in the game and press the add hotkey, one item per press"
      testId="inventory-scan"
      actions={
        <>
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Search the scan"
            testId="inventory-search"
            width={SEARCH_W}
          />
          <IconAction
            title="Clear the scan"
            onClick={onClear}
            disabled={items.length === 0}
            testId="inventory-clear"
          >
            <DeleteSweepRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, height: 48 }}>
        <Value
          divine={view?.total ?? 0}
          rates={rates}
          unit={unit}
          width={160}
          size="h2"
          align="left"
          testId="inventory-page-total"
        />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="caption">
            {view
              ? plural(view.count, 'item') +
                (view.unpriced ? `, ${view.unpriced} without a price` : ', all priced')
              : ''}
          </Trunc>
          <Trunc variant="caption">{saveMsg}</Trunc>
        </Box>
      </Box>
      <ListHead editable />
      <Box sx={{ height: LIST_HEIGHT, overflowY: 'auto' }} data-testid="inventory-list">
        {view && items.length === 0 && (
          <Empty>The scan is empty. Add items with the hotkey or paste item text.</Empty>
        )}
        {items.length > 0 && shown.length === 0 && <Empty>{NO_MATCH}</Empty>}
        {shown.map((it) => (
          <ItemRow
            key={it.id}
            item={it}
            rates={rates}
            unit={unit}
            onCount={(n) => void api.invoke('set-count', it.id, n)}
            onRemove={() => void api.invoke('remove', it.id)}
          />
        ))}
      </Box>
    </Card>
  );
}

function AddCard({ last }: { last: LastAdd | null }) {
  const api = usePlugin(PLUGIN);
  const [text, setText] = useState('');
  const add = (method: 'add-text' | 'add-clipboard') =>
    void api.invoke<LastAdd>(method, ...(method === 'add-text' ? [text] : [])).then((r) => {
      if (r.ok && method === 'add-text') setText('');
    });
  return (
    <Card
      title="Add item text"
      hint="Paste text copied from items with Ctrl+C in the game"
      testId="inventory-add"
    >
      <TextField
        multiline
        minRows={12}
        maxRows={12}
        fullWidth
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Item Class: ..."
        slotProps={{ htmlInput: { 'data-testid': 'inventory-paste', spellCheck: false } }}
      />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1.5 }}>
        <Button
          variant="contained"
          disabled={!text.trim()}
          onClick={() => add('add-text')}
          data-testid="inventory-add-text"
        >
          Add
        </Button>
        <Button
          variant="outlined"
          startIcon={<ContentPasteRounded />}
          onClick={() => add('add-clipboard')}
          data-testid="inventory-add-clipboard"
        >
          From clipboard
        </Button>
      </Box>
      <Box sx={{ height: 20, mt: 1 }} data-testid="inventory-last">
        <Trunc variant="caption" color={last && !last.ok ? 'var(--ek-crit)' : 'text.secondary'}>
          {last?.message ?? ''}
        </Trunc>
      </Box>
    </Card>
  );
}

const TAB_LIST_HEIGHT = 240;

/** Stash tabs from the GGG account: sign in, load the tab list, pick tabs and add their items. */
function StashCard() {
  const api = usePlugin(PLUGIN);
  const { data: st } = usePluginData<StashView>(PLUGIN, 'stash', [], ['stash']);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const run = (fn: () => Promise<unknown>) => {
    setBusy(true);
    void fn().finally(() => setBusy(false));
  };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const hint = !st?.available
    ? 'Path of Exile account sign-in is not set up in this build'
    : st.signedIn
      ? `Signed in as ${st.account ?? 'your account'}, ${st.league}`
      : 'Sign in to add the items of your stash tabs';
  return (
    <Card
      title="Stash tabs"
      hint={hint}
      testId="inventory-stash"
      actions={
        st?.available && st.signedIn ? (
          <Button
            variant="text"
            disabled={busy}
            onClick={() => run(() => api.invoke('stash-sign-out'))}
            data-testid="inventory-stash-sign-out"
          >
            Sign out
          </Button>
        ) : undefined
      }
    >
      {!st?.available ? null : !st.signedIn ? (
        <Button
          variant="contained"
          disabled={busy}
          onClick={() => run(() => api.invoke('stash-sign-in'))}
          data-testid="inventory-stash-sign-in"
        >
          Sign in with Path of Exile
        </Button>
      ) : (
        <>
          <Box
            sx={{
              height: TAB_LIST_HEIGHT,
              overflowY: 'auto',
              borderRadius: 'var(--ek-r-inner)',
              bgcolor: 'var(--ek-well)',
            }}
            data-testid="inventory-stash-tabs"
          >
            {st.tabs.length === 0 ? (
              <Empty fill>Load the tab list to pick tabs.</Empty>
            ) : (
              st.tabs.map((t) => {
                const on = picked.includes(t.id);
                return (
                  <ButtonBase
                    key={t.id}
                    onClick={() => toggle(t.id)}
                    role="checkbox"
                    aria-checked={on}
                    data-testid={`inventory-stash-tab-${t.id}`}
                    sx={{
                      width: '100%',
                      height: ROW,
                      px: 1.5,
                      gap: 1,
                      justifyContent: 'flex-start',
                      '&:hover': { bgcolor: 'var(--ek-obs3)' },
                    }}
                  >
                    {on ? (
                      <CheckBoxRounded fontSize="small" />
                    ) : (
                      <CheckBoxOutlineBlankRounded fontSize="small" sx={{ color: 'text.secondary' }} />
                    )}
                    <Trunc variant="body2" sx={{ flex: 1, textAlign: 'left' }}>
                      {t.name}
                    </Trunc>
                  </ButtonBase>
                );
              })
            )}
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1.5 }}>
            <Button
              variant="outlined"
              disabled={busy}
              onClick={() => run(() => api.invoke('stash-tabs'))}
              data-testid="inventory-stash-load"
            >
              Load tabs
            </Button>
            <Button
              variant="contained"
              disabled={busy || picked.length === 0}
              onClick={() => run(() => api.invoke('add-stash-tabs', picked).then(() => setPicked([])))}
              data-testid="inventory-stash-add"
            >
              {picked.length ? `Add ${plural(picked.length, 'tab')}` : 'Add tabs'}
            </Button>
          </Box>
        </>
      )}
      <Box sx={{ height: 20, mt: 1, visibility: st?.error ? 'visible' : 'hidden' }}>
        <Trunc variant="caption" color="var(--ek-crit)">
          {st?.error ?? ' '}
        </Trunc>
      </Box>
    </Card>
  );
}

/** The value chart and the saved snapshots of one league, with one snapshot's items. */
function History({
  unit,
  league,
  onDelete,
}: {
  unit: CurrencyUnit | 'auto';
  league: string | null;
  onDelete: (s: SnapshotSummary) => void;
}) {
  const leagues = usePluginData<string[]>(PLUGIN, 'leagues', [], ['snapshots']);
  const [picked, setPicked] = useState<string | null>(null);
  const shown = picked ?? league ?? '';
  const snaps = usePluginData<SnapshotSummary[]>(PLUGIN, 'snapshots', [shown], ['snapshots']);
  const [sel, setSel] = useState<string | null>(null);
  const list = snaps.data ?? [];
  const selected = list.find((s) => s.id === sel) ?? list[0] ?? null;
  const options = (leagues.data ?? (league ? [league] : [])).map((l) => ({ value: l, label: l }));

  return (
    <>
      <Card
        title="Value history"
        count={list.length}
        hint="Total value of each saved snapshot, in divine orbs"
        testId="inventory-history"
        actions={
          options.length > 0 && (
            <Select
              value={shown}
              options={options}
              onChange={setPicked}
              width={220}
              testId="inventory-league"
            />
          )
        }
      >
        {list.length === 0 ? (
          <Box sx={{ height: 220, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <Empty>No snapshots for this league yet. Save a snapshot to start the history.</Empty>
          </Box>
        ) : (
          <HistoryChart points={[...list].reverse()} unit={unit} />
        )}
      </Card>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '360px 1fr' } }}>
        <Card title="Snapshots" count={list.length}>
          <Box sx={{ height: SNAP_HEIGHT + 24, overflowY: 'auto' }} data-testid="inventory-snapshots">
            {snaps.data && list.length === 0 && <Empty>Nothing saved yet.</Empty>}
            {list.map((s) => (
              <SnapshotRow
                key={s.id}
                snap={s}
                unit={unit}
                selected={s.id === selected?.id}
                onPick={() => setSel(s.id)}
              />
            ))}
          </Box>
        </Card>
        {selected ? (
          <SnapshotCard
            key={selected.id}
            summary={selected}
            unit={unit}
            onDelete={() => onDelete(selected)}
          />
        ) : (
          <Card title="Snapshot" hint="Pick a snapshot to see its items">
            <Box sx={{ height: SNAP_HEIGHT }}>
              <Empty>Nothing to show.</Empty>
            </Box>
          </Card>
        )}
      </Box>
    </>
  );
}

function SnapshotRow({
  snap,
  unit,
  selected,
  onPick,
}: {
  snap: SnapshotSummary;
  unit: CurrencyUnit | 'auto';
  selected: boolean;
  onPick: () => void;
}) {
  return (
    <ButtonBase
      onClick={onPick}
      data-testid={`inventory-snap-${snap.id}`}
      aria-label={`Snapshot from ${dateTime(snap.takenAt)}`}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        width: '100%',
        height: ROW,
        px: 1.5,
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-well)' },
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <Trunc variant="body2" color={selected ? 'text.primary' : 'text.secondary'} sx={{ fontWeight: 700 }}>
          {dateTime(snap.takenAt)}
        </Trunc>
      </Box>
      <Tooltip title="Rows">
        <Typography
          variant="caption"
          sx={{ width: 32, flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
        >
          {snap.rows}
        </Typography>
      </Tooltip>
      <Value divine={snap.total} rates={snap.rates} unit={unit} width={VALUE_W} />
    </ButtonBase>
  );
}

function SnapshotCard({
  summary,
  unit,
  onDelete,
}: {
  summary: SnapshotSummary;
  unit: CurrencyUnit | 'auto';
  onDelete: () => void;
}) {
  const { data } = usePluginData<Snapshot | null>(PLUGIN, 'snapshot', [summary.id], ['snapshots']);
  const [query, setQuery] = useState('');
  const items = data?.items ?? [];
  const shown = items.filter(itemMatches(query));
  return (
    <Card
      title={dateTime(summary.takenAt)}
      hint={
        `${summary.league}, ${plural(summary.count, 'item')}` +
        (summary.unpriced ? `, ${summary.unpriced} without a price` : '') +
        ', at the prices of that time'
      }
      testId="inventory-snapshot"
      actions={
        <>
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Search the items"
            testId="inventory-snap-search"
            width={SEARCH_W}
          />
          <IconAction title="Delete" onClick={onDelete} testId="inventory-snap-delete">
            <DeleteOutlineRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <ListHead editable={false} />
      <Box sx={{ height: SNAP_HEIGHT, overflowY: 'auto' }} data-testid="inventory-snapshot-items">
        {items.length > 0 && shown.length === 0 && <Empty>{NO_MATCH}</Empty>}
        {shown.map((it) => (
          <ItemRow key={it.id} item={it} rates={summary.rates} unit={unit} />
        ))}
      </Box>
    </Card>
  );
}
