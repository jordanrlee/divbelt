import { invoke, usePluginData, usePluginEvent } from '@divbelt/ui';
import { useEffect, useMemo, useState } from 'react';
import { treeModel, type TreeModel } from '../shared/compact';
import type { ActiveBuildView, CompactTree, TreeSprites, TreeStatus } from '../shared/types';
import type { SpriteSheet } from './render';

export const PLUGIN = 'passive-tree';

export const call = <T>(method: string, ...args: unknown[]) =>
  invoke('plugin:invoke', PLUGIN, method, args) as Promise<T>;

/** The load status, the tree model (fetched once per data version) and the icon sheet once it loads. */
export function useTree(): {
  status: TreeStatus | null;
  model: TreeModel | null;
  sprites: SpriteSheet | null;
} {
  const status = usePluginData<TreeStatus>(PLUGIN, 'status', [], ['status']).data;
  const version = status?.version ?? null;
  const [tree, setTree] = useState<CompactTree | null>(null);
  const [sprites, setSprites] = useState<SpriteSheet | null>(null);

  useEffect(() => {
    if (!version) return;
    let alive = true;
    void call<CompactTree | null>('tree').then((t) => alive && t && setTree(t));
    return () => {
      alive = false;
    };
  }, [version]);

  const treeVersion = tree?.version ?? null;
  useEffect(() => {
    if (!treeVersion) return;
    let alive = true;
    void call<TreeSprites | null>('sprites', treeVersion).then((s) => {
      if (!alive || !s || typeof Image === 'undefined') return;
      const img = new Image();
      img.onload = () => alive && setSprites({ image: img, frames: s.frames });
      img.src = s.image;
    });
    return () => {
      alive = false;
    };
  }, [treeVersion]);

  const model = useMemo(() => (tree ? treeModel(tree) : null), [tree]);
  return { status, model, sprites };
}

/** A date for notes about the data, such as "2 Dec 2026". */
export const shortDate = (t: number) => new Date(t).toLocaleDateString(undefined, { dateStyle: 'medium' });

/** The active build, with a flag that tells "none" apart from "not loaded yet". */
export function useBuild(): { loaded: boolean; value: ActiveBuildView | null } {
  const [state, setState] = useState<{ loaded: boolean; value: ActiveBuildView | null }>({
    loaded: false,
    value: null,
  });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    void call<ActiveBuildView | null>('build').then((value) => alive && setState({ loaded: true, value }));
    return () => {
      alive = false;
    };
  }, [tick]);
  usePluginEvent(PLUGIN, 'build', () => setTick((t) => t + 1));
  return state;
}
