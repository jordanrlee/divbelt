import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { Box, Typography } from '@mui/material';
import { Card, CardGrid, Chip, Empty, IconAction, Label, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import type { ReactNode } from 'react';
import { BUILD_TOOLS } from '../shared/tools';
import type { BuildDetail, ItemView, PassivesState, SkillView, StatView } from '../shared/types';
import { itemColor, PLUGIN, when } from './parts';

const ROW = 48;
const SLOT_WIDTH = 104;
const LIST_H = 6 * ROW;
const TONE = { good: 'var(--ek-good)', warn: 'var(--ek-warn)', crit: 'var(--ek-crit)' } as const;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const sourceText = (b: BuildDetail) => (b.source === 'pob' ? 'Path of Building' : b.origin);

/** A dim label over a bold value, in a fixed-height tile. */
function Fact({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <Box
      data-testid={testId}
      sx={{
        height: 56,
        px: 1.5,
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: 'var(--ek-well)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        minWidth: 0,
      }}
    >
      <Trunc variant="caption" color="text.secondary">
        {label}
      </Trunc>
      <Typography
        variant="body1"
        noWrap
        data-testid={testId ? `${testId}-value` : undefined}
        sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}
      >
        {value}
      </Typography>
    </Box>
  );
}

const tiles = {
  display: 'grid',
  gap: 1,
  gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))' },
} as const;

/** The class line, such as "Blood Mage (Witch), level 95". */
export const classText = (b: Pick<BuildDetail, 'ascendancy' | 'className' | 'level'>) =>
  `${b.ascendancy ? `${b.ascendancy} (${b.className})` : b.className || 'Unknown class'}, level ${b.level}`;

/** Who the build is, where it came from and the stats its source stored. */
export function ActiveBuild({ build, loading }: { build: BuildDetail | null; loading: boolean }) {
  return (
    <Card
      title="Active build"
      hint={
        build
          ? `${sourceText(build)}, imported ${when(build.importedAt)}`
          : 'Every tool reads the build you import here'
      }
      testId="bi-active"
    >
      {!build ? (
        <Empty>
          {loading
            ? 'Loading'
            : 'No build is active. Paste a Path of Building code or import a character below.'}
        </Empty>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 2, minWidth: 0 }}>
            <Box sx={{ minWidth: 0, flexShrink: 1 }}>
              <Trunc variant="h3">
                {build.character || `${build.ascendancy || build.className || 'Unnamed'} build`}
              </Trunc>
            </Box>
            <Typography variant="body2" color="text.secondary" noWrap data-testid="bi-active-class">
              {classText(build)}
            </Typography>
            <Box sx={{ flex: 1 }} />
            {build.league && (
              <Typography variant="caption" color="text.secondary" noWrap data-testid="bi-active-league">
                {build.league}
              </Typography>
            )}
          </Box>
          <Box sx={tiles} data-testid="bi-facts">
            <Fact label="Worn items" value={String(build.items.length)} testId="bi-fact-items" />
            <Fact label="Skills" value={String(build.skills.length)} testId="bi-fact-skills" />
            <Fact label="Jewels" value={String(build.jewels.length)} testId="bi-fact-jewels" />
            <Fact label="Flasks and charms" value={String(build.flasks.length)} testId="bi-fact-flasks" />
          </Box>
          {build.stats.length > 0 && <Stats stats={build.stats} />}
        </Box>
      )}
    </Card>
  );
}

