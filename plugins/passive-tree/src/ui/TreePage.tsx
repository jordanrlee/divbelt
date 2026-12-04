import AddRounded from '@mui/icons-material/AddRounded';
import CenterFocusStrongRounded from '@mui/icons-material/CenterFocusStrongRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import RedoRounded from '@mui/icons-material/RedoRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import ZoomInRounded from '@mui/icons-material/ZoomInRounded';
import ZoomOutRounded from '@mui/icons-material/ZoomOutRounded';
import { Box, Button, Tab, Tabs, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  Chip,
  Empty,
  IconAction,
  matchesSearch,
  Page,
  SearchField,
  Select,
  TextInput,
  usePluginData,
} from '@divbelt/ui';
import { findClass, searchNodes, statTotals } from '@divbelt/tree';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ascendancyArea, rootsOf, type TreeModel } from '../shared/compact';
import {
  allocate,
  allocatedOf,
  deallocate,
  EMPTY_PLAN,
  planFrom,
  pointsOf,
  previewPath,
  pushHistory,
  redo,
  setClass,
  startHistory,
  undo,
  type PlanHistory,
} from '../shared/planner';
import type { PlanState, SavedPlan, TreeStatus } from '../shared/types';
import { call, PLUGIN, shortDate, useBuild, useTree } from './hooks';
import { Fact, ListBox, PlansList, ResultRow, StatRow } from './parts';
import type { SpriteSheet } from './render';
import { TreeCanvas, type TreeCanvasHandle } from './TreeCanvas';
import { ZOOM_STEP } from './view';

type Mode = 'build' | 'plan';

const SIDE = 340;
const TREE_HEIGHT = 640;
/** Search rows listed; the count and the rings cover every match. */
const RESULT_ROWS = 200;

const pointsText = (p: { main: number; ascendancy: number }) =>
  `${p.main} ${p.main === 1 ? 'point' : 'points'}${p.ascendancy ? `, ${p.ascendancy} ascendancy` : ''}`;

/** The default plan: the first playable class and its first ascendancy. */
function freshPlan(model: TreeModel): PlanState {
  const cls = model.playable[0];
  return cls
    ? { classIndex: cls.index, ascendancyId: cls.ascendancies[0]?.id ?? null, nodes: [] }
    : EMPTY_PLAN;
}

function statusNote(s: TreeStatus | null): { chip: string; title: string } | null {
  if (!s || s.phase !== 'ready' || !s.fetchedAt) return null;
  if (s.stale === 'offline')
    return {
      chip: 'Offline copy',
      title: `GGG could not be reached. This tree is from ${shortDate(s.fetchedAt)}.`,
    };
  if (s.stale === 'format')
    return {
      chip: 'Older copy',
      title: `The new tree data could not be read. This tree is from ${shortDate(s.fetchedAt)}.`,
    };
  if (s.error) return { chip: 'Refresh failed', title: s.error };
  return null;
}

/** The app page: the passive tree with search, the active build, and a planner with saved plans. */
export function TreePage(_props: PageProps) {
  const { status, model, sprites } = useTree();
  const note = statusNote(status);
  const refresh = (
    <IconAction
      title={
        status?.refreshing
          ? 'Checking for new tree data'
          : status?.fetchedAt
            ? `Check for new tree data. This copy is from ${shortDate(status.fetchedAt)}.`
            : 'Download the tree data'
      }
      disabled={!!status?.refreshing}
      onClick={() => void call('refresh')}
      testId="tree-refresh"
    >
      <RefreshRounded fontSize="small" />
    </IconAction>
  );
  return (
    <Page
      title="Passive tree"
      sub="GGG's passive tree with search, your active build and a simple planner."
      actions={
        <>
          <Box sx={{ visibility: note ? 'visible' : 'hidden' }}>
            <Chip tone="warn" title={note?.title}>
              {note?.chip ?? 'Offline copy'}
            </Chip>
          </Box>
          {refresh}
        </>
      }
    >
      {model ? (
        <TreeBody model={model} sprites={sprites} />
      ) : (
        <Box sx={{ height: TREE_HEIGHT }} data-testid="tree-empty">
          <Empty fill>
            {status?.phase === 'error' ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                <Typography variant="body2" sx={{ maxWidth: 420 }}>
                  {status.error}
                </Typography>
                <Button variant="outlined" onClick={() => void call('refresh')} disabled={status.refreshing}>
                  Try again
                </Button>
              </Box>
            ) : (
              'Loading the passive tree...'
            )}
          </Empty>
        </Box>
      )}
    </Page>
  );
}

