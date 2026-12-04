import { describe, expect, it } from 'vitest';
import { HttpClient, HttpError, parseLimitHeader, RateLimiter, USER_AGENT } from '../src';

function fakeFetch(answers: Array<() => Response>) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  let i = 0;
  const fetch = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const next = answers[Math.min(i++, answers.length - 1)]!;
    return next();
  };
  return { fetch, calls };
}

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    ...init,
    headers: { 'content-type': 'application/json', ...init.headers },
  });

describe('rate limits', () => {
  it('parses GGG headers', () => {
    expect(parseLimitHeader('8:10:60,15:60:300')).toEqual([
      { hits: 8, periodSeconds: 10, penaltySeconds: 60 },
      { hits: 15, periodSeconds: 60, penaltySeconds: 300 },
    ]);
    expect(parseLimitHeader('garbage')).toEqual([]);
  });

  it('waits once a window is one hit short of full', () => {
    let t = 0;
    const rl = new RateLimiter([{ hits: 3, periodSeconds: 10, penaltySeconds: 60 }], () => t);
    rl.record();
    t = 1000;
    rl.record();
    expect(rl.delay()).toBe(9000);
    t = 10_001;
    expect(rl.delay()).toBe(0);
  });

  it('honours an active restriction', () => {
    const t = 0;
    const rl = new RateLimiter([], () => t);
    rl.update('8:10:60', '9:10:60');
    expect(rl.delay()).toBe(60_000);
  });
});

describe('HttpClient', () => {
  const noSleep = { sleep: async () => {} };

  it('downloads binary files with the same user agent and retries', async () => {
    const f = fakeFetch([
      () => new Response('busy', { status: 503 }),
      () => new Response(new Uint8Array([0x52, 0x49, 0x46, 0x46]), { status: 200 }),
    ]);
    const r = await new HttpClient({ fetch: f.fetch, ...noSleep }).getBytes('https://e.test/skills.webp');
    expect(Array.from(r.data!)).toEqual([0x52, 0x49, 0x46, 0x46]);
    expect(f.calls).toHaveLength(2);
    expect((f.calls[1]!.init!.headers as Record<string, string>)['User-Agent']).toBe(USER_AGENT);
    const missing = fakeFetch([() => new Response('gone', { status: 404 })]);
    await expect(
      new HttpClient({ fetch: missing.fetch, ...noSleep }).getBytes('https://e.test/x'),
    ).rejects.toThrow(HttpError);
  });

  it('sends the user agent and parses JSON', async () => {
    const f = fakeFetch([() => json({ a: 1 }, { headers: { etag: '"x"' } })]);
    const c = new HttpClient({ fetch: f.fetch, ...noSleep });
    const r = await c.getJson<{ a: number }>('https://e.test/a');
    expect(r).toMatchObject({ status: 200, data: { a: 1 }, etag: '"x"', notModified: false });
    expect((f.calls[0]!.init!.headers as Record<string, string>)['User-Agent']).toBe(USER_AGENT);
  });

  it('returns notModified on 304 with the etag sent', async () => {
    const f = fakeFetch([() => new Response(null, { status: 304 })]);
    const r = await new HttpClient({ fetch: f.fetch, ...noSleep }).getJson('https://e.test', {
      etag: '"v1"',
    });
    expect(r.notModified).toBe(true);
    expect((f.calls[0]!.init!.headers as Record<string, string>)['If-None-Match']).toBe('"v1"');
  });

  it('retries 5xx and network errors, then gives up', async () => {
    const f = fakeFetch([() => new Response('x', { status: 503 }), () => json({ ok: true })]);
    expect((await new HttpClient({ fetch: f.fetch, ...noSleep }).getJson('https://e.test')).data).toEqual({
      ok: true,
    });
    const g = fakeFetch([() => new Response('nope', { status: 500 })]);
    await expect(
      new HttpClient({ fetch: g.fetch, retries: 1, ...noSleep }).getJson('https://e.test'),
    ).rejects.toThrow(HttpError);
    expect(g.calls).toHaveLength(2);
  });

  it('does not retry 4xx', async () => {
    const f = fakeFetch([() => new Response('bad', { status: 400 })]);
    await expect(
      new HttpClient({ fetch: f.fetch, ...noSleep }).getJson('https://e.test'),
    ).rejects.toMatchObject({
      status: 400,
    });
    expect(f.calls).toHaveLength(1);
  });

  it('posts JSON bodies', async () => {
    const f = fakeFetch([() => json({ id: 'q' })]);
    await new HttpClient({ fetch: f.fetch, ...noSleep }).postJson('https://e.test', { query: 1 });
    expect(f.calls[0]!.init).toMatchObject({ method: 'POST', body: '{"query":1}' });
  });
});
