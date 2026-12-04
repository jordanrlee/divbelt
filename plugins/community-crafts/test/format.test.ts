import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  craftFileName,
  FILE_MAX,
  LIMITS,
  parseCraftText,
  serializeCraft,
  validateCraft,
} from '../src/shared/format';
import { good, NOW } from './fixtures';

const errorsOf = (raw: unknown): string[] => {
  const v = validateCraft(raw, NOW);
  return v.ok ? [] : v.errors;
};
const withRoot = (patch: Record<string, unknown>) => ({ ...good(), ...patch });
const withStep = (patch: Record<string, unknown>) => withRoot({ steps: [{ ...good().steps[0], ...patch }] });

describe('craft file validator', () => {
  it('accepts a full file and keeps every field', () => {
    const v = validateCraft(good(), NOW);
    expect(v).toEqual({ ok: true, craft: good() });
  });

  it('fills optional fields with defaults', () => {
    const v = validateCraft(
      {
        schemaVersion: 1,
        title: '  Short  ',
        target: { base: 'Heavy Belt', itemLevel: 60 },
        steps: [{ action: 'Do it', result: 'Done' }],
      },
      NOW,
    );
    expect(v).toEqual({
      ok: true,
      craft: {
        schemaVersion: 1,
        title: 'Short',
        author: '',
        gameVersion: '',
        target: { base: 'Heavy Belt', itemLevel: 60, mods: [] },
        materials: [],
        steps: [{ action: 'Do it', currency: null, result: 'Done', chance: null, note: null }],
        tags: [],
        rating: null,
        created: NOW,
        updated: NOW,
      },
    });
  });

  it('accepts each shipped example', () => {
    for (const f of ['starter-ring', 'essence-belt', 'fractured-amulet']) {
      const text = readFileSync(join(__dirname, `../crafts/${f}.json`), 'utf8');
      const v = parseCraftText(text);
      expect(v.ok ? [] : v.errors, f).toEqual([]);
    }
  });

  it('rejects anything that is not one object', () => {
    for (const raw of [null, 3, 'x', [good()]])
      expect(errorsOf(raw)).toEqual(['The file must hold one craft object.']);
  });

  it('rejects a missing, unknown or broken format version', () => {
    const { schemaVersion: _, ...rest } = good();
    expect(errorsOf(rest)).toEqual(['The file needs "schemaVersion"; this is not a craft file.']);
    expect(errorsOf(withRoot({ schemaVersion: 2 }))).toEqual([
      'The file uses format version 2. This app reads version 1.',
    ]);
    expect(errorsOf(withRoot({ schemaVersion: '1' }))).toEqual(['"schemaVersion" must be a whole number.']);
  });

  it('rejects unknown fields at every level', () => {
    expect(errorsOf(withRoot({ script: 'alert(1)' }))).toEqual(['The craft has an unknown field "script".']);
    expect(errorsOf(withRoot({ target: { ...good().target, socket: 1 } }))).toEqual([
      'The target has an unknown field "socket".',
    ]);
    expect(errorsOf(withRoot({ materials: [{ name: 'Exalted Orb', count: 1, price: 2 }] }))).toEqual([
      'Material 1 has an unknown field "price".',
    ]);
    expect(errorsOf(withStep({ run: 'x' }))).toEqual(['Step 1 has an unknown field "run".']);
    expect(errorsOf(JSON.parse('{"schemaVersion":1,"__proto__":{"x":1}}'))).toContain(
      'The craft has an unknown field "__proto__".',
    );
  });

  it('checks the title, author and game version', () => {
    expect(errorsOf(withRoot({ title: undefined }))).toEqual(['The craft needs "title".']);
    expect(errorsOf(withRoot({ title: '   ' }))).toEqual(['The craft "title" is empty.']);
    expect(errorsOf(withRoot({ title: 5 }))).toEqual(['The craft "title" must be text.']);
    expect(errorsOf(withRoot({ title: 'x'.repeat(LIMITS.title + 1) }))).toEqual([
      `The craft "title" is longer than ${LIMITS.title} characters.`,
    ]);
    expect(errorsOf(withRoot({ title: 'a\nb' }))).toEqual([
      'The craft "title" has characters that are not allowed.',
    ]);
    expect(errorsOf(withRoot({ title: 'a\u0007b' }))).toEqual([
      'The craft "title" has characters that are not allowed.',
    ]);
    expect(errorsOf(withRoot({ author: 'x'.repeat(LIMITS.author + 1) }))).toEqual([
      `The craft "author" is longer than ${LIMITS.author} characters.`,
    ]);
    expect(errorsOf(withRoot({ gameVersion: 5 }))).toEqual(['The craft "gameVersion" must be text.']);
  });

  it('checks the target', () => {
    expect(errorsOf(withRoot({ target: undefined }))).toEqual(['The craft needs "target".']);
    expect(errorsOf(withRoot({ target: [] }))).toEqual(['"target" must be an object.']);
    expect(errorsOf(withRoot({ target: { itemLevel: 1 } }))).toEqual(['The target needs "base".']);
    expect(errorsOf(withRoot({ target: { base: 'X' } }))).toEqual(['The target needs "itemLevel".']);
    expect(errorsOf(withRoot({ target: { base: 'X', itemLevel: 0 } }))).toEqual([
      'The target "itemLevel" must be from 1 to 100.',
    ]);
    expect(errorsOf(withRoot({ target: { base: 'X', itemLevel: 7.5 } }))).toEqual([
      'The target "itemLevel" must be a whole number.',
    ]);
    expect(errorsOf(withRoot({ target: { base: 'X', itemLevel: 1, mods: 'Life' } }))).toEqual([
      'The target "mods" must be a list.',
    ]);
    expect(errorsOf(withRoot({ target: { base: 'X', itemLevel: 1, mods: ['ok', 3, ''] } }))).toEqual([
      'Wanted mod 2 must be text.',
      'Wanted mod 3 is empty.',
    ]);
    const many = Array.from({ length: LIMITS.mods + 1 }, (_, i) => `Mod ${i}`);
    expect(errorsOf(withRoot({ target: { base: 'X', itemLevel: 1, mods: many } }))).toEqual([
      `The target "mods" has more than ${LIMITS.mods} entries.`,
    ]);
  });

  it('checks the materials', () => {
    expect(errorsOf(withRoot({ materials: {} }))).toEqual(['The craft "materials" must be a list.']);
    expect(errorsOf(withRoot({ materials: ['Exalted Orb'] }))).toEqual([
      'Material 1 must be an object with "name" and "count".',
    ]);
    expect(errorsOf(withRoot({ materials: [{ name: 'Exalted Orb', count: 0 }] }))).toEqual([
      `Material 1 "count" must be from 1 to ${LIMITS.count}.`,
    ]);
    expect(errorsOf(withRoot({ materials: [{ name: 'Exalted Orb' }] }))).toEqual([
      'Material 1 needs "count".',
    ]);
    expect(
      errorsOf(
        withRoot({
          materials: [
            { name: 'Exalted Orb', count: 1 },
            { name: 'exalted orb', count: 2 },
          ],
        }),
      ),
    ).toEqual(['Material 2 "exalted orb" is listed twice.']);
  });

  it('checks the steps', () => {
    expect(errorsOf(withRoot({ steps: undefined }))).toEqual(['The craft needs "steps".']);
    expect(errorsOf(withRoot({ steps: [] }))).toEqual(['The craft needs at least one step.']);
    expect(errorsOf(withRoot({ steps: [1] }))).toEqual([
      'Step 1 must be an object with "action" and "result".',
    ]);
    expect(errorsOf(withStep({ action: '' }))).toEqual(['Step 1 "action" is empty.']);
    expect(errorsOf(withStep({ result: undefined }))).toEqual(['Step 1 needs "result".']);
    expect(errorsOf(withStep({ currency: 3 }))).toEqual(['Step 1 "currency" must be text.']);
    expect(errorsOf(withStep({ chance: 0 }))).toEqual([
      'Step 1 "chance" must be more than 0 and at most 100 percent.',
    ]);
    expect(errorsOf(withStep({ chance: 101 }))).toEqual([
      'Step 1 "chance" must be more than 0 and at most 100 percent.',
    ]);
    expect(errorsOf(withStep({ chance: '50%' }))).toEqual(['Step 1 "chance" must be a number of percent.']);
    expect(errorsOf(withStep({ note: 'x'.repeat(LIMITS.note + 1) }))).toEqual([
      `Step 1 "note" is longer than ${LIMITS.note} characters.`,
    ]);
    const steps = Array.from({ length: LIMITS.steps + 1 }, () => good().steps[0]);
    expect(errorsOf(withRoot({ steps }))).toEqual([
      `The craft "steps" has more than ${LIMITS.steps} entries.`,
    ]);
  });

  it('keeps a multi-line note and drops empty optional text', () => {
    const v = validateCraft(withStep({ note: 'one\ntwo', currency: '  ' }), NOW);
    expect(v.ok && v.craft.steps[0]).toMatchObject({ note: 'one\ntwo', currency: null });
  });

  it('checks the tags', () => {
    expect(errorsOf(withRoot({ tags: 'ring' }))).toEqual(['The craft "tags" must be a list.']);
    expect(errorsOf(withRoot({ tags: ['Ring', 'ring'] }))).toEqual(['Tag "ring" is listed twice.']);
    expect(errorsOf(withRoot({ tags: ['x'.repeat(LIMITS.tag + 1)] }))).toEqual([
      `Tag 1 is longer than ${LIMITS.tag} characters.`,
    ]);
    const v = validateCraft(withRoot({ tags: [' Budget '] }), NOW);
    expect(v.ok && v.craft.tags).toEqual(['budget']);
  });

  it('checks the rating', () => {
    expect(errorsOf(withRoot({ rating: 6 }))).toEqual(['The craft "rating" must be from 1 to 5.']);
    expect(errorsOf(withRoot({ rating: 2.5 }))).toEqual(['The craft "rating" must be a whole number.']);
    expect(errorsOf(withRoot({ rating: null }))).toEqual([]);
  });

  it('checks the dates', () => {
    expect(errorsOf(withRoot({ created: 'yesterday' }))).toEqual([
      '"created" must be a date such as 2026-12-01T10:00:00Z.',
    ]);
    expect(errorsOf(withRoot({ updated: '2026-13-45' }))).toEqual([
      '"updated" must be a date such as 2026-12-01T10:00:00Z.',
    ]);
    const v = validateCraft(withRoot({ created: '2026-01-02', updated: undefined }), NOW);
    expect(v.ok && [v.craft.created, v.craft.updated]).toEqual([
      '2026-01-02T00:00:00.000Z',
      '2026-01-02T00:00:00.000Z',
    ]);
  });

  it('lists every problem at once', () => {
    expect(errorsOf(withRoot({ title: '', rating: 9, tags: 3 }))).toHaveLength(3);
  });
});

