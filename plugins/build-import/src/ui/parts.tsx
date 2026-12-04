import { Box, Typography } from '@mui/material';
import type { BuildItem } from '@divbelt/build';
import type { Rarity } from '@divbelt/item-parser';
import { rarityColor, Trunc, usePlugin } from '@divbelt/ui';
import { useState, type ReactNode } from 'react';
import type { Outcome } from '../shared/types';

export const PLUGIN = 'build-import';

/** Fixed list heights, so a card never changes size when its list fills. */
export const LIST_HEIGHT = 288;
export const ROW_HEIGHT = 48;

const RARITY: Record<BuildItem['rarity'], Rarity> = {
  Normal: 'normal',
  Magic: 'magic',
  Rare: 'rare',
  Unique: 'unique',
  Relic: 'unique',
  Unknown: 'normal',
};

/** The game color of an item rarity. */
export const itemColor = (r: BuildItem['rarity']): string => rarityColor(RARITY[r] ?? 'normal');

export interface Message {
  text: string;
  tone: 'good' | 'crit';
}

/** A one-line message in a fixed-height slot, so nothing below it moves. */
export function Note({ msg, testId }: { msg: Message | null; testId?: string }) {
  return (
    <Typography
      variant="caption"
      component="div"
      data-testid={testId}
      noWrap
      title={msg?.text}
      sx={{
        height: 20,
        lineHeight: '20px',
        color: msg?.tone === 'good' ? 'var(--ek-good)' : 'var(--ek-crit)',
        visibility: msg ? 'visible' : 'hidden',
      }}
    >
      {msg?.text ?? ' '}
    </Typography>
  );
}

/** A plain sentence for a card that has nothing else to show. */
export function Sentence({ children, testId }: { children: string; testId?: string }) {
  return (
    <Typography variant="body2" color="text.secondary" data-testid={testId} sx={{ lineHeight: 1.5 }}>
      {children}
    </Typography>
  );
}

/** The level in a fixed-width column of tabular digits. */
export function Level({ value }: { value: number }) {
  return (
    <Typography
      variant="body2"
      title="Level"
      sx={{ width: 32, flexShrink: 0, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
    >
      {value}
    </Typography>
  );
}

/** A list row of fixed height. */
export function ListRow({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <Box
      data-testid={testId}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        height: ROW_HEIGHT,
        px: 1,
        borderRadius: 'var(--ek-r-inner)',
        '&:hover': { bgcolor: 'var(--ek-obs2)' },
      }}
    >
      {children}
    </Box>
  );
}

/** Two lines in a flexible column: a bold name and a dim caption. */
export function NameCell({ name, sub }: { name: string; sub: string }) {
  return (
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Trunc variant="body2" sx={{ fontWeight: 700 }}>
        {name}
      </Trunc>
      <Trunc variant="caption" color="text.secondary">
        {sub}
      </Trunc>
    </Box>
  );
}

/** One dim caption in a fixed-width column. */
export function Cell({ text, width }: { text: string; width: number }) {
  return (
    <Box sx={{ width, flexShrink: 0, minWidth: 0 }}>
      <Trunc variant="caption" color="text.secondary">
        {text}
      </Trunc>
    </Box>
  );
}

/** Runs one plugin call at a time and keeps the message it leaves. */
export function useAction() {
  const api = usePlugin(PLUGIN);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Message | null>(null);
  const run = async <T,>(
    id: string,
    method: string,
    args: unknown[],
    success?: (value: T) => string | null,
  ): Promise<boolean> => {
    setBusy(id);
    setMsg(null);
    try {
      const out = await api.invoke<Outcome<T> | undefined>(method, ...args);
      if (out && !out.ok) {
        setMsg({ text: out.error, tone: 'crit' });
        return false;
      }
      const text = out && success ? success(out.value) : null;
      setMsg(text ? { text, tone: 'good' } : null);
      return true;
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : String(err), tone: 'crit' });
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, msg, run, setMsg };
}

/** A date and time such as "2 Dec 2026, 11:30". */
export const when = (t: number): string =>
  new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
