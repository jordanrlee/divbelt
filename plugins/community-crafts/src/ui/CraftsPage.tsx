import AddRounded from '@mui/icons-material/AddRounded';
import FileUploadRounded from '@mui/icons-material/FileUploadRounded';
import StarRounded from '@mui/icons-material/StarRounded';
import { Box, ButtonBase, Snackbar, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  Empty,
  IconAction,
  Page,
  Select,
  TextInput,
  Trunc,
  usePlugin,
  usePluginData,
} from '@divbelt/ui';
import { useMemo, useState } from 'react';
import { allTags, queryLibrary } from '../shared/library';
import { SORT_OPTIONS, type Craft, type SortKey } from '../shared/types';
import { CraftDetail } from './CraftDetail';
import { CraftEditor } from './CraftEditor';
import { ExportDialog, ImportDialog } from './FileDialogs';
import { ConfirmDialog, errorText, PLUGIN, stepsText } from './parts';

const LIST_HEIGHT = 560;
const ROW = 56;

/** The craft library: search, tag filter and sort on the left, the picked craft on the right. */
export function CraftsPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<Craft[]>(PLUGIN, 'list', [], ['changed']);
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState<SortKey>('updated');
  const [picked, setPicked] = useState<number | null>(null);
  const [editing, setEditing] = useState<{ craft: Craft | null } | null>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState<Craft | null>(null);
  const [deleting, setDeleting] = useState<Craft | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const crafts = useMemo(() => data ?? [], [data]);
  const tags = useMemo(() => allTags(crafts), [crafts]);
  const shown = useMemo(() => queryLibrary(crafts, { search, tag, sort }), [crafts, search, tag, sort]);
  const selected = shown.find((c) => c.id === picked) ?? shown[0] ?? null;

  const run = (p: Promise<unknown>, done?: string) =>
    void p.then(
      () => done && setToast(done),
      (e: unknown) => setToast(errorText(e)),
    );

  return (
    <Page
      title="Community crafts"
      sub="Keep crafts as files, share them, and replay them step by step over the game"
      actions={
        <>
          <IconAction title="Import crafts" onClick={() => setImporting(true)} testId="cc-import-open">
            <FileUploadRounded fontSize="small" />
          </IconAction>
          <IconAction title="New craft" onClick={() => setEditing({ craft: null })} testId="cc-new">
            <AddRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', md: '360px minmax(0, 1fr)' },
          alignItems: 'start',
        }}
      >
        <Card title="Library" count={crafts.length}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 1.5 }}>
            <TextInput
              value={search}
              onChange={setSearch}
              placeholder="Search title, author, base, mod or tag"
              width="100%"
              testId="cc-search"
            />
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
              <Select
                value={tag}
                options={[{ value: '', label: 'All tags' }, ...tags.map((t) => ({ value: t, label: t }))]}
                onChange={setTag}
                width="100%"
                testId="cc-tag"
              />
              <Select
                value={sort}
                options={SORT_OPTIONS}
                onChange={(v) => setSort(v as SortKey)}
                width="100%"
                testId="cc-sort"
              />
            </Box>
          </Box>
          <Box sx={{ height: LIST_HEIGHT, overflowY: 'auto' }} data-testid="cc-list">
            {data && crafts.length === 0 && (
              <Empty>No crafts yet. Import a file or add one with the plus button.</Empty>
            )}
            {data && crafts.length > 0 && shown.length === 0 && <Empty>No craft matches the search.</Empty>}
            {shown.map((c) => (
              <CraftRow
                key={c.id}
                craft={c}
                selected={c.id === selected?.id}
                onPick={() => setPicked(c.id)}
              />
            ))}
          </Box>
        </Card>
        {selected ? (
          <CraftDetail
            key={selected.id}
            craft={selected}
            onReplay={() => run(api.invoke('start-replay', selected.id), 'Replay opened over the game')}
            onEdit={() => setEditing({ craft: selected })}
            onDuplicate={() =>
              void api.invoke<Craft | null>('duplicate', selected.id).then(
                (c) => c && setPicked(c.id),
                (e: unknown) => setToast(errorText(e)),
              )
            }
            onExport={() => setExporting(selected)}
            onCopy={() => run(api.invoke('copy', selected.id), 'Craft copied as JSON')}
            onDelete={() => setDeleting(selected)}
            onRate={(r) => run(api.invoke('rate', selected.id, r))}
          />
        ) : (
          <Card title="Craft" hint="Pick a craft in the library">
            <Empty>Nothing to show.</Empty>
          </Card>
        )}
      </Box>
      <CraftEditor
        open={editing !== null}
        editing={editing?.craft ?? null}
        onClose={() => setEditing(null)}
        onSaved={(c) => {
          setEditing(null);
          setPicked(c.id);
        }}
      />
      <ImportDialog open={importing} onClose={() => setImporting(false)} onImported={(id) => setPicked(id)} />
      <ExportDialog craft={exporting} onClose={() => setExporting(null)} />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete craft"
        text={deleting ? `Delete "${deleting.title}" from the library?` : ''}
        action="Delete"
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) run(api.invoke('delete', deleting.id));
          setDeleting(null);
        }}
      />
      <Snackbar
        open={toast !== null}
        autoHideDuration={2500}
        onClose={() => setToast(null)}
        message={toast ?? ''}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Page>
  );
}

function CraftRow({ craft, selected, onPick }: { craft: Craft; selected: boolean; onPick: () => void }) {
  return (
    <ButtonBase
      onClick={onPick}
      aria-label={craft.title}
      data-testid={`cc-row-${craft.id}`}
      sx={{
        width: '100%',
        height: ROW,
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        px: 1.5,
        borderRadius: 'var(--ek-r-inner)',
        textAlign: 'left',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-well)' },
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc
          variant="body2"
          color={selected ? 'text.primary' : 'text.secondary'}
          sx={{ fontWeight: selected ? 800 : 600 }}
        >
          {craft.title}
        </Trunc>
        <Trunc variant="caption" color="text.secondary">
          {`${craft.target.base} · ${stepsText(craft.steps.length)}`}
        </Trunc>
      </Box>
      <Box
        title={craft.rating ? `Your rating: ${craft.rating} of 5` : undefined}
        sx={{
          width: 36,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: 0.25,
          visibility: craft.rating ? 'visible' : 'hidden',
        }}
      >
        <Typography variant="caption" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
          {craft.rating ?? 0}
        </Typography>
        <StarRounded sx={{ fontSize: 14, color: 'var(--ek-item-currency)' }} />
      </Box>
    </ButtonBase>
  );
}
