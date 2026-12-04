import CalculateRounded from '@mui/icons-material/CalculateRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import ContentPasteRounded from '@mui/icons-material/ContentPasteRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import { Box, Button, ButtonBase, Dialog, TextField, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, CardGrid, Chip, Empty, IconAction, Page, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import { classLine, dateTime } from '../shared/stats';
import type { EditPatch } from '../shared/edits';
import type {
  ActionResult,
  ActiveView,
  BuildSummary,
  LiveState,
  PobState,
  SavedBuild,
} from '../shared/types';
import { ChangesCard, ConfigCard, EngineLine, WhatIfCard } from './live';
import { AllStatsCard, EquipmentCard, NotesCard, PLUGIN, SkillsCard, StatGrid } from './parts';

const LIST_H = 296;
const ROW = 52;
const dialogPaper = { paper: { sx: { borderRadius: 'var(--ek-r-panel)', p: 2.5 } } };

type DialogState = { kind: 'rename' | 'delete'; build: BuildSummary } | null;

/** A one-line result under an action; red when it failed; the line is always reserved. */
function Message({ result, testId }: { result: ActionResult | null; testId: string }) {
  return (
    <Box sx={{ height: 20 }} data-testid={testId}>
      <Trunc variant="caption" color={result && !result.ok ? 'var(--ek-crit)' : 'text.secondary'}>
        {result?.message ?? ''}
      </Trunc>
    </Box>
  );
}

/** The Path of Building page: import, saved builds, and the picked build in full. */
export function PobPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const st = usePluginData<PobState>(PLUGIN, 'state', [], ['builds', 'active']);
  const [sel, setSel] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [note, setNote] = useState<ActionResult | null>(null);
  const s = st.data;
  const list = s?.builds ?? [];
  const selectedId = list.some((b) => b.id === sel) ? sel : (s?.activeId ?? list[0]?.id ?? null);
  const full = usePluginData<SavedBuild | null>(PLUGIN, 'build', [selectedId], ['builds']);
  const build = full.data && full.data.id === selectedId ? full.data : null;
  const active = list.find((b) => b.id === s?.activeId) ?? null;
  const shared = usePluginData<ActiveView | null>(PLUGIN, 'active', [], ['active', 'builds']).data ?? null;

  const act = (method: string, ...args: unknown[]) =>
    api.invoke<ActionResult>(method, ...args).then(
      (r) => (setNote(r), r),
      () => {
        const r = { ok: false, message: 'That did not work. See Logs for details.' };
        setNote(r);
        return r;
      },
    );

  const pick = (id: string) => {
    setSel(id);
    setNote(null);
  };

  return (
    <Page
      title="Path of Building"
      sub={
        s
          ? active
            ? `Active build: ${active.name}`
            : shared
              ? `Active build: ${shared.name}, not saved here. Import its code to save it.`
              : 'No build is active. Import a code or a link to make it active.'
          : st.error
            ? `The builds could not be loaded: ${st.error}`
            : 'Loading'
      }
      actions={
        <IconAction
          title="Show or hide the active build panel"
          onClick={() => void api.invoke('toggle-panel')}
        >
          <VisibilityRounded fontSize="small" />
        </IconAction>
      }
    >
      <CardGrid cols={2}>
        <ImportCard onImported={(id) => pick(id)} />
        <Card
          title="Saved builds"
          count={list.length}
          hint="Pick a build to see it in full"
          testId="pob-saved"
        >
          <Box sx={{ height: LIST_H, overflowY: 'auto' }} data-testid="pob-list">
            {s && list.length === 0 && <Empty>No saved builds yet. Import a code or a link.</Empty>}
            {list.map((b) => (
              <SavedRow
                key={b.id}
                build={b}
                selected={b.id === selectedId}
                active={b.id === s?.activeId}
                onPick={() => pick(b.id)}
              />
            ))}
          </Box>
        </Card>
      </CardGrid>
      {build ? (
        <BuildView
          build={build}
          state={s}
          note={note}
          onAction={act}
          onRename={() => setDialog({ kind: 'rename', build })}
          onDelete={() => setDialog({ kind: 'delete', build })}
        />
      ) : null}
      <Dialogs
        dialog={dialog}
        onClose={() => setDialog(null)}
        onRename={(b, name) => void act('rename', b.id, name).then((r) => r.ok && setDialog(null))}
        onDelete={(b) => void act('delete', b.id).then(() => setDialog(null))}
      />
    </Page>
  );
}

