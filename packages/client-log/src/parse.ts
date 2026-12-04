export type LogEvent =
  | { type: 'generating'; areaId: string; areaLevel: number | null; at: number | null }
  | { type: 'scene'; name: string; at: number | null }
  | { type: 'level-up'; character: string; characterClass: string; level: number; at: number | null };

const GENERATING = /Generating level\s+(\d+)\s+area\s+"([^"]+)"\s+with seed/i;
const SCENE = /\[SCENE\]\s+Set Source\s+\[(.+?)\]\s*$/i;
const LEVEL_UP = /\]\s+:\s+(.+?)\s+\(([^)]+)\)\s+is now level\s+(\d+)\s*$/;
const STAMP = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2}):(\d{2})/;

/** Reads the local-time stamp at the start of a log line as epoch ms. */
export function parseStamp(line: string): number | null {
  const m = STAMP.exec(line);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  const t = new Date(y, mo - 1, d, h, mi, s).getTime();
  return Number.isNaN(t) ? null : t;
}

/** Parses one Client.txt line into the events zone tracking needs, or null for any other line. */
export function parseLine(raw: string): LogEvent | null {
  const line = raw.replace(/\r$/, '');
  if (!line) return null;
  if (line.includes('Generating level')) {
    const m = GENERATING.exec(line);
    if (m) {
      const lv = Number(m[1]);
      return {
        type: 'generating',
        areaId: m[2]!.trim(),
        areaLevel: lv > 0 && lv <= 200 ? lv : null,
        at: parseStamp(line),
      };
    }
  }
  if (line.includes('[SCENE]')) {
    const m = SCENE.exec(line);
    if (m) return { type: 'scene', name: m[1]!.trim(), at: parseStamp(line) };
  }
  if (line.includes('is now level')) {
    const m = LEVEL_UP.exec(line);
    if (m)
      return {
        type: 'level-up',
        character: m[1]!,
        characterClass: m[2]!,
        level: Number(m[3]),
        at: parseStamp(line),
      };
  }
  return null;
}
