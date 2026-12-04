import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createEventBus, type GameEvents } from '@divbelt/core';
import { kvStore, openDb } from '@divbelt/storage';
import {
  API_BASE,
  createGggAccount,
  pkcePair,
  READ_TTL_MS,
  SCOPES,
  TOKEN_URL,
} from '../src/main/ggg-account';

/** A fake GGG: token endpoint and API, recording each request. */
function fakeGgg(opts: { tokenStatus?: number; apiStatus?: number } = {}) {
  const calls: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
  let issued = 0;
  const fetch = async (url: string, init?: RequestInit) => {
    const headers = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>));
    calls.push({ url, headers, body: String(init?.body ?? '') });
    if (url === TOKEN_URL) {
      issued++;
      const status = opts.tokenStatus ?? 200;
      const body =
        status === 200
          ? {
              access_token: `access-${issued}`,
              refresh_token: `refresh-${issued}`,
              expires_in: 36000,
              scope: SCOPES.join(' '),
              username: 'Tester#1234',
            }
          : { error: 'invalid_grant' };
      return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    }
    if (url.startsWith(API_BASE)) {
      const status = opts.apiStatus ?? 200;
      return new Response(JSON.stringify({ characters: [{ name: 'Testchar' }] }), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response('not found', { status: 404 });
  };
  return { fetch, calls };
}

const secrets = (available = true) => ({
  available: () => available,
  seal: (t: string) => Buffer.from(t).toString('base64'),
  open: (s: string) => Buffer.from(s, 'base64').toString(),
});

function setup(
  o: {
    clientId?: string;
    secretsOk?: boolean;
    tokenStatus?: number;
    apiStatus?: number;
    deny?: boolean;
  } = {},
) {
  const db = openDb(':memory:');
  const bus = createEventBus<GameEvents>();
  const events: boolean[] = [];
  bus.on('account:changed', (e) => events.push(e.signedIn));
  const ggg = fakeGgg(o);
  let clock = 1_000_000;
  const opened: string[] = [];
  const account = createGggAccount({
    clientId: o.clientId ?? 'divbelt-test',
    contact: 'owner@example.com',
    redirectPort: 0,
    version: '0.1.0',
    // the fake browser approves (or denies) and follows the redirect back to the app
    openExternal: async (url) => {
      opened.push(url);
      const q = new URL(url).searchParams;
      const back = new URL(q.get('redirect_uri')!);
      if (o.deny) back.searchParams.set('error', 'access_denied');
      else back.searchParams.set('code', 'the-code');
      back.searchParams.set('state', q.get('state')!);
      await fetch(back);
    },
    store: kvStore(db, 'account'),
    secrets: secrets(o.secretsOk ?? true),
    bus,
    fetch: ggg.fetch as never,
    now: () => clock,
    timeoutMs: 5000,
  });
  return { account, ggg, opened, events, db, tick: (ms: number) => (clock += ms) };
}

