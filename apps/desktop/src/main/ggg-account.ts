import { createHash, randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { EventBus, GameEvents } from '@divbelt/core';
import { HttpClient, HttpError, type FetchLike } from '@divbelt/net';
import type { GggAccountApi, GggAccountStatus } from '@divbelt/plugin-api';
import type { KvStore } from '@divbelt/storage';

export const AUTHORIZE_URL = 'https://www.pathofexile.com/oauth/authorize';
export const TOKEN_URL = 'https://www.pathofexile.com/oauth/token';
export const API_BASE = 'https://api.pathofexile.com';
/** Read-only scopes: the profile, characters, stashes and leagues of the account. */
export const SCOPES = ['account:profile', 'account:characters', 'account:stashes', 'account:leagues'];
/** The client id GGG issues to DivBelt; empty keeps account sign-in off. */
export const GGG_CLIENT_ID = '';
/** The contact address GGG asks every OAuth tool to put in its User-Agent. */
export const GGG_CONTACT = '';
/** The loopback port registered with GGG for the redirect; 0 picks a free one. */
export const GGG_REDIRECT_PORT = 0;
const CALLBACK_PATH = '/oauth/callback';
const SIGN_IN_TIMEOUT_MS = 5 * 60_000;
const KEY = 'token';
/** An account read is reused for this long; the same address is not asked of GGG twice in a minute. */
export const READ_TTL_MS = 60_000;

export class GggAuthError extends Error {}

interface TokenRecord {
  access: string;
  refresh: string | null;
  /** Epoch ms when the access token expires. */
  expires: number;
  scopes: string[];
  account: string | null;
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  username?: string;
  error?: string;
  error_description?: string;
}

/** Encrypts the token at rest; the app passes Electron's safeStorage. */
export interface SecretBox {
  available(): boolean;
  seal(text: string): string;
  open(sealed: string): string;
}

export interface GggAccountDeps {
  clientId: string;
  /** A contact address GGG asks every OAuth tool to put in its User-Agent. */
  contact: string;
  /** The loopback port registered for the redirect; 0 picks a free one. */
  redirectPort: number;
  version: string;
  openExternal(url: string): Promise<void>;
  store: KvStore;
  secrets: SecretBox;
  bus: EventBus<GameEvents>;
  fetch?: FetchLike;
  now?: () => number;
  timeoutMs?: number;
}

const base64url = (b: Buffer) =>
  b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A PKCE verifier and its S256 challenge. */
export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = base64url(randomBytes(32));
  return { verifier, challenge: base64url(createHash('sha256').update(verifier).digest()) };
}

const PAGE = (title: string, text: string) =>
  `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:16px system-ui;background:#141414;color:#e8e2d8;display:grid;place-items:center;height:100vh;margin:0"><div><h1 style="font-size:20px">${title}</h1><p>${text}</p></div>`;

/** Waits on 127.0.0.1 for the browser to come back from GGG's sign-in page with a code. */
function listen(port: number, state: string, timeoutMs: number) {
  let server: Server | null = null;
  let timer: NodeJS.Timeout | null = null;
  const close = () => {
    if (timer) clearTimeout(timer);
    server?.close();
    server = null;
  };
  const ready = new Promise<{ port: number; code: Promise<string> }>((resolveReady, rejectReady) => {
    let resolveCode!: (c: string) => void;
    let rejectCode!: (e: Error) => void;
    const code = new Promise<string>((res, rej) => {
      resolveCode = res;
      rejectCode = rej;
    });
    code.catch(() => undefined);
    server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname !== CALLBACK_PATH) {
        res.writeHead(404).end();
        return;
      }
      const err = url.searchParams.get('error');
      const got = url.searchParams.get('code');
      const ok = !err && got && url.searchParams.get('state') === state;
      res.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        ok
          ? PAGE('Signed in', 'You can close this tab and go back to divbelt.')
          : PAGE('Sign-in failed', 'Go back to DivBelt and try again.'),
      );
      if (ok) resolveCode(got);
      else
        rejectCode(
          new GggAuthError(err === 'access_denied' ? 'The sign-in was cancelled.' : 'The sign-in failed.'),
        );
    });
    server.on('error', (e) => rejectReady(new GggAuthError(`The sign-in could not start: ${e.message}`)));
    server.listen(port, '127.0.0.1', () => {
      timer = setTimeout(() => rejectCode(new GggAuthError('The sign-in took too long.')), timeoutMs);
      resolveReady({ port: (server!.address() as AddressInfo).port, code });
    });
  });
  return { ready, close };
}

