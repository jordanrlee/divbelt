import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  diffLines,
  formatRule,
  insertText,
  matchItem,
  parseFilter,
  parseRule,
  removeRule,
  setRule,
  setVisibility,
  styleOf,
  tokenize,
  writeFilter,
  type ItemFacts,
} from '../src';

const text = readFileSync(join(__dirname, 'fixtures', 'sample.filter'), 'utf8');
const item = (over: Partial<ItemFacts> = {}): ItemFacts => ({
  class: 'Stackable Currency',
  baseType: 'Divine Orb',
  rarity: 'Normal',
  ...over,
});

describe('parsing', () => {
  it('round-trips the text exactly, with either line ending', () => {
    expect(writeFilter(parseFilter(text))).toBe(text);
    const crlf = text.replace(/\n/g, '\r\n');
    expect(writeFilter(parseFilter(crlf))).toBe(crlf);
  });

  it('reads blocks, tags, conditions, actions and Continue', () => {
    const doc = parseFilter(text);
    expect(doc.blocks).toHaveLength(9);
    const [t1, , deco, uniques, rings] = doc.blocks;
    expect(t1).toMatchObject({ visibility: 'Show', tags: { type: 'currency', tier: 't1' } });
    expect(t1!.conditions.map((c) => [c.keyword, c.operator, c.values])).toEqual([
      ['Class', '==', ['Stackable Currency']],
      ['BaseType', '==', ['Divine Orb', 'Mirror of Kalandra']],
    ]);
    expect(t1!.actions.map((a) => a.keyword)).toContain('MinimapIcon');
    expect(deco!.continues).toBe(true);
    expect(uniques!.actions.find((a) => a.keyword === 'CustomAlertSound')!.values).toEqual([
      'uniques.mp3',
      '300',
    ]);
    expect(rings!.continues).toBe(false);
    expect(doc.blocks[5]!.visibility).toBe('Hide');
  });

  it('tokenizes quotes, comments and glued operators', () => {
    expect(tokenize('\tBaseType == "Silk Robe" # robes')).toEqual({
      words: ['BaseType', '==', 'Silk Robe'],
      comment: 'robes',
    });
    expect(parseRule('HasExplicitMod >=2 "Healthy"', 0)).toMatchObject({
      operator: '>=',
      values: ['2', 'Healthy'],
    });
    expect(parseRule('Rarity <= Magic', 0)).toMatchObject({ operator: '<=', values: ['Magic'] });
  });
});

describe('matching', () => {
  const doc = parseFilter(text);

  it('finds the first matching block', () => {
    const r = matchItem(doc, item());
    expect(r.blocks.map((b) => b.tags.tier)).toEqual(['t1']);
    expect(styleOf(r).SetFontSize).toEqual(['45']);
  });

  it('applies Continue blocks and merges their styles', () => {
    const r = matchItem(doc, item({ class: 'Body Armours', baseType: 'Silk Robe', rarity: 'Unique' }));
    expect(r.blocks.map((b) => b.tags.type)).toEqual(['decorator', 'uniques']);
    expect(styleOf(r)).toMatchObject({ SetTextColor: ['175', '96', '37', '255'], SetFontSize: ['45'] });
  });

  it('compares rarity, levels and partial class names', () => {
    expect(
      matchItem(doc, item({ class: 'Rings', baseType: 'Ruby Ring', rarity: 'Rare', itemLevel: 82 }))
        .blocks[0]!.start,
    ).toBe(doc.blocks[4]!.start);
    const hidden = matchItem(
      doc,
      item({ class: 'Helmets', baseType: 'Iron Hat', rarity: 'Magic', areaLevel: 70, dropLevel: 10 }),
    );
    expect(hidden.blocks[0]!.visibility).toBe('Hide');
    const kept = matchItem(
      doc,
      item({ class: 'Helmets', baseType: 'Iron Hat', rarity: 'Rare', areaLevel: 70, dropLevel: 10 }),
    );
    expect(kept.blocks[0]?.visibility).not.toBe('Hide');
  });

  it('counts explicit mods and reports conditions it cannot test', () => {
    const r = matchItem(
      doc,
      item({
        class: 'Boots',
        baseType: 'Iron Greaves',
        rarity: 'Rare',
        explicitMods: ['+90 to maximum Life of Healthy', '25% Movement of the Lynx'],
      }),
    );
    expect(styleOf(r).SetBorderColor).toEqual(['100', '100', '255']);
    const unknown = matchItem(doc, item({ class: 'Boots', baseType: 'Iron Greaves', rarity: 'Rare' }));
    expect(unknown.unknown).toContain('HasExplicitMod');
  });

  it('reads waystone tier and corruption', () => {
    const r = matchItem(
      doc,
      item({
        class: 'Waystones',
        baseType: 'Waystone (Tier 15)',
        rarity: 'Rare',
        waystoneTier: 15,
        corrupted: false,
      }),
    );
    expect(styleOf(r).SetFontSize).toEqual(['42']);
  });
});