function ImportCard({ onImported }: { onImported: (id: string) => void }) {
  const api = usePlugin(PLUGIN);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);
  const run = (method: 'import' | 'import-clipboard') => {
    setBusy(true);
    setResult(null);
    void api
      .invoke<ActionResult>(method, ...(method === 'import' ? [text] : []))
      .then(
        (r) => {
          setResult(r);
          if (r.ok && r.id) {
            onImported(r.id);
            if (method === 'import') setText('');
          }
        },
        () => setResult({ ok: false, message: 'The build could not be imported. See Logs for details.' }),
      )
      .finally(() => setBusy(false));
  };
  return (
    <Card title="Import" hint="Paste a Path of Building code or a build link" testId="pob-import">
      <TextField
        multiline
        minRows={6}
        maxRows={6}
        fullWidth
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="A code from Export in Path of Building, or a link from pobb.in, Maxroll, poe.ninja, poe2db, Pastebin or Rentry"
        slotProps={{
          htmlInput: {
            'data-testid': 'pob-input',
            'aria-label': 'Path of Building code or build link',
            spellCheck: false,
            style: { fontFamily: 'var(--ek-mono)', fontSize: 13, overflowWrap: 'anywhere' },
          },
        }}
      />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1.5 }}>
        <Button
          variant="contained"
          disabled={busy || !text.trim()}
          onClick={() => run('import')}
          data-testid="pob-import-button"
        >
          Import
        </Button>
        <Button
          variant="outlined"
          disabled={busy}
          startIcon={<ContentPasteRounded />}
          onClick={() => run('import-clipboard')}
          data-testid="pob-import-clipboard"
        >
          From clipboard
        </Button>
      </Box>
      <Box sx={{ mt: 1 }}>
        <Message result={busy ? { ok: true, message: 'Importing' } : result} testId="pob-import-message" />
      </Box>
      <Box sx={{ mt: 1 }} data-testid="pob-import-elsewhere">
        <Trunc variant="caption" color="text.secondary" lines={2}>
          To import a character from your Path of Exile account or from character JSON, use the Build import
          tool.
        </Trunc>
      </Box>
    </Card>
  );
}

function SavedRow({
  build,
  selected,
  active,
  onPick,
}: {
  build: BuildSummary;
  selected: boolean;
  active: boolean;
  onPick: () => void;
}) {
  return (
    <ButtonBase
      onClick={onPick}
      data-testid={`pob-build-${build.id}`}
      aria-label={build.name}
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
          {build.name}
        </Trunc>
        <Trunc variant="caption" color="text.secondary">
          {`${classLine(build)}, ${dateTime(build.importedAt)}`}
        </Trunc>
      </Box>
      <Box
        sx={{
          width: 64,
          flexShrink: 0,
          display: 'flex',
          justifyContent: 'flex-end',
          visibility: active ? 'visible' : 'hidden',
        }}
      >
        <Chip tone="good" title="The active build of every tool">
          Active
        </Chip>
      </Box>
    </ButtonBase>
  );
}

