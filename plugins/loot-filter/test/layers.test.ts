import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { matchItem, parseFilter, styleOf, type ItemFacts } from '@divbelt/filter';
import { blockHash, categoryLabel, refsOf, resolveRef, ruleLabel } from '../src/shared/blocks';
import { applyProfile, baseFilter, HEADER_MARK, isManagedText, mayMatch } from '../src/shared/layers';
import { applyPatch, formatLine, setAction } from '../src/shared/lines';
import { editRule, emptyProfile, resetProfile, styleCategory } from '../src/shared/profiles';
import type { Profile } from '../src/shared/types';
import { overview, rulesIn } from '../src/shared/views';

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8');
const SAMPLE = readFileSync(join(__dirname, '../../../packages/filter/test/fixtures/sample.filter'), 'utf8');
const TIERS = fixture('tiers.filter');
const CLASSES: Record<string, string> = {
  'Iron Ring': 'Rings',
  'Gold Ring': 'Rings',
  'Silk Robe': 'Body Armours',
  'Divine Orb': 'Stackable Currency',
  'Chaos Orb': 'Stackable Currency',
};
const classOf = (b: string) => CLASSES[b] ?? null;
const profile = (over: Partial<Profile> = {}): Profile => ({
  ...emptyProfile('default', 'Default'),
  ...over,
});
const layer = (text: string, p: Profile, name = 'Test.filter') =>
  applyProfile(baseFilter(name, parseFilter(text)), p, classOf);
/** The output without the two managed-file header lines. */
const body = (text: string) =>
  text
    .split(/\r?\n/)
    .slice(2)
    .join(text.includes('\r\n') ? '\r\n' : '\n');
const item = (over: Partial<ItemFacts>): ItemFacts => ({
  class: 'Rings',
  baseType: 'Iron Ring',
  rarity: 'Normal',
  ...over,
});

