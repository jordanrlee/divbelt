import AddRounded from '@mui/icons-material/AddRounded';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { Autocomplete, Box, Button, Dialog, TextField, Typography } from '@mui/material';
import { IconAction, Label, TextInput, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import { LIMITS, SCHEMA_VERSION, validateCraft } from '../shared/format';
import { parseTags } from '../shared/library';
import type { Craft, NameLists } from '../shared/types';
import { DialogHead, dialogPaper, errorText, PLUGIN } from './parts';

interface StepDraft {
  action: string;
  currency: string;
  result: string;
  chance: string;
  note: string;
}

interface Draft {
  title: string;
  author: string;
  gameVersion: string;
  base: string;
  itemLevel: string;
  mods: string;
  tags: string;
  materials: Array<{ name: string; count: string }>;
  steps: StepDraft[];
}

const ERRORS_HEIGHT = 72;
const emptyStep = (): StepDraft => ({ action: '', currency: '', result: '', chance: '', note: '' });

function toDraft(c: Craft | null): Draft {
  if (!c)
    return {
      title: '',
      author: '',
      gameVersion: '',
      base: '',
      itemLevel: '75',
      mods: '',
      tags: '',
      materials: [{ name: '', count: '1' }],
      steps: [emptyStep()],
    };
  return {
    title: c.title,
    author: c.author,
    gameVersion: c.gameVersion,
    base: c.target.base,
    itemLevel: String(c.target.itemLevel),
    mods: c.target.mods.join('\n'),
    tags: c.tags.join(', '),
    materials: c.materials.map((m) => ({ name: m.name, count: String(m.count) })),
    steps: c.steps.map((s) => ({
      action: s.action,
      currency: s.currency ?? '',
      result: s.result,
      chance: s.chance === null ? '' : String(s.chance),
      note: s.note ?? '',
    })),
  };
}

/** Number text as a number; anything else goes through as text so the validator names the field. */
const num = (s: string): unknown => (s.trim() && Number.isFinite(Number(s)) ? Number(s) : s.trim());

/** The draft in file form; empty material rows are dropped and the validator checks the rest. */
function fromDraft(d: Draft, keep: Craft | null): Record<string, unknown> {
  return {
    schemaVersion: SCHEMA_VERSION,
    title: d.title,
    author: d.author,
    gameVersion: d.gameVersion,
    target: {
      base: d.base,
      itemLevel: num(d.itemLevel),
      mods: d.mods
        .split('\n')
        .map((m) => m.trim())
        .filter(Boolean),
    },
    materials: d.materials
      .filter((m) => m.name.trim() || m.count.trim() !== '1')
      .map((m) => ({ name: m.name, count: num(m.count) })),
    steps: d.steps.map((s) => ({
      action: s.action,
      currency: s.currency.trim() || null,
      result: s.result,
      chance: s.chance.trim() ? num(s.chance) : null,
      note: s.note.trim() || null,
    })),
    tags: parseTags(d.tags),
    rating: keep?.rating ?? null,
    ...(keep ? { created: keep.created, updated: keep.updated } : {}),
  };
}

/** Creates or edits a craft; closes with X, Escape and a click outside. */
export function CraftEditor({
  open,
  editing,
  onClose,
  onSaved,
}: {
  open: boolean;
  editing: Craft | null;
  onClose: () => void;
  onSaved: (c: Craft) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} slotProps={dialogPaper(760, 'cc-editor')}>
      {open && (
        <EditorBody key={editing?.id ?? 'new'} editing={editing} onClose={onClose} onSaved={onSaved} />
      )}
    </Dialog>
  );
}

