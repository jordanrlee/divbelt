#!/usr/bin/env node
// Builds packages/crafting/data/*.json from community mod tables, mapped to RePoE mod ids.
// Usage: node packages/crafting/scripts/build-data.mjs <community data dir> <RePoE cache dir> [out dir]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';

const [srcDir, repoeDir, outDir = join(import.meta.dirname, '..', 'data')] = process.argv.slice(2);
if (!srcDir || !repoeDir) {
  process.stderr.write('usage: build-data.mjs <community data dir> <RePoE cache dir> [out dir]\n');
  process.exit(2);
}
const read = (dir, file) => JSON.parse(readFileSync(join(dir, file), 'utf8').replace(/^\uFEFF/, ''));
const repoeMods = read(repoeDir, 'mods.json');
const repoeBases = Object.values(read(repoeDir, 'base_items.json')).filter(
  (b) => b.domain === 'item' && b.release_state === 'released',
);

const DEFENCES = [
  'str_armour',
  'dex_armour',
  'int_armour',
  'str_dex_armour',
  'str_int_armour',
  'dex_int_armour',
  'str_dex_int_armour',
];

// community page name -> RePoE item class
const PAGE_CLASS = {
  Amulets: 'Amulet',
  Belts: 'Belt',
  Body_Armours: 'Body Armour',
  Boots: 'Boots',
  Bows: 'Bow',
  Bucklers: 'Buckler',
  Crossbows: 'Crossbow',
  Foci: 'Focus',
  Gloves: 'Gloves',
  Helmets: 'Helmet',
  One_Hand_Maces: 'One Hand Mace',
  Quarterstaves: 'Warstaff',
  Quivers: 'Quiver',
  Rings: 'Ring',
  Sceptres: 'Sceptre',
  Shields: 'Shield',
  Spears: 'Spear',
  Staves: 'Staff',
  Talismans: 'Talisman',
  Two_Hand_Maces: 'Two Hand Mace',
  Wands: 'Wand',
};

/** Splits a page slug such as "Body_Armours_str_dex" into its RePoE class and defence tag. */
function pageKey(slug) {
  for (const [page, itemClass] of Object.entries(PAGE_CLASS)) {
    if (slug === page) return { itemClass, defence: '' };
    if (slug.startsWith(`${page}_`)) {
      const defence = `${slug.slice(page.length + 1)}_armour`;
      if (DEFENCES.includes(defence)) return { itemClass, defence };
    }
  }
  return null;
}

const classKey = (k) => (k.defence ? `${k.itemClass}|${k.defence}` : k.itemClass);

/** Bases a page covers: its class, with its defence tag when it has one. */
const pageBases = (k) =>
  repoeBases.filter((b) => b.item_class === k.itemClass && (!k.defence || b.tags.includes(k.defence)));

const spawnWeight = (mod, tags) => {
  for (const w of mod.spawn_weights) if (tags.includes(w.tag)) return w.weight;
  return 0;
};

/** Words of a text with markup, signs, dashes and range order folded, sorted so line order does not matter. */
const norm = (s) =>
  s
    .replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2')
    .replace(/\[([^\]]*)\]/g, '$1')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_m, a, b) => `(${Math.min(a, b)}-${Math.max(a, b)})`)
    .replace(/\+/g, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ');

const itemMods = Object.entries(repoeMods).filter(
  ([, m]) => m.domain === 'item' && (m.generation_type === 'prefix' || m.generation_type === 'suffix'),
);

/** RePoE mods that match one community tier row on the page's bases. */
function matchRow(k, bases, side, row, family) {
  const text = norm(row.Text);
  const open = itemMods.filter(
    ([, m]) =>
      m.generation_type === side &&
      m.required_level === row.Level &&
      bases.some((b) => spawnWeight(m, b.tags) > 0),
  );
  const byText = open.filter(([, m]) => norm(m.text ?? '') === text);
  if (byText.length) return byText.map(([id]) => id);
  return open.filter(([, m]) => m.type === family).map(([id]) => id);
}

// mod weights per class
const modsFile = read(srcDir, 'poe2db-modifiers-clean.json');
const classes = {};
const unmapped = [];
const ambiguous = [];
for (const page of modsFile.Pages) {
  const k = pageKey(page.Url.split('/').pop());
  if (!k) continue;
  const bases = pageBases(k);
  if (!bases.length) continue;
  const table = {};
  const seen = new Set();
  for (const group of page.Groups) {
    if (group.SourceSection !== 'Base Prefix' && group.SourceSection !== 'Base Suffix') continue;
    const side = group.SourceSection === 'Base Prefix' ? 'prefix' : 'suffix';
    for (const row of group.Tiers) {
      if (seen.has(row.Code)) continue;
      seen.add(row.Code);
      const ids = matchRow(k, bases, side, row, group.Family);
      const where = { class: classKey(k), side, level: row.Level, text: row.Text };
      if (!ids.length) unmapped.push(where);
      else if (ids.length > 1) ambiguous.push({ ...where, ids });
      for (const id of ids) table[id] = row.Weight;
    }
  }
  if (Object.keys(table).length) classes[classKey(k)] = table;
}

// a community estimate for a mod the tables leave out: ring cast speed at 1000 per tier
for (const id of Object.keys(repoeMods).filter((i) => /^CastSpeedJewellery\d+$/.test(i)))
  if (classes.Ring && spawnWeight(repoeMods[id], ['ring']) > 0) classes.Ring[id] ??= 1000;

const sortKeys = (o) =>
  Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

// the weight most classes give a mod becomes its default; classes keep only their exceptions
const defaults = {};
const votes = new Map();
for (const table of Object.values(classes))
  for (const [id, w] of Object.entries(table)) {
    const v = votes.get(id) ?? new Map();
    v.set(w, (v.get(w) ?? 0) + 1);
    votes.set(id, v);
  }
for (const [id, v] of votes) defaults[id] = [...v].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];

