import CloseRounded from '@mui/icons-material/CloseRounded';
import { Autocomplete, Box, Button, Dialog, TextField, Typography } from '@mui/material';
import { IconAction, Label, Select, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useMemo, useState } from 'react';
import { comboKey, RECIPE_SIZE } from '../shared/recipes';
import type { EmotionView, Notable, RecipeView } from '../shared/types';
import { shortOf } from '../shared/view';
import { PLUGIN } from './parts';

const LINES = 4;
const LINE = 20;
const MATCH_MAX = 200;

/** Notables whose name or stat text contains every word of the query, names first. */
export function matchNotables(notables: readonly Notable[], query: string): Notable[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return notables.slice(0, MATCH_MAX);
  const named: Notable[] = [];
  const texted: Notable[] = [];
  for (const n of notables) {
    const name = n.name.toLowerCase();
    if (words.every((w) => name.includes(w))) named.push(n);
    else if (words.every((w) => `${name}\n${n.lines.join('\n').toLowerCase()}`.includes(w))) texted.push(n);
  }
  return [...named, ...texted].slice(0, MATCH_MAX);
}

/** Adds or edits one recipe: a notable and the three emotions the game shows for it. */
export function RecipeDialog({
  open,
  editing,
  emotions,
  recipes,
  onClose,
}: {
  open: boolean;
  editing: RecipeView | null;
  emotions: readonly EmotionView[];
  recipes: readonly RecipeView[];
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: { width: 560, maxWidth: 'calc(100% - 32px)' },
          ...({ 'data-testid': 'inst-dialog' } as object),
        },
      }}
    >
      {open && <DialogBody editing={editing} emotions={emotions} recipes={recipes} onClose={onClose} />}
    </Dialog>
  );
}

function DialogBody({
  editing,
  emotions,
  recipes,
  onClose,
}: {
  editing: RecipeView | null;
  emotions: readonly EmotionView[];
  recipes: readonly RecipeView[];
  onClose: () => void;
}) {
  const api = usePlugin(PLUGIN);
  const { data: notables } = usePluginData<Notable[]>(PLUGIN, 'notables');
  const [notable, setNotable] = useState<number | null>(editing?.notable ?? null);
  const [picked, setPicked] = useState<string[]>(editing?.emotions ?? Array<string>(RECIPE_SIZE).fill(''));
  const [query, setQuery] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const chosen = notables?.find((n) => n.hash === notable) ?? null;
  const options = useMemo(() => matchNotables(notables ?? [], query), [notables, query]);
  const others = recipes.filter((r) => r.id !== editing?.id);
  const full = picked.every(Boolean);
  const gives = full ? others.find((r) => comboKey(r.emotions) === comboKey(picked)) : undefined;
  const known = chosen ? others.find((r) => r.notable === chosen.hash) : undefined;
  const hint = gives
    ? `These emotions already give ${gives.name}.`
    : known
      ? `${known.name} already has a recipe: ${known.emotions.map((k) => shortOf(k, emotions)).join(', ')}.`
      : null;
  const emotionOptions = [
    { value: '', label: 'Pick an emotion' },
    ...emotions.map((e) => ({ value: e.key, label: e.name })),
  ];

  const save = async () => {
    setSaving(true);
    const res = await api
      .invoke<{ problem: string | null }>('save-recipe', {
        id: editing?.id ?? null,
        notable,
        emotions: picked,
      })
      .catch((e: unknown) => ({ problem: e instanceof Error ? e.message : String(e) }));
    setSaving(false);
    if (res.problem) setProblem(res.problem);
    else onClose();
  };

  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 3, pt: 2.5, pb: 1, minHeight: 56 }}>
        <Typography variant="h3" noWrap sx={{ flex: 1, minWidth: 0 }}>
          {editing ? 'Edit recipe' : 'Add a recipe'}
        </Typography>
        <IconAction title="Close" onClick={onClose} testId="inst-dialog-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      <Box sx={{ px: 3, pb: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Box>
          <Label>Notable</Label>
          <Autocomplete
            size="small"
            options={options}
            value={chosen}
            loading={!notables}
            filterOptions={(o) => o}
            getOptionLabel={(n) => n.name}
            isOptionEqualToValue={(a, b) => a.hash === b.hash}
            onInputChange={(_e, v, reason) => reason !== 'reset' && setQuery(v)}
            onChange={(_e, n) => {
              setNotable(n?.hash ?? null);
              setProblem(null);
            }}
            noOptionsText={notables ? 'No notable matches' : 'Loading notables'}
            renderOption={({ key, ...props }, n) => (
              <Box component="li" key={key} {...props} sx={{ display: 'block !important', minWidth: 0 }}>
                <Trunc variant="body2" sx={{ fontWeight: 700 }}>
                  {n.name}
                </Trunc>
                <Trunc variant="caption" color="text.secondary">
                  {n.lines.join('. ')}
                </Trunc>
              </Box>
            )}
            renderInput={(params) => (
              <TextField
                {...params}
                placeholder="Search by name or effect"
                slotProps={{
                  ...params.slotProps,
                  htmlInput: {
                    ...params.slotProps.htmlInput,
                    'data-testid': 'inst-notable',
                    spellCheck: false,
                  },
                }}
              />
            )}
          />
        </Box>
        <Box
          data-testid="inst-notable-lines"
          sx={{
            height: LINES * LINE + 16,
            px: 1.5,
            py: 1,
            borderRadius: 'var(--ek-r-inner)',
            bgcolor: 'var(--ek-well)',
            overflow: 'hidden',
          }}
        >
          {chosen ? (
            chosen.lines.slice(0, LINES).map((l, i) => (
              <Trunc key={i} variant="body2" sx={{ lineHeight: `${LINE}px` }}>
                {l}
              </Trunc>
            ))
          ) : (
            <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: `${LINE}px` }}>
              Pick a notable to see what it grants.
            </Typography>
          )}
        </Box>
        <Box>
          <Label>Emotions</Label>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1 }}>
            {picked.map((k, i) => (
              <Select
                key={i}
                value={k}
                options={emotionOptions}
                width={160}
                testId={`inst-emotion-${i}`}
                onChange={(v) => {
                  setPicked(picked.map((x, j) => (j === i ? v : x)));
                  setProblem(null);
                }}
              />
            ))}
          </Box>
        </Box>
        <Typography
          variant="body2"
          noWrap
          data-testid="inst-dialog-note"
          title={problem ?? hint ?? undefined}
          sx={{ minHeight: 20, color: problem ? 'var(--ek-crit)' : 'text.secondary' }}
        >
          {problem ?? hint ?? ''}
        </Typography>
      </Box>
      <Box sx={{ px: 3, pb: 2.5, display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
        <Button variant="outlined" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="contained"
          data-testid="inst-dialog-save"
          disabled={!chosen || !full || saving}
          onClick={() => void save()}
        >
          Save
        </Button>
      </Box>
    </>
  );
}
