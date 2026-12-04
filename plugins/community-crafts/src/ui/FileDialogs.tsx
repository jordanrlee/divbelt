import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import FolderOpenRounded from '@mui/icons-material/FolderOpenRounded';
import { Box, Button, Dialog, TextField, Tooltip, Typography } from '@mui/material';
import { Empty, IconAction, Label, TextInput, Trunc, usePlugin } from '@divbelt/ui';
import { useRef, useState } from 'react';
import { FILE_MAX } from '../shared/format';
import type { Craft, ExportResult, ImportResult } from '../shared/types';
import { DialogHead, dialogPaper, errorText, PLUGIN } from './parts';

const RESULT_ROW = 44;
const RESULTS_HEIGHT = RESULT_ROW * 5;

/** Imports craft files chosen from disk or pasted JSON, and lists the result of each. */
export function ImportDialog({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: (id: number) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} slotProps={dialogPaper(580, 'cc-import')}>
      {open && <ImportBody onClose={onClose} onImported={onImported} />}
    </Dialog>
  );
}

function ImportBody({ onClose, onImported }: { onClose: () => void; onImported: (id: number) => void }) {
  const api = usePlugin(PLUGIN);
  const input = useRef<HTMLInputElement>(null);
  const [pasted, setPasted] = useState('');
  const [results, setResults] = useState<ImportResult[]>([]);
  const [busy, setBusy] = useState(false);

  const send = async (files: Array<{ name: string; text: string }>) => {
    setBusy(true);
    try {
      const r = await api.invoke<ImportResult[]>('import', files);
      setResults(r);
      const last = [...r].reverse().find((x) => x.ok && x.id !== null);
      if (last?.id) onImported(last.id);
      return r;
    } catch (e) {
      setResults([{ source: 'Import', ok: false, title: null, id: null, errors: [errorText(e)] }]);
      return [];
    } finally {
      setBusy(false);
    }
  };

  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    const files = await Promise.all(
      Array.from(list).map(async (f) => ({
        name: f.name,
        // a file over the limit is not read; main reports it from the size
        text: f.size > FILE_MAX ? ' '.repeat(FILE_MAX + 1) : await f.text(),
      })),
    );
    if (input.current) input.current.value = '';
    await send(files);
  };

  const paste = async () => {
    const r = await send([{ name: '', text: pasted }]);
    if (r[0]?.ok) setPasted('');
  };

  return (
    <>
      <DialogHead title="Import crafts" onClose={onClose} testId="cc-import-close" />
      <Box sx={{ px: 3, pb: 2.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Button
            variant="outlined"
            onClick={() => input.current?.click()}
            disabled={busy}
            data-testid="cc-import-files"
          >
            Choose files
          </Button>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ minWidth: 0 }}>
            Pick one or more .json craft files.
          </Typography>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            multiple
            hidden
            data-testid="cc-import-input"
            onChange={(e) => void pick(e.target.files)}
          />
        </Box>
        <Box>
          <Label>Or paste the JSON of one craft</Label>
          <TextField
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder='{ "schemaVersion": 1, "title": "..." }'
            multiline
            minRows={5}
            maxRows={5}
            fullWidth
            slotProps={{ htmlInput: { spellCheck: false, 'data-testid': 'cc-import-text' } }}
          />
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
            <Button
              variant="contained"
              onClick={() => void paste()}
              disabled={busy || !pasted.trim()}
              data-testid="cc-import-paste"
            >
              Import pasted text
            </Button>
          </Box>
        </Box>
        <Box>
          <Label>Results</Label>
          <Box sx={{ height: RESULTS_HEIGHT, overflowY: 'auto' }} data-testid="cc-import-results">
            {results.length === 0 ? (
              <Empty fill>Nothing imported yet.</Empty>
            ) : (
              results.map((r, i) => <ResultRow key={i} r={r} />)
            )}
          </Box>
        </Box>
      </Box>
    </>
  );
}

