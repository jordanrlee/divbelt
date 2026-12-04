import type { SvgIconComponent } from '@mui/icons-material';
import { Box, type SxProps, type Theme } from '@mui/material';
import type { CustomIcon } from '@divbelt/plugin-api/ui';
import { bridge } from '@divbelt/ui';
import { createElement, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { BUILTIN_PACKS, CUSTOM_PACK, splitKey } from './packs';
import type { IconPack, PackIcon } from './types';

// one shared copy of the uploaded icons per window, kept current from the main process
let custom: readonly CustomIcon[] = [];
let started = false;
const listeners = new Set<() => void>();
const publish = (next: unknown) => {
  custom = Array.isArray(next) ? (next as CustomIcon[]) : [];
  for (const fn of listeners) fn();
};

function start(): void {
  if (started) return;
  started = true;
  try {
    const b = bridge();
    b.on('icons:changed', publish);
    void b.invoke('icons:custom').then(publish, () => publish([]));
  } catch {
    // outside the app there are no uploaded icons
  }
}

const subscribe = (fn: () => void) => {
  start();
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Forgets the shared uploaded icons, so a test starts clean. */
export function resetIconStore(): void {
  custom = [];
  started = false;
  listeners.clear();
}

/** The icons the user uploaded, kept current in every window. */
export const useCustomIcons = (): readonly CustomIcon[] => useSyncExternalStore(subscribe, () => custom);

/** Every pack in tab order: the built-in packs, then the user's own. */
export function useIconPacks(): readonly IconPack[] {
  const mine = useCustomIcons();
  return useMemo(
    () => [
      ...BUILTIN_PACKS,
      {
        id: CUSTOM_PACK,
        name: 'Custom',
        license: 'Your own images',
        icons: mine.map((c): PackIcon => ({ name: c.name, words: '', src: c.src })),
      },
    ],
    [mine],
  );
}

const indexes = new WeakMap<IconPack, Map<string, PackIcon>>();
const byName = (pack: IconPack): Map<string, PackIcon> => {
  let m = indexes.get(pack);
  if (!m) indexes.set(pack, (m = new Map(pack.icons.map((i) => [i.name, i]))));
  return m;
};

/** The icon for a key such as "star" or "custom/boss", or null when no pack has it. */
export function useIcon(key: string): PackIcon | null {
  const packs = useIconPacks();
  const { pack, name } = splitKey(key);
  const p = packs.find((x) => x.id === pack);
  return p ? (byName(p).get(name) ?? null) : null;
}

const loaded = new Map<PackIcon, SvgIconComponent>();

/** The SVG component of an icon, once its chunk has loaded; components are module-level, so stable. */
function useSvg(icon: PackIcon): SvgIconComponent | null {
  const ready = (i: PackIcon) => i.Svg ?? loaded.get(i) ?? null;
  const [state, setState] = useState(() => ({ icon, Svg: ready(icon) }));
  if (state.icon !== icon) setState({ icon, Svg: ready(icon) });
  const missing = state.icon === icon && !state.Svg;
  useEffect(() => {
    if (!missing || !icon.load) return;
    let alive = true;
    void icon.load().then((Svg) => {
      loaded.set(icon, Svg);
      if (alive) setState((s) => (s.icon === icon ? { icon, Svg } : s));
    });
    return () => {
      alive = false;
    };
  }, [icon, missing]);
  return state.icon === icon ? state.Svg : null;
}

/**
 * One icon at the size of the text around it. SVG icons take `color`; images keep their own colors
 * and show through <img>, so an uploaded SVG cannot run script.
 */
export function IconView({
  icon,
  label,
  color,
  sx,
  testId,
}: {
  icon: PackIcon;
  label: string;
  color?: string | null;
  sx?: SxProps<Theme>;
  testId?: string;
}) {
  const Svg = useSvg(icon);
  const base = { width: '1em', height: '1em', flexShrink: 0 } as const;
  if (icon.src)
    return (
      <Box
        component="img"
        src={icon.src}
        alt={label}
        draggable={false}
        data-testid={testId}
        sx={[base, { objectFit: 'contain' }, ...(Array.isArray(sx) ? sx : [sx])]}
      />
    );
  if (!Svg)
    return (
      <Box
        component="span"
        role="img"
        aria-label={label}
        data-testid={testId}
        sx={[base, { display: 'inline-block' }, ...(Array.isArray(sx) ? sx : [sx])]}
      />
    );
  // each icon component is a module constant from its chunk, so its identity is stable across renders
  return createElement(Svg, {
    'aria-label': label,
    'data-testid': testId,
    sx: [{ fontSize: '1em', color: color ?? 'inherit' }, ...(Array.isArray(sx) ? sx : [sx])],
  } as Record<string, unknown>);
}