function TreeBody({ model, sprites }: { model: TreeModel; sprites: SpriteSheet | null }) {
  const view = useRef<TreeCanvasHandle>(null);
  const build = useBuild();
  const plans = usePluginData<SavedPlan[]>(PLUGIN, 'plans', [], ['plans']);
  const [chosen, setMode] = useState<Mode | null>(null);
  const [history, setHistory] = useState<PlanHistory | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statQuery, setStatQuery] = useState('');

  // first visit: the build tab when a build is active; the planner starts from the saved draft
  const mode: Mode | null = chosen ?? (build.loaded ? (build.value ? 'build' : 'plan') : null);
  useEffect(() => {
    let alive = true;
    void call<(PlanState & { planId: string | null }) | null>('draft').then((d) => {
      if (!alive) return;
      const k = d ? model.compact.classes.find((c) => c.index === d.classIndex) : undefined;
      setHistory(startHistory(d && k ? planFrom(model, k.name, d.ascendancyId, d.nodes) : freshPlan(model)));
      setPlanId(d && k ? d.planId : null);
    });
    return () => {
      alive = false;
    };
  }, [model]);

  const plan = history?.present ?? EMPTY_PLAN;
  useEffect(() => {
    if (!history) return;
    const t = setTimeout(() => void call('setDraft', { ...history.present, planId }), 300);
    return () => clearTimeout(t);
  }, [history, planId]);

  const commit = useCallback((next: (p: PlanState) => PlanState) => {
    setHistory((h) => (h ? pushHistory(h, next(h.present)) : h));
  }, []);

  const b = build.value;
  const buildPlan = useMemo(() => {
    if (!b) return null;
    const { classIndex, ascendancyId } = findClass(model.tree, b.className, b.ascendancy);
    const roots = rootsOf(model, classIndex, ascendancyId);
    const nodes = new Set([...roots, ...b.nodes.filter((id) => model.tree.nodes.has(id))]);
    return { classIndex, ascendancyId, nodes };
  }, [b, model]);

  const isPlan = mode !== 'build';
  const allocated = useMemo(
    () => (isPlan ? allocatedOf(model, plan) : (buildPlan?.nodes ?? new Set<number>())),
    [isPlan, model, plan, buildPlan],
  );
  const area = ascendancyArea(model, isPlan ? plan.ascendancyId : (buildPlan?.ascendancyId ?? null));
  const points = pointsOf(model, allocated);
  const stats = useMemo(() => statTotals(model.tree, allocated), [model, allocated]);
  const shownStats = useMemo(() => stats.filter((s) => matchesSearch(statQuery, s.stat)), [stats, statQuery]);
  const results = useMemo(() => searchNodes(model.tree, query, Infinity), [model, query]);
  const matches = useMemo(() => new Set(results.map((n) => n.id)), [results]);

  const previewFor = useCallback(
    (id: number) => (isPlan && history ? previewPath(model, history.present, id) : []),
    [isPlan, history, model],
  );
  const hintFor = useCallback(
    (id: number) => {
      if (!isPlan || !history) return null;
      if (history.present.nodes.includes(id)) return 'Click to remove this and the nodes that depend on it.';
      const n = previewPath(model, history.present, id).length;
      return n ? `Click to allocate ${n} ${n === 1 ? 'point' : 'points'}.` : null;
    },
    [isPlan, history, model],
  );
  const onNodeClick = useCallback(
    (id: number) => {
      if (!isPlan) return;
      commit((p) => (p.nodes.includes(id) ? deallocate(model, p, id) : allocate(model, p, id)));
    },
    [isPlan, commit, model],
  );

  const classOf = (index: number | null) => model.compact.classes.find((k) => k.index === index) ?? null;
  const cls = classOf(plan.classIndex);
  const ascName = (index: number | null, id: string | null) =>
    classOf(index)?.ascendancies.find((a) => a.id === id)?.name ?? null;
  const describe = (p: SavedPlan) => {
    const s = planFrom(model, p.className, p.ascendancyId, p.nodes);
    const asc = ascName(s.classIndex, s.ascendancyId);
    return [p.className, asc, pointsText(pointsOf(model, s.nodes))].filter(Boolean).join(', ');
  };

  const loadPlan = (p: SavedPlan) => {
    setHistory((h) => {
      const next = planFrom(model, p.className, p.ascendancyId, p.nodes);
      return h ? pushHistory(h, next) : startHistory(next);
    });
    setPlanId(p.id);
    setMode('plan');
  };

  const savePlan = async (asNew: boolean) => {
    if (!cls) return;
    const input = { className: cls.name, ascendancyId: plan.ascendancyId, nodes: plan.nodes };
    const saved = await call<SavedPlan | null>('savePlan', input, asNew ? null : planId);
    if (saved) setPlanId(saved.id);
    plans.reload();
  };

  const fromBuild = () => {
    if (!b) return;
    const next = planFrom(model, b.className, b.ascendancy, b.nodes);
    setHistory((h) => (h ? pushHistory(h, next) : startHistory(next)));
    setPlanId(null);
    setMode('plan');
  };

  const classOptions = model.playable.map((k) => ({ value: String(k.index), label: k.name }));
  const ascOptions = [
    { value: '', label: 'No ascendancy' },
    ...(cls?.ascendancies ?? []).map((a) => ({ value: a.id, label: a.name })),
  ];
  const buildClass = buildPlan ? classOf(buildPlan.classIndex) : null;
  const currentPlan = plans.data?.find((p) => p.id === planId) ?? null;

  return (
    <>
      <Tabs value={mode ?? 'plan'} onChange={(_e, v: Mode) => setMode(v)} aria-label="Tree source">
        <Tab value="build" label="Active build" data-testid="tree-tab-build" />
        <Tab value="plan" label="Planner" data-testid="tree-tab-plan" />
      </Tabs>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: `1fr ${SIDE}px` } }}>
        <Card
          title={isPlan ? (currentPlan?.name ?? 'Unsaved plan') : b?.character || 'Active build'}
          hint={
            isPlan
              ? [cls?.name, ascName(plan.classIndex, plan.ascendancyId), pointsText(points)]
                  .filter(Boolean)
                  .join(', ')
              : b
                ? [b.className, b.ascendancy, pointsText(points)].filter(Boolean).join(', ')
                : 'No active build'
          }
          testId="tree-card"
          actions={
            <>
              {isPlan && (
                <>
                  <IconAction
                    title="Undo"
                    disabled={!history?.past.length}
                    onClick={() => setHistory((h) => h && undo(h))}
                    testId="tree-undo"
                  >
                    <UndoRounded fontSize="small" />
                  </IconAction>
                  <IconAction
                    title="Redo"
                    disabled={!history?.future.length}
                    onClick={() => setHistory((h) => h && redo(h))}
                    testId="tree-redo"
                  >
                    <RedoRounded fontSize="small" />
                  </IconAction>
                  <IconAction
                    title="Reset the plan"
                    disabled={!plan.nodes.length}
                    onClick={() => commit((p) => ({ ...p, nodes: [] }))}
                    testId="tree-reset"
                  >
                    <RestartAltRounded fontSize="small" />
                  </IconAction>
                </>
              )}
              <IconAction
                title="Zoom out (minus key)"
                onClick={() => view.current?.zoom(1 / ZOOM_STEP)}
                testId="tree-zoom-out"
              >
                <ZoomOutRounded fontSize="small" />
              </IconAction>
              <IconAction
                title="Zoom in (plus key)"
                onClick={() => view.current?.zoom(ZOOM_STEP)}
                testId="tree-zoom-in"
              >
                <ZoomInRounded fontSize="small" />
              </IconAction>
              <IconAction
                title="Fit the whole tree (0 key)"
                onClick={() => view.current?.fit()}
                testId="tree-fit"
              >
                <CenterFocusStrongRounded fontSize="small" />
              </IconAction>
            </>
          }
        >
          <Box sx={{ height: TREE_HEIGHT }}>
            <TreeCanvas
              tree={model.compact}
              allocated={allocated}
              matches={matches}
              area={area}
              sprites={sprites}
              previewFor={previewFor}
              hintFor={hintFor}
              onNodeClick={onNodeClick}
              handle={view}
            />
          </Box>
        </Card>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <Card
            title="Search"
            count={query.trim() ? results.length : undefined}
            testId="tree-search"
            actions={
              <Box sx={{ visibility: query ? 'visible' : 'hidden' }}>
                <IconAction title="Clear the search" onClick={() => setQuery('')} testId="tree-search-clear">
                  <CloseRounded fontSize="small" />
                </IconAction>
              </Box>
            }
          >
            <Box
              sx={{ mb: 1.5 }}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && query) {
                  e.stopPropagation();
                  setQuery('');
                }
              }}
            >
              <TextInput
                value={query}
                onChange={setQuery}
                placeholder="Names and stats, every word"
                width="100%"
                testId="tree-search-input"
              />
            </Box>
            {query.trim() && results.length === 0 ? (
              <Box sx={{ height: 236 }}>
                <Empty fill>No passives match.</Empty>
              </Box>
            ) : !query.trim() ? (
              <Box sx={{ height: 236 }}>
                <Empty fill>Matches light up on the tree. Click one to go to it.</Empty>
              </Box>
            ) : (
              <ListBox height={236} testId="tree-results">
                {results.slice(0, RESULT_ROWS).map((n) => (
                  <ResultRow key={n.id} node={n} onPick={() => view.current?.focus(n.id)} />
                ))}
              </ListBox>
            )}
          </Card>
          {isPlan ? (
            <Card title="Class" testId="tree-class">
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Select
                  value={plan.classIndex === null ? '' : String(plan.classIndex)}
                  options={classOptions}
                  width="100%"
                  testId="tree-class-select"
                  onChange={(v) => {
                    const k = classOf(Number(v));
                    if (k) commit((p) => setClass(model, p, k.index, k.ascendancies[0]?.id ?? null));
                  }}
                />
                <Select
                  value={plan.ascendancyId ?? ''}
                  options={ascOptions}
                  width="100%"
                  testId="tree-asc-select"
                  onChange={(v) =>
                    plan.classIndex !== null && commit((p) => setClass(model, p, p.classIndex!, v || null))
                  }
                />
                <Box>
                  <Fact label="Passive points" value={String(points.main)} testId="tree-points" />
                  <Fact
                    label="Ascendancy points"
                    value={String(points.ascendancy)}
                    testId="tree-asc-points"
                  />
                </Box>
              </Box>
            </Card>
          ) : (
            <Card title="Build" testId="tree-build">
              {b && buildPlan ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  <Box>
                    <Fact label="Character" value={b.character || 'Unnamed'} testId="tree-build-character" />
                    <Fact label="From" value={b.source} testId="tree-build-source" />
                    <Fact label="Class" value={buildClass?.name ?? (b.className || 'Unknown')} />
                    <Fact label="Ascendancy" value={b.ascendancy || 'None'} />
                    <Fact label="Level" value={b.level ? String(b.level) : 'Unknown'} />
                    <Fact label="Passive points" value={String(points.main)} testId="tree-build-points" />
                    <Fact label="Ascendancy points" value={String(points.ascendancy)} />
                  </Box>
                  <Button
                    variant="outlined"
                    startIcon={<AddRounded />}
                    onClick={fromBuild}
                    data-testid="tree-from-build"
                  >
                    Start a plan from this build
                  </Button>
                </Box>
              ) : (
                <Box sx={{ height: 276 }} data-testid="tree-no-build">
                  <Empty fill>
                    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 240 }}>
                        No build is active. Import one to see its passives here.
                      </Typography>
                      <Button
                        variant="outlined"
                        onClick={() => void call('open-build-import')}
                        data-testid="tree-open-import"
                      >
                        Open Build import
                      </Button>
                    </Box>
                  </Empty>
                </Box>
              )}
            </Card>
          )}
        </Box>
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <Card
          title="Stats"
          count={stats.length}
          hint="Of the allocated passives"
          testId="tree-stats"
          actions={
            <SearchField
              value={statQuery}
              onChange={setStatQuery}
              placeholder="Search the stats"
              testId="tree-stat-search"
              width={200}
            />
          }
        >
          {shownStats.length === 0 ? (
            <Box sx={{ height: 280 }}>
              <Empty fill>
                {stats.length === 0 ? 'Nothing allocated yet.' : 'Nothing matches the search.'}
              </Empty>
            </Box>
          ) : (
            <ListBox height={280} testId="tree-stat-list">
              {shownStats.map((s) => (
                <StatRow key={s.stat} stat={s.stat} count={s.count} />
              ))}
            </ListBox>
          )}
        </Card>
        <Card
          title="Saved plans"
          count={plans.data?.length ?? 0}
          testId="tree-saved"
          actions={
            <>
              <IconAction
                title="Save as a new plan"
                disabled={!cls || !isPlan}
                onClick={() => void savePlan(true)}
                testId="tree-save-new"
              >
                <AddRounded fontSize="small" />
              </IconAction>
              <Button
                variant="contained"
                disabled={!cls || !isPlan}
                onClick={() => void savePlan(false)}
                data-testid="tree-save"
              >
                Save plan
              </Button>
            </>
          }
        >
          <PlansList
            plans={plans.data ?? []}
            current={planId}
            describe={describe}
            onLoad={loadPlan}
            onRename={(p, name) => void call('renamePlan', p.id, name).then(plans.reload)}
            onRemove={(p) => {
              if (p.id === planId) setPlanId(null);
              void call('removePlan', p.id).then(plans.reload);
            }}
          />
        </Card>
      </Box>
    </>
  );
}
