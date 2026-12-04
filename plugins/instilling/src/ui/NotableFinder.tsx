import { Box, ButtonBase, Typography } from '@mui/material';
import { Card, Chip, Empty, Label, MiniTree, TextInput, Trunc, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import type { BuildReach, FinderResult, NotableHit, NotablePlace } from '../shared/types';
import { EmotionIcon, PLUGIN, PriceSlot } from './parts';

const ROW = 56;
const PART_ROW = 30;
const STAT_BOX = 60;
const TREE_HEIGHT = 184;
const BOX_HEIGHT = 520;
const SEARCH_MAX = 120;

/** One plain sentence for how far the active build is from a notable. */
export function reachText(r: BuildReach): string {
  if (r.kind === 'none') return 'Import a build to see how far this notable is from your tree';
  if (r.kind === 'allocated') return `${r.build} already allocates this notable`;
  if (r.kind === 'unreachable') return `${r.build} has no path to this notable`;
  return `${r.points} ${r.points === 1 ? 'point' : 'points'} from ${r.build}`;
}

/** Search every notable by name or effect and see its recipe, cost and place on the tree. */
export function NotableFinder() {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const { data } = usePluginData<FinderResult>(PLUGIN, 'find', [query], ['changed']);
  const hits = query.trim() ? (data?.hits ?? []) : [];
  const selected = hits.find((h) => h.hash === picked) ?? hits[0] ?? null;

  return (
    <Card
      title="Find a notable"
      hint="Search by name or by what it does to see how to instil it, what it costs and where it sits"
      testId="inst-finder"
    >
      <Box sx={{ mb: 1.5 }}>
        <TextInput
          value={query}
          onChange={(v) => {
            setQuery(v);
            setPicked(null);
          }}
          placeholder="Notable name or effect, such as Tribal Fury or splash damage"
          width="100%"
          maxLength={SEARCH_MAX}
          testId="inst-find"
        />
      </Box>
      {data?.problem ? (
        <Empty>{data.problem}</Empty>
      ) : !query.trim() ? (
        <Empty>Type a notable name or part of what it does.</Empty>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr)' },
          }}
        >
          <Box sx={{ height: BOX_HEIGHT, overflowY: 'auto' }} data-testid="inst-find-list">
            {data?.loading && !hits.length ? (
              <Empty>Loading the passive tree.</Empty>
            ) : !hits.length ? (
              <Empty>No notable matches.</Empty>
            ) : (
              hits.map((h) => (
                <HitRow
                  key={h.hash}
                  hit={h}
                  selected={h.hash === selected?.hash}
                  onPick={() => setPicked(h.hash)}
                />
              ))
            )}
          </Box>
          <HitDetail hit={selected} />
        </Box>
      )}
    </Card>
  );
}

