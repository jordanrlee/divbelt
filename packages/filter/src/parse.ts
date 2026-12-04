export type Visibility = 'Show' | 'Hide' | 'Minimal';
export type Operator = '==' | '=' | '!=' | '!' | '<' | '<=' | '>' | '>=';

export interface Rule {
  keyword: string;
  operator: Operator | null;
  values: string[];
  /** Line index in the document. */
  line: number;
}

export interface Block {
  /** Line of the Show, Hide or Minimal keyword. */
  start: number;
  /** One past the block's last rule line. */
  end: number;
  visibility: Visibility;
  /** Text after "#" on the block line. */
  comment: string | null;
  /** Tags such as "$type->currency $tier->t1" found in the block comment. */
  tags: Record<string, string>;
  conditions: Rule[];
  actions: Rule[];
  continues: boolean;
}

export interface FilterDoc {
  lines: string[];
  eol: '\n' | '\r\n';
  blocks: Block[];
}

const VISIBILITY = new Set(['Show', 'Hide', 'Minimal']);
const OPERATORS = ['==', '!=', '<=', '>=', '=', '<', '>', '!'] as const;

/** Keywords that test an item; every other rule keyword styles it. */
export const CONDITIONS = new Set([
  'AlternateQuality',
  'AnyEnchantment',
  'AreaLevel',
  'ArchnemesisMod',
  'BaseArmour',
  'BaseDefencePercentile',
  'BaseEnergyShield',
  'BaseEvasion',
  'BaseType',
  'BaseWard',
  'BlightedMap',
  'Class',
  'Corrupted',
  'CorruptedMods',
  'DropLevel',
  'ElderItem',
  'EnchantmentPassiveNode',
  'EnchantmentPassiveNum',
  'FracturedItem',
  'GemLevel',
  'GemQualityType',
  'HasEaterOfWorldsImplicit',
  'HasEnchantment',
  'HasExplicitMod',
  'HasImplicitMod',
  'HasInfluence',
  'HasSearingExarchImplicit',
  'HasVaalUniqueMod',
  'Height',
  'Identified',
  'IsVaalUnique',
  'ItemLevel',
  'LinkedSockets',
  'MapTier',
  'Mirrored',
  'Quality',
  'Rarity',
  'Replica',
  'Scourged',
  'ShapedMap',
  'ShaperItem',
  'SocketGroup',
  'Sockets',
  'StackSize',
  'SynthesisedItem',
  'TransfiguredGem',
  'TwiceCorrupted',
  'UberBlightedMap',
  'UnidentifiedItemTier',
  'WaystoneTier',
  'Width',
]);

/** Splits a rule line into words, keeping quoted text together and dropping a trailing comment. */
export function tokenize(text: string): { words: string[]; comment: string | null } {
  const words: string[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (c === ' ' || c === '\t') {
      i++;
      continue;
    }
    if (c === '#') return { words, comment: text.slice(i + 1).trim() };
    if (c === '"') {
      const close = text.indexOf('"', i + 1);
      const end = close < 0 ? text.length : close;
      words.push(text.slice(i + 1, end));
      i = end + 1;
      continue;
    }
    let j = i;
    while (j < text.length && text[j] !== ' ' && text[j] !== '\t' && text[j] !== '#' && text[j] !== '"') j++;
    words.push(text.slice(i, j));
    i = j;
  }
  return { words, comment: null };
}

function parseTags(comment: string | null): Record<string, string> {
  const tags: Record<string, string> = {};
  if (!comment) return tags;
  for (const m of comment.matchAll(/\$([\w-]+)->([^\s$!%]+)/g)) tags[m[1]!] = m[2]!;
  return tags;
}

/** Reads a rule line into keyword, operator and values. */
export function parseRule(text: string, line: number): Rule | null {
  const { words } = tokenize(text);
  if (words.length === 0) return null;
  const [keyword, ...rest] = words as [string, ...string[]];
  let operator: Operator | null = null;
  if (rest.length && (OPERATORS as readonly string[]).includes(rest[0]!)) operator = rest.shift() as Operator;
  else if (rest.length && /^(==|!=|<=|>=|[=<>!])\S/.test(rest[0]!)) {
    const op = OPERATORS.find((o) => rest[0]!.startsWith(o))!;
    rest[0] = rest[0]!.slice(op.length);
    operator = op;
  }
  return { keyword, operator, values: rest, line };
}

/** Parses filter text; every original line is kept, so writing an unchanged document gives the same text. */
export function parseFilter(text: string): FilterDoc {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const blocks: Block[] = [];
  let current: Block | null = null;
  lines.forEach((raw, idx) => {
    const { words, comment } = tokenize(raw);
    const first = words[0];
    if (first && VISIBILITY.has(first)) {
      if (current) blocks.push(current);
      current = {
        start: idx,
        end: idx + 1,
        visibility: first as Visibility,
        comment,
        tags: parseTags(comment),
        conditions: [],
        actions: [],
        continues: false,
      };
      return;
    }
    if (!current || !first) return;
    const rule = parseRule(raw, idx);
    if (!rule) return;
    current.end = idx + 1;
    if (rule.keyword === 'Continue') current.continues = true;
    else if (CONDITIONS.has(rule.keyword)) current.conditions.push(rule);
    else current.actions.push(rule);
  });
  if (current) blocks.push(current);
  return { lines, eol, blocks };
}

export const writeFilter = (doc: FilterDoc): string => doc.lines.join(doc.eol);
