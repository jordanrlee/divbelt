// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { BuildSnapshot } from '@divbelt/build';
import { parsePobCode } from '@divbelt/build/node';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type {
  ActionResult,
  ActiveView,
  BuildSummary,
  LiveState,
  LiveView,
  PobState,
  SavedBuild,
} from '../src/shared/types';
import { PobPage } from '../src/ui/PobPage';
import { PobPanel } from '../src/ui/PobPanel';
import { fixtureCode, SAMPLES } from './fixtures';

const saved = (id: string, over: Partial<SavedBuild> = {}): SavedBuild => {
  const build: BuildSnapshot = { ...parsePobCode(fixtureCode(id)), importedAt: 1_000 };
  return {
    id,
    name: `${build.ascendancy}, level ${build.level}`,
    origin: 'Pasted code',
    importedAt: 1_000,
    className: build.className,
    ascendancy: build.ascendancy,
    level: build.level,
    build,
    calc: null,
    ...over,
  };
};

const summary = ({ build: _b, calc: _c, ...s }: SavedBuild): BuildSummary => s;

const state = (builds: SavedBuild[], over: Partial<PobState> = {}): PobState => ({
  builds: builds.map(summary),
  activeId: null,
  engine: { phase: 'missing', pobPath: '', version: '', message: 'Path of Building PoE2 is not installed.' },
  enabled: false,
  auto: true,
  running: [],
  ...over,
});

const READY: Partial<PobState> = {
  engine: { phase: 'ready', pobPath: 'C:/PoB', version: '0.23.1', message: 'Path of Building is ready.' },
  enabled: true,
};

const liveView = (id: string, over: Partial<LiveView> = {}): LiveView => ({
  id,
  stats: { Life: 1500, TotalDPS: 2250, FireResist: 75 },
  base: { Life: 1950, TotalDPS: 1000, FireResist: 75 },
  skillDps: { Spark: 1000 },
  groups: [
    { index: 1, label: 'Spark', enabled: true, skills: ['Spark'] },
    { index: 2, label: 'Flame Wall', enabled: true, skills: ['Flame Wall', 'Flame Wall Burst'] },
  ],
  mainGroup: 2,
  mainSkill: 1,
  level: 50,
  config: [
    {
      var: 'useFrenzyCharges',
      label: 'Do you use Frenzy Charges?',
      section: 'General',
      kind: 'check',
      value: true,
    },
    { var: 'multiplierRage', label: 'Rage', section: 'General', kind: 'number', value: null },
    {
      var: 'enemyIsBoss',
      label: 'Is the enemy a Boss?',
      section: 'Enemy',
      kind: 'list',
      value: 'None',
      options: [
        { value: 'None', label: 'No' },
        { value: 'Pinnacle', label: 'Pinnacle boss' },
      ],
    },
  ],
  edits: { mainGroup: 2, level: 50, config: { useFrenzyCharges: true } },
  changeErrors: [],
  engine: 'Path of Building PoE2 0.23.1',
  at: 5_000,
  ...over,
});

const render = () => renderWithTheme(<PobPage pluginId="pob" pageId="pob" />);

const fake = (
  builds: SavedBuild[],
  over: Record<string, (...a: never[]) => unknown> = {},
  st: Partial<PobState> = {},
) =>
  installFakeBridge(
    {},
    {
      state: () => state(builds, st),
      build: (id: string) => builds.find((b) => b.id === id) ?? null,
      ...over,
    },
  );

const tileValue = (key: string) => screen.getByTestId(`pob-stat-${key}-value`).textContent;

