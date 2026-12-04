import { HttpError, type HttpClient } from '@divbelt/net';
import { BUILD_SITES, buildLink, classifyBuildInput, decodePobCode } from './code';
import { parsePobXml } from './pob';
import type { BuildSnapshot } from './types';

/** A failure with a sentence that a page shows as it is. */
export class BuildImportError extends Error {}

export interface ImportedCode {
  /** The PoB code, without white space. */
  code: string;
  build: BuildSnapshot;
}

const SITES = BUILD_SITES.map((s) => s.label).join(', ');

/** What to do with a poe.ninja account page, which names no character. */
export const NINJA_PROFILE_HINT =
  'This poe.ninja page is an account, not a character. Open one character on poe.ninja and paste its link.';

const looksLikeCode = (text: string) => classifyBuildInput(text) === 'code';

/** True for a poe.ninja character or profile page. */
export const isNinjaProfile = (text: string): boolean =>
  /^https?:\/\/poe2?\.ninja\/poe2\/(builds\/[^/]+\/character|profile)\//i.test(text.trim());

/** One character on poe.ninja: the account in its "Name-1234" form and the league's page slug. */
export interface NinjaCharacter {
  account: string;
  name: string;
  leagueSlug: string;
}

/** The character a poe.ninja character page names, or null for any other text. */
export function ninjaCharacterLink(text: string): NinjaCharacter | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (!/^poe2?\.ninja$/i.test(url.hostname)) return null;
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  // poe2/builds/<league>/character/<account>/<name> or poe2/profile/<account>/<league>/character/<name>
  if (parts.length === 6 && parts[0] === 'poe2' && parts[1] === 'builds' && parts[3] === 'character')
    return { account: parts[4]!, name: parts[5]!, leagueSlug: parts[2]! };
  if (parts.length === 6 && parts[0] === 'poe2' && parts[1] === 'profile' && parts[4] === 'character')
    return { account: parts[2]!, name: parts[5]!, leagueSlug: parts[3]! };
  return null;
}

/** poe.ninja's page link of a character. */
export const ninjaCharacterPage = (c: NinjaCharacter): string =>
  `https://poe.ninja/poe2/builds/${encodeURIComponent(c.leagueSlug)}/character/${encodeURIComponent(c.account)}/${encodeURIComponent(c.name)}`;

/** poe.ninja's Path of Building export of a character; `overview` is the league name in lowercase with hyphens. */
export function ninjaExportUrl(account: string, name: string, leagueName: string): string {
  const q = new URLSearchParams({
    account,
    name,
    overview: leagueName.trim().toLowerCase().replace(/\s+/g, '-'),
  });
  return `https://poe.ninja/poe2/pob/raw/overview/code?${q.toString()}`;
}

const INDEX_STATE = 'https://poe.ninja/poe2/api/data/index-state';

/** The league name behind a poe.ninja league slug, from poe.ninja's league list. */
async function ninjaLeagueName(slug: string, http: HttpClient): Promise<string> {
  let data: unknown;
  try {
    data = (await http.getJson<unknown>(INDEX_STATE, { timeoutMs: 15_000 })).data;
  } catch {
    throw new BuildImportError('poe.ninja could not be reached. Check your connection and try again.');
  }
  const d = (data ?? {}) as Record<string, unknown>;
  const leagues = [d.buildLeagues, d.oldBuildLeagues].flatMap((l) => (Array.isArray(l) ? l : []));
  const hit = leagues.find((l: { url?: unknown }) => l?.url === slug) as { name?: unknown } | undefined;
  if (typeof hit?.name !== 'string')
    throw new BuildImportError('poe.ninja does not know the league of this character. Check the link.');
  return hit.name;
}

/** Imports a poe.ninja character through poe.ninja's Path of Building export. */
export async function importNinjaCharacter(
  c: NinjaCharacter & { league?: string },
  http: HttpClient,
  now: number,
): Promise<ImportedCode> {
  const league = c.league || (await ninjaLeagueName(c.leagueSlug, http));
  let body: string | null;
  try {
    body = (await http.getText(ninjaExportUrl(c.account, c.name, league), { timeoutMs: 15_000 })).data;
  } catch (err) {
    if (err instanceof HttpError && (err.status === 404 || err.status === 410))
      throw new BuildImportError(
        `poe.ninja has no build for ${c.name}. poe.ninja keeps builds only of characters it lists.`,
      );
    throw new BuildImportError('poe.ninja could not be reached. Check your connection and try again.');
  }
  const code = codeInBody(body ?? '');
  if (!code) throw new BuildImportError(`poe.ninja returned no Path of Building code for ${c.name}.`);
  const build = decode(code, ninjaCharacterPage(c));
  return { code, build: { ...build, character: c.name, league, importedAt: now } };
}

/** The PoB code in a downloaded body: the body itself, or a code-like string inside JSON. */
export function codeInBody(body: string): string | null {
  const text = body.trim();
  if (looksLikeCode(text)) return text;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const stack: unknown[] = [json];
  while (stack.length) {
    const v = stack.pop();
    if (typeof v === 'string' && looksLikeCode(v)) return v.trim();
    if (v && typeof v === 'object') stack.push(...Object.values(v as Record<string, unknown>));
  }
  return null;
}

async function fetchCode(raw: string, label: string, http: HttpClient): Promise<string> {
  let body: string | null;
  try {
    body = (await http.getText(raw, { timeoutMs: 15_000 })).data;
  } catch (err) {
    if (err instanceof HttpError && (err.status === 404 || err.status === 410))
      throw new BuildImportError(`The build was not found on ${label}. Check the link.`);
    if (err instanceof HttpError && (err.status === 401 || err.status === 403))
      throw new BuildImportError(
        `${label} did not let the app read this build. Copy the code from the site instead.`,
      );
    throw new BuildImportError(`${label} could not be reached. Check your connection and try again.`);
  }
  const code = codeInBody(body ?? '');
  if (!code) throw new BuildImportError(`The page on ${label} holds no Path of Building code.`);
  return code;
}

const decode = (code: string, origin: string): BuildSnapshot => {
  try {
    return parsePobXml(decodePobCode(code), origin);
  } catch (err) {
    // the parsers write their errors as plain sentences
    if (err instanceof Error && err.message) throw new BuildImportError(err.message);
    throw new BuildImportError('This Path of Building code could not be read.');
  }
};

/** Reads a pasted PoB code or build link; fetches links with a public GET. */
export async function importBuildInput(text: string, http: HttpClient, now: number): Promise<ImportedCode> {
  const input = String(text ?? '').trim();
  if (!input) throw new BuildImportError('Paste a Path of Building code or a build link first.');
  const link = buildLink(input);
  if (link) {
    const code = await fetchCode(link.raw, link.label, http);
    return { code, build: { ...decode(code, input.replace(/^http:\/\//, 'https://')), importedAt: now } };
  }
  if (/^https?:\/\//i.test(input)) {
    const character = ninjaCharacterLink(input);
    if (character) return importNinjaCharacter(character, http, now);
    if (isNinjaProfile(input)) throw new BuildImportError(NINJA_PROFILE_HINT);
    throw new BuildImportError(`This link is not from a build site the app knows. Use a link from ${SITES}.`);
  }
  if (!looksLikeCode(input))
    throw new BuildImportError(
      'This is not a Path of Building code. Copy the code with Export in Path of Building.',
    );
  const code = input.replace(/\s+/g, '');
  return { code, build: { ...decode(code, 'Pasted code'), importedAt: now } };
}
