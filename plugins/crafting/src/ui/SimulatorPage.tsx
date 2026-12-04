import ContentPasteRounded from '@mui/icons-material/ContentPasteRounded';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import { Box, Button, Tooltip, Typography } from '@mui/material';
import type { ActionInput } from '@divbelt/crafting';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  CardGrid,
  Empty,
  IconAction,
  Label,
  NumberSlider,
  Page,
  Row,
  Select,
  TextInput,
  Toggle,
  Trunc,
  usePlugin,
} from '@divbelt/ui';
import { useState } from 'react';
import {
  EMPTY_SESSION,
  type ActionState,
  type ApplyView,
  type BaseHit,
  type CurrencyInfo,
  type EssenceOption,
  type OddsView,
  type RevealOption,
  type Session,
  type Snapshot,
} from '../shared/types';
import { PLUGIN, useCall, useCatalog, useCraftSettings, useSession } from './hooks';
import { BasisChip, ItemBlock, OutcomeList, pressable, rowSx } from './parts';

const GROUPS: Array<{ id: CurrencyInfo['group']; title: string }> = [
  { id: 'orb', title: 'Orbs' },
  { id: 'essence', title: 'Essences' },
  { id: 'bone', title: 'Bones' },
  { id: 'reveal', title: 'Well of Souls' },
];

