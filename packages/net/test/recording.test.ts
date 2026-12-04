import { describe, expect, it } from 'vitest';
import { HttpClient, recordingFetch, replayFetch, type RecordedAnswer, type Recording } from '../src';

const recording: Recording = {
  'https://a.test/x?q=1': { status: 200, contentType: 'application/json', body: '{"n":1}' },
};

const liveCalls: string[] = [];
const live = async (url: string) => {
  liveCalls.push(url);
  return new Response('{"live":true}', { status: 200, headers: { 'content-type': 'application/json' } });
};

describe('replayFetch', () => {
  it('serves a recorded address through the client', async () => {
    const http = new HttpClient({ fetch: replayFetch(recording, live) });
    const r = await http.getJson<{ n: number }>('https://a.test/x?q=1');
    expect(r.data).toEqual({ n: 1 });
    expect(r.headers.get('content-type')).toBe('application/json');
  });

  it('answers 404 for an address of a recorded host that the recording does not hold', async () => {
    const missed: string[] = [];
    liveCalls.length = 0;
    const f = replayFetch(recording, live, (u) => missed.push(u));
    const res = await f('https://a.test/x?q=2');
    expect(res.status).toBe(404);
    expect(missed).toEqual(['https://a.test/x?q=2']);
    expect(liveCalls).toEqual([]);
  });

  it('sends other hosts and non-GET requests of other hosts to the network', async () => {
    liveCalls.length = 0;
    const f = replayFetch(recording, live);
    expect((await f('https://b.test/y')).status).toBe(200);
    expect(liveCalls).toEqual(['https://b.test/y']);
  });

  it('does not replay a POST to a recorded address', async () => {
    const f = replayFetch(recording, live);
    expect((await f('https://a.test/x?q=1', { method: 'POST' })).status).toBe(404);
  });
});

describe('recordingFetch', () => {
  it('saves GET answers of the listed hosts and still returns the whole body', async () => {
    const saved: Array<[string, RecordedAnswer]> = [];
    const f = recordingFetch(live, ['a.test'], (u, a) => saved.push([u, a]));
    const res = await f('https://a.test/z');
    expect(await res.json()).toEqual({ live: true });
    await f('https://b.test/z');
    await f('https://a.test/post', { method: 'POST' });
    expect(saved).toEqual([
      ['https://a.test/z', { status: 200, contentType: 'application/json', body: '{"live":true}' }],
    ]);
  });

  it('round-trips through replayFetch', async () => {
    const rec: Recording = {};
    await recordingFetch(live, ['a.test'], (u, a) => (rec[u] = a))('https://a.test/r');
    const http = new HttpClient({ fetch: replayFetch(rec, async () => new Response('', { status: 500 })) });
    expect((await http.getJson('https://a.test/r')).data).toEqual({ live: true });
  });
});
