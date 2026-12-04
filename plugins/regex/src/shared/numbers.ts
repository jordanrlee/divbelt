/** Number helpers for game search patterns; numbers in item text are whole and never padded. */

const D = '\\d';

/** A one-character class for digits lo..hi, such as "[5-9]", "[89]", "7" or "\d". */
export function digitClass(lo: number, hi: number): string {
  if (lo < 0 || hi > 9 || lo > hi) throw new RangeError(`bad digit range ${lo}-${hi}`);
  if (lo === hi) return String(lo);
  if (lo === 0 && hi === 9) return D;
  if (hi === lo + 1) return `[${lo}${hi}]`;
  return `[${lo}-${hi}]`;
}

const group = (alts: string[]): string => (alts.length === 1 ? alts[0]! : `(${alts.join('|')})`);

/** A pattern for a whole number of at least n, such as "([2-9]\d|\d\d\d)" for 20; empty when n is 0 or less. */
export function atLeast(n: number): string {
  const v = Math.floor(n);
  if (!Number.isFinite(v) || v <= 0) return '';
  const digits = String(v).split('').map(Number);
  const k = digits.length;
  let last = k - 1;
  while (digits[last] === 0) last--;
  const alts: string[] = [];
  const prefix = (i: number) => digits.slice(0, i).join('');
  alts.push(prefix(last) + digitClass(digits[last]!, 9) + D.repeat(k - 1 - last));
  for (let i = last - 1; i >= 0; i--) {
    const d = digits[i]!;
    if (d < 9) alts.push(prefix(i) + digitClass(d + 1, 9) + D.repeat(k - 1 - i));
  }
  alts.push(D.repeat(k + 1));
  return group(alts);
}

/** Alternatives for numbers lo..hi that all have the same digit count. */
function sameLength(lo: string, hi: string): string[] {
  if (lo === hi) return [lo];
  if (lo.length === 1) return [digitClass(Number(lo), Number(hi))];
  const allLow = (s: string) => /^0*$/.test(s);
  const allHigh = (s: string) => /^9*$/.test(s);
  const tailLo = lo.slice(1);
  const tailHi = hi.slice(1);
  const a = Number(lo[0]);
  const b = Number(hi[0]);
  const rest = D.repeat(lo.length - 1);
  if (a === b) return sameLength(tailLo, tailHi).map((t) => `${a}${t}`);
  const out: string[] = [];
  let from = a;
  let to = b;
  if (!allLow(tailLo)) {
    out.push(...sameLength(tailLo, '9'.repeat(tailLo.length)).map((t) => `${a}${t}`));
    from = a + 1;
  }
  if (!allHigh(tailHi)) to = b - 1;
  if (from <= to) out.push(digitClass(from, to) + rest);
  if (!allHigh(tailHi)) out.push(...sameLength('0'.repeat(tailHi.length), tailHi).map((t) => `${b}${t}`));
  return out;
}

/** A pattern for whole numbers min to max, such as "(1[5-9]|2\d|30)"; it has no left edge, so a fixed character goes before it. */
export function between(min: number, max: number): string {
  const lo = Math.max(0, Math.floor(min));
  const hi = Math.floor(max);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi < lo) return '';
  const alts: string[] = [];
  for (let len = String(lo).length; len <= String(hi).length; len++) {
    const from = len === String(lo).length ? lo : 10 ** (len - 1);
    const to = len === String(hi).length ? hi : 10 ** len - 1;
    alts.push(...sameLength(String(from), String(to)));
  }
  return group(alts);
}
