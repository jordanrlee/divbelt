import { escapeLiteral } from './compose';

/** Drops "[Key|Shown]" markup and keeps the shown words. */
export const stripTags = (text: string): string => text.replace(/\[(?:[^\]|]+\|)?([^\]|]+)\]/g, '$1');

/** A number or a roll range such as "(5-9)" or "(0.1-0.2)". */
export const NUMBER = /\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)|\d+(?:\.\d+)?/g;

/** Every number or roll range in the text replaced by "#". */
export const hashNumbers = (text: string): string => text.replace(NUMBER, '#');

/** Lowercase line with every number replaced by "#", as the search sees it. */
export const template = (line: string): string =>
  hashNumbers(stripTags(line).toLowerCase()).replace(/\s+/g, ' ').trim();

export interface TokenGroup {
  /** The main line first, then any other lines the same item shows. */
  lines: string[];
}

export interface Token {
  /** The search fragment, possibly with "^" or "$" anchors. */
  text: string;
  /** Where the fragment starts in the main line template. */
  at: number;
  /** The fragment is the whole line, used when no shorter one is unique. */
  exact: boolean;
}

const MIN_LEN = 3;
const MAX_LEN = 24;
const SAFE = /^[a-z][a-z ',]*[a-z]$/;

type Owners = Map<string, number>;
const MANY = -2;

function note(map: Owners, key: string, owner: number): void {
  const had = map.get(key);
  if (had === undefined) map.set(key, owner);
  else if (had !== owner) map.set(key, MANY);
}

/** The whole main line as an anchored pattern with each number as "\d+". */
function exactToken(line: string): Token {
  const text = `^${line
    .split('#')
    .map((s) => escapeLiteral(s))
    .join('\\d+')}$`;
  return { text, at: 0, exact: true };
}

/** Finds per group the shortest fragment of its main line that no other group or noise line contains. */
export function uniqueTokens(groups: readonly TokenGroup[], noise: readonly string[] = []): Token[] {
  const lines: Array<{ owner: number; text: string }> = [];
  groups.forEach((g, i) => g.lines.forEach((l) => lines.push({ owner: i, text: template(l) })));
  noise.forEach((l) => lines.push({ owner: -1, text: template(l) }));
  const mains = groups.map((g) => template(g.lines[0] ?? ''));
  const out: Array<Token | null> = groups.map(() => null);
  const longest = Math.max(0, ...mains.map((m) => m.length));

  for (let len = MIN_LEN; len <= Math.min(MAX_LEN, longest + 1) && out.some((t) => t === null); len++) {
    const inner: Owners = new Map();
    const starts: Owners = new Map();
    const ends: Owners = new Map();
    for (const { owner, text } of lines) {
      for (let i = 0; i + len <= text.length; i++) note(inner, text.slice(i, i + len), owner);
      if (text.length >= len - 1) {
        note(starts, text.slice(0, len - 1), owner);
        note(ends, text.slice(text.length - (len - 1)), owner);
      }
    }
    mains.forEach((main, g) => {
      if (out[g]) return;
      for (let i = 0; i + len <= main.length; i++) {
        const s = main.slice(i, i + len);
        if (SAFE.test(s) && inner.get(s) === g) return void (out[g] = { text: s, at: i, exact: false });
      }
      const tail = main.slice(main.length - (len - 1));
      if (len - 1 >= 2 && SAFE.test(tail) && ends.get(tail) === g)
        return void (out[g] = { text: `${tail}$`, at: main.length - tail.length, exact: false });
      const head = main.slice(0, len - 1);
      if (len - 1 >= 2 && SAFE.test(head) && starts.get(head) === g)
        out[g] = { text: `^${head}`, at: 0, exact: false };
    });
  }
  return out.map((t, g) => t ?? exactToken(mains[g]!));
}