describe('editing', () => {
  it('changes one rule line and keeps everything else byte for byte', () => {
    const doc = parseFilter(text);
    const t2 = doc.blocks[1]!;
    const next = setRule(doc, t2.start, 'BaseType', '==', ['Exalted Orb', 'Chaos Orb', 'Regal Orb']);
    const out = writeFilter(next);
    const changes = diffLines(text, out);
    expect(changes).toEqual([
      { kind: 'removed', line: 18, text: '\tBaseType == "Exalted Orb" "Chaos Orb"' },
      { kind: 'added', line: 18, text: '\tBaseType == "Exalted Orb" "Chaos Orb" "Regal Orb"' },
    ]);
  });

  it('keeps a trailing comment on an edited line', () => {
    const doc = parseFilter(text);
    const next = setRule(doc, doc.blocks[3]!.start, 'BaseType', '==', ['Silk Robe', 'Vile Robe']);
    expect(writeFilter(next)).toContain('\tBaseType == "Silk Robe" "Vile Robe" # robes are worth a look');
  });

  it('adds a missing action with the block indent, removes rules, and flips visibility', () => {
    let doc = parseFilter(text);
    doc = setRule(doc, doc.blocks[1]!.start, 'MinimapIcon', null, ['1', 'Yellow', 'Circle']);
    expect(doc.blocks[1]!.actions.at(-1)).toMatchObject({
      keyword: 'MinimapIcon',
      values: ['1', 'Yellow', 'Circle'],
    });
    expect(doc.lines[doc.blocks[1]!.actions.at(-1)!.line]).toBe('\tMinimapIcon 1 Yellow Circle');
    doc = removeRule(doc, doc.blocks[1]!.start, 'PlayEffect');
    expect(doc.blocks[1]!.actions.some((a) => a.keyword === 'PlayEffect')).toBe(false);
    doc = setVisibility(doc, doc.blocks[1]!.start, 'Hide');
    expect(doc.lines[doc.blocks[1]!.start]).toBe('Hide # $type->currency $tier->t2');
    expect(doc.blocks).toHaveLength(9);
  });

  it('inserts new blocks', () => {
    const doc = insertText(parseFilter(text), 0, 'Show\n\tBaseType == "Gold"\n\tSetFontSize 20\n');
    expect(doc.blocks).toHaveLength(10);
    expect(doc.blocks[0]!.conditions[0]!.values).toEqual(['Gold']);
  });

  it('formats rules with quotes only where needed', () => {
    expect(formatRule('BaseType', '==', ['Divine Orb'])).toBe('BaseType == "Divine Orb"');
    expect(formatRule('SetFontSize', null, ['40'])).toBe('SetFontSize 40');
    expect(formatRule('Rarity', '<=', ['Magic'])).toBe('Rarity <= Magic');
    expect(formatRule('CustomAlertSound', null, ['alert.mp3', '300'])).toBe(
      'CustomAlertSound "alert.mp3" 300',
    );
    expect(formatRule('CustomAlertSoundOptional', null, ['alert.mp3', '0'])).toBe(
      'CustomAlertSoundOptional "alert.mp3" 0',
    );
    expect(formatRule('HasExplicitMod', '>=', ['2', 'Tyrannical'])).toBe('HasExplicitMod >= 2 "Tyrannical"');
  });

  it('diffs nothing for equal text', () => {
    expect(diffLines(text, text)).toEqual([]);
  });
});
