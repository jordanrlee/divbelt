// A stand-in for the Path of Building host in tests: the same IPC protocol with simple, predictable numbers.
// DIVBELT_FAKE_POB_DELAY slows each calculation (ms); DIVBELT_FAKE_POB_MODE is "fail-start" or "crash".
const { existsSync } = require('node:fs');
const { join } = require('node:path');

const dir = process.env.DIVBELT_POB_ENGINE || '';
const delay = Number(process.env.DIVBELT_FAKE_POB_DELAY || 0);
const mode = process.env.DIVBELT_FAKE_POB_MODE || '';
const send = (m) => process.send({ ...m, rss: 100 });
const busy = (ms) => {
  if (ms > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

const CONFIG = [
  ['General', 'check', 'conditionFullLife', 'Are you always on Full Life?'],
  ['General', 'check', 'conditionLowLife', 'Are you always on Low Life?'],
  ['General', 'check', 'useFrenzyCharges', 'Do you use Frenzy Charges?'],
  ['General', 'check', 'usePowerCharges', 'Do you use Power Charges?'],
  ['General', 'number', 'multiplierRage', 'Rage'],
  ['Enemy', 'list', 'enemyIsBoss', 'Is the enemy a Boss?'],
  ['Enemy', 'check', 'conditionEnemyShocked', 'Is the enemy Shocked?'],
  ['Enemy', 'check', 'conditionEnemyIgnited', 'Is the enemy Ignited?'],
];
const GROUPS = ['Spark', 'Flame Wall', 'Frost Bomb'];

let loaded = null;

// a gem turned off costs 100 DPS, each allocated passive adds 10 life, a group above 3 does not exist
function applyChange(c) {
  const a = c.args || {};
  if (a.group !== undefined && (a.group < 1 || a.group > GROUPS.length))
    throw new Error(`There is no skill group ${a.group}.`);
  if (c.op === 'set_gem')
    return {
      delta: { TotalDPS: a.enabled === false ? -100 : 0 },
      result: { name: a.name || 'Spark', index: a.gem || 2 },
    };
  if (c.op === 'allocate') {
    const nodes = a.nodes || [];
    return {
      delta: { Life: 10 * nodes.length },
      result: {
        allocated: nodes.map((n, i) => ({
          node: `Passive ${n}`,
          id: typeof n === 'number' ? n : 100 + i,
          points: 1,
        })),
      },
    };
  }
  if (c.op === 'equip')
    return { delta: { Life: 50 }, result: { slot: a.slot || 'Body Armour', name: 'Fake Plate' } };
  throw new Error(`Unknown change ${c.op}.`);
}

function changed(stats, list, errors) {
  const out = { ...stats };
  for (const c of list || []) {
    try {
      for (const [k, v] of Object.entries(applyChange(c).delta)) out[k] = (out[k] || 0) + v;
    } catch (err) {
      if (errors) errors.push({ id: c.id, error: err.message });
    }
  }
  return out;
}

function sync(args) {
  if (loaded?.key !== args.key) {
    if (!args.xml) throw new Error('No build is loaded.');
    const m = /<Build\b[^>]*\blevel="(\d+)"/.exec(args.xml);
    loaded = { key: args.key, level: m ? Number(m[1]) : 1 };
  }
  busy(delay);
  const e = args.edits || {};
  const level = e.level ?? loaded.level;
  const group = e.mainGroup ?? 1;
  const config = e.config || {};
  const statsFor = (lv, g, c) => ({
    Life: 1000 + lv * 10 + (c.conditionFullLife ? 100 : 0),
    EnergyShield: 500,
    TotalDPS: 1000 * g + (c.useFrenzyCharges ? 250 : 0) + (Number(c.multiplierRage) || 0) * 10,
    FireResist: 75,
  });
  const changeErrors = [];
  return {
    stats: changed(statsFor(level, group, config), e.changes, changeErrors),
    changeErrors,
    base: statsFor(loaded.level, 1, {}),
    groups: GROUPS.map((label, i) => ({ index: i + 1, label, enabled: true, skills: [label] })),
    mainGroup: group,
    mainSkill: e.mainSkill ?? 1,
    level,
    config: CONFIG.map(([section, kind, v, label]) => ({
      var: v,
      label,
      section,
      kind,
      value: config[v] ?? (kind === 'check' ? false : kind === 'list' ? 'None' : null),
      ...(kind === 'list'
        ? {
            options: [
              { value: 'None', label: 'No' },
              { value: 'Pinnacle', label: 'Pinnacle boss' },
            ],
          }
        : {}),
    })),
  };
}

function tryChanges(args) {
  const before = sync(args).stats;
  const results = (args.changes || []).map((c) => {
    try {
      return { ok: true, result: applyChange(c).result };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  return { ok: results.every((r) => r.ok), results, before, after: changed(before, args.changes) };
}

const ops = {
  sync,
  try_changes: tryChanges,
  list_skills: (args) => {
    sync(args);
    return GROUPS.map((label, i) => ({
      index: i + 1,
      label,
      main: i === 0,
      gems: [
        { index: 1, name: label, support: false, level: 20, quality: 0, enabled: true },
        { index: 2, name: 'Faster Casting', support: true, level: 20, quality: 0, enabled: true },
      ],
    }));
  },
  rank_nodes: (args) => ({
    stat: args.stat || 'CombinedDPS',
    mode: args.mode || 'add',
    nodes: [{ id: 7, name: 'Heavy Buffer', change: 25 }],
  }),
  skill_dps: () => Object.fromEntries(GROUPS.map((g, i) => [g, 1000 * (i + 1)])),
};

if (mode === 'fail-start') send({ ready: false, error: 'Path of Building could not load its data.' });
else if (!existsSync(join(dir, 'divbelt_worker.lua')))
  send({ ready: false, error: 'The engine copy is incomplete.' });
else send({ ready: true });

process.on('message', (msg) => {
  if (mode === 'crash') process.exit(3);
  try {
    send({ id: msg.id, ok: true, result: ops[msg.op](msg.args || {}) });
  } catch (err) {
    send({ id: msg.id, ok: false, error: err.message });
  }
});
process.on('disconnect', () => process.exit(0));
