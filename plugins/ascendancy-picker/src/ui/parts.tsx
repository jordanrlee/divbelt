import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { Box, ButtonBase, Tooltip, Typography } from '@mui/material';
import type { CharacterSummary } from '@divbelt/characters';
import { Chip, Empty, Label, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useEffect, useState } from 'react';
import { groupByClass, inLeague } from '../shared/characters';
import { CLASSES } from '../shared/classes';
import type { CharacterState } from '../shared/types';

export const PLUGIN = 'ascendancy-picker';

/** A one-line error or hint in a fixed-height slot, so nothing below it moves. */
export function Note({ text, testId }: { text: string | null; testId?: string }) {
  return (
    <Typography
      variant="caption"
      component="div"
      data-testid={testId}
      noWrap
      title={text ?? undefined}
      sx={{ minHeight: 20, color: 'var(--ek-crit)', visibility: text ? 'visible' : 'hidden' }}
    >
      {text ?? ' '}
    </Typography>
  );
}

/** Every class as a tile with its ascendancies; picking one calls onPick with its name. */
export function ClassGrid({ onPick, league }: { onPick: (ascendancy: string) => void; league: string }) {
  return (
    <Box
      data-testid="ap-classes"
      sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}
    >
      {CLASSES.map((c) => (
        <Box
          key={c.name}
          data-testid="ap-class"
          sx={{ bgcolor: 'var(--ek-obs2)', borderRadius: 'var(--ek-radius)', p: 1.5, minWidth: 0 }}
        >
          <Trunc variant="h4" sx={{ px: 1, mb: 0.75 }}>
            {c.name}
          </Trunc>
          {c.ascendancies.map((a) => (
            <Tooltip
              key={a}
              title={league ? `Builds on poe.ninja for ${league}` : 'Builds on poe.ninja'}
              placement="top"
              enterDelay={400}
            >
              <ButtonBase
                onClick={() => onPick(a)}
                data-testid="ap-ascendancy"
                sx={{
                  width: '100%',
                  height: 32,
                  px: 1,
                  gap: 1,
                  justifyContent: 'flex-start',
                  textAlign: 'left',
                  borderRadius: 'var(--ek-r-inner)',
                  '&:hover, &.Mui-focusVisible': { bgcolor: 'var(--ek-obs3)' },
                }}
              >
                <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0 }}>
                  {a}
                </Typography>
                <OpenInNewRounded sx={{ fontSize: 16, color: 'text.secondary', flexShrink: 0 }} />
              </ButtonBase>
            </Tooltip>
          ))}
        </Box>
      ))}
    </Box>
  );
}

/** Characters grouped under their base class; those in the app league carry a tag. */
export function CharacterList({
  characters,
  league,
  emptyText,
}: {
  characters: CharacterSummary[];
  league: string;
  emptyText: string;
}) {
  const groups = groupByClass(characters);
  if (groups.length === 0) return <Empty>{emptyText}</Empty>;
  return (
    <Box data-testid="ap-characters" sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {groups.map((g) => (
        <Box key={g.baseClass} data-testid="ap-group">
          <Label>{`${g.baseClass} (${g.characters.length})`}</Label>
          {g.characters.map((c) => (
            <CharacterRow key={`${c.name}/${c.league}`} c={c} current={inLeague(c, league)} />
          ))}
        </Box>
      ))}
    </Box>
  );
}

function CharacterRow({ c, current }: { c: CharacterSummary; current: boolean }) {
  return (
    <Box
      data-testid="ap-character"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        height: 48,
        px: 1,
        borderRadius: 'var(--ek-r-inner)',
        '&:hover': { bgcolor: 'var(--ek-obs2)' },
      }}
    >
      <Typography
        variant="body2"
        sx={{ width: 40, flexShrink: 0, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
        title="Level"
      >
        {c.level}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" sx={{ fontWeight: 700 }}>
          {c.name}
        </Trunc>
        <Trunc variant="caption" color="text.secondary">
          {c.className || 'Unknown class'}
        </Trunc>
      </Box>
      <Box sx={{ width: 150, flexShrink: 0, minWidth: 0 }}>
        <Trunc variant="caption" color="text.secondary">
          {c.league}
        </Trunc>
      </Box>
      <Box
        data-testid="ap-current"
        sx={{ width: 96, flexShrink: 0, display: 'flex', visibility: current ? 'visible' : 'hidden' }}
      >
        <Chip tone="good" title="Plays in the league picked in the app settings">
          This league
        </Chip>
      </Box>
    </Box>
  );
}

/** The cached character list, a refresh that refetches it, and the latest error. */
export function useCharacters() {
  const api = usePlugin(PLUGIN);
  const live = usePluginData<CharacterState>(PLUGIN, 'characters', [], ['changed']);
  const [busy, setBusy] = useState(false);
  // a refresh error belongs to the list it was shown with; a newer list clears it
  const [failed, setFailed] = useState<{ error: string; data: CharacterState | null } | null>(null);
  const refresh = async () => {
    const base = live.data;
    setBusy(true);
    setFailed(null);
    try {
      const next = await api.invoke<CharacterState>('characters', { refresh: true });
      if (next.error) setFailed({ error: next.error, data: base });
    } catch (err) {
      setFailed({ error: err instanceof Error ? err.message : String(err), data: base });
    } finally {
      setBusy(false);
    }
  };
  const refreshError = failed && failed.data === live.data ? failed.error : null;
  return {
    state: live.data,
    loading: busy || (live.data === null && !live.error),
    error: refreshError ?? live.data?.error ?? live.error,
    refresh: () => void refresh(),
  };
}

/** The current time, updated every half minute for age labels. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
