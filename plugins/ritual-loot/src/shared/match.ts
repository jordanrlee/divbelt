import type { Candidate } from './candidates';
import { noYield, type Yield } from './yield';
import { clamp, type Pixels } from './image';
import {
  artworkSimilarity,
  fingerprintSimilarity,
  foregroundMask,
  normalizedArtwork,
  shiftedFingerprints,
} from './precise';
import { compare, prepare, shapeSimilarity } from './shape';
import { omenForeground, omenSimilarity, shiftedSignatures, signature, similarity } from './signature';

export interface Match {
  candidate: Candidate;
  score: number;
}

const desc = (a: number, b: number) => b - a;
const byScore = (a: Match, b: Match) => b.score - a.score;
const avg = (v: number[]) => v.reduce((s, x) => s + x, 0) / Math.max(1, v.length);
const at = (v: number[], i: number) => v[Math.min(i, v.length - 1)]!;

export const isOmen = (c: Candidate): boolean => c.category === 'Omen';

/** Fast signature ranking: the top 96 by one signature, rescored against nudged crops. */
export function quickMatches(img: Pixels, candidates: readonly Candidate[], take: number): Match[] {
  if (candidates.length === 0) return [];
  const base = signature(img);
  const first = candidates
    .map((c) => ({ candidate: c, score: similarity(base, c.signature) }))
    .sort(byScore)
    .slice(0, Math.min(96, candidates.length));
  const sigs = shiftedSignatures(img, base);
  return first
    .map((m) => {
      const s = sigs.map((x) => similarity(x, m.candidate.signature)).sort(desc);
      return { candidate: m.candidate, score: s[0]! * 0.58 + at(s, 1) * 0.22 + avg(s) * 0.2 };
    })
    .sort(byScore)
    .slice(0, Math.max(1, take));
}

/** Signature ranking for two by four items, which weighs more of the nudged crops. */
export function largeMatches(img: Pixels, candidates: readonly Candidate[], take: number): Match[] {
  if (candidates.length === 0) return [];
  const sigs = shiftedSignatures(img);
  return candidates
    .map((c) => {
      const s = sigs.map((x) => similarity(x, c.signature)).sort(desc);
      return { candidate: c, score: s[0]! * 0.5 + at(s, 1) * 0.24 + at(s, 2) * 0.14 + avg(s) * 0.12 };
    })
    .sort(byScore)
    .slice(0, Math.max(1, take));
}

/** Omen ranking: compares the crop as is and with the cell tint and stack number removed. */
export function omenMatches(img: Pixels, candidates: readonly Candidate[], take: number): Match[] {
  if (candidates.length === 0) return [];
  const plain = shiftedSignatures(img);
  const clean = shiftedSignatures(omenForeground(img));
  return candidates
    .map((c) => {
      const a = plain.map((x) => omenSimilarity(x, c.signature)).sort(desc);
      const b = clean.map((x) => omenSimilarity(x, c.signature)).sort(desc);
      const hi = Math.max(a[0]!, b[0]!);
      const lo = Math.min(a[0]!, b[0]!);
      let score = hi * 0.52 + lo * 0.3 + ((at(a, 1) + at(b, 1)) / 2) * 0.18;
      if (a[0]! >= 0.52 && b[0]! >= 0.52) score += 0.035;
      return { candidate: c, score: clamp(score, 0, 1) };
    })
    .sort(byScore)
    .slice(0, Math.max(1, take));
}

