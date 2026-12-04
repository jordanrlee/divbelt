#!/usr/bin/env node
// Builds data/well-of-souls.json: mods, reveal pools and bones from RePoE; class weights, tiers and tags from PoE2DB.
// Usage: node plugins/well-of-souls/scripts/build-data.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, '..', 'data', 'well-of-souls.json');
const REPOE = 'https://repoe-fork.github.io/poe2/';
const POE2DB = 'https://poe2db.tw/us/';
const SOURCE =
  'Mods, pools and bones: RePoE (repoe-fork.github.io/poe2), from the game files. ' +
  'Weights, tiers and tags per item class: PoE2DB (poe2db.tw), community data under CC BY-NC-SA 3.0.';
const HEADERS = { 'User-Agent': 'DivBelt data build (github.com/jordanrlee/divbelt)' };

/** The RePoE item classes the Well of Souls takes; jewels get one class per base. */
const CLASSES = [
  'Amulet',
  'Belt',
  'Body Armour',
  'Boots',
  'Bow',
  'Buckler',
  'Claw',
  'Crossbow',
  'Dagger',
  'Flail',
  'Focus',
  'Gloves',
  'Helmet',
  'Jewel',
  'One Hand Axe',
  'One Hand Mace',
  'One Hand Sword',
  'Quiver',
  'Ring',
  'Sceptre',
  'Shield',
  'Spear',
  'Staff',
  'Talisman',
  'TrapTool',
  'Two Hand Axe',
  'Two Hand Mace',
  'Two Hand Sword',
  'Wand',
  'Warstaff',
];
/** PoE2DB splits armour classes into one page per defence archetype. */
const ARCHETYPES = {
  'Body Armours': ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
  Boots: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
  Gloves: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
  Helmets: ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'],
  Shields: ['str', 'str_dex', 'str_int'],
};
const BONE_PREFIX = 'Metadata/Items/Currency/AbyssalBenchTicket';