function Stats({ stats }: { stats: StatView[] }) {
  return (
    <Box data-testid="bi-stats">
      <Label>Stats Path of Building stored</Label>
      <Box sx={tiles}>
        {stats.map((s) => (
          <Box
            key={s.key}
            data-testid={`bi-stat-${s.key}`}
            sx={{
              height: 48,
              px: 1.5,
              borderRadius: 'var(--ek-r-inner)',
              bgcolor: 'var(--ek-well)',
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              minWidth: 0,
            }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="caption" color="text.secondary">
                {s.label}
              </Trunc>
            </Box>
            <Typography
              variant="body2"
              noWrap
              sx={{
                fontWeight: 800,
                fontVariantNumeric: 'tabular-nums',
                color: s.tone ? TONE[s.tone] : undefined,
              }}
            >
              {s.value}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/** One item row: slot, name in its rarity color, base, and the runes in it below. */
function ItemRow({ it }: { it: ItemView }) {
  const sub = [it.name ? it.base : '', it.socketed.join(', '), it.corrupted ? 'Corrupted' : '']
    .filter(Boolean)
    .join(', ');
  return (
    <Box
      data-testid="bi-item"
      sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: ROW, minWidth: 0 }}
    >
      <Typography variant="caption" color="text.secondary" noWrap sx={{ width: SLOT_WIDTH, flexShrink: 0 }}>
        {it.label}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" sx={{ fontWeight: 700 }} color={itemColor(it.rarity)}>
          {it.name || it.base || 'Unknown item'}
        </Trunc>
        <Trunc variant="caption" color="text.secondary">
          {sub || ' '}
        </Trunc>
      </Box>
    </Box>
  );
}

function ItemList({ items, empty, testId }: { items: ItemView[]; empty: string; testId: string }) {
  return (
    <Box sx={{ height: LIST_H, overflowY: 'auto' }} data-testid={testId}>
      {items.length === 0 ? <Empty>{empty}</Empty> : items.map((it) => <ItemRow key={it.slot} it={it} />)}
    </Box>
  );
}

function SkillRow({ s }: { s: SkillView }) {
  const grant = s.granted === 'passive' ? 'from a passive' : s.granted === 'item' ? 'from an item' : '';
  const head = [`Level ${s.level}`, s.quality ? `quality ${s.quality}` : '', grant]
    .filter(Boolean)
    .join(', ');
  return (
    <Box
      data-testid="bi-skill"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        height: ROW,
        minWidth: 0,
        opacity: s.enabled ? 1 : 0.5,
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" sx={{ fontWeight: 700 }}>
          {s.name}
        </Trunc>
        <Trunc variant="caption" color="text.secondary">
          {s.supports.length ? `Supports: ${s.supports.join(', ')}` : 'No supports'}
        </Trunc>
      </Box>
      <Box sx={{ width: 148, flexShrink: 0, textAlign: 'right' }}>
        <Trunc variant="caption" color="text.secondary">
          {s.enabled ? head : `${head}, off`}
        </Trunc>
      </Box>
    </Box>
  );
}

/** A labelled group of chips that wraps; nothing when the list is empty. */
function ChipGroup({ label, names, testId }: { label: string; names: string[]; testId: string }) {
  if (!names.length) return null;
  return (
    <Box data-testid={testId}>
      <Label>{`${label} ${names.length}`}</Label>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
        {names.map((n, i) => (
          <Chip key={`${n}-${i}`}>{n}</Chip>
        ))}
      </Box>
    </Box>
  );
}

function Passives({ build }: { build: BuildDetail }) {
  const live = usePluginData<PassivesState>(PLUGIN, 'passives', [], ['changed']);
  const p = live.data?.passives ?? null;
  const error = live.data?.error ?? live.error;
  const open = useOpenTool();
  return (
    <Card
      title="Passives"
      hint={
        p
          ? `${plural(p.points, 'point')}, ${plural(p.ascendancyPoints, 'ascendancy point')}`
          : 'Allocated on the tree'
      }
      testId="bi-passives"
      actions={<OpenTool page="tool:passive-tree/tree" name="Passive tree" open={open} />}
    >
      <Box sx={{ height: LIST_H, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {build.allocated === 0 ? (
          <Empty>This build has no passive tree.</Empty>
        ) : !p ? (
          <Empty>{error ?? 'Loading the passive names'}</Empty>
        ) : (
          <>
            <ChipGroup label="Keystones" names={p.keystones} testId="bi-keystones" />
            <ChipGroup label="Ascendancy" names={p.ascendancyNotables} testId="bi-ascendancy" />
            <ChipGroup label="Anointments" names={build.anointments} testId="bi-anointments" />
            <ChipGroup label="Notables" names={p.notables} testId="bi-notables" />
            {p.unknown > 0 && (
              <Typography variant="caption" color="text.secondary" data-testid="bi-passives-unknown">
                {`${plural(p.unknown, 'passive')} of this build are not in the current tree.`}
              </Typography>
            )}
          </>
        )}
      </Box>
    </Card>
  );
}

/** Opens a page of the app that reads the build. */
function useOpenTool() {
  const api = usePlugin(PLUGIN);
  return (page: string) => void api.invoke('open-tool', page);
}

function OpenTool({ page, name, open }: { page: string; name: string; open: (page: string) => void }) {
  return (
    <IconAction
      title={`Open ${name}`}
      onClick={() => open(page)}
      testId={`bi-open-${page.split('/')[0]!.slice(5)}`}
    >
      <OpenInNewRounded fontSize="small" />
    </IconAction>
  );
}

function Section({
  title,
  count,
  hint,
  tool,
  testId,
  children,
}: {
  title: string;
  count: number;
  hint: string;
  tool?: { page: string; name: string };
  testId: string;
  children: ReactNode;
}) {
  const open = useOpenTool();
  return (
    <Card
      title={title}
      count={count}
      hint={hint}
      testId={testId}
      actions={tool ? <OpenTool page={tool.page} name={tool.name} open={open} /> : undefined}
    >
      {children}
    </Card>
  );
}

/** Everything the build holds, and the pages that use each part. */
export function BuildContents({ build }: { build: BuildDetail }) {
  const open = useOpenTool();
  return (
    <>
      <CardGrid cols={2}>
        <Section
          title="Equipment"
          count={build.items.length}
          hint="Worn items with their runes and soul cores"
          tool={{ page: 'tool:inventory-value/inventory', name: 'Inventory value' }}
          testId="bi-equipment"
        >
          <ItemList items={build.items} empty="This build has no worn items." testId="bi-items" />
        </Section>
        <Section
          title="Skills"
          count={build.skills.length}
          hint="Each skill with its supports"
          tool={{ page: 'tool:pob/pob', name: 'Path of Building' }}
          testId="bi-skills"
        >
          <Box sx={{ height: LIST_H, overflowY: 'auto' }}>
            {build.skills.length === 0 ? (
              <Empty>This build lists no skills.</Empty>
            ) : (
              build.skills.map((s, i) => <SkillRow key={`${s.name}-${i}`} s={s} />)
            )}
          </Box>
        </Section>
      </CardGrid>
      <CardGrid cols={2}>
        <Passives build={build} />
        <Section
          title="Jewels"
          count={build.jewels.length}
          hint="Jewels in the passive tree"
          testId="bi-jewels"
        >
          <ItemList items={build.jewels} empty="This build has no jewels." testId="bi-jewel-list" />
        </Section>
      </CardGrid>
      <CardGrid cols={2}>
        <Section
          title="Flasks and charms"
          count={build.flasks.length}
          hint="In the order of the belt"
          testId="bi-flasks"
        >
          <ItemList items={build.flasks} empty="This build has no flasks or charms." testId="bi-flask-list" />
        </Section>
        <Card title="Used in" hint="Tools that read the active build" testId="bi-used">
          <Box sx={{ height: LIST_H, overflowY: 'auto' }}>
            {BUILD_TOOLS.map((t) => (
              <Box
                key={t.page}
                data-testid="bi-used-row"
                sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: ROW - 7, minWidth: 0 }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc variant="body2" sx={{ fontWeight: 700 }}>
                    {t.name}
                  </Trunc>
                  <Trunc variant="caption" color="text.secondary">
                    {t.uses}
                  </Trunc>
                </Box>
                <OpenTool page={t.page} name={t.name} open={open} />
              </Box>
            ))}
          </Box>
        </Card>
      </CardGrid>
    </>
  );
}