// RePoE mods that can roll on a covered class but have no row there
const compact = {};
const missing = {};
let missingCount = 0;
for (const [key, table] of Object.entries(classes)) {
  const [itemClass, defence = ''] = key.split('|');
  const bases = pageBases({ itemClass, defence });
  const none = itemMods
    .filter(
      ([id, m]) => !m.is_essence_only && !(id in table) && bases.some((b) => spawnWeight(m, b.tags) > 0),
    )
    .map(([id]) => id)
    .sort();
  missingCount += none.length;
  if (none.length) missing[key] = none;
  const own = Object.fromEntries(Object.entries(table).filter(([id, w]) => defaults[id] !== w));
  compact[key] = {
    ...(Object.keys(own).length ? { weights: sortKeys(own) } : {}),
    ...(none.length ? { none } : {}),
  };
}

// essences per class
const essenceFile = read(srcDir, 'poe2db-essence-modifiers.json');
const essences = new Map();
const essenceUnmapped = [];
for (const page of essenceFile.Pages) {
  const k = pageKey(page.Category);
  if (!k) continue;
  for (const row of page.Modifiers) {
    if (row.Kind !== 'Essence' && row.Kind !== 'PerfectEssence') continue;
    if (!repoeMods[row.ModifierId]) {
      essenceUnmapped.push({ class: classKey(k), essence: row.Currency, id: row.ModifierId });
      continue;
    }
    const e = essences.get(row.Currency) ?? { name: row.Currency, removes: false, mods: {} };
    e.removes ||= row.RemovesModifier;
    const list = (e.mods[row.ModifierId] ??= []);
    if (!list.includes(classKey(k))) list.push(classKey(k));
    essences.set(row.Currency, e);
  }
}

// a class whose every defence page lists the mod collapses to the bare class name
const essencePages = essenceFile.Pages.map((p) => pageKey(p.Category)).filter(Boolean);
const variants = (itemClass) => essencePages.filter((k) => k.itemClass === itemClass).map(classKey);
const collapse = (keys) => {
  const out = new Set();
  for (const key of keys) {
    const itemClass = key.split('|')[0];
    const all = variants(itemClass);
    out.add(all.length > 1 && all.every((v) => keys.includes(v)) ? itemClass : key);
  }
  return [...out].sort();
};

const write = async (file, value) => {
  const path = join(outDir, file);
  const options = (await resolveConfig(path)) ?? {};
  writeFileSync(path, await format(JSON.stringify(value, null, 2), { ...options, parser: 'json' }));
};

await write('weights.json', {
  source: 'poe2db.tw',
  generatedAt: modsFile.GeneratedAtUtc.slice(0, 10),
  unmapped,
  defaults: sortKeys(defaults),
  classes: sortKeys(compact),
});
await write('essences.json', {
  source: 'poe2db.tw',
  generatedAt: essenceFile.GeneratedAtUtc.slice(0, 10),
  essences: [...essences.values()]
    .map((e) => ({
      name: e.name,
      removes: e.removes,
      mods: Object.entries(e.mods)
        .map(([id, keys]) => ({ id, classes: collapse(keys) }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name)),
});

await write('report.json', { unmapped, ambiguous, missing, essenceUnmapped });

const rows = Object.values(classes).reduce((n, t) => n + Object.keys(t).length, 0);
process.stdout.write(
  `weights: ${Object.keys(classes).length} classes, ${rows} rows, ${Object.keys(defaults).length} mods; ` +
    `${unmapped.length} unmapped, ${ambiguous.length} ambiguous rows; ${missingCount} RePoE mods with no row\n` +
    `essences: ${essences.size}; ${essenceUnmapped.length} unmapped rows\n`,
);
for (const a of ambiguous) process.stdout.write(`ambiguous: ${JSON.stringify(a)}\n`);
for (const u of [...unmapped, ...essenceUnmapped]) process.stdout.write(`unmapped: ${JSON.stringify(u)}\n`);