function ResultRow({ r }: { r: ImportResult }) {
  const msg = r.ok
    ? `Added "${r.title ?? ''}"`
    : r.errors.length > 1
      ? `${r.errors[0]} And ${r.errors.length - 1} more.`
      : (r.errors[0] ?? 'Not imported.');
  const row = (
    <Box
      data-testid="cc-import-result"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        height: RESULT_ROW,
        px: 1,
        borderRadius: 'var(--ek-r-inner)',
      }}
    >
      {r.ok ? (
        <CheckCircleRounded
          fontSize="small"
          sx={{ color: 'var(--ek-good)', flexShrink: 0 }}
          aria-label="Imported"
        />
      ) : (
        <ErrorOutlineRounded
          fontSize="small"
          sx={{ color: 'var(--ek-crit)', flexShrink: 0 }}
          aria-label="Not imported"
        />
      )}
      <Box sx={{ width: 160, flexShrink: 0, minWidth: 0 }}>
        <Trunc sx={{ fontWeight: 700 }}>{r.source}</Trunc>
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          variant="caption"
          component="div"
          color={r.ok ? 'text.primary' : 'text.secondary'}
          sx={{
            display: '-webkit-box',
            WebkitBoxOrient: 'vertical',
            WebkitLineClamp: 2,
            overflow: 'hidden',
            overflowWrap: 'anywhere',
            lineHeight: '16px',
          }}
        >
          {msg}
        </Typography>
      </Box>
    </Box>
  );
  const all = r.ok ? msg : r.errors.join('\n');
  return (
    <Tooltip title={<Box sx={{ whiteSpace: 'pre-line' }}>{all}</Box>} placement="top-start" enterDelay={400}>
      {row}
    </Tooltip>
  );
}

/** Saves one craft as a file in a folder the user can change; never overwrites a file. */
export function ExportDialog({ craft, onClose }: { craft: Craft | null; onClose: () => void }) {
  return (
    <Dialog open={craft !== null} onClose={onClose} slotProps={dialogPaper(560, 'cc-export-dialog')}>
      {craft && <ExportBody craft={craft} onClose={onClose} />}
    </Dialog>
  );
}

function ExportBody({ craft, onClose }: { craft: Craft; onClose: () => void }) {
  const api = usePlugin(PLUGIN);
  const [folder, setFolder] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [busy, setBusy] = useState(false);
  if (folder === null)
    void api.invoke<string>('export-folder').then(
      (f) => setFolder((x) => x ?? f),
      () => setFolder((x) => x ?? ''),
    );

  const choose = async () => {
    try {
      const picked = await api.invoke<string | null>('pick-folder', folder ?? '');
      if (picked) {
        setFolder(picked);
        setResult(null);
      }
    } catch (e) {
      setResult({ ok: false, path: null, error: errorText(e) });
    }
  };

  const run = async () => {
    setBusy(true);
    try {
      setResult(await api.invoke<ExportResult>('export', craft.id, folder ?? ''));
    } catch (e) {
      setResult({ ok: false, path: null, error: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const status = result
    ? result.ok
      ? `Saved to ${result.path ?? ''}`
      : (result.error ?? 'The file could not be written.')
    : 'The file takes its name from the title. An existing file is never replaced.';
  return (
    <>
      <DialogHead title="Export craft" onClose={onClose} testId="cc-export-close" />
      <Box sx={{ px: 3, pb: 2.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Trunc color="text.secondary">{craft.title}</Trunc>
        <Box>
          <Label>Folder</Label>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <TextInput
                value={folder ?? ''}
                onChange={(v) => {
                  setFolder(v);
                  setResult(null);
                }}
                width="100%"
                testId="cc-export-folder"
              />
            </Box>
            <IconAction title="Choose folder" onClick={() => void choose()} testId="cc-export-choose">
              <FolderOpenRounded fontSize="small" />
            </IconAction>
          </Box>
        </Box>
        <Box sx={{ height: 20 }} data-testid="cc-export-status">
          <Trunc
            variant="caption"
            color={result ? (result.ok ? 'var(--ek-good)' : 'var(--ek-crit)') : 'text.secondary'}
          >
            {status}
          </Trunc>
        </Box>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 1 }}>
          <Button variant="outlined" onClick={onClose}>
            {result?.ok ? 'Close' : 'Cancel'}
          </Button>
          <Button
            variant="contained"
            onClick={() => void run()}
            disabled={busy || folder === null || !folder.trim()}
            data-testid="cc-export-save"
          >
            Export
          </Button>
        </Box>
      </Box>
    </>
  );
}
