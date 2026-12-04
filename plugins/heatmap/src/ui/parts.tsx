import { Typography } from '@mui/material';
import { usePlugin, usePluginData, type Option } from '@divbelt/ui';
import { useState } from 'react';
import { DEFAULT_PICKS, type HeatmapPicks, type HeatmapState, type Outcome } from '../shared/types';
import { CLASSES } from '../shared/url';

export const PLUGIN = 'heatmap';

export const CLASS_OPTIONS: Option[] = CLASSES.map((c) => ({ value: c.name, label: c.name }));

/** The ascendancies of a class, after an entry for any ascendancy. */
export const ascendancyOptions = (className: string): Option[] => [
  { value: '', label: 'Any ascendancy' },
  ...(CLASSES.find((c) => c.name === className)?.ascendancies ?? []).map((a) => ({ value: a, label: a })),
];

/** The app league first, then every poe.ninja build league, plus a saved league poe.ninja no longer lists. */
export function leagueOptions(st: HeatmapState | null): Option[] {
  const app = st?.appLeague ? `App league (${st.appLeague})` : 'App league';
  const list = (st?.leagues ?? []).map((l) => ({ value: l.name, label: l.name }));
  const saved = st?.picks.league;
  if (saved && !list.some((o) => o.value === saved)) list.push({ value: saved, label: saved });
  return [{ value: '', label: app }, ...list];
}

/** "Titan, level 92" for the active build. */
export const activeText = (a: HeatmapState['active']): string =>
  a ? `${a.ascendancy || a.className}, level ${a.level}` : 'No active build';

/** The plugin state, the picks with a save that keeps them, and the open actions with their last error. */
export function useHeatmap() {
  const api = usePlugin(PLUGIN);
  const live = usePluginData<HeatmapState>(PLUGIN, 'state', [], ['changed']);
  const [draft, setDraft] = useState<HeatmapPicks | null>(null);
  const [error, setError] = useState<string | null>(null);
  const picks = draft ?? live.data?.picks ?? DEFAULT_PICKS;

  const save = async (next: HeatmapPicks) => {
    setDraft(next);
    setError(null);
    const out = await api.invoke<Outcome<null>>('save', next);
    if (!out.ok) setError(out.error);
    setDraft(null);
  };
  const set = (patch: Partial<HeatmapPicks>) => {
    const next = { ...picks, ...patch };
    // a new class resets the ascendancy, which belongs to the old class
    if (patch.className && patch.className !== picks.className) next.ascendancy = '';
    void save(next);
  };
  const run = async (method: 'open' | 'open-active'): Promise<boolean> => {
    setError(null);
    try {
      const out = await api.invoke<Outcome<string>>(method);
      if (!out.ok) setError(out.error);
      return out.ok;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return false;
    }
  };
  return { state: live.data, picks, set, run, error: error ?? live.error };
}

/** A one-line error in a fixed-height slot, so nothing below it moves. */
export function Note({ text, testId }: { text: string | null; testId?: string }) {
  return (
    <Typography
      variant="caption"
      component="div"
      data-testid={testId}
      noWrap
      title={text ?? undefined}
      sx={{
        height: 20,
        lineHeight: '20px',
        color: 'var(--ek-crit)',
        visibility: text ? 'visible' : 'hidden',
      }}
    >
      {text ?? ' '}
    </Typography>
  );
}