function EditorBody({
  editing,
  onClose,
  onSaved,
}: {
  editing: Craft | null;
  onClose: () => void;
  onSaved: (c: Craft) => void;
}) {
  const api = usePlugin(PLUGIN);
  const { data: names } = usePluginData<NameLists>(PLUGIN, 'names');
  const [d, setD] = useState<Draft>(() => toDraft(editing));
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const setStep = (i: number, patch: Partial<StepDraft>) =>
    setD((x) => ({ ...x, steps: x.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const moveStep = (i: number, delta: -1 | 1) =>
    setD((x) => {
      const steps = [...x.steps];
      const [s] = steps.splice(i, 1);
      steps.splice(i + delta, 0, s!);
      return { ...x, steps };
    });
  const setMaterial = (i: number, patch: Partial<Draft['materials'][number]>) =>
    setD((x) => ({ ...x, materials: x.materials.map((m, j) => (j === i ? { ...m, ...patch } : m)) }));

  const save = async () => {
    const file = fromDraft(d, editing);
    const v = validateCraft(file);
    if (!v.ok) return setErrors(v.errors);
    setSaving(true);
    try {
      const r = await api.invoke<{ craft: Craft } | { errors: string[] }>(
        'save',
        editing?.id ?? null,
        v.craft,
      );
      if ('errors' in r) setErrors(r.errors);
      else onSaved(r.craft);
    } catch (e) {
      setErrors([errorText(e)]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHead title={editing ? 'Edit craft' : 'New craft'} onClose={onClose} testId="cc-editor-close" />
      <Box
        sx={{
          px: 3,
          pb: 1,
          maxHeight: '64vh',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
        }}
      >
        <Box>
          <Label>Title</Label>
          <TextInput
            value={d.title}
            onChange={(title) => set({ title })}
            placeholder="What the craft makes"
            width="100%"
            maxLength={LIMITS.title}
            testId="cc-ed-title"
          />
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 160px', gap: 1.5 }}>
          <Box>
            <Label>Author</Label>
            <TextInput
              value={d.author}
              onChange={(author) => set({ author })}
              placeholder="Your name or tag"
              width="100%"
              maxLength={LIMITS.author}
              testId="cc-ed-author"
            />
          </Box>
          <Box>
            <Label>Game version</Label>
            <TextInput
              value={d.gameVersion}
              onChange={(gameVersion) => set({ gameVersion })}
              placeholder="0.5"
              width="100%"
              maxLength={LIMITS.gameVersion}
              testId="cc-ed-version"
            />
          </Box>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 160px', gap: 1.5 }}>
          <Box>
            <Label>Item base</Label>
            <NameField
              value={d.base}
              options={names?.bases ?? []}
              onChange={(base) => set({ base })}
              placeholder="Such as Sapphire Ring"
              max={LIMITS.base}
              testId="cc-ed-base"
            />
          </Box>
          <Box>
            <Label>Item level</Label>
            <TextInput
              value={d.itemLevel}
              onChange={(itemLevel) => set({ itemLevel: itemLevel.replace(/[^0-9]/g, '') })}
              width="100%"
              maxLength={3}
              testId="cc-ed-ilvl"
            />
          </Box>
        </Box>
        <Box>
          <Label>Wanted mods, one per line</Label>
          <TextField
            value={d.mods}
            onChange={(e) => set({ mods: e.target.value })}
            placeholder={'+# to maximum Life\n+#% to Fire Resistance'}
            multiline
            minRows={3}
            maxRows={3}
            fullWidth
            slotProps={{ htmlInput: { spellCheck: false, 'data-testid': 'cc-ed-mods' } }}
          />
        </Box>
        <Box>
          <Label>Tags, separated by commas</Label>
          <TextInput
            value={d.tags}
            onChange={(tags) => set({ tags })}
            placeholder="ring, budget"
            width="100%"
            maxLength={LIMITS.tags * (LIMITS.tag + 2)}
            testId="cc-ed-tags"
          />
        </Box>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', height: 32 }}>
            <Typography variant="caption" sx={{ flex: 1, color: 'text.secondary', fontWeight: 700 }}>
              Materials
            </Typography>
            <IconAction
              title="Add a material"
              onClick={() => set({ materials: [...d.materials, { name: '', count: '1' }] })}
              disabled={d.materials.length >= LIMITS.materials}
              testId="cc-ed-add-material"
            >
              <AddRounded fontSize="small" />
            </IconAction>
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {d.materials.map((m, i) => (
              <Box
                key={i}
                sx={{ display: 'grid', gridTemplateColumns: '1fr 96px 36px', gap: 1, alignItems: 'center' }}
              >
                <NameField
                  value={m.name}
                  options={names?.currencies ?? []}
                  onChange={(name) => setMaterial(i, { name })}
                  placeholder="Currency or omen"
                  max={LIMITS.materialName}
                  testId={`cc-ed-material-${i}`}
                />
                <TextInput
                  value={m.count}
                  onChange={(count) => setMaterial(i, { count: count.replace(/[^0-9]/g, '') })}
                  width="100%"
                  maxLength={6}
                  testId={`cc-ed-count-${i}`}
                />
                <IconAction
                  title="Remove the material"
                  onClick={() => set({ materials: d.materials.filter((_, j) => j !== i) })}
                  testId={`cc-ed-remove-material-${i}`}
                >
                  <CloseRounded fontSize="small" />
                </IconAction>
              </Box>
            ))}
          </Box>
        </Box>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', height: 32 }}>
            <Typography variant="caption" sx={{ flex: 1, color: 'text.secondary', fontWeight: 700 }}>
              Steps
            </Typography>
            <IconAction
              title="Add a step"
              onClick={() => set({ steps: [...d.steps, emptyStep()] })}
              disabled={d.steps.length >= LIMITS.steps}
              testId="cc-ed-add-step"
            >
              <AddRounded fontSize="small" />
            </IconAction>
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {d.steps.map((s, i) => (
              <Box
                key={i}
                data-testid={`cc-ed-step-${i}`}
                sx={{
                  p: 1.5,
                  borderRadius: 'var(--ek-r-inner)',
                  bgcolor: 'var(--ek-well)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', height: 32 }}>
                  <Typography variant="body2" sx={{ flex: 1, fontWeight: 800 }}>
                    {`Step ${i + 1}`}
                  </Typography>
                  <IconAction title="Move up" onClick={() => moveStep(i, -1)} disabled={i === 0}>
                    <ArrowUpwardRounded fontSize="small" />
                  </IconAction>
                  <IconAction
                    title="Move down"
                    onClick={() => moveStep(i, 1)}
                    disabled={i === d.steps.length - 1}
                  >
                    <ArrowDownwardRounded fontSize="small" />
                  </IconAction>
                  <IconAction
                    title="Remove the step"
                    onClick={() => set({ steps: d.steps.filter((_, j) => j !== i) })}
                    disabled={d.steps.length === 1}
                    testId={`cc-ed-remove-step-${i}`}
                  >
                    <CloseRounded fontSize="small" />
                  </IconAction>
                </Box>
                <TextInput
                  value={s.action}
                  onChange={(action) => setStep(i, { action })}
                  placeholder="What to do"
                  width="100%"
                  maxLength={LIMITS.action}
                  testId={`cc-ed-action-${i}`}
                />
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 1 }}>
                  <NameField
                    value={s.currency}
                    options={names?.currencies ?? []}
                    onChange={(currency) => setStep(i, { currency })}
                    placeholder="Currency or omen used (optional)"
                    max={LIMITS.currency}
                    testId={`cc-ed-currency-${i}`}
                  />
                  <TextInput
                    value={s.chance}
                    onChange={(chance) => setStep(i, { chance: chance.replace(/[^0-9.]/g, '') })}
                    placeholder="Chance %"
                    width="100%"
                    maxLength={6}
                    testId={`cc-ed-chance-${i}`}
                  />
                </Box>
                <TextInput
                  value={s.result}
                  onChange={(result) => setStep(i, { result })}
                  placeholder="Expected result"
                  width="100%"
                  maxLength={LIMITS.result}
                  testId={`cc-ed-result-${i}`}
                />
                <TextInput
                  value={s.note}
                  onChange={(note) => setStep(i, { note })}
                  placeholder="Note (optional)"
                  width="100%"
                  maxLength={LIMITS.note}
                  testId={`cc-ed-note-${i}`}
                />
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
      <Box sx={{ px: 3, pt: 1.5, pb: 2.5 }}>
        <Box
          data-testid="cc-ed-errors"
          sx={{
            height: ERRORS_HEIGHT,
            overflowY: 'auto',
            px: 1.5,
            py: 1,
            borderRadius: 'var(--ek-r-inner)',
            bgcolor: 'var(--ek-well)',
          }}
        >
          {errors.length === 0 ? (
            <Typography variant="caption" color="text.secondary">
              A craft needs a title, an item base and at least one step with an action and a result.
            </Typography>
          ) : (
            errors.map((e, i) => (
              <Trunc key={i} variant="caption" color="var(--ek-crit)">
                {e}
              </Trunc>
            ))
          )}
        </Box>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2 }}>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="contained" onClick={() => void save()} disabled={saving} data-testid="cc-ed-save">
            Save
          </Button>
        </Box>
      </Box>
    </>
  );
}

/** Free text with suggestions from game names. */
function NameField({
  value,
  options,
  onChange,
  placeholder,
  max,
  testId,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  placeholder: string;
  max: number;
  testId: string;
}) {
  return (
    <Autocomplete
      freeSolo
      size="small"
      options={options}
      inputValue={value}
      onInputChange={(_e, v) => onChange(v)}
      filterOptions={(o, s) => {
        const q = s.inputValue.trim().toLowerCase();
        return q ? o.filter((x) => x.toLowerCase().includes(q)).slice(0, 50) : [];
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          placeholder={placeholder}
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps.htmlInput,
              maxLength: max,
              spellCheck: false,
              'data-testid': testId,
            },
          }}
        />
      )}
    />
  );
}
