import { RateLimiter } from './ratelimit';

export const USER_AGENT = 'divbelt/0.1.0 (open-source Path of Exile 2 toolkit)';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
    message?: string,
  ) {
    super(message ?? `HTTP ${status} for ${url}`);
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  /** A previous ETag; a 304 answer returns { notModified: true }. */
  etag?: string | null;
  signal?: AbortSignal;
  /** "text" returns the body as a string, "bytes" as a Uint8Array. */
  responseType?: 'json' | 'text' | 'bytes';
}

export interface HttpResponse<T> {
  status: number;
  data: T | null;
  etag: string | null;
  notModified: boolean;
  headers: Headers;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface HttpClientOptions {
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  /** Rate-limit headers to follow, such as "x-rate-limit-ip" (GGG). */
  limitHeaders?: Array<{ rules: string; state: string }>;
  retries?: number;
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** JSON HTTP client with a fixed User-Agent, timeouts, 5xx retries and server-driven rate limits. */
export class HttpClient {
  private readonly limiter = new RateLimiter();
  private queue: Promise<unknown> = Promise.resolve();
  private readonly fetchImpl: FetchLike;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private readonly opts: HttpClientOptions = {}) {
    this.fetchImpl = opts.fetch ?? ((input, init) => fetch(input, init));
    this.sleep = opts.sleep ?? realSleep;
  }

  /** Requests run one at a time per client so the limiter sees them in order. */
  request<T>(url: string, o: RequestOptions = {}): Promise<HttpResponse<T>> {
    const run = this.queue.then(() => this.send<T>(url, o));
    this.queue = run.catch(() => undefined);
    return run;
  }

  getJson<T>(url: string, o: Omit<RequestOptions, 'method' | 'body'> = {}): Promise<HttpResponse<T>> {
    return this.request<T>(url, o);
  }

  getText(
    url: string,
    o: Omit<RequestOptions, 'method' | 'body' | 'responseType'> = {},
  ): Promise<HttpResponse<string>> {
    return this.request<string>(url, {
      ...o,
      responseType: 'text',
      headers: { Accept: 'text/html,*/*', ...o.headers },
    });
  }

  /** A binary file such as an image, with the same limits, retries and timeouts as the other calls. */
  getBytes(
    url: string,
    o: Omit<RequestOptions, 'method' | 'body' | 'responseType'> = {},
  ): Promise<HttpResponse<Uint8Array>> {
    return this.request<Uint8Array>(url, {
      ...o,
      responseType: 'bytes',
      headers: { Accept: '*/*', ...o.headers },
    });
  }

  postJson<T>(
    url: string,
    body: unknown,
    o: Omit<RequestOptions, 'method' | 'body'> = {},
  ): Promise<HttpResponse<T>> {
    return this.request<T>(url, { ...o, method: 'POST', body });
  }

  private async send<T>(url: string, o: RequestOptions): Promise<HttpResponse<T>> {
    const retries = this.opts.retries ?? 2;
    for (let attempt = 0; ; attempt++) {
      const wait = this.limiter.delay();
      if (wait > 0) await this.sleep(wait);
      this.limiter.record();
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), o.timeoutMs ?? 20_000);
      const onAbort = () => ctl.abort();
      o.signal?.addEventListener('abort', onAbort);
      let res: Response;
      try {
        const headers: Record<string, string> = {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
          ...o.headers,
        };
        if (o.etag) headers['If-None-Match'] = o.etag;
        if (o.body !== undefined) headers['Content-Type'] = 'application/json';
        res = await this.fetchImpl(url, {
          method: o.method ?? 'GET',
          headers,
          body: o.body === undefined ? undefined : JSON.stringify(o.body),
          signal: ctl.signal,
        });
      } catch (err) {
        if (o.signal?.aborted) throw err;
        if (attempt < retries) {
          await this.sleep(500 * 2 ** attempt);
          continue;
        }
        throw err;
      } finally {
        clearTimeout(timer);
        o.signal?.removeEventListener('abort', onAbort);
      }
      for (const h of this.opts.limitHeaders ?? [])
        this.limiter.update(
          res.headers.get(h.rules),
          res.headers.get(h.state),
          Number(res.headers.get('retry-after')),
        );
      if (res.status === 304)
        return { status: 304, data: null, etag: o.etag ?? null, notModified: true, headers: res.headers };
      if (res.status === 429 && attempt < retries) continue;
      if (res.status >= 500 && attempt < retries) {
        await this.sleep(500 * 2 ** attempt);
        continue;
      }
      if (!res.ok) throw new HttpError(res.status, url, await safeText(res));
      if (o.responseType === 'bytes')
        return {
          status: res.status,
          data: new Uint8Array(await res.arrayBuffer()) as T,
          etag: res.headers.get('etag'),
          notModified: false,
          headers: res.headers,
        };
      const text = await res.text();
      if (o.responseType === 'text')
        return {
          status: res.status,
          data: text as T,
          etag: res.headers.get('etag'),
          notModified: false,
          headers: res.headers,
        };
      let data: T;
      try {
        data = JSON.parse(text) as T;
      } catch {
        throw new HttpError(res.status, url, `Invalid JSON from ${url}`);
      }
      return {
        status: res.status,
        data,
        etag: res.headers.get('etag'),
        notModified: false,
        headers: res.headers,
      };
    }
  }
}

async function safeText(res: Response): Promise<string> {
  try {
    return `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}