async function getJson(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

/** The mod rows of a PoE2DB class page, or null when the page has none. */
async function poe2dbRows(page) {
  const res = await fetch(POE2DB + page, { headers: HEADERS });
  if (!res.ok) return null;
  const html = await res.text();
  const at = html.indexOf('new ModsView(');
  if (at < 0) return null;
  const start = html.indexOf('{', at);
  // the argument is one JSON object; read it up to its matching brace
  let depth = 0;
  let inString = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return JSON.parse(html.slice(start, i + 1)).normal ?? [];
  }
  throw new Error(`${page}: the mod data does not end`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The mod text with its numbers as "#", so two sources of the same mod compare equal. */
const familyKey = (text) =>
  text
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .toLowerCase()
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\([+-]?\d+(?:\.\d+)?\s*-\s*[+-]?\d+(?:\.\d+)?\)/g, '#')
    .replace(/\b[+-]?\d+(?:\.\d+)?\s+to\s+[+-]?\d+(?:\.\d+)?\b/g, '#')
    .replace(/[+-]?\d+(?:\.\d+)?/g, '#')
    .replace(/[^a-z%+# ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The plain text of a PoE2DB mod line. */
const plain = (html) =>
  html
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&ndash;|&mdash;/g, '-')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/** The words of a mod text in sorted order; PoE2DB and RePoE order the lines of a hybrid mod differently. */
const wordsKey = (text) => familyKey(text).split(' ').sort().join(' ');

const [mods, bases, itemClasses] = await Promise.all([
  getJson(REPOE + 'mods.min.json'),
  getJson(REPOE + 'base_items.min.json'),
  getJson(REPOE + 'item_classes.min.json'),
]);

// pools: every released base, with the prefix and suffix mods whose first matching spawn tag has weight
const merged = new Map();
for (const [id, base] of Object.entries(bases)) {
  if (!CLASSES.includes(base.item_class) || base.release_state !== 'released') continue;
  const itemClass = base.item_class === 'Jewel' ? `${base.name} Jewels` : itemClasses[base.item_class].name;
  const domains = new Set([base.domain, 'desecrated']);
  const ids = [];
  const tags = new Set();
  for (const [modId, m] of Object.entries(mods)) {
    if (!domains.has(m.domain) || (m.generation_type !== 'prefix' && m.generation_type !== 'suffix'))
      continue;
    // a mod without text never shows on the reveal screen
    if (!m.text) continue;
    const w = m.spawn_weights.find((s) => base.tags.includes(s.tag));
    if (!w || w.weight <= 0) continue;
    ids.push(modId);
    for (const s of m.spawn_weights) if (base.tags.includes(s.tag)) tags.add(s.tag);
  }
  if (!ids.length) continue;
  ids.sort();
  // only tags some spawn weight reads; tags for base art alone would split equal pools
  const poolTags = base.tags.filter((t) => tags.has(t));
  const key = `${itemClass}|${poolTags.join(',')}|${ids.join(',')}`;
  const pool = merged.get(key) ?? { itemClass, tags: poolTags, modIds: ids, bases: [] };
  pool.bases.push(id.replace(/^Metadata\/Items\//, ''));
  merged.set(key, pool);
}

const usedIds = [...new Set([...merged.values()].flatMap((p) => p.modIds))].sort();
const index = new Map(usedIds.map((id, i) => [id, i]));
const poolTags = new Set([...merged.values()].flatMap((p) => p.tags));

// overrides: each PoE2DB row resolved to the pool mods of its class with the same side, level and family
const classMods = new Map();
for (const p of merged.values()) {
  const set = classMods.get(p.itemClass) ?? new Set();
  for (const id of p.modIds) if (mods[id].domain !== 'desecrated') set.add(id);
  classMods.set(p.itemClass, set);
}
const pages = [...classMods.keys()]
  .filter((c) => !c.endsWith(' Jewels'))
  .flatMap((c) =>
    (ARCHETYPES[c] ?? ['']).map((a) => ({
      itemClass: c,
      defence: a ? `${a}_armour` : '',
      page: c.replace(/ /g, '_') + (a ? `_${a}` : ''),
    })),
  );
const overrides = {};
let matched = 0;
let unmatched = 0;
for (const { itemClass, defence, page } of pages) {
  const rows = await poe2dbRows(page);
  await sleep(1000);
  if (!rows) {
    console.warn(`no PoE2DB mod data for ${itemClass} (${page})`);
    continue;
  }
  const side = { 1: 'prefix', 2: 'suffix' };
  // a weight of 1 or less means PoE2DB has no community weight for the mod
  const parsed = rows
    .filter((r) => side[r.ModGenerationTypeID] && Number(r.DropChance) > 1)
    .map((r) => ({
      side: side[r.ModGenerationTypeID],
      level: Number(r.Level),
      families: r.ModFamilyList ?? [],
      key: wordsKey(plain(r.str)),
      weight: Number(r.DropChance),
      tags: [...(r.mod_no ?? []).join(' ').matchAll(/data-tag="([^"]+)"/g)].map((m) => m[1]).sort(),
    }));
  // tiers: T1 is the highest level in a family on this page
  const families = new Map();
  for (const r of parsed) {
    const k = `${r.side}|${r.families.join(',')}|${r.key}`;
    families.set(k, [...(families.get(k) ?? []), r]);
  }
  for (const list of families.values()) {
    list.sort((a, b) => b.level - a.level);
    list.forEach((r, i) => (r.tier = `T${i + 1}`));
  }
  const candidates = [...classMods.get(itemClass)];
  for (const r of parsed) {
    let found = candidates.filter((id) => {
      const m = mods[id];
      return m.generation_type === r.side && m.required_level === r.level && sameSet(m.groups, r.families);
    });
    if (found.length > 1) found = found.filter((id) => wordsKey(mods[id].text) === r.key);
    if (!found.length) {
      unmatched++;
      continue;
    }
    matched++;
    for (const id of found) {
      (overrides[itemClass] ??= []).push([
        index.get(id),
        found.length === 1 ? 1 : 0,
        defence,
        r.tier,
        r.weight,
        r.tags,
      ]);
    }
  }
}
for (const list of Object.values(overrides))
  list.sort((a, b) => a[0] - b[0] || b[1] - a[1] || a[2].localeCompare(b[2]));

const out = {
  source: SOURCE,
  generatedAt: new Date().toISOString(),
  mods: usedIds.map((id) => {
    const m = mods[id];
    return [
      id,
      m.domain,
      m.generation_type,
      m.required_level,
      m.groups,
      m.text,
      m.stats.map((s) => [s.min, s.max]),
      // the first tag a base has decides the weight, so tags no pool has never matter
      m.spawn_weights.filter((w) => poolTags.has(w.tag)).map((w) => [w.tag, w.weight]),
      m.implicit_tags,
    ];
  }),
  pools: [...merged.values()]
    .sort((a, b) => a.itemClass.localeCompare(b.itemClass) || a.tags.join().localeCompare(b.tags.join()))
    .map((p) => ({
      itemClass: p.itemClass,
      tags: p.tags,
      mods: p.modIds.map((id) => index.get(id)),
      bases: [...new Set(p.bases)].sort(),
    })),
  overrides,
  bones: Object.entries(bases)
    .filter(([id]) => id.startsWith(BONE_PREFIX))
    .sort(([, a], [, b]) => a.name.localeCompare(b.name))
    .map(([id, b]) => ({ id, name: b.name, icon: b.visual_identity.dds_file })),
};

const config = (await prettier.resolveConfig(OUT)) ?? {};
const text = await prettier.format(JSON.stringify(out), { ...config, parser: 'json' });
writeFileSync(OUT, text);
const kb = (Buffer.byteLength(text) / 1024).toFixed(0);
console.warn(
  `wrote ${OUT}: ${out.mods.length} mods, ${out.pools.length} pools, ` +
    `${matched} PoE2DB rows matched, ${unmatched} not matched, ${kb} KB`,
);