describe('PobPage', () => {
  for (const s of SAMPLES) {
    it(`shows the stats Path of Building stored for sample build ${s.id}`, async () => {
      fake([saved(s.id)]);
      render();
      await screen.findByTestId('pob-build');
      expect(screen.getByTestId('pob-build').textContent).toContain(
        `${s.ascendancy} (${s.className}), level ${s.level}`,
      );
      const b = saved(s.id).build;
      if (s.stats.Life !== undefined) expect(tileValue('Life')).toBe(s.stats.Life.toLocaleString('en-US'));
      if (s.stats.EnergyShield !== undefined)
        expect(tileValue('EnergyShield')).toBe(s.stats.EnergyShield.toLocaleString('en-US'));
      if (s.stats.Spirit !== undefined) expect(tileValue('Spirit')).toBe(String(s.stats.Spirit));
      expect(tileValue('TotalDPS')).toBe(
        s.stats.TotalDPS!.toLocaleString('en-US', { maximumFractionDigits: 1 }),
      );
      // the exact stored value is one hover away and in the full list
      expect(
        within(screen.getByTestId('pob-row-TotalDPS')).getByTitle(String(b.stats.TotalDPS)),
      ).toBeTruthy();
    });
  }

  it('shows resistances with their tone and over-cap part, and fixed tiles for missing stats', async () => {
    fake([saved('ix9r0wd9')]);
    render();
    await screen.findByTestId('pob-build');
    expect(tileValue('FireResist')).toBe('76% (+31)');
    expect(tileValue('EnergyShield')).toBe('0');
    expect(getComputedStyle(screen.getByTestId('pob-stat-FireResist-calc')).visibility).toBe('hidden');
  });

  it('lists equipment, skills, notes and every stored stat', async () => {
    fake([saved('c75wj0yu')]);
    render();
    const eq = await screen.findByTestId('pob-equipment');
    expect(within(eq).getByTestId('pob-slot-gloves').textContent).toContain('Gloves');
    fireEvent.click(within(eq).getByTestId('pob-slot-gloves'));
    const item = screen.getByTestId('pob-item');
    expect(within(item).getByText('Moulded Mitts')).toBeTruthy();
    expect(within(item).getByText('Leech from Critical Hits is instant')).toBeTruthy();
    expect(within(item).getByText('10% increased Rarity of Items found')).toBeTruthy();
    const skills = screen.getByTestId('pob-skill-list');
    expect(within(skills).getAllByText('Cast on Dodge').length).toBeGreaterThan(0);
    expect(within(skills).getAllByText('Brutality').length).toBeGreaterThan(0);
    expect(screen.getByTestId('pob-all-stats').textContent).toContain('Life regen recovery');
    expect(screen.getByTestId('pob-notes')).toBeTruthy();
    expect(screen.getByTestId('pob-import-elsewhere').textContent).toContain('use the Build import tool.');
  });

  it('names an active build that is not saved here, and says when none is active', async () => {
    const other = saved('c75wj0yu').build;
    fake([saved('m2mv805p')], { active: (): ActiveView => ({ name: 'Hexa', build: other, saved: false }) });
    render();
    expect(
      await screen.findByText('Active build: Hexa, not saved here. Import its code to save it.'),
    ).toBeTruthy();
  });

  it('says no build is active', async () => {
    fake([], { active: () => null });
    render();
    expect(
      await screen.findByText('No build is active. Import a code or a link to make it active.'),
    ).toBeTruthy();
  });

  it('imports a pasted code and selects it', async () => {
    const builds: SavedBuild[] = [];
    const imp = vi.fn((text: string): ActionResult => {
      builds.push(saved('m2mv805p'));
      return { ok: true, id: 'm2mv805p', message: text ? 'Imported Deadeye, level 88.' : '' };
    });
    const bridge = fake(builds, { import: imp });
    render();
    expect(await screen.findByText('No saved builds yet. Import a code or a link.')).toBeTruthy();
    fireEvent.change(screen.getByTestId('pob-input'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByTestId('pob-import-button'));
    await waitFor(() => expect(imp).toHaveBeenCalledWith('abc'));
    expect(await screen.findByText('Imported Deadeye, level 88.')).toBeTruthy();
    bridge.emitPlugin('pob', 'builds', null);
    expect(await screen.findByTestId('pob-build')).toBeTruthy();
    expect((screen.getByTestId('pob-input') as HTMLTextAreaElement).value).toBe('');
  });

  it('shows a failed import in plain words', async () => {
    fake([], {
      'import-clipboard': (): ActionResult => ({
        ok: false,
        message: 'The clipboard is empty. Copy a code or a build link first.',
      }),
    });
    render();
    fireEvent.click(await screen.findByTestId('pob-import-clipboard'));
    expect(
      await screen.findByText('The clipboard is empty. Copy a code or a build link first.'),
    ).toBeTruthy();
  });

  it('activates, copies, renames and deletes with a confirm', async () => {
    const b = saved('c75wj0yu');
    const calls: string[] = [];
    const ok =
      (m: string) =>
      (...a: unknown[]): ActionResult => {
        calls.push(`${m}:${a.join(',')}`);
        return { ok: true, id: b.id, message: `${m} done` };
      };
    fake([b], {
      activate: ok('activate'),
      'copy-code': ok('copy-code'),
      rename: ok('rename'),
      delete: ok('delete'),
    });
    render();
    fireEvent.click(await screen.findByTestId('pob-activate'));
    expect(await screen.findByText('activate done')).toBeTruthy();
    fireEvent.click(screen.getByTestId('pob-copy'));
    expect(await screen.findByText('copy-code done')).toBeTruthy();

    fireEvent.click(screen.getByTestId('pob-rename'));
    const input = await screen.findByTestId('pob-rename-input');
    fireEvent.change(input, { target: { value: 'My witch' } });
    fireEvent.click(screen.getByTestId('pob-rename-save'));
    await waitFor(() => expect(calls).toContain('rename:c75wj0yu,My witch'));
    await waitFor(() => expect(screen.queryByTestId('pob-rename-input')).toBeNull());

    fireEvent.click(screen.getByTestId('pob-delete'));
    expect(await screen.findByText(/for good\?/)).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText(/for good\?/)).toBeNull());
    expect(calls.some((c) => c.startsWith('delete'))).toBe(false);
    fireEvent.click(screen.getByTestId('pob-delete'));
    fireEvent.click(await screen.findByTestId('pob-confirm-delete'));
    await waitFor(() => expect(calls).toContain('delete:c75wj0yu'));
  });

  it('marks the active build and turns the action into a label', async () => {
    fake([saved('c75wj0yu'), saved('m2mv805p')], {}, { activeId: 'm2mv805p' });
    render();
    await screen.findByTestId('pob-build');
    expect(screen.getByText('Active build: Deadeye, level 88')).toBeTruthy();
    const btn = screen.getByTestId('pob-activate') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toBe('Active build');
  });

  it('says when Path of Building is missing and opens settings', async () => {
    const open = vi.fn();
    fake([saved('4s7us0qb')], { 'open-settings': open });
    render();
    await screen.findByTestId('pob-build');
    expect((screen.getByTestId('pob-recalc') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('pob-calc-line').textContent).toBe('Path of Building PoE2 is not installed.');
    expect(screen.getByTestId('pob-engine-action').textContent).toBe('Open settings');
    fireEvent.click(screen.getByTestId('pob-engine-action'));
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(screen.getByTestId('pob-what-if').textContent).toContain(
      'calculates the build here once it is set up',
    );
  });

  it('offers Set up when Path of Building is found, and sets it up in one click', async () => {
    const setup = vi.fn((): ActionResult => ({ ok: true, message: 'Path of Building is ready.' }));
    fake(
      [saved('4s7us0qb')],
      { setup, live: (): LiveState => ({ view: null, edits: {}, running: false, error: null }) },
      {
        engine: {
          phase: 'detected',
          pobPath: 'C:/PoB',
          version: '0.23.1',
          message: 'Path of Building PoE2 is installed.',
        },
      },
    );
    render();
    const btn = await screen.findByTestId('pob-engine-action');
    expect(btn.textContent).toBe('Set up');
    fireEvent.click(btn);
    await waitFor(() => expect(setup).toHaveBeenCalled());
  });

  it('shows live stats, the stored value under each tile, and what the changes did', async () => {
    const b = saved('c75wj0yu');
    const edits: unknown[] = [];
    fake(
      [b],
      {
        live: (): LiveState => ({
          view: liveView(b.id),
          edits: liveView(b.id).edits,
          running: false,
          error: null,
        }),
        edit: (_id: string, patch: unknown): ActionResult => (edits.push(patch), { ok: true, message: '' }),
        'reset-edits': (): ActionResult => (edits.push('reset'), { ok: true, message: '' }),
      },
      READY,
    );
    render();
    await waitFor(() => expect(tileValue('Life')).toBe('1,500'));
    expect(screen.getByTestId('pob-stat-Life-calc').textContent).toBe('Stored 1,930');
    // a build without minions has no Minions row
    expect(screen.queryByTestId('pob-stat-Minion:CombinedDPS')).toBeNull();
    expect(screen.getByTestId('pob-calc-line').textContent).toBe(
      `Live from Path of Building PoE2 0.23.1, ${new Date(5_000).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}, with 3 changes.`,
    );
    expect(screen.getByTestId('pob-what-if-Life-change').textContent).toBe('-450');
    expect(screen.getByTestId('pob-what-if-TotalDPS-change').textContent).toBe('+1,250');
    expect((screen.getByTestId('pob-main-group') as HTMLInputElement).value).toBe('2');
    expect((screen.getByTestId('pob-config-useFrenzyCharges-input') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByTestId('pob-config-useFrenzyCharges-input'));
    await waitFor(() => expect(edits).toContainEqual({ config: { useFrenzyCharges: false } }));
    const rage = screen.getByTestId('pob-config-multiplierRage-input');
    fireEvent.change(rage, { target: { value: '12' } });
    fireEvent.keyDown(rage, { key: 'Enter' });
    await waitFor(() => expect(edits).toContainEqual({ config: { multiplierRage: 12 } }));
    fireEvent.click(screen.getByTestId('pob-reset-edits'));
    await waitFor(() => expect(edits).toContain('reset'));
    expect(screen.getByTestId('pob-all-stats').textContent).toContain('DPS of Spark');
  });

  it('shows a Minions row with the live minion numbers for a minion build', async () => {
    const b = saved('c75wj0yu');
    fake(
      [b],
      {
        live: (): LiveState => ({
          view: liveView(b.id, {
            stats: { Life: 1500, TotalDPS: 0, 'Minion:CombinedDPS': 235283.45, 'Minion:Life': 16335 },
          }),
          edits: {},
          running: false,
          error: null,
        }),
      },
      READY,
    );
    render();
    await waitFor(() => expect(tileValue('Minion:CombinedDPS')).toBe('235,283.5'));
    expect(tileValue('Minion:Life')).toBe('16,335');
    expect(tileValue('Minion:Speed')).toBe('-');
    expect(screen.getByTestId('pob-stat-Minion:CombinedDPS').textContent).toContain('Minion DPS');
  });

  it('lists the kept changes, says which no longer applies, and removes one', async () => {
    const b = saved('c75wj0yu');
    const edits: unknown[] = [];
    const changes = [
      {
        id: 1,
        op: 'set_gem' as const,
        args: { group: 1, gem: 2, enabled: false },
        label: 'Faster Casting in skill group 1, off',
      },
      { id: 2, op: 'allocate' as const, args: { nodes: [7] }, label: 'Allocate Heavy Buffer' },
    ];
    fake(
      [b],
      {
        live: (): LiveState => ({
          view: liveView(b.id, {
            edits: { changes },
            changeErrors: [{ id: 2, error: 'There is no passive with id 7.' }],
          }),
          edits: { changes },
          running: false,
          error: null,
        }),
        edit: (_id: string, patch: unknown): ActionResult => (edits.push(patch), { ok: true, message: '' }),
      },
      READY,
    );
    render();
    const card = await screen.findByTestId('pob-changes');
    expect(card.textContent).toContain('Changes2');
    expect(screen.getByTestId('pob-change-1').textContent).toContain('Faster Casting in skill group 1, off');
    expect(screen.getByTestId('pob-change-1').textContent).not.toContain('No longer applies');
    expect(screen.getByTestId('pob-change-2').textContent).toContain(
      'No longer applies: There is no passive with id 7.',
    );
    fireEvent.click(screen.getByTestId('pob-change-1-remove'));
    await waitFor(() => expect(edits).toEqual([{ changes: [changes[1]] }]));
  });

  it('shows no changes card without changes', async () => {
    const b = saved('c75wj0yu');
    fake(
      [b],
      { live: (): LiveState => ({ view: liveView(b.id), edits: {}, running: false, error: null }) },
      READY,
    );
    render();
    await waitFor(() => expect(tileValue('Life')).toBe('1,500'));
    expect(screen.queryByTestId('pob-changes')).toBeNull();
  });

  it('searches the config options and every stat', async () => {
    const b = saved('c75wj0yu');
    fake(
      [b],
      { live: (): LiveState => ({ view: liveView(b.id), edits: {}, running: false, error: null }) },
      READY,
    );
    render();
    const cfg = await screen.findByTestId('pob-config-list');
    await waitFor(() => expect(within(cfg).getByText('Rage')).toBeTruthy());
    fireEvent.change(screen.getByTestId('pob-config-search'), { target: { value: 'boss' } });
    expect(within(cfg).queryByText('Rage')).toBeNull();
    expect(within(cfg).getByText('Is the enemy a Boss?')).toBeTruthy();
    fireEvent.change(screen.getByTestId('pob-config-search'), { target: { value: 'nothing like it' } });
    expect(within(cfg).getByText('No option matches the search.')).toBeTruthy();

    const list = screen.getByTestId('pob-stat-list');
    const count = () => list.querySelectorAll('[data-testid^="pob-row-"]').length;
    const all = count();
    expect(all).toBeGreaterThan(30);
    fireEvent.change(screen.getByTestId('pob-stat-search'), { target: { value: 'fire res' } });
    expect(count()).toBeLessThan(all);
    expect(within(list).getByTestId('pob-row-FireResist')).toBeTruthy();
    expect(within(list).queryByTestId('pob-row-Life')).toBeNull();
    fireEvent.change(screen.getByTestId('pob-stat-search'), { target: { value: 'zzzz' } });
    expect(within(list).getByText('No stat matches the search.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('pob-stat-search-clear'));
    expect(count()).toBe(all);
  });

  it('shows a failed calculation in red with a way to try again', async () => {
    const b = saved('c75wj0yu');
    const recalc = vi.fn((): ActionResult => ({ ok: true, message: '' }));
    fake(
      [b],
      {
        live: (): LiveState => ({
          view: null,
          edits: {},
          running: false,
          error: 'Path of Building did not finish within 60 seconds.',
        }),
        recalc,
      },
      READY,
    );
    render();
    await waitFor(() =>
      expect(screen.getByTestId('pob-calc-line').textContent).toBe(
        'Path of Building did not finish within 60 seconds.',
      ),
    );
    fireEvent.click(screen.getByTestId('pob-engine-action'));
    await waitFor(() => expect(recalc).toHaveBeenCalledWith(b.id));
  });

  it('waits for the button when changes do not recalculate on their own', async () => {
    const b = saved('c75wj0yu');
    const v = liveView(b.id);
    fake(
      [b],
      { live: (): LiveState => ({ view: v, edits: { ...v.edits, level: 60 }, running: false, error: null }) },
      { ...READY, auto: false },
    );
    render();
    await waitFor(() =>
      expect(screen.getByTestId('pob-calc-line').textContent).toBe('Recalculate to see your changes.'),
    );
    expect(screen.getByTestId('pob-engine-action').textContent).toBe('Recalculate');
  });
});

describe('PobPanel', () => {
  const props = { pluginId: 'pob', panelId: 'panel', props: null, openCount: 1, focusGame: vi.fn() };

  it('shows the key stats of the active build and closes from the X', async () => {
    const b = saved('ix9r0wd9');
    installFakeBridge(
      {},
      { active: (): ActiveView => ({ name: 'My warrior', build: b.build, saved: true }) },
    );
    const close = vi.fn();
    renderWithTheme(<PobPanel {...props} close={close} />);
    expect(await screen.findByText('My warrior')).toBeTruthy();
    expect(screen.getByText('Warbringer (Warrior), level 87')).toBeTruthy();
    expect(screen.getByTestId('pob-panel-Life').textContent).toBe('2,917');
    expect(screen.getByTestId('pob-panel-TotalDPS').textContent).toBe('6,550.8');
    expect(screen.getByTestId('pob-panel-FireResist').textContent).toBe('76%');
    fireEvent.click(screen.getByTestId('pob-close'));
    expect(close).toHaveBeenCalled();
  });

  it('says how to get an active build when there is none', async () => {
    installFakeBridge({}, { active: () => null });
    renderWithTheme(<PobPanel {...props} close={vi.fn()} />);
    expect((await screen.findByTestId('pob-panel-empty')).textContent).toMatch(/No active build/);
  });
});
