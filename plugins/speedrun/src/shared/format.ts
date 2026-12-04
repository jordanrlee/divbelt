const pad = (n: number) => String(n).padStart(2, '0');

/** Run time as "H:MM:SS.hh"; negative input reads as zero. */
export function formatTime(ms: number): string {
  const cs = Math.floor(Math.max(0, ms) / 10);
  const h = Math.floor(cs / 360000);
  const m = Math.floor(cs / 6000) % 60;
  const s = Math.floor(cs / 100) % 60;
  return `${h}:${pad(m)}:${pad(s)}.${pad(cs % 100)}`;
}

/** A signed difference as "+M:SS.hh", with hours only when needed; under 10 ms reads as "0:00.00". */
export function formatDelta(ms: number): string {
  const cs = Math.floor(Math.abs(ms) / 10);
  if (cs === 0) return '0:00.00';
  const h = Math.floor(cs / 360000);
  const m = Math.floor(cs / 6000) % 60;
  const s = Math.floor(cs / 100) % 60;
  const body = h > 0 ? `${h}:${pad(m)}:${pad(s)}.${pad(cs % 100)}` : `${m}:${pad(s)}.${pad(cs % 100)}`;
  return `${ms < 0 ? '-' : '+'}${body}`;
}

/** Whether a difference reads as ahead, behind or even at hundredths precision. */
export function deltaTone(ms: number): 'ahead' | 'behind' | 'even' {
  if (Math.abs(ms) < 10) return 'even';
  return ms < 0 ? 'ahead' : 'behind';
}
