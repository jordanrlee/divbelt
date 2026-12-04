import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { EnginePhase, EngineStatus } from '../shared/types';
import { detectInstall, versionStamp, type PobInstall } from './detect';
import { engineDir, engineStamp, HOST_FILE, isPrepared, prepareEngine, removeOldEngines } from './prepare';
import { CalcError, WorkerClient } from './worker';

/** Starts the host process for an engine folder. */
export type SpawnHost = (engineDir: string) => ChildProcess;

/** The koffi package that loads Path of Building's Lua runtime; resolved next to this code. */
const koffiPath = (): string => createRequire(import.meta.url).resolve('koffi');

/** Runs the host with the app's own executable as Node, so nothing else needs installing. */
export const nodeHost: SpawnHost = (dir) =>
  spawn(process.execPath, [join(dir, HOST_FILE)], {
    cwd: dir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      DIVBELT_POB_ENGINE: dir,
      DIVBELT_KOFFI: koffiPath(),
    },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    windowsHide: true,
  });

export interface EngineDeps {
  /** Where the engine copies live. */
  root: string;
  settings: () => { pobPath: string; timeout: number };
  env: NodeJS.ProcessEnv;
  spawnHost: SpawnHost;
  log: { info(m: string): void; warn(m: string, extra?: unknown): void };
  /** Called on every status change. */
  onStatus: () => void;
  now: () => number;
  /** Memory in MB above which the process restarts between requests. */
  maxMb?: number;
}

const START_MS = 120_000;
const VERSION_CHECK_MS = 30_000;
const MAX_MB = 2000;

const SENTENCES: Record<EnginePhase, string> = {
  missing: '',
  detected: 'Path of Building PoE2 is installed. Set up runs it without its window to calculate your builds.',
  preparing: 'Preparing Path of Building. This takes a moment the first time and after each update.',
  starting: 'Starting Path of Building.',
  ready: 'Path of Building is ready.',
  error: '',
};

/** Finds, prepares and runs Path of Building PoE2 in one long-lived process; one request at a time. */
export class PobEngine {
  private phase: EnginePhase = 'missing';
  private message = '';
  private install: PobInstall | null = null;
  private worker: WorkerClient | null = null;
  private stamp = '';
  private starting: Promise<WorkerClient> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private checkedAt = 0;
  /** True once the user pressed Set up; until then nothing is copied or run. */
  enabled = false;

  constructor(private readonly d: EngineDeps) {}

  status(): EngineStatus {
    return {
      phase: this.phase,
      pobPath: this.install?.path ?? '',
      version: this.install?.version ?? '',
      message: this.message,
    };
  }

  /** Found but not running: waiting for Set up, or for the next calculation. */
  private idle() {
    this.set(
      'detected',
      this.enabled ? 'Path of Building starts with the next calculation.' : SENTENCES.detected,
    );
  }

  private set(phase: EnginePhase, message = SENTENCES[phase]) {
    if (this.phase === phase && this.message === message) return;
    this.phase = phase;
    this.message = message;
    this.d.onStatus();
  }

  /** Looks for the install again; stops a running copy when the folder changed. */
  detect(force = false): void {
    const found = detectInstall(this.d.settings().pobPath, this.d.env);
    if (!found.ok) {
      void this.stop();
      this.install = null;
      this.set('missing', found.message);
      return;
    }
    if (this.install && this.install.path !== found.install.path) void this.stop();
    this.install = found.install;
    if (this.worker?.alive) this.set('ready');
    else if (!this.starting && (force || this.phase !== 'error')) this.idle();
  }

  /** Prepares and starts Path of Building unless it runs already. */
  start(): Promise<WorkerClient> {
    if (this.worker?.alive && !this.outdated()) return Promise.resolve(this.worker);
    if (this.starting) return this.starting;
    this.starting = this.launch().finally(() => (this.starting = null));
    return this.starting;
  }

  /** True when the install changed since the running copy was made; checked at most every 30 seconds. */
  private outdated(): boolean {
    const now = this.d.now();
    if (!this.install || now - this.checkedAt < VERSION_CHECK_MS) return false;
    this.checkedAt = now;
    if (engineStamp(versionStamp(this.install.path)) === this.stamp) return false;
    this.d.log.info('pob engine: Path of Building changed; preparing a new copy');
    void this.stop();
    return true;
  }

  private async launch(): Promise<WorkerClient> {
    this.detect(true);
    const install = this.install;
    if (!install) throw new CalcError(this.message);
    try {
      const stamp = engineStamp(versionStamp(install.path));
      const dir = engineDir(this.d.root, stamp);
      if (!isPrepared(dir, stamp)) {
        this.set('preparing');
        await prepareEngine(install.path, dir, stamp);
      }
      this.set('starting');
      const w = await WorkerClient.start(this.d.spawnHost(dir), {
        readyTimeoutMs: START_MS,
        onExit: (reason) => {
          if (this.worker !== w) return;
          this.worker = null;
          this.d.log.warn(`pob engine: ${reason}`, w.output() || undefined);
          this.set('error', `${reason} It starts again with the next calculation.`);
        },
      });
      this.worker = w;
      this.stamp = stamp;
      this.checkedAt = this.d.now();
      this.set('ready');
      await removeOldEngines(this.d.root, dir);
      return w;
    } catch (err) {
      const e =
        err instanceof CalcError
          ? err
          : new CalcError('Path of Building could not be prepared. See Logs for details.', String(err));
      this.d.log.warn(`pob engine: ${e.message}`, e.detail || undefined);
      this.set('error', e.message);
      throw e;
    }
  }

  /** Runs one request after the ones before it; starts Path of Building first when needed. */
  run<T>(op: string, args: unknown): Promise<T> {
    const job = this.queue.then(async () => {
      const w = await this.start();
      const res = await w.request<T>(op, args, Math.max(1, this.d.settings().timeout) * 1000);
      if (w.rss > (this.d.maxMb ?? MAX_MB)) {
        this.d.log.info(`pob engine: restarting at ${w.rss} MB`);
        void this.stop();
        this.idle();
      }
      return res;
    });
    this.queue = job.catch(() => undefined);
    return job;
  }

  /** Stops Path of Building; resolves once its process has exited. */
  stop(): Promise<void> {
    const w = this.worker;
    this.worker = null;
    w?.kill();
    return w ? w.gone : Promise.resolve();
  }
}