describe('GGG account sign-in', () => {
  it('stays off without a client id or an encrypted store', async () => {
    expect(setup({ clientId: ' ' }).account.status()).toEqual({
      available: false,
      signedIn: false,
      account: null,
      scopes: [],
    });
    expect(setup({ secretsOk: false }).account.status().available).toBe(false);
    await expect(setup({ clientId: '' }).account.signIn()).rejects.toThrow(/not set up/);
  });

  it('signs in with PKCE through the browser and a loopback redirect', async () => {
    const s = setup();
    const st = await s.account.signIn();
    expect(st).toEqual({ available: true, signedIn: true, account: 'Tester#1234', scopes: SCOPES });
    const auth = new URL(s.opened[0]!);
    expect(auth.origin + auth.pathname).toBe('https://www.pathofexile.com/oauth/authorize');
    expect(auth.searchParams.get('code_challenge_method')).toBe('S256');
    expect(auth.searchParams.get('redirect_uri')).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/oauth\/callback$/);
    const form = new URLSearchParams(s.ggg.calls.find((c) => c.url === TOKEN_URL)!.body);
    expect(form.get('grant_type')).toBe('authorization_code');
    expect(form.get('code')).toBe('the-code');
    // the verifier sent to the token endpoint hashes to the challenge sent to the browser
    const hash = createHash('sha256').update(form.get('code_verifier')!).digest('base64url');
    expect(hash).toBe(auth.searchParams.get('code_challenge'));
    expect(s.events).toEqual([true]);
  });

  it('keeps the token only in its sealed form', async () => {
    const s = setup();
    await s.account.signIn();
    const row = s.db.get<{ value: string }>("SELECT value FROM kv WHERE ns = 'account'");
    expect(row?.value).not.toContain('access-1');
  });

  it('reports a cancelled sign-in and a refused token plainly', async () => {
    await expect(setup({ deny: true }).account.signIn()).rejects.toThrow('The sign-in was cancelled.');
    await expect(setup({ tokenStatus: 400 }).account.signIn()).rejects.toThrow(/expired/);
  });

  it('calls the API with the token and the User-Agent GGG asks for', async () => {
    const s = setup();
    await s.account.signIn();
    const data = await s.account.get<{ characters: unknown[] }>('/character/poe2');
    expect(data.characters).toHaveLength(1);
    const call = s.ggg.calls.find((c) => c.url === `${API_BASE}/character/poe2`)!;
    expect(call.headers.Authorization).toBe('Bearer access-1');
    expect(call.headers['User-Agent']).toBe('OAuth divbelt-test/0.1.0 (contact: owner@example.com)');
    await expect(s.account.get('https://evil.example/x')).rejects.toThrow(/not allowed/);
  });

  it('reuses a read for a minute, shares one in-flight call, and drops the reads on sign-out', async () => {
    const s = setup();
    await s.account.signIn();
    const apiCalls = () => s.ggg.calls.filter((c) => c.url === `${API_BASE}/character/poe2`).length;
    await Promise.all([s.account.get('/character/poe2'), s.account.get('/character/poe2')]);
    await s.account.get('/character/poe2');
    expect(apiCalls()).toBe(1);
    s.tick(READ_TTL_MS + 1);
    await s.account.get('/character/poe2');
    expect(apiCalls()).toBe(2);
    await s.account.signOut();
    await s.account.signIn();
    await s.account.get('/character/poe2');
    expect(apiCalls()).toBe(3);
  });

  it('does not keep a failed read', async () => {
    const s = setup({ apiStatus: 500 });
    await s.account.signIn();
    await expect(s.account.get('/character/poe2')).rejects.toThrow();
    await expect(s.account.get('/character/poe2')).rejects.toThrow();
    expect(s.ggg.calls.filter((c) => c.url === `${API_BASE}/character/poe2`).length).toBeGreaterThanOrEqual(
      2,
    );
  });

  it('refreshes an expired token once and signs out when the API refuses it', async () => {
    const s = setup();
    await s.account.signIn();
    s.tick(40_000_000);
    await s.account.get('/character/poe2');
    const refresh = s.ggg.calls.filter((c) => c.url === TOKEN_URL)[1]!;
    expect(new URLSearchParams(refresh.body).get('grant_type')).toBe('refresh_token');
    expect(new URLSearchParams(refresh.body).get('refresh_token')).toBe('refresh-1');
    expect(s.ggg.calls.at(-1)!.headers.Authorization).toBe('Bearer access-2');

    const r = setup({ apiStatus: 401 });
    await r.account.signIn();
    await expect(r.account.get('/character/poe2')).rejects.toThrow(/expired/);
    expect(r.account.status().signedIn).toBe(false);
  });

  it('signs out and asks to sign in again', async () => {
    const s = setup();
    await s.account.signIn();
    await s.account.signOut();
    expect(s.account.status().signedIn).toBe(false);
    await expect(s.account.get('/character/poe2')).rejects.toThrow(/Sign in/);
    expect(s.events).toEqual([true, false]);
  });

  it('makes a verifier and its S256 challenge', () => {
    const { verifier, challenge } = pkcePair();
    expect(verifier).toMatch(/^[\w-]{43}$/);
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(challenge);
  });
});