function BuildView({
  build,
  state,
  note,
  onAction,
  onRename,
  onDelete,
}: {
  build: SavedBuild;
  state: PobState | null;
  note: ActionResult | null;
  onAction: (method: string, ...args: unknown[]) => Promise<ActionResult>;
  onRename: () => void;
  onDelete: () => void;
}) {
  const api = usePlugin(PLUGIN);
  const b = build.build;
  const isActive = state?.activeId === build.id;
  const liveData = usePluginData<LiveState>(PLUGIN, 'live', [build.id], ['live', 'builds']).data;
  const [settingUp, setSettingUp] = useState(false);
  const live = liveData && (liveData.view === null || liveData.view.id === build.id) ? liveData : null;
  const view = live?.view ?? null;
  const engine = state?.engine ?? { phase: 'missing' as const, pobPath: '', version: '', message: '' };
  const enabled = state?.enabled ?? false;
  const canCalc =
    enabled && engine.phase !== 'missing' && engine.phase !== 'preparing' && engine.phase !== 'starting';
  const shownNote = note && (note.id === undefined || note.id === build.id) && note.message ? note : null;
  const edit = (patch: EditPatch) => void onAction('edit', build.id, patch);
  const setup = () => {
    setSettingUp(true);
    void onAction('setup').finally(() => setSettingUp(false));
  };
  return (
    <>
      <Card
        title={build.name}
        hint={`${classLine(b)}, ${build.origin === 'Pasted code' ? 'from a pasted code' : `from ${build.origin}`}, imported ${dateTime(build.importedAt)}`}
        testId="pob-build"
        actions={
          <>
            <IconAction title="Rename" onClick={onRename} testId="pob-rename">
              <EditRounded fontSize="small" />
            </IconAction>
            <IconAction
              title="Copy the code"
              onClick={() => void onAction('copy-code', build.id)}
              testId="pob-copy"
            >
              <ContentCopyRounded fontSize="small" />
            </IconAction>
            <IconAction
              title={canCalc ? 'Recalculate with Path of Building' : 'Set up Path of Building to recalculate'}
              onClick={() => void onAction('recalc', build.id)}
              disabled={!canCalc || (live?.running ?? false)}
              testId="pob-recalc"
            >
              <CalculateRounded fontSize="small" />
            </IconAction>
            <IconAction title="Delete" onClick={onDelete} testId="pob-delete">
              <DeleteOutlineRounded fontSize="small" />
            </IconAction>
            <Button
              variant="contained"
              disabled={isActive}
              onClick={() => void onAction('activate', build.id)}
              data-testid="pob-activate"
              sx={{ width: 184, ml: 1 }}
            >
              {isActive ? 'Active build' : 'Use as active build'}
            </Button>
          </>
        }
      >
        <EngineLine
          engine={engine}
          enabled={enabled}
          auto={state?.auto ?? true}
          live={live}
          busy={settingUp}
          onSetup={setup}
          onRecalc={() => void onAction('recalc', build.id)}
          onOpenSettings={() => void api.invoke('open-settings')}
        />
        <Message result={shownNote} testId="pob-message" />
        <Box sx={{ mt: 1 }}>
          <StatGrid stats={b.stats} live={view?.stats ?? null} />
        </Box>
      </Card>
      <CardGrid cols={2}>
        <WhatIfCard
          key={`wi-${build.id}`}
          live={live}
          onEdit={edit}
          onReset={() => void onAction('reset-edits', build.id)}
        />
        <ConfigCard key={`cfg-${build.id}`} live={live} onEdit={edit} />
      </CardGrid>
      <ChangesCard key={`ch-${build.id}`} live={live} onEdit={edit} />
      <EquipmentCard key={`eq-${build.id}`} build={b} />
      <CardGrid cols={2}>
        <SkillsCard skills={b.skills} />
        <NotesCard notes={b.notes} />
      </CardGrid>
      <AllStatsCard key={`all-${build.id}`} stats={b.stats} calc={view ?? build.calc} />
    </>
  );
}

function Dialogs({
  dialog,
  onClose,
  onRename,
  onDelete,
}: {
  dialog: DialogState;
  onClose: () => void;
  onRename: (b: BuildSummary, name: string) => void;
  onDelete: (b: BuildSummary) => void;
}) {
  return (
    <Dialog open={dialog !== null} onClose={onClose} slotProps={dialogPaper}>
      {dialog && (
        <Box sx={{ width: 380 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
            <Typography variant="h3" sx={{ flex: 1 }} noWrap>
              {dialog.kind === 'rename' ? 'Rename build' : 'Delete build'}
            </Typography>
            <IconAction title="Close" onClick={onClose} testId="pob-dialog-close">
              <CloseRounded fontSize="small" />
            </IconAction>
          </Box>
          {dialog.kind === 'rename' ? (
            <RenameForm build={dialog.build} onCancel={onClose} onSave={(n) => onRename(dialog.build, n)} />
          ) : (
            <>
              <Trunc color="text.secondary" lines={2}>
                {`Delete ${dialog.build.name} for good? Its code is deleted with it.`}
              </Trunc>
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
                <Button variant="outlined" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  variant="contained"
                  color="error"
                  onClick={() => onDelete(dialog.build)}
                  data-testid="pob-confirm-delete"
                >
                  Delete
                </Button>
              </Box>
            </>
          )}
        </Box>
      )}
    </Dialog>
  );
}

function RenameForm({
  build,
  onCancel,
  onSave,
}: {
  build: BuildSummary;
  onCancel: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(build.name);
  const ok = name.trim().length > 0;
  return (
    <>
      <TextField
        autoFocus
        fullWidth
        size="small"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && ok && onSave(name)}
        slotProps={{
          htmlInput: { maxLength: 80, 'data-testid': 'pob-rename-input', 'aria-label': 'Build name' },
        }}
      />
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
        <Button variant="outlined" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="contained" disabled={!ok} onClick={() => onSave(name)} data-testid="pob-rename-save">
          Save
        </Button>
      </Box>
    </>
  );
}
