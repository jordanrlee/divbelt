import AddRounded from '@mui/icons-material/AddRounded';
import CasinoRounded from '@mui/icons-material/CasinoRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Button, Typography } from '@mui/material';
import type { ActionInput, Target } from '@divbelt/crafting';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, CardGrid, Chip, Empty, IconAction, Label, Page, Select, Trunc, usePlugin } from '@divbelt/ui';
import { useState } from 'react';
import { pct, tries } from '../shared/format';
import type { CalcRow, FamilyOption, PlanView, Snapshot } from '../shared/types';
import { PLUGIN, useCall, useCatalog, usePrices, useSession } from './hooks';
import { ItemBlock, Money } from './parts';

const MAX_TARGETS = 8;
const NUM = { width: 88, flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' } as const;

function Head({ cols }: { cols: string[] }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 28, px: 1 }}>
      <Box sx={{ flex: 1 }}>
        <Label>{cols[0]}</Label>
      </Box>
      {cols.slice(1).map((c) => (
        <Typography key={c} variant="caption" color="text.secondary" noWrap sx={{ ...NUM, fontWeight: 700 }}>
          {c}
        </Typography>
      ))}
    </Box>
  );
}

/** The calculator: targets for the simulator item, the best next step per currency, and a simulated plan. */
export function CalculatorPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const catalog = useCatalog();
  const prices = usePrices();
  const [session, save] = useSession();
  const current = session?.history.at(-1) ?? null;
  const targets = session?.targets ?? [];
  const steps = session?.plan ?? [];

  const snap = useCall<Snapshot | null>('view', current ? [current] : null);
  const families = useCall<FamilyOption[]>('families', current ? [current.base] : null) ?? [];
  const rows = useCall<CalcRow[]>('calc', current && targets.length ? [current, targets] : null);

  const [family, setFamily] = useState('');
  const [floor, setFloor] = useState('');
  const [stepAction, setStepAction] = useState('exalt');
  const [stepOmen, setStepOmen] = useState('');
  const [plan, setPlan] = useState<{ key: string; view: PlanView } | null>(null);
  const [running, setRunning] = useState(false);

  const fam = families.find((f) => f.key === family);
  const famLabel = (f: FamilyOption) => `${f.affix === 'prefix' ? 'Prefix' : 'Suffix'}: ${f.label}`;
  const targetLabel = (t: Target) => {
    const f = families.find((x) => x.key === t.family);
    const tier = f?.tiers.filter((x) => x.level >= t.minLevel).at(-1);
    return f ? `${famLabel(f)}${tier ? `, tier ${tier.tier} or better` : ''}` : 'Unknown mod';
  };
  const setTargets = (next: Target[]) => session && save({ ...session, targets: next });
  const setSteps = (next: ActionInput[]) => session && save({ ...session, plan: next });
  const addTarget = () => {
    if (!fam || targets.length >= MAX_TARGETS || targets.some((t) => t.family === fam.key)) return;
    const level = Number(floor) || fam.tiers.at(-1)!.level;
    setTargets([...targets, { family: fam.key, minLevel: level }]);
  };
  const currencies = (catalog?.currencies ?? []).filter((c) => c.group !== 'essence');
  const stepInfo = currencies.find((c) => c.id === stepAction);
  const addStep = () =>
    setSteps([...steps, { action: stepAction, ...(stepOmen ? { omens: [stepOmen] } : {}) }]);
  const planKey = JSON.stringify([current, steps, targets, session?.seed]);
  const shownPlan = plan && plan.key === planKey ? plan.view : null;
  const run = async () => {
    if (!current || !session) return;
    setRunning(true);
    try {
      const view = await api.invoke<PlanView>('plan', current, steps, targets, session.seed);
      setPlan({ key: planKey, view });
    } finally {
      setRunning(false);
    }
  };

  if (session && !current)
    return (
      <Page title="Crafting calculator" sub="Chance per step and expected cost for the mods you want">
        <Empty>Start an item on the Crafting simulator page first.</Empty>
      </Page>
    );

  return (
    <Page title="Crafting calculator" sub="Chance per step and expected cost for the mods you want">
      <CardGrid cols="2:1">
        <Card title="Item" hint="The current item of the simulator">
          {snap ? <ItemBlock view={snap.view} name={session?.name ?? null} /> : <Box sx={{ height: 262 }} />}
        </Card>
        <Card
          title="Targets"
          count={targets.length}
          hint="The mods you want on the item"
          testId="calc-targets"
        >
          <Select
            value={family}
            options={families.map((f) => ({ value: f.key, label: famLabel(f) }))}
            onChange={(v) => {
              setFamily(v);
              setFloor('');
            }}
            width="100%"
            testId="calc-family"
          />
          <Box sx={{ display: 'flex', gap: 1, mt: 1, alignItems: 'center' }}>
            <Select
              value={floor}
              options={(fam?.tiers ?? []).map((t) => ({
                value: String(t.level),
                label: `Tier ${t.tier} or better (level ${t.level})`,
              }))}
              onChange={setFloor}
              width="100%"
              testId="calc-floor"
            />
            <IconAction
              title="Add the target"
              onClick={addTarget}
              testId="calc-add-target"
              disabled={!fam || targets.length >= MAX_TARGETS}
            >
              <AddRounded fontSize="small" />
            </IconAction>
          </Box>
          <Box sx={{ mt: 1.5, height: 168, overflowY: 'auto' }}>
            {!targets.length && <Empty>Add the mods you want.</Empty>}
            {targets.map((t) => (
              <Box
                key={t.family}
                data-testid="calc-target"
                sx={{ display: 'flex', alignItems: 'center', height: 32 }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc>{targetLabel(t)}</Trunc>
                </Box>
                <IconAction
                  title="Remove the target"
                  onClick={() => setTargets(targets.filter((x) => x !== t))}
                >
                  <CloseRounded fontSize="small" />
                </IconAction>
              </Box>
            ))}
          </Box>
        </Card>
      </CardGrid>
      <Card
        title="Next step"
        hint="Every currency on the current item, alone and with one omen, cheapest way to a target first"
        testId="calc-next"
      >
        <Head cols={['Currency', 'Adds a target', 'Completes', 'Uses', 'Cost per use', 'Expected cost']} />
        <Box sx={{ height: 320, overflowY: 'auto' }}>
          {!targets.length && <Empty>Add a target to see the chances.</Empty>}
          {targets.length > 0 && rows && rows.length === 0 && <Empty>No currency fits this item.</Empty>}
          {rows?.map((r) => (
            <Box
              key={`${r.action}|${r.omen}|${r.essence}`}
              data-testid="calc-row"
              sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 36, px: 1 }}
            >
              <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 1 }}>
                <Trunc>{r.label}</Trunc>
                {r.estimate && (
                  <Chip tone="warn" title={r.notes.join(' ')}>
                    Estimate
                  </Chip>
                )}
              </Box>
              <Typography variant="body2" sx={{ ...NUM, fontWeight: 700 }}>
                {pct(r.progress)}
              </Typography>
              <Typography variant="body2" sx={NUM}>
                {pct(r.complete)}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={NUM}>
                {tries(r.progress)}
              </Typography>
              <Box sx={NUM}>
                <Money divine={r.cost} prices={prices} />
              </Box>
              <Box sx={NUM}>
                <Money divine={r.expected} prices={prices} />
              </Box>
            </Box>
          ))}
        </Box>
      </Card>
      <Card
        title="Plan"
        count={steps.length}
        hint={
          shownPlan
            ? `${shownPlan.runs} simulated runs, seed ${shownPlan.seed}`
            : 'Steps in order; the plan runs many times with a fixed seed'
        }
        testId="calc-plan"
        actions={
          <>
            <IconAction
              title="New seed"
              onClick={() => session && save({ ...session, seed: session.seed + 1 })}
              testId="calc-seed"
            >
              <CasinoRounded fontSize="small" />
            </IconAction>
            <Button
              variant="contained"
              size="small"
              onClick={() => void run()}
              disabled={!steps.length || !targets.length || running}
              data-testid="calc-run"
              sx={{ width: 112 }}
            >
              Simulate
            </Button>
          </>
        }
      >
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Select
            value={stepAction}
            options={currencies.map((c) => ({ value: c.id, label: c.name }))}
            onChange={(v) => {
              setStepAction(v);
              setStepOmen('');
            }}
            width={260}
            testId="calc-step-action"
          />
          <Select
            value={stepOmen}
            options={[
              { value: '', label: 'No omen' },
              ...(stepInfo?.omens ?? []).map((o) => ({ value: o.id, label: o.name })),
            ]}
            onChange={setStepOmen}
            width={300}
            testId="calc-step-omen"
          />
          <IconAction title="Add the step" onClick={addStep} testId="calc-add-step">
            <AddRounded fontSize="small" />
          </IconAction>
        </Box>
        <Box sx={{ mt: 1.5 }}>
          <Head cols={['Step', 'Reached', 'Adds a target', 'Cost per use', '']} />
        </Box>
        <Box sx={{ height: 220, overflowY: 'auto' }}>
          {!steps.length && <Empty>Add the steps of your craft.</Empty>}
          {steps.map((s, i) => {
            const v = shownPlan?.steps[i];
            const name = catalog?.currencies.find((c) => c.id === s.action)?.name ?? s.action;
            const omenName = s.omens?.length
              ? catalog?.currencies.flatMap((c) => c.omens).find((o) => o.id === s.omens![0])?.name
              : null;
            return (
              <Box
                key={i}
                data-testid="calc-step"
                sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 36, px: 1 }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc>{`${i + 1}. ${name}${omenName ? ` with ${omenName}` : ''}`}</Trunc>
                </Box>
                <Typography variant="body2" color="text.secondary" sx={NUM}>
                  {v ? pct(v.reached - v.blocked) : ''}
                </Typography>
                <Typography variant="body2" sx={{ ...NUM, fontWeight: 700 }}>
                  {v ? pct(v.progress) : ''}
                </Typography>
                <Box sx={NUM}>{v && <Money divine={v.cost} prices={prices} />}</Box>
                <Box sx={{ ...NUM, display: 'flex', justifyContent: 'flex-end' }}>
                  <IconAction
                    title="Remove the step"
                    onClick={() => setSteps(steps.filter((_x, k) => k !== i))}
                  >
                    <CloseRounded fontSize="small" />
                  </IconAction>
                </Box>
              </Box>
            );
          })}
        </Box>
        <Box
          data-testid="calc-summary"
          sx={{
            display: 'flex',
            gap: 4,
            alignItems: 'center',
            height: 56,
            mt: 1,
            visibility: shownPlan ? 'visible' : 'hidden',
          }}
        >
          <Box>
            <Label>Success</Label>
            <Typography sx={{ fontWeight: 800 }}>{shownPlan ? pct(shownPlan.success) : ''}</Typography>
          </Box>
          <Box>
            <Label>Cost per run</Label>
            <Money divine={shownPlan?.costPerRun ?? null} prices={prices} />
          </Box>
          <Box>
            <Label>Expected cost per success</Label>
            <Money divine={shownPlan?.costPerSuccess ?? null} prices={prices} />
          </Box>
        </Box>
      </Card>
      <Typography variant="caption" color="text.secondary" component="div">
        {[
          'Next step chances are exact for one use on the current item. Plan chances come from seeded simulation.',
          prices?.error ? 'Prices are not available right now.' : 'Prices come from poe.ninja.',
          catalog?.weightNote ?? '',
        ].join(' ')}
      </Typography>
    </Page>
  );
}
