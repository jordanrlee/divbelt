import { deflateSync, inflateSync } from 'node:zlib';

export class BuildCodeError extends Error {}

/** Turns a PoB export code (URL-safe base64 of zlib data) into its XML. */
export function decodePobCode(code: string): string {
  const clean = code.trim().replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/_=-]+$/.test(clean)) throw new BuildCodeError('This is not a Path of Building code.');
  const b64 = clean.replace(/-/g, '+').replace(/_/g, '/');
  let xml: string;
  try {
    xml = inflateSync(Buffer.from(b64, 'base64')).toString('utf8');
  } catch {
    throw new BuildCodeError('This Path of Building code is damaged or incomplete.');
  }
  if (!/<PathOfBuilding2?[\s>]/.test(xml))
    throw new BuildCodeError('This code does not hold a Path of Building build.');
  return xml;
}

/** Turns build XML into a PoB export code. */
export const encodePobCode = (xml: string): string =>
  deflateSync(Buffer.from(xml, 'utf8')).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');

/** Sites that host PoB codes, with the address of the raw code for a build id. */
export const BUILD_SITES: ReadonlyArray<{ label: string; match: RegExp; raw: (id: string) => string }> = [
  { label: 'pobb.in', match: /^https:\/\/pobb\.in\/([\w-]+)\/?$/, raw: (id) => `https://pobb.in/pob/${id}` },
  {
    label: 'Maxroll',
    match: /^https:\/\/maxroll\.gg\/poe2\/pob\/([\w-]+)\/?$/,
    raw: (id) => `https://maxroll.gg/poe2/api/pob/${id}`,
  },
  {
    label: 'poe.ninja',
    match: /^https:\/\/poe2?\.ninja\/(?:poe2\/)?pob\/([\w-]+)\/?$/,
    raw: (id) => `https://poe.ninja/poe2/pob/raw/${id}`,
  },
  {
    label: 'poe2db',
    match: /^https:\/\/poe2db\.tw\/pob\/([\w-]+)\/?$/,
    raw: (id) => `https://poe2db.tw/pob/${id}/raw`,
  },
  {
    label: 'Pastebin',
    match: /^https:\/\/pastebin\.com\/(?:raw\/)?(\w+)\/?$/,
    raw: (id) => `https://pastebin.com/raw/${id}`,
  },
  {
    label: 'Rentry',
    match: /^https:\/\/rentry\.co\/(\w+)(?:\/raw)?\/?$/,
    raw: (id) => `https://rentry.co/paste/${id}/raw`,
  },
];

/** The site and raw code address of a build link, or null when the text is not a known build link. */
export function buildLink(text: string): { label: string; raw: string } | null {
  const url = text.trim().replace(/^http:\/\//, 'https://');
  for (const site of BUILD_SITES) {
    const m = site.match.exec(url);
    if (m) return { label: site.label, raw: site.raw(m[1]!) };
  }
  return null;
}

/** A pasted text that is a build link, a PoB code, or neither. */
export function classifyBuildInput(text: string): 'link' | 'code' | 'unknown' {
  if (buildLink(text)) return 'link';
  return /^[A-Za-z0-9+/_=-]{40,}$/.test(text.trim().replace(/\s+/g, '')) ? 'code' : 'unknown';
}
