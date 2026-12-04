import type { FetchLike } from './http';

/** One recorded answer to a GET request. */
export interface RecordedAnswer {
  status: number;
  contentType: string | null;
  body: string;
}

/** Recorded answers by full URL. */
export type Recording = Record<string, RecordedAnswer>;

const hostOf = (url: string): string | null => {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
};

const isGet = (init?: RequestInit) => (init?.method ?? 'GET').toUpperCase() === 'GET';

/**
 * A fetch that serves GET requests from a recording. A host in the recording never reaches the network:
 * an address it does not hold answers 404 and is reported to `missed`. Other hosts go to `live`.
 */
export function replayFetch(
  recording: Recording,
  live: FetchLike,
  missed?: (url: string) => void,
): FetchLike {
  const hosts = new Set(Object.keys(recording).map(hostOf));
  return async (url, init) => {
    const hit = isGet(init) ? recording[url] : undefined;
    if (hit) {
      const headers = hit.contentType ? { 'content-type': hit.contentType } : undefined;
      return new Response(hit.body, { status: hit.status, headers });
    }
    if (!hosts.has(hostOf(url))) return live(url, init);
    missed?.(url);
    return new Response(`Not recorded: ${url}`, { status: 404 });
  };
}

/** A fetch that passes requests to `live` and reports each GET answer to one of `hosts` to `save`. */
export function recordingFetch(
  live: FetchLike,
  hosts: readonly string[],
  save: (url: string, answer: RecordedAnswer) => void,
): FetchLike {
  return async (url, init) => {
    const res = await live(url, init);
    if (!isGet(init) || !hosts.includes(hostOf(url) ?? '')) return res;
    const body = await res.clone().text();
    save(url, { status: res.status, contentType: res.headers.get('content-type'), body });
    return res;
  };
}
