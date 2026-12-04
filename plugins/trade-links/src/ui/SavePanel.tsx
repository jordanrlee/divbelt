import CloseRounded from '@mui/icons-material/CloseRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import SaveRounded from '@mui/icons-material/SaveRounded';
import { Box, Button, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import type { SearchSpec } from '@divbelt/trade';
import {
  IconAction,
  ItemName,
  Label,
  TextInput,
  Trunc,
  usePlugin,
  usePluginData,
  usePluginEvent,
} from '@divbelt/ui';
import { useState } from 'react';
import type { Draft } from '../shared/types';
import { Note } from './Modal';
import { PLUGIN } from './plugin';
import { StatRows } from './StatRows';

/** The panel for a link from the hovered item: pick stats, name it, save, then open it. */
export function SavePanel({ close }: PanelProps) {
  const initial = usePluginData<Draft | null>(PLUGIN, 'draft');
  const [pushed, setPushed] = useState<Draft | null>(null);
  usePluginEvent<Draft>(PLUGIN, 'draft', setPushed);
  const d = newest(pushed, initial.data);

  return (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2, gap: 1.5 }}
      data-testid="tl-save-panel"
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, minHeight: 44 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {d?.item ? (
            <ItemName name={d.item.name} baseType={d.item.baseType} rarity={d.item.rarity} />
          ) : (
            <Typography variant="h3">Save trade link</Typography>
          )}
        </Box>
        <IconAction title="Close" onClick={close} testId="tl-save-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      {d?.spec ? (
        <Editor key={d.id} draft={d} />
      ) : (
        <Box sx={{ bgcolor: 'var(--ek-well)', borderRadius: 'var(--ek-r-inner)', px: 2, py: 1.5 }}>
          <Note
            text={d?.state === 'error' ? d.error : 'Reading the item'}
            tone={d?.state === 'error' ? 'crit' : 'dim'}
            testId="tl-save-status"
          />
        </Box>
      )}
      <Box sx={{ flex: 1 }} />
      <Trunc variant="caption">{d ? d.league : ''}</Trunc>
    </Box>
  );
}

const newest = (a: Draft | null, b: Draft | null): Draft | null => (!a ? b : !b ? a : a.id >= b.id ? a : b);

const sameSpec = (a: SearchSpec | null, b: SearchSpec | null) => JSON.stringify(a) === JSON.stringify(b);

const STATUS: Record<Draft['state'], string> = {
  loading: 'Reading the item',
  ready: 'Pick the stats to search, then save.',
  saving: 'Searching the trade site',
  saved: 'Saved to Trade links.',
  error: '',
};

/** Name and stats of one draft; the saved values come back from the main side. */
function Editor({ draft }: { draft: Draft }) {
  const api = usePlugin(PLUGIN);
  const [name, setName] = useState(draft.name);
  const [spec, setSpec] = useState<SearchSpec>(draft.spec!);
  const [base, setBase] = useState({ name: draft.name, spec: draft.spec });
  // values saved on the main side replace the local edits
  if (base.name !== draft.name || !sameSpec(base.spec, draft.spec)) {
    setBase({ name: draft.name, spec: draft.spec });
    setName(draft.name);
    if (draft.spec) setSpec(draft.spec);
  }
  const busy = draft.state === 'saving';
  const saved = draft.linkId !== null;
  const specDirty = !sameSpec(spec, draft.spec);
  const dirty = specDirty || name.trim() !== draft.name;
  const canSave = !busy && name.trim() !== '' && (!saved || dirty);

  const save = () => {
    if (!canSave) return;
    if (saved && !specDirty) void api.invoke('rename-draft', name.trim());
    else void api.invoke('save-draft', name.trim(), spec);
  };

  const status =
    draft.state === 'error'
      ? draft.error
      : saved && dirty && !busy
        ? 'Save to keep your changes.'
        : STATUS[draft.state];
  const tone = draft.state === 'error' ? 'crit' : draft.state === 'saved' && !dirty ? 'good' : 'dim';

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, minHeight: 0 }}>
      <Box>
        <Label>Name</Label>
        <TextInput
          value={name}
          onChange={setName}
          width="100%"
          maxLength={120}
          testId="tl-save-name"
          onEnter={save}
        />
      </Box>
      <Box>
        <Label>Search stats</Label>
        <StatRows spec={spec} onChange={setSpec} disabled={busy} />
      </Box>
      <Note text={status} tone={tone} testId="tl-save-status" />
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Button
          variant="contained"
          startIcon={<SaveRounded />}
          disabled={!canSave}
          onClick={save}
          sx={{ width: 160 }}
          data-testid="tl-save"
        >
          {saved ? 'Save changes' : 'Save link'}
        </Button>
        <Button
          variant="outlined"
          startIcon={<OpenInNewRounded />}
          disabled={!draft.url || busy}
          style={{ visibility: saved ? 'visible' : 'hidden' }}
          onClick={() => draft.linkId !== null && void api.invoke('open-link', draft.linkId)}
          data-testid="tl-save-open"
        >
          Open on trade site
        </Button>
      </Box>
    </Box>
  );
}