/** Detailed ranking: fingerprints and fitted art pick a shortlist, which template matching then orders. */
export async function preciseMatches(
  img: Pixels,
  candidates: readonly Candidate[],
  wc: number,
  hc: number,
  take: number,
  omenOnly: boolean,
  tick: Yield = noYield,
): Promise<Match[]> {
  if (candidates.length === 0) return [];
  const area = wc * hc;
  const fg = foregroundMask(img, wc, hc);
  const base = signature(img);
  const prints = shiftedFingerprints(img, wc, hc, fg);
  const art = normalizedArtwork(img, true, wc, hc, fg);
  const ranked: Array<{ candidate: Candidate; retrieval: number }> = [];
  for (const c of candidates) {
    await tick();
    const generic = omenOnly ? omenSimilarity(base, c.signature) : similarity(base, c.signature);
    const print = Math.max(0, ...prints.map((p) => fingerprintSimilarity(p, c.fingerprint)));
    const raster = artworkSimilarity(art, c.artwork);
    const retrieval =
      omenOnly || area === 1
        ? raster * 0.34 + print * 0.5 + generic * 0.16
        : raster * 0.3 + print * 0.56 + generic * 0.14;
    ranked.push({ candidate: c, retrieval });
  }
  ranked.sort((a, b) => b.retrieval - a.retrieval);
  const minList = omenOnly || area === 1 ? 14 : 12;
  const maxList = omenOnly || area === 1 ? 26 : 22;
  const top = ranked[0]?.retrieval ?? 0;
  const shortlist = ranked.filter((r, i) => i < minList || (i < maxList && top - r.retrieval <= 0.055));
  const query = prepare(art);
  const shaped = shortlist.map((r) => ({ ...r, shape: shapeSimilarity(query, r.candidate.prepared) }));
  const bestShape = Math.max(0, ...shaped.map((s) => s.shape));
  const kept = area > 1 && bestShape >= 0.3 ? shaped.filter((s) => s.shape >= 0.15) : shaped;
  const wTemplate = area > 1 ? 0.42 : omenOnly ? 0.48 : 0.46;
  const scored: Match[] = [];
  for (const r of kept) {
    await tick();
    const template = compare(query, r.candidate.prepared).score;
    scored.push({
      candidate: r.candidate,
      score: clamp(r.retrieval * (1 - wTemplate) + template * wTemplate, 0, 1),
    });
  }
  return scored.sort(byScore).slice(0, Math.max(1, take));
}

/** The final ranking of one found item; a one-cell item picks between the omen and the other ranking. */
export async function identify(
  img: Pixels,
  candidates: readonly Candidate[],
  wc: number,
  hc: number,
  take = 5,
  tick: Yield = noYield,
): Promise<Match[]> {
  if (candidates.length === 0) return [];
  if (wc * hc !== 1) return preciseMatches(img, candidates, wc, hc, take, false, tick);
  const omens = await preciseMatches(img, candidates.filter(isOmen), 1, 1, Math.max(8, take), true, tick);
  const others = await preciseMatches(
    img,
    candidates.filter((c) => !isOmen(c)),
    1,
    1,
    Math.max(12, take),
    false,
    tick,
  );
  if (omens.length === 0) return others.slice(0, take);
  if (others.length === 0) return omens.slice(0, take);
  const o = omens[0]!;
  const n = others[0]!;
  const om = omens.length > 1 ? o.score - omens[1]!.score : o.score;
  const nm = others.length > 1 ? n.score - others[1]!.score : n.score;
  const oScore = o.score + clamp(om, 0, 0.12) * 0.35;
  const nScore = n.score + clamp(nm, 0, 0.12) * 0.35;
  const strongOther = n.score >= 0.7 && nScore >= oScore - 0.005;
  const pickOmen =
    !strongOther &&
    !(nScore >= oScore + 0.018) &&
    ((oScore >= nScore + 0.025 && o.score >= 0.58) || (o.score >= 0.62 && om >= Math.max(0.008, nm + 0.002)));
  return (pickOmen ? omens : others).slice(0, take);
}

export interface Verdict {
  best: Candidate;
  /** 0 to 1, from the best score and its lead over the next two. */
  confidence: number;
  confident: boolean;
  /** Other names that scored close to the best. */
  alternatives: string[];
}

/** Turns a ranking into a verdict on how sure the match is. */
export function verdict(matches: readonly Match[]): Verdict | null {
  const best = matches[0];
  if (!best) return null;
  const second = matches[1]?.score ?? 0;
  const third = matches[2]?.score ?? second;
  const confidence = clamp(
    best.score * 0.78 +
      clamp(Math.max(0, best.score - second) / 0.12, 0, 1) * 0.14 +
      clamp(Math.max(0, best.score - third) / 0.16, 0, 1) * 0.08,
    0,
    1,
  );
  const names = new Set<string>([best.candidate.name.toLowerCase()]);
  const alternatives: string[] = [];
  for (const m of matches.slice(1)) {
    if (m.score < best.score - 0.08 || alternatives.length >= 2) continue;
    const k = m.candidate.name.toLowerCase();
    if (names.has(k)) continue;
    names.add(k);
    alternatives.push(m.candidate.name);
  }
  return {
    best: best.candidate,
    confidence,
    confident: confidence >= 0.56 && best.score >= 0.52,
    alternatives,
  };
}