describe('applyProfile', () => {
  it('keeps every byte of the base filter when the profile is empty, with either line ending', () => {
    for (const text of [SAMPLE, TIERS, TIERS.replace(/\n/g, '\r\n')]) {
      const out = layer(text, profile()).text;
      expect(out.startsWith(HEADER_MARK)).toBe(true);
      expect(isManagedText(out)).toBe(true);
      expect(body(out)).toBe(text);
    }
  });

  it('keeps a byte order mark in front of the header', () => {
    const bom = String.fromCharCode(0xfeff);
    const out = layer(`${bom}${TIERS}`, profile()).text;
    expect(out.startsWith(`${bom}${HEADER_MARK}`)).toBe(true);
    expect(isManagedText(out)).toBe(true);
    expect(body(out)).toBe(TIERS);
  });

  it('counts a file written under the old app name ExileKit as managed', () => {
    expect(isManagedText('# exilekit managed filter. Base filter: "Strict". Profile: "Default".\n')).toBe(
      true,
    );
    expect(isManagedText('# my own filter\n')).toBe(false);
  });

  it('edits one rule style and leaves every other line alone, keeping comments', () => {
    const base = baseFilter('Test.filter', parseFilter(TIERS));
    const t2 = base.refs[1]!;
    const p = editRule(profile(), t2, {
      style: { SetFontSize: ['42'], SetBackgroundColor: ['10', '20', '30', '200'] },
    });
    const out = applyProfile(base, p, classOf);
    const before = TIERS.split('\n');
    const after = body(out.text).split('\n');
    const changed = after.filter((l) => !before.includes(l));
    expect(changed).toEqual(['\tSetFontSize 42', '\tSetBackgroundColor 10 20 30 200']);
    expect(after).toContain('\tBaseType == "Exalted Orb" "Chaos Orb" # common but useful');
    expect(out.edited[1]).toBe(true);
    expect(out.edited[0]).toBe(false);
  });

  it('changes Show to Hide and edits one of two lines of the same keyword', () => {
    const base = baseFilter('Test.filter', parseFilter(TIERS));
    const way = base.refs[4]!;
    const p = editRule(profile(), way, {
      visibility: 'Hide',
      ranges: { '1': { operator: '<=', value: 13 } },
      originalVisibility: 'Show',
    });
    const view = rulesIn(base, applyProfile(base, p, classOf), 'type:waystones')[0]!;
    expect(view.visibility).toBe('Hide');
    expect(view.ranges).toEqual([
      { at: 0, keyword: 'WaystoneTier', operator: '>=', value: 6 },
      { at: 1, keyword: 'WaystoneTier', operator: '<=', value: 13 },
    ]);
    expect(view.edited).toBe(true);
  });

  it('drops a visibility edit that equals the base filter', () => {
    const ref = refsOf(parseFilter(TIERS))[0]!;
    const p = editRule(profile(), ref, { visibility: 'Show', originalVisibility: 'Show' });
    expect(p.rules).toEqual([]);
  });

  it('styles a whole category and lets a rule edit win over it', () => {
    const base = baseFilter('Test.filter', parseFilter(TIERS));
    let p = styleCategory(profile(), 'type:currency', {
      SetBorderColor: ['1', '2', '3', '255'],
      PlayEffect: null,
    });
    p = editRule(p, base.refs[2]!, { style: { SetBorderColor: ['9', '9', '9', '255'] } });
    const rules = rulesIn(base, applyProfile(base, p, classOf), 'type:currency');
    expect(rules.map((r) => r.style.SetBorderColor)).toEqual([
      ['1', '2', '3', '255'],
      ['1', '2', '3', '255'],
      ['9', '9', '9', '255'],
    ]);
    expect(rules.every((r) => !('PlayEffect' in r.style))).toBe(true);
    const ov = overview(base, applyProfile(base, p, classOf), p);
    expect(ov.categories.find((c) => c.key === 'type:currency')).toMatchObject({ count: 3, edited: true });
    expect(ov.categories.find((c) => c.key === 'type:uniques')?.edited).toBe(false);
  });

  it('goes back to the base filter when the profile is reset', () => {
    const base = baseFilter('Test.filter', parseFilter(TIERS));
    let p = styleCategory(profile(), 'type:currency', { SetFontSize: ['20'] });
    p = { ...p, overrides: [{ baseType: 'Iron Ring', visibility: 'Hide', style: {} }] };
    expect(body(applyProfile(base, p, classOf).text)).not.toBe(TIERS);
    expect(body(applyProfile(base, resetProfile(p), classOf).text)).toBe(TIERS);
  });

  it('counts edits whose rule is gone as stale and skips them', () => {
    const p = editRule(profile(), { index: 3, hash: 'deadbeef' }, { style: { SetFontSize: ['20'] } });
    const out = layer(TIERS, { ...p, categories: { 'type:nothing': { SetFontSize: ['1'] } } });
    expect(out.stale).toBe(2);
    expect(body(out.text)).toBe(TIERS);
  });

  it('layers a filter of 3,200 rules quickly', () => {
    const lines: string[] = [];
    for (let i = 0; i < 3200; i++)
      lines.push(
        `Show # $type->group${i % 50} $tier->t${i}`,
        `\tClass == "Class ${i % 30}"`,
        `\tBaseType == "Base ${i}" "Base ${i + 1}"`,
        '\tSetFontSize 40',
        '\tSetTextColor 200 200 200',
        '',
      );
    const text = lines.join('\n');
    const started = performance.now();
    const base = baseFilter('Big.filter', parseFilter(text));
    const p = profile({
      categories: { 'type:group7': { SetFontSize: ['45'] } },
      overrides: ['Base 10', 'Base 500', 'Base 3000'].map((b) => ({
        baseType: b,
        visibility: 'Hide' as const,
        style: {},
      })),
    });
    const out = applyProfile(base, p, () => null);
    expect(performance.now() - started).toBeLessThan(3000);
    expect(out.overrideBlocks).toBe(9);
    expect(overview(base, out, p).categories).toHaveLength(50);
  });

  it('finds a rule again after lines above it move', () => {
    const doc = parseFilter(TIERS);
    const ref = refsOf(doc)[5]!;
    const shifted = parseFilter(`Show\n\tClass == "Gold"\n\n${TIERS}`);
    expect(resolveRef(refsOf(shifted), ref)).toBe(6);
    expect(blockHash(shifted.blocks[6]!)).toBe(ref.hash);
  });
});