function HitRow({ hit: h, selected, onPick }: { hit: NotableHit; selected: boolean; onPick: () => void }) {
  return (
    <ButtonBase
      onClick={onPick}
      aria-label={h.name}
      aria-pressed={selected}
      data-testid={`inst-hit-${h.hash}`}
      sx={{
        width: '100%',
        height: ROW,
        display: 'flex',
        alignItems: 'center',
        gap: 1.25,
        px: 1.25,
        justifyContent: 'flex-start',
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-well)' },
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <Trunc variant="body2" sx={{ fontWeight: 700 }}>
          {h.name}
        </Trunc>
        <Trunc variant="caption" color="text.secondary">
          {h.lines.join('. ') || 'No stats'}
        </Trunc>
      </Box>
      <Box sx={{ flexShrink: 0, visibility: h.onBuild ? 'visible' : 'hidden' }}>
        <Chip tone="accent" title="Your active build anoints this notable">
          Build
        </Chip>
      </Box>
      <Box sx={{ display: 'flex', gap: 0.5, flexShrink: 0, width: 22 * 3 + 8, justifyContent: 'flex-end' }}>
        {h.recipe ? (
          h.recipe.map((p, i) => <EmotionIcon key={i} emotion={p} size={22} />)
        ) : (
          <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap>
            No recipe
          </Typography>
        )}
      </Box>
      <PriceSlot price={h.total} testId={`inst-hit-total-${h.hash}`} empty={h.recipe ? 'No price' : ''} />
    </ButtonBase>
  );
}

function HitDetail({ hit: h }: { hit: NotableHit | null }) {
  const { data: place } = usePluginData<NotablePlace | null>(PLUGIN, 'place', [h?.hash ?? null], ['changed']);
  const shown =
    place && h && place.view.nodes.some((n) => n.id === h.hash && n.state === 'target') ? place : null;
  return (
    <Box
      data-testid="inst-find-detail"
      sx={{
        height: BOX_HEIGHT,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
      }}
    >
      {!h ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Pick a notable to see what it does, how to instil it and where it is on the tree.
        </Typography>
      ) : (
        <>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 28, flexShrink: 0 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="body1" sx={{ fontWeight: 800 }}>
                {h.name}
              </Trunc>
            </Box>
            <Box sx={{ flexShrink: 0, visibility: h.onBuild ? 'visible' : 'hidden' }}>
              <Chip tone="accent" title="Your active build anoints this notable">
                Build
              </Chip>
            </Box>
          </Box>
          <Box sx={{ height: STAT_BOX, overflowY: 'auto', flexShrink: 0 }} data-testid="inst-find-stats">
            {(h.lines.length ? h.lines : ['This notable has no stats.']).map((l, i) => (
              <Typography key={i} variant="body2" sx={{ lineHeight: '20px' }}>
                {l}
              </Typography>
            ))}
          </Box>
          <Label>Instil with</Label>
          <Box sx={{ height: PART_ROW * 4, flexShrink: 0 }} data-testid="inst-find-recipe">
            {h.recipe ? (
              <>
                {h.recipe.map((p, i) => (
                  <Box key={i} sx={{ height: PART_ROW, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <EmotionIcon emotion={p} size={24} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Trunc variant="body2" color="var(--ek-item-currency)" sx={{ fontWeight: 700 }}>
                        {p.name}
                      </Trunc>
                    </Box>
                    <PriceSlot price={p.price} width={88} testId={`inst-find-part-${i}`} />
                  </Box>
                ))}
                <Box sx={{ height: PART_ROW, display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="body2" sx={{ flex: 1, color: 'text.secondary' }}>
                    Total for the three emotions
                  </Typography>
                  <PriceSlot price={h.total} width={88} testId="inst-find-total" />
                </Box>
              </>
            ) : (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                Amulets cannot be instilled with this notable.
              </Typography>
            )}
          </Box>
          <Label>On the passive tree</Label>
          {shown ? (
            <>
              <MiniTree
                view={shown.view}
                height={TREE_HEIGHT}
                label={`${h.name} on the passive tree`}
                testId="inst-find-tree"
              />
              <Box sx={{ height: 20, display: 'flex', alignItems: 'center', gap: 1.5, flexShrink: 0 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc variant="caption" color="text.secondary">
                    {reachText(shown.reach)}
                  </Trunc>
                </Box>
                <Legend color="var(--ek-bone)" text="Notable" />
                <Legend color="var(--ek-accent-light)" text="Path" hidden={shown.reach.kind !== 'path'} />
                <Legend color="var(--ek-ash)" text="Your build" hidden={shown.reach.kind === 'none'} />
              </Box>
            </>
          ) : (
            <Box
              sx={{
                height: TREE_HEIGHT + 28,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 'var(--ek-r-inner)',
                bgcolor: 'var(--ek-well)',
              }}
            >
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                Loading the passive tree
              </Typography>
            </Box>
          )}
        </>
      )}
    </Box>
  );
}

function Legend({ color, text, hidden = false }: { color: string; text: string; hidden?: boolean }) {
  return (
    <Box
      sx={{
        display: hidden ? 'none' : 'flex',
        alignItems: 'center',
        gap: 0.5,
        flexShrink: 0,
      }}
    >
      <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color }} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {text}
      </Typography>
    </Box>
  );
}
