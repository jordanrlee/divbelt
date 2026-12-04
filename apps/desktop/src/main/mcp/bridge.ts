// Relays an MCP client's stdio to the running app's pipe; run with ELECTRON_RUN_AS_NODE=1.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { connect, type Socket } from 'node:net';
import { pipeName, READY_LINE, tokenPath } from './pipe';

const START_WAIT_MS = 20_000;
const RETRY_MS = 500;

interface Options {
  userData: string;
  launchExe: string | null;
  launchArgs: string[];
}

function parseArgs(argv: string[]): Options {
  const o: Options = { userData: '', launchExe: null, launchArgs: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = argv[i + 1] ?? '';
    if (a === '--user-data') o.userData = v;
    else if (a === '--launch-exe') o.launchExe = v;
    else if (a === '--launch-arg') o.launchArgs.push(v);
    else continue;
    i++;
  }
  return o;
}

const fail = (msg: string): never => {
  process.stderr.write(`DivBelt bridge: ${msg}\n`);
  process.exit(1);
};

const readToken = (userData: string): string | null => {
  try {
    return readFileSync(tokenPath(userData), 'utf8').trim() || null;
  } catch {
    return null;
  }
};

const tryConnect = (path: string): Promise<Socket | null> =>
  new Promise((resolve) => {
    const s = connect(path);
    s.once('connect', () => resolve(s));
    s.once('error', () => resolve(null));
  });

/** Starts the app in the tray; the bridge's own run-as-node switch must not reach it. */
function launch(o: Options): void {
  if (!o.launchExe) return;
  const env: NodeJS.ProcessEnv = { ...process.env, DIVBELT_USER_DATA: o.userData };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(o.launchExe, [...o.launchArgs, '--background'], {
    env,
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  });
  child.unref();
}

async function open(o: Options): Promise<Socket> {
  const path = pipeName(o.userData);
  const first = await tryConnect(path);
  if (first) return first;
  if (!o.launchExe) return fail('DivBelt is not running. Start DivBelt, then try again.');
  launch(o);
  const until = Date.now() + START_WAIT_MS;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, RETRY_MS));
    const s = await tryConnect(path);
    if (s) return s;
  }
  return fail('DivBelt did not start in time. Start DivBelt, then try again.');
}

async function main(): Promise<void> {
  const o = parseArgs(process.argv.slice(2));
  if (!o.userData) fail('missing --user-data');
  const socket = await open(o);
  const token = readToken(o.userData);
  if (!token) fail('DivBelt has no connection token yet. Restart DivBelt, then try again.');
  socket.write(`${token}\n`);

  let buf = Buffer.alloc(0);
  const onHello = (chunk: Buffer) => {
    buf = Buffer.concat([buf, chunk]);
    const nl = buf.indexOf(0x0a);
    if (nl < 0) return;
    socket.off('data', onHello);
    const line = buf.subarray(0, nl).toString('utf8').trim();
    if (line !== READY_LINE)
      fail('DivBelt refused the connection. The token changed; restart the Claude connection.');
    const rest = buf.subarray(nl + 1);
    if (rest.length) process.stdout.write(rest);
    socket.pipe(process.stdout);
    process.stdin.pipe(socket);
  };
  socket.on('data', onHello);
  socket.on('close', () => process.exit(0));
  socket.on('error', (e) => fail(`connection lost: ${e.message}`));
  process.stdin.on('end', () => socket.end());
}

void main();
