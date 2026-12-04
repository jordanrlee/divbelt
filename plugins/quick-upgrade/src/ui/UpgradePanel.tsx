import CloseRounded from '@mui/icons-material/CloseRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { Box, Button, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, ItemName, Label, Trunc, usePlugin, usePluginData, usePluginEvent } from '@divbelt/ui';
import { useState } from 'react';
import { filtersLine, minimumLine } from '../shared/format';
import type { Choice, Session } from '../shared/types';
import { ProfileArt } from './ProfileArt';
import { StatTable } from './StatTable';

const PLUGIN = 'quick-upgrade';

const newest = (a: Session | null, b: Session | null): Session | null =>
  !a ? b : !b ? a : a.id >= b.id ? a : b;

/** The picker: choose a profile, read the search it builds, then run that one search. */
export function UpgradePanel({ close }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const initial = usePluginData<Session>(PLUGIN, 'session');
  const list = usePluginData<Choice[]>(PLUGIN, 'choices', [], ['profiles']);
  const [pushed, setPushed] = useState<Session | null>(null);
  usePluginEvent<Session>(PLUGIN, 'session', setPushed);
  const s = newest(pushed, initial.data);
  const ready = s?.state === 'ready' || s?.state === 'done';
  const locked = s?.state !== 'ready';

  return (
    <Box
      data-testid="upgrade-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2, gap: 1.5 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, minHeight: 44 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {s?.item ? (
            <>
              <ItemName name={s.item.name} baseType={s.item.baseType} rarity={s.item.rarity} />
              <Trunc variant="caption">
                {[s.item.categoryLabel, s.item.levelReq ? `requires level ${s.item.levelReq}` : '']
                  .filter(Boolean)
                  .join(', ')}
              </Trunc>
            </>
          ) : (
            <Typography variant="h3">Quick upgrade</Typography>
          )}
        </Box>
        <IconAction title="Close" onClick={close} testId="upgrade-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>

      {!ready && (
        <Box
          sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', px: 3 }}
          data-testid="upgrade-error"
        >
          <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
            {s?.error ?? 'Hover an item in the game and press the hotkey.'}
          </Typography>
        </Box>
      )}

      {ready && s && (
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex', gap: 2 }}>
          <Box sx={{ width: 264, flexShrink: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <Label>Profile</Label>
            <Box
              sx={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 0.5,
              }}
              data-testid="upgrade-choices"
            >
              {(list.data ?? []).map((c) => (
                <ChoiceRow
                  key={c.id}
                  choice={c}
                  selected={c.id === s.choice}
                  disabled={locked}
                  onPick={() => void api.invoke('choose', c.id)}
                />
              ))}
            </Box>
          </Box>
          <Summary
            s={s}
            onSearch={() => void api.invoke('search', s.id)}
            onOpen={(url) => void api.invoke('open', url)}
          />
        </Box>
      )}
    </Box>
  );
}

function ChoiceRow({
  choice,
  selected,
  disabled,
  onPick,
}: {
  choice: Choice;
  selected: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  return (
    <Box
      role="button"
      aria-pressed={selected}
      aria-label={choice.name}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      onClick={() => !disabled && !selected && onPick()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !disabled && !selected && onPick()}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.25,
        height: 56,
        flexShrink: 0,
        px: 1,
        borderRadius: 'var(--ek-r-inner)',
        cursor: disabled ? 'default' : 'pointer',
        bgcolor: selected ? 'var(--ek-obs4)' : 'transparent',
        opacity: disabled && !selected ? 0.6 : 1,
        '&:hover': { bgcolor: selected ? 'var(--ek-obs4)' : disabled ? 'transparent' : 'var(--ek-obs2)' },
        outline: 'none',
        '&:focus-visible': { bgcolor: 'var(--ek-obs2)' },
      }}
    >
      <ProfileArt icon={choice.icon} name={choice.name} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" sx={{ fontWeight: 700 }} color={selected ? 'text.primary' : undefined}>
          {choice.name}
        </Trunc>
        <Trunc variant="caption">{choice.description}</Trunc>
      </Box>
    </Box>
  );
}

function Summary({
  s,
  onSearch,
  onOpen,
}: {
  s: Session;
  onSearch: () => void;
  onOpen: (url: string) => void;
}) {
  const q = s.query;
  const message = s.queryError ?? s.openError;
  return (
    <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1, minHeight: 0 }}>
      <Box sx={{ minHeight: 44 }}>
        <Trunc variant="h3">{q?.profileName ?? 'No search'}</Trunc>
        <Trunc variant="caption">{q?.reason ?? (q ? 'Weights from the profile' : '')}</Trunc>
      </Box>
      {q ? (
        <StatTable stats={q.stats} testId="upgrade-stats" />
      ) : (
        <Box sx={{ flex: 1, bgcolor: 'var(--ek-well)', borderRadius: 'var(--ek-r-inner)' }} />
      )}
      <Box sx={{ height: 60 }} data-testid="upgrade-summary">
        {q && (
          <>
            <Trunc variant="body2">{minimumLine(q)}</Trunc>
            <Trunc variant="caption">{filtersLine(q, s.item?.categoryLabel ?? '')}</Trunc>
            <Trunc variant="caption">
              {q.dropped > 0
                ? `${q.dropped} lighter stats are left out to keep the search small.`
                : `${q.stats.length} weighted stats in one search on ${q.league}.`}
            </Trunc>
          </>
        )}
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 36 }}>
        <Box sx={{ flex: 1, minWidth: 0 }} data-testid="upgrade-message">
          {message ? (
            <Trunc variant="body2" color="var(--ek-crit)">
              {message}
            </Trunc>
          ) : s.state === 'done' && s.result ? (
            <Trunc variant="body2" color="var(--ek-good)">
              Opened the search on the trade site.
            </Trunc>
          ) : (
            <Trunc variant="caption">The trade site runs the search in your browser.</Trunc>
          )}
        </Box>
        {s.state === 'done' && s.result ? (
          <Button
            variant="outlined"
            startIcon={<OpenInNewRounded />}
            onClick={() => onOpen(s.result!.url)}
            data-testid="upgrade-open"
            sx={{ width: 168, flexShrink: 0 }}
          >
            Open again
          </Button>
        ) : (
          <Button
            variant="contained"
            startIcon={<SearchRounded />}
            disabled={!q || s.state !== 'ready'}
            onClick={onSearch}
            data-testid="upgrade-search"
            sx={{ width: 168, flexShrink: 0 }}
          >
            Open search
          </Button>
        )}
      </Box>
    </Box>
  );
}