describe('craft file text', () => {
  it('reads JSON with a byte order mark', () => {
    expect(parseCraftText(`\uFEFF${JSON.stringify(good())}`, NOW).ok).toBe(true);
  });

  it('names syntax errors, empty files and large files', () => {
    const bad = parseCraftText('{ "title": ', NOW);
    expect(!bad.ok && bad.errors[0]).toMatch(/^The file is not valid JSON: /);
    expect(parseCraftText('  ', NOW)).toEqual({ ok: false, errors: ['The file is empty.'] });
    expect(parseCraftText(' '.repeat(FILE_MAX + 1), NOW)).toEqual({
      ok: false,
      errors: ['The file is larger than 256 KB.'],
    });
  });

  it('writes a file that reads back the same', () => {
    const text = serializeCraft(good());
    expect(text.endsWith('\n')).toBe(true);
    expect(parseCraftText(text, NOW)).toEqual({ ok: true, craft: good() });
    expect(Object.keys(JSON.parse(text))[0]).toBe('schemaVersion');
  });

  it('makes safe file names', () => {
    expect(craftFileName('Life ring: 6 mods!')).toBe('life-ring-6-mods.json');
    expect(craftFileName('../..\\con')).toBe('craft-con.json');
    expect(craftFileName('***')).toBe('craft.json');
    expect(craftFileName('x'.repeat(200))).toBe(`${'x'.repeat(60)}.json`);
  });
});
