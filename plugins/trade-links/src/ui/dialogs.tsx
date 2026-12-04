import CheckRounded from '@mui/icons-material/CheckRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import { Box, Button, ButtonBase, TextField, Typography } from '@mui/material';
import type { SearchSpec } from '@divbelt/trade';
import { Label, Select, TextInput, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import { folderTree } from '../shared/folders';
import type { Folder, ImportReport, Outcome, TradeLink } from '../shared/types';
import { TRADE_HOME } from '../shared/url';
import { Modal, Note } from './Modal';
import { PLUGIN } from './plugin';
import { StatRows } from './StatRows';

const NO_FOLDER = '';

const folderOptions = (folders: Folder[]) => [
  { value: NO_FOLDER, label: 'No folder' },
  ...folderTree(folders).map((e) => ({ value: String(e.folder.id), label: e.path })),
];

const toFolderId = (v: string): number | null => (v === NO_FOLDER ? null : Number(v));

/** Adds a link by hand, or edits a saved one including the stats of a search built from an item. */
export function LinkDialog({
  link,
  folders,
  folderId,
  onClose,
}: {
  link: TradeLink | null;
  folders: Folder[];
  folderId: number | null;
  onClose: () => void;
}) {
  const api = usePlugin(PLUGIN);
  const [name, setName] = useState(link?.name ?? '');
  const [url, setUrl] = useState(link?.url ?? '');
  const [folder, setFolder] = useState(String(link ? (link.folderId ?? NO_FOLDER) : (folderId ?? NO_FOLDER)));
  const [spec, setSpec] = useState<SearchSpec | null>(link?.spec ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (link && spec && JSON.stringify(spec) !== JSON.stringify(link.spec)) {
        const searched = await api.invoke<Outcome<TradeLink>>('update-search', link.id, spec);
        if (!searched.ok) return setError(searched.error);
      }
      const patch = { name, folderId: toFolderId(folder), ...(link?.spec ? {} : { url }) };
      const out = link
        ? await api.invoke<Outcome<TradeLink>>('update-link', link.id, patch)
        : await api.invoke<Outcome<TradeLink>>('add-link', { ...patch, url });
      if (out.ok) onClose();
      else setError(out.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={link ? 'Edit link' : 'Add a trade link'}
      onClose={onClose}
      width={spec ? 600 : 520}
      testId="tl-link-dialog"
      actions={
        <Button variant="contained" disabled={busy} onClick={() => void save()} data-testid="tl-link-save">
          {link ? 'Save' : 'Add link'}
        </Button>
      }
    >
      <Box>
        <Label>Name</Label>
        <TextInput value={name} onChange={setName} width="100%" maxLength={120} testId="tl-link-name" />
      </Box>
      {spec ? (
        <Box>
          <Label>Search stats</Label>
          <StatRows spec={spec} onChange={setSpec} height={220} disabled={busy} />
          <Trunc variant="caption">Saving changed stats runs the search again and updates the link.</Trunc>
        </Box>
      ) : (
        <Box>
          <Label>Link</Label>
          <TextInput
            value={url}
            onChange={setUrl}
            width="100%"
            placeholder={`${TRADE_HOME}search/poe2/...`}
            testId="tl-link-url"
          />
        </Box>
      )}
      <Box>
        <Label>Folder</Label>
        <Select
          value={folder}
          options={folderOptions(folders)}
          onChange={setFolder}
          width={320}
          testId="tl-link-folder"
        />
      </Box>
      <Note text={error} testId="tl-link-error" />
    </Modal>
  );
}

/** Creates a folder, at the top or inside a top folder, or renames one. */
export function FolderDialog({
  folder,
  folders,
  parentId,
  onClose,
}: {
  folder: Folder | null;
  folders: Folder[];
  parentId: number | null;
  onClose: () => void;
}) {
  const api = usePlugin(PLUGIN);
  const [name, setName] = useState(folder?.name ?? '');
  const [parent, setParent] = useState(String(parentId ?? NO_FOLDER));
  const [error, setError] = useState<string | null>(null);
  const tops = [
    { value: NO_FOLDER, label: 'Top level' },
    ...folderTree(folders)
      .filter((e) => e.depth === 0)
      .map((e) => ({ value: String(e.folder.id), label: e.folder.name })),
  ];
  const save = async () => {
    const out = folder
      ? await api.invoke<Outcome<Folder>>('rename-folder', folder.id, name)
      : await api.invoke<Outcome<Folder>>('add-folder', name, toFolderId(parent));
    if (out.ok) onClose();
    else setError(out.error);
  };
  return (
    <Modal
      open
      title={folder ? 'Rename folder' : 'New folder'}
      onClose={onClose}
      width={440}
      testId="tl-folder-dialog"
      actions={
        <Button variant="contained" onClick={() => void save()} data-testid="tl-folder-save">
          {folder ? 'Rename' : 'Create'}
        </Button>
      }
    >
      <Box>
        <Label>Name</Label>
        <TextInput
          value={name}
          onChange={setName}
          width="100%"
          maxLength={120}
          testId="tl-folder-name"
          onEnter={() => void save()}
        />
      </Box>
      {!folder && (
        <Box>
          <Label>Inside</Label>
          <Select value={parent} options={tops} onChange={setParent} width={320} testId="tl-folder-parent" />
        </Box>
      )}
      <Note text={error} testId="tl-folder-error" />
    </Modal>
  );
}

/** Moves a link: one click on the target folder. */
export function MoveDialog({
  link,
  folders,
  onClose,
}: {
  link: TradeLink;
  folders: Folder[];
  onClose: () => void;
}) {
  const api = usePlugin(PLUGIN);
  const [error, setError] = useState<string | null>(null);
  const move = async (folderId: number | null) => {
    const out = await api.invoke<Outcome<TradeLink>>('update-link', link.id, { folderId });
    if (out.ok) onClose();
    else setError(out.error);
  };
  const targets = [
    { id: null, label: 'No folder', depth: 0 },
    ...folderTree(folders).map((e) => ({ id: e.folder.id, label: e.folder.name, depth: e.depth })),
  ];
  return (
    <Modal open title={`Move "${link.name}"`} onClose={onClose} width={400} testId="tl-move-dialog">
      <Box
        sx={{
          maxHeight: 320,
          overflowY: 'auto',
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-r-inner)',
          p: 0.5,
        }}
      >
        {targets.map((t) => (
          <ButtonBase
            key={t.id ?? 'none'}
            onClick={() => void move(t.id)}
            data-testid="tl-move-target"
            sx={{
              width: '100%',
              height: 36,
              justifyContent: 'flex-start',
              pl: 1.5 + t.depth * 2.5,
              pr: 1.5,
              borderRadius: 'var(--ek-r-inner)',
              bgcolor: t.id === link.folderId ? 'var(--ek-obs3)' : 'transparent',
              '&:hover': { bgcolor: 'var(--ek-obs2)' },
            }}
          >
            <Trunc variant="body2" sx={{ fontWeight: t.id === link.folderId ? 700 : 400 }}>
              {t.label}
            </Trunc>
          </ButtonBase>
        ))}
      </Box>
      <Note text={error} />
    </Modal>
  );
}

/** Asks once before something is deleted. */
export function ConfirmDialog({
  title,
  text,
  action,
  onConfirm,
  onClose,
}: {
  title: string;
  text: string;
  action: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open
      title={title}
      onClose={onClose}
      width={420}
      testId="tl-confirm-dialog"
      actions={
        <>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            data-testid="tl-confirm"
          >
            {action}
          </Button>
        </>
      }
    >
      <Typography variant="body2" color="text.secondary">
        {text}
      </Typography>
    </Modal>
  );
}

const IMPORT_HINT =
  'Paste a JSON list such as [{"name": "Cheap boots", "url": "https://www.pathofexile.com/trade2/search/poe2/...", "folder": "Gear"}], a list from an older tool, or an export from this page.';

/** Imports pasted JSON and lists what was added and what was skipped, with the reason. */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const api = usePlugin(PLUGIN);
  const [text, setText] = useState('');
  const [report, setReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    const out = await api.invoke<Outcome<ImportReport>>('import', text);
    if (out.ok) {
      setReport(out.value);
      setError(null);
    } else {
      setReport(null);
      setError(out.error);
    }
  };
  return (
    <Modal
      open
      title="Import links"
      onClose={onClose}
      width={640}
      testId="tl-import-dialog"
      actions={
        <Button
          variant="contained"
          disabled={!text.trim()}
          onClick={() => void run()}
          data-testid="tl-import-run"
        >
          Import
        </Button>
      }
    >
      <Typography variant="body2" color="text.secondary">
        {IMPORT_HINT}
      </Typography>
      <TextField
        multiline
        rows={8}
        value={text}
        onChange={(e) => setText(e.target.value)}
        slotProps={{
          htmlInput: { 'data-testid': 'tl-import-text', 'aria-label': 'Links to import', spellCheck: false },
        }}
        sx={{ '& textarea': { fontFamily: 'var(--ek-mono)', fontSize: 12 } }}
      />
      <Note text={error} testId="tl-import-error" />
      <Box
        sx={{
          height: 180,
          overflowY: 'auto',
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-r-inner)',
          px: 1.5,
          py: 1,
        }}
        data-testid="tl-import-report"
      >
        {!report && (
          <Typography variant="body2" color="text.secondary">
            The result shows here.
          </Typography>
        )}
        {report && (
          <>
            <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--ek-good)' }}>
              {`Added ${report.added.length}`}
            </Typography>
            {report.added.map((a, i) => (
              <Trunc key={`a${i}`} variant="caption">
                {a.name}
              </Trunc>
            ))}
            <Typography
              variant="body2"
              sx={{
                fontWeight: 700,
                mt: 1,
                color: report.skipped.length ? 'var(--ek-warn)' : 'text.secondary',
              }}
            >
              {`Skipped ${report.skipped.length}`}
            </Typography>
            {report.skipped.map((s, i) => (
              <Trunc key={`s${i}`} variant="caption">
                {`${s.name}: ${s.reason}`}
              </Trunc>
            ))}
          </>
        )}
      </Box>
    </Modal>
  );
}

/** Shows every link as JSON text, ready to copy. */
export function ExportDialog({ onClose }: { onClose: () => void }) {
  const api = usePlugin(PLUGIN);
  const json = usePluginData<string>(PLUGIN, 'export');
  const [copied, setCopied] = useState(false);
  return (
    <Modal
      open
      title="Export links"
      onClose={onClose}
      width={640}
      testId="tl-export-dialog"
      actions={
        <Button
          variant="contained"
          startIcon={copied ? <CheckRounded /> : <ContentCopyRounded />}
          sx={{ width: 120 }}
          disabled={!json.data}
          onClick={() => void api.invoke('copy-export').then(() => setCopied(true))}
          data-testid="tl-export-copy"
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      }
    >
      <Typography variant="body2" color="text.secondary">
        Keep this text as a backup, or paste it into Import on another computer.
      </Typography>
      <TextField
        multiline
        rows={14}
        value={json.data ?? ''}
        slotProps={{
          htmlInput: { readOnly: true, 'data-testid': 'tl-export-text', 'aria-label': 'Exported links' },
        }}
        sx={{ '& textarea': { fontFamily: 'var(--ek-mono)', fontSize: 12 } }}
      />
    </Modal>
  );
}