/** The crafting simulator: pick or paste an item, use currency and omens step by step, undo. */
export function SimulatorPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const catalog = useCatalog();
  const settings = useCraftSettings();
  const [session, save] = useSession();
  const current = session?.history.at(-1) ?? null;

  const [query, setQuery] = useState('');
  const [itemLevel, setItemLevel] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState('transmute');
  const [omensBy, setOmensBy] = useState<Record<string, string[]>>({});
  const [picked, setPicked] = useState('');
  const [offered, setReveal] = useState<{
    item: string;
    options: RevealOption[];
    rerolled: boolean;
    reasons: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const hits = useCall<BaseHit[]>('bases', query.trim() ? [query] : null) ?? [];
  const snap = useCall<Snapshot | null>('view', current ? [current] : null);
  const states = useCall<ActionState[]>('actions', current ? [current] : null);
  const essences = useCall<EssenceOption[]>('essences', current ? [current.base] : null) ?? [];

  const info = catalog?.currencies.find((c) => c.id === selected) ?? null;
  const omens = omensBy[selected] ?? [];
  const essenceOptions = essences
    .filter((e) => e.action === selected)
    .map((e) => ({ value: e.name, label: `${e.name}: ${e.mods.join(' or ')}` }));
  // the picked essence holds while it fits the item and the action, else the first one that does
  const essence = essenceOptions.some((o) => o.value === picked) ? picked : (essenceOptions[0]?.value ?? '');
  const input: ActionInput = {
    action: selected,
    ...(omens.length ? { omens } : {}),
    ...(info?.needsEssence && essence ? { essence } : {}),
  };
  const odds = useCall<OddsView>('odds', current ? [current, input] : null);

  // offered options belong to the item they were drawn for and to the reveal action
  const reveal =
    offered && offered.item === JSON.stringify(current) && info?.group === 'reveal' ? offered : null;

  const level = itemLevel ?? settings.itemLevel;
  const stateOf = (id: string) => states?.find((s) => s.id === id);
  const visible = (catalog?.currencies ?? []).filter((c) => !settings.hideBlocked || stateOf(c.id)?.allowed);

  const begin = (s: Session) => {
    save(s);
    setNotice('');
  };
  const start = async (base: string) => {
    const r = await api.invoke<Snapshot | null>('start', base, level);
    if (!r) return setNotice('That base cannot be crafted.');
    begin({ ...EMPTY_SESSION, ...session, history: [r.state], log: [], name: null });
  };
  const paste = async () => {
    const r = await api.invoke<{
      snapshot: Snapshot | null;
      name: string | null;
      unmatched: string[];
      error: string | null;
    }>('paste');
    if (!r.snapshot) return setNotice(r.error ?? 'The clipboard holds no item.');
    begin({ ...EMPTY_SESSION, ...session, history: [r.snapshot.state], log: [], name: r.name });
    if (r.unmatched.length)
      setNotice(
        `${r.unmatched.length} mod line${r.unmatched.length > 1 ? 's' : ''} did not match and are left out.`,
      );
  };
  const push = (r: ApplyView) => {
    if (!session || !r.ok || !r.state) return setNotice(r.reasons[0] ?? 'That did not work.');
    save({
      ...session,
      history: [...session.history, r.state],
      log: [...session.log, r.message],
      seed: session.seed + 1,
    });
    setNotice('');
  };
  const use = async () => {
    if (!session || !current || busy) return;
    setBusy(true);
    try {
      if (info?.group === 'reveal') {
        const r = await api.invoke<{ options: RevealOption[]; reasons: string[] }>(
          'revealOptions',
          current,
          omens,
          session.seed,
        );
        setReveal({ ...r, item: JSON.stringify(current), rerolled: false });
        save({ ...session, seed: session.seed + 1 });
      } else push(await api.invoke<ApplyView>('apply', current, input, session.seed));
    } finally {
      setBusy(false);
    }
  };
  const reroll = async () => {
    if (!session || !current || !reveal) return;
    const r = await api.invoke<{ options: RevealOption[]; reasons: string[] }>(
      'revealOptions',
      current,
      omens,
      session.seed,
    );
    setReveal({ ...r, item: JSON.stringify(current), rerolled: true });
    save({ ...session, seed: session.seed + 1 });
  };
  const pick = async (modId: string) => {
    if (!session || !current) return;
    push(await api.invoke<ApplyView>('reveal', current, modId, session.seed));
  };
  const undo = () =>
    session &&
    session.history.length > 1 &&
    save({ ...session, history: session.history.slice(0, -1), log: session.log.slice(0, -1) });
  const reset = () =>
    session &&
    session.history.length > 1 &&
    save({ ...session, history: session.history.slice(0, 1), log: [] });
  const toggleOmen = (id: string, on: boolean) =>
    setOmensBy((m) => ({
      ...m,
      [selected]: on ? [...(m[selected] ?? []), id] : (m[selected] ?? []).filter((x) => x !== id),
    }));

  const echo = omens.includes('abyssal-echoes');

  return (
    <Page title="Crafting simulator" sub="Use currency and omens on an item and see every chance first">
      <CardGrid cols="2:1">
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <Card
            title="Item"
            testId="craft-item-card"
            hint={
              session?.history.length ? `Step ${session.history.length - 1}` : 'Pick a base or paste an item'
            }
            actions={
              <>
                <IconAction
                  title="Undo"
                  onClick={undo}
                  testId="craft-undo"
                  disabled={!session || session.history.length < 2}
                >
                  <UndoRounded fontSize="small" />
                </IconAction>
                <IconAction
                  title="Back to the start item"
                  onClick={reset}
                  testId="craft-reset"
                  disabled={!session || session.history.length < 2}
                >
                  <RestartAltRounded fontSize="small" />
                </IconAction>
              </>
            }
          >
            {snap ? (
              <ItemBlock view={snap.view} name={session?.name ?? null} />
            ) : (
              <Box sx={{ height: 262 }}>
                <Empty fill>Search for a base on the right, or copy an item in the game and paste it.</Empty>
              </Box>
            )}
          </Card>
          <Card
            title={info ? info.name : 'Outcomes'}
            hint={info?.summary}
            testId="craft-odds-card"
            actions={
              <>
                {odds?.allowed && catalog && (
                  <BasisChip estimate={odds.estimate} notes={odds.notes} weightNote={catalog.weightNote} />
                )}
                <Button
                  variant="contained"
                  size="small"
                  onClick={() => void use()}
                  disabled={!odds?.allowed || busy}
                  data-testid="craft-use"
                  sx={{ width: 112 }}
                >
                  {info?.group === 'reveal' ? 'Reveal' : 'Use'}
                </Button>
              </>
            }
          >
            <Box sx={{ height: 360, overflowY: 'auto' }}>
              {reveal ? (
                <Box data-testid="craft-reveal">
                  <Box sx={{ display: 'flex', alignItems: 'center', height: 36 }}>
                    <Box sx={{ flex: 1 }}>
                      <Label>Pick the mod to keep</Label>
                    </Box>
                    <Button
                      size="small"
                      onClick={() => void reroll()}
                      sx={{ visibility: echo && !reveal.rerolled ? 'visible' : 'hidden' }}
                      data-testid="craft-reroll"
                    >
                      Reroll options
                    </Button>
                  </Box>
                  {reveal.reasons.map((r) => (
                    <Typography key={r} variant="body2" color="text.secondary">
                      {r}
                    </Typography>
                  ))}
                  {reveal.options.map((o) => (
                    <Box
                      key={o.modId}
                      {...pressable(() => void pick(o.modId))}
                      sx={rowSx(false)}
                      data-testid="craft-option"
                    >
                      <Typography
                        variant="caption"
                        sx={{ width: 32, fontWeight: 700, color: 'text.secondary' }}
                      >
                        {o.tier ? `T${o.tier}` : ''}
                      </Typography>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Trunc>{o.label}</Trunc>
                      </Box>
                    </Box>
                  ))}
                </Box>
              ) : (
                <OutcomeList
                  odds={current ? odds : null}
                  empty={current ? 'Working out the chances.' : 'Start an item first.'}
                />
              )}
            </Box>
          </Card>
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <Card
            title="Start"
            hint="Search a base or paste an item"
            actions={
              <IconAction
                title="Paste an item from the clipboard"
                onClick={() => void paste()}
                testId="craft-paste"
              >
                <ContentPasteRounded fontSize="small" />
              </IconAction>
            }
          >
            <TextInput
              value={query}
              onChange={setQuery}
              placeholder="Base name"
              width="100%"
              testId="craft-search"
            />
            <Box sx={{ mt: 1, height: 144, overflowY: 'auto' }} data-testid="craft-bases">
              {hits.map((h) => (
                <Box key={h.name} {...pressable(() => void start(h.name))} sx={rowSx(false)}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Trunc color="var(--ek-item-normal)">{h.name}</Trunc>
                  </Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    noWrap
                    sx={{ width: 96, textAlign: 'right' }}
                  >
                    {h.itemClass}
                  </Typography>
                </Box>
              ))}
            </Box>
            <Row label="Item level">
              <NumberSlider value={level} min={1} max={100} onChange={setItemLevel} width={180} />
            </Row>
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              component="div"
              sx={{ height: 20 }}
              data-testid="craft-notice"
            >
              {notice}
            </Typography>
          </Card>
          <Card title="Currency" testId="craft-currency">
            <Box sx={{ height: 300, overflowY: 'auto' }}>
              {GROUPS.map((g) => {
                const list = visible.filter((c) => c.group === g.id);
                if (!list.length) return null;
                return (
                  <Box key={g.id} sx={{ mb: 1 }}>
                    <Label>{g.title}</Label>
                    {list.map((c) => {
                      const st = stateOf(c.id);
                      const row = (
                        <Box
                          {...pressable(() => setSelected(c.id))}
                          aria-pressed={selected === c.id}
                          data-testid="craft-currency-row"
                          sx={rowSx(selected === c.id)}
                        >
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Trunc color={st && !st.allowed ? 'text.secondary' : undefined}>{c.name}</Trunc>
                          </Box>
                        </Box>
                      );
                      // one wrapper for every row, so rows keep their elements when the reasons arrive
                      return (
                        <Tooltip key={c.id} title={st?.reason ?? ''} placement="left">
                          {row}
                        </Tooltip>
                      );
                    })}
                  </Box>
                );
              })}
            </Box>
          </Card>
          <Card title="Omens" hint={info ? `For ${info.name}` : undefined} testId="craft-omens">
            <Box sx={{ height: 160, overflowY: 'auto' }}>
              {info && info.omens.length === 0 && <Empty>No omen changes this currency.</Empty>}
              {info?.omens.map((o) => (
                <Row key={o.id} label={o.name} hint={o.summary}>
                  <Toggle
                    checked={omens.includes(o.id)}
                    onChange={(v) => toggleOmen(o.id, v)}
                    label={o.name}
                  />
                </Row>
              ))}
            </Box>
            <Box sx={{ visibility: info?.needsEssence ? 'visible' : 'hidden', mt: 1 }}>
              <Label>Essence</Label>
              <Select
                value={essence}
                options={essenceOptions}
                onChange={setPicked}
                width="100%"
                testId="craft-essence"
              />
            </Box>
          </Card>
          <Card title="History" count={session?.log.length ?? 0}>
            <Box sx={{ height: 180, overflowY: 'auto' }} data-testid="craft-history">
              {!session?.log.length && <Empty>Every step shows here.</Empty>}
              {session?.log.map((l, i) => (
                <Box key={i} sx={{ display: 'flex', gap: 1, height: 28, alignItems: 'center' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ width: 24, flexShrink: 0 }}>
                    {i + 1}
                  </Typography>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Trunc variant="caption">{l}</Trunc>
                  </Box>
                </Box>
              ))}
            </Box>
          </Card>
        </Box>
      </CardGrid>
      {catalog && (
        <Typography variant="caption" color="text.secondary" component="div">
          {[...catalog.rules, catalog.weightNote].join(' ')}
        </Typography>
      )}
    </Page>
  );
}