/** The user's GGG account: PKCE sign-in in the browser, an encrypted token, refresh, and read-only API calls. */
export function createGggAccount(deps: GggAccountDeps): GggAccountApi {
  const now = deps.now ?? Date.now;
  const fetchImpl: FetchLike = deps.fetch ?? ((i, init) => fetch(i, init));
  const api = new HttpClient({
    fetch: fetchImpl,
    limitHeaders: [
      { rules: 'x-rate-limit-client', state: 'x-rate-limit-client-state' },
      { rules: 'x-rate-limit-account', state: 'x-rate-limit-account-state' },
      { rules: 'x-rate-limit-ip', state: 'x-rate-limit-ip-state' },
    ],
  });
  let busy: Promise<GggAccountStatus> | null = null;
  const reads = new Map<string, { at: number; value: Promise<unknown> }>();

  const userAgent = () => {
    const contact = deps.contact.trim();
    return `OAuth ${deps.clientId.trim()}/${deps.version}${contact ? ` (contact: ${contact})` : ''}`;
  };

  const load = (): TokenRecord | null => {
    const sealed = deps.store.get<string | null>(KEY, null);
    if (!sealed || !deps.secrets.available()) return null;
    try {
      const t = JSON.parse(deps.secrets.open(sealed)) as TokenRecord;
      return typeof t.access === 'string' && typeof t.expires === 'number' ? t : null;
    } catch {
      return null;
    }
  };
  const save = (t: TokenRecord | null) => {
    if (t) deps.store.set(KEY, deps.secrets.seal(JSON.stringify(t)));
    else {
      deps.store.delete(KEY);
      reads.clear();
    }
    deps.bus.emit('account:changed', { at: now(), signedIn: !!t });
  };

  const status = (): GggAccountStatus => {
    const available = !!deps.clientId.trim() && deps.secrets.available();
    const t = available ? load() : null;
    const live = !!t && (t.expires > now() || !!t.refresh);
    return { available, signedIn: live, account: live ? t.account : null, scopes: live ? t.scopes : [] };
  };

  const tokenRequest = async (form: Record<string, string>): Promise<TokenRecord> => {
    const res = await fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': userAgent() },
      body: new URLSearchParams(form).toString(),
    });
    let body: TokenResponse = {};
    try {
      body = (await res.json()) as TokenResponse;
    } catch {
      // a non-JSON reply is reported below by its status
    }
    if (!res.ok || !body.access_token)
      throw new GggAuthError(
        body.error === 'invalid_grant'
          ? 'The sign-in expired. Sign in again.'
          : `GGG refused the sign-in (${res.status}).`,
      );
    return {
      access: body.access_token,
      refresh: body.refresh_token ?? null,
      expires: now() + Math.max(0, (body.expires_in ?? 0) - 60) * 1000,
      scopes: (body.scope ?? '').split(/\s+/).filter(Boolean),
      account: body.username ?? null,
    };
  };

  const signIn = async (): Promise<GggAccountStatus> => {
    const clientId = deps.clientId.trim();
    if (!clientId || !deps.secrets.available())
      throw new GggAuthError('Path of Exile sign-in is not set up in this build.');
    const { verifier, challenge } = pkcePair();
    const state = base64url(randomBytes(16));
    const l = listen(deps.redirectPort, state, deps.timeoutMs ?? SIGN_IN_TIMEOUT_MS);
    try {
      const { port, code } = await l.ready;
      const redirect = `http://127.0.0.1:${port}${CALLBACK_PATH}`;
      const url = new URL(AUTHORIZE_URL);
      url.search = new URLSearchParams({
        client_id: clientId,
        response_type: 'code',
        scope: SCOPES.join(' '),
        state,
        redirect_uri: redirect,
        code_challenge: challenge,
        code_challenge_method: 'S256',
      }).toString();
      await deps.openExternal(url.toString());
      const token = await tokenRequest({
        client_id: clientId,
        grant_type: 'authorization_code',
        code: await code,
        redirect_uri: redirect,
        scope: SCOPES.join(' '),
        code_verifier: verifier,
      });
      reads.clear();
      save(token);
      return status();
    } finally {
      l.close();
    }
  };

  const fresh = async (): Promise<TokenRecord> => {
    const t = status().available ? load() : null;
    if (!t) throw new GggAuthError('Sign in to your Path of Exile account first.');
    if (t.expires > now()) return t;
    if (!t.refresh) {
      save(null);
      throw new GggAuthError('The sign-in expired. Sign in again.');
    }
    try {
      const next = await tokenRequest({
        client_id: deps.clientId.trim(),
        grant_type: 'refresh_token',
        refresh_token: t.refresh,
      });
      const merged = { ...next, account: next.account ?? t.account };
      save(merged);
      return merged;
    } catch (err) {
      save(null);
      throw err;
    }
  };

  const read = async <T>(path: string): Promise<T> => {
    const t = await fresh();
    try {
      const res = await api.getJson<T>(`${API_BASE}${path}`, {
        headers: { Authorization: `Bearer ${t.access}`, 'User-Agent': userAgent() },
      });
      return res.data as T;
    } catch (err) {
      if (err instanceof HttpError && err.status === 401) {
        save(null);
        throw new GggAuthError('The sign-in expired. Sign in again.');
      }
      throw err;
    }
  };

  return {
    status,
    signIn: () => {
      busy ??= signIn().finally(() => {
        busy = null;
      });
      return busy;
    },
    signOut: async () => {
      if (load()) save(null);
    },
    get: <T>(path: string): Promise<T> => {
      if (!/^\/[\w/%.-]*$/.test(path))
        return Promise.reject(new GggAuthError('That account address is not allowed.'));
      const hit = reads.get(path);
      if (hit && now() - hit.at < READ_TTL_MS) return hit.value as Promise<T>;
      const value = read<T>(path);
      const entry = { at: now(), value };
      reads.set(path, entry);
      // a failed read is never kept
      value.catch(() => {
        if (reads.get(path) === entry) reads.delete(path);
      });
      return value;
    },
  };
}