describe('base overrides', () => {
  const p = (o: Profile['overrides']) => profile({ overrides: o });

  it('hides a base in every rule that could catch it, and nothing else', () => {
    const out = layer(TIERS, p([{ baseType: 'Iron Ring', visibility: 'Hide', style: {} }]));
    const doc = parseFilter(out.text);
    for (const rarity of ['Normal', 'Magic', 'Rare', 'Unique'] as const) {
      const r = matchItem(doc, item({ rarity, itemLevel: 84, areaLevel: 70 }));
      expect(r.blocks.at(-1)?.visibility).toBe('Hide');
    }
    const gold = matchItem(doc, item({ baseType: 'Gold Ring', rarity: 'Unique' }));
    expect(gold.blocks.at(-1)?.visibility).toBe('Show');
    expect(styleOf(gold).SetFontSize).toEqual(['45']);
    // copies go in front of the unique tier, the rare ring rule, the ring hider and at the end
    expect(out.overrideBlocks).toBe(4);
  });

  it('keeps the base filter visibility and conditions for a style-only override', () => {
    const out = layer(
      TIERS,
      p([{ baseType: 'Iron Ring', visibility: null, style: { SetTextColor: ['1', '2', '3', '255'] } }]),
    );
    const doc = parseFilter(out.text);
    const unique = matchItem(doc, item({ rarity: 'Unique' }));
    expect(styleOf(unique)).toMatchObject({ SetTextColor: ['1', '2', '3', '255'], SetFontSize: ['38'] });
    const magic = matchItem(doc, item({ rarity: 'Magic', areaLevel: 70 }));
    expect(magic.blocks.at(-1)?.visibility).toBe('Hide');
    const lowRare = matchItem(doc, item({ rarity: 'Rare', itemLevel: 50, areaLevel: 70 }));
    expect(styleOf(lowRare)).toEqual({
      SetBorderColor: ['100', '100', '100', '255'],
      SetTextColor: ['1', '2', '3', '255'],
    });
    expect(lowRare.blocks.at(-1)?.comment).toBe('DivBelt override');
  });

  it('only adds blocks, so every base line stays in order', () => {
    const out = layer(
      TIERS,
      p([{ baseType: 'Silk Robe', visibility: 'Show', style: { SetFontSize: ['45'] } }]),
    );
    const a = TIERS.split('\n');
    const b = body(out.text).split('\n');
    let j = 0;
    for (const line of b) if (line === a[j]) j++;
    expect(j).toBe(a.length);
  });

  it('checks base and class conditions to decide which rules could catch a base', () => {
    const doc = parseFilter(TIERS);
    const catches = (base: string, cls: string | null) =>
      doc.blocks.map((b, i) => (mayMatch(b, base, cls) ? i : -1)).filter((i) => i >= 0);
    expect(catches('Iron Ring', 'Rings')).toEqual([3, 6, 7, 8]);
    expect(catches('Iron Ring', null)).toEqual([3, 4, 6, 7, 8, 9]);
    expect(catches('Chaos Orb', 'Stackable Currency')).toEqual([1, 3]);
  });

  it('skips an override that changes nothing', () => {
    const out = layer(TIERS, p([{ baseType: 'Iron Ring', visibility: null, style: {} }]));
    expect(body(out.text)).toBe(TIERS);
    expect(out.overrideBlocks).toBe(0);
  });
});

describe('line edits', () => {
  it('writes sound files quoted and volumes plain', () => {
    expect(formatLine('CustomAlertSound', null, ['my sound.mp3', '200'])).toBe(
      'CustomAlertSound "my sound.mp3" 200',
    );
    expect(formatLine('BaseType', '==', ['Iron Ring'])).toBe('BaseType == "Iron Ring"');
  });

  it('adds a new action before a closing Continue and replaces duplicate lines once', () => {
    const head = ['Show', '\tRarity Rare', '\tSetFontSize 30', '\tSetFontSize 31', '\tContinue'];
    expect(setAction(head, 'PlayEffect', ['Red'])).toEqual([
      'Show',
      '\tRarity Rare',
      '\tSetFontSize 30',
      '\tSetFontSize 31',
      '\tPlayEffect Red',
      '\tContinue',
    ]);
    expect(setAction(head, 'SetFontSize', ['40'])).toEqual([
      'Show',
      '\tRarity Rare',
      '\tSetFontSize 40',
      '\tContinue',
    ]);
    expect(applyPatch(head, { SetFontSize: null })).toEqual(['Show', '\tRarity Rare', '\tContinue']);
  });
});

describe('labels', () => {
  it('names categories and rules from tags, comments or conditions', () => {
    const doc = parseFilter(TIERS);
    expect(categoryLabel('type:decorators->rare')).toBe('Decorators, rare');
    expect(categoryLabel('class:Amulets|Rings')).toBe('Amulets, Rings');
    expect(categoryLabel('other')).toBe('Other rules');
    expect(ruleLabel(doc.blocks[0]!)).toBe('T1');
    expect(ruleLabel(doc.blocks[7]!)).toBe('Rarity Rare, Class == "Rings" "Amulets"');
  });
});
