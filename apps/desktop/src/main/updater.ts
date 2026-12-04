import { writeFileSync } from 'node:fs';
import type { UpdateState } from '@divbelt/plugin-api';

export interface UpdateFeed {
  provider: 'github';
  owner: string;
  repo: string;
}

/** Where releases are published; electron-builder.yml `publish` names the same repository. */
export const UPDATE_FEED: UpdateFeed | null = { provider: 'github', owner: 'jordanrlee', repo: 'divbelt' };

/** How often a long-running app looks for a new release. */
export const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

/** The part of electron-updater the app uses. */
export interface UpdaterBackend {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  setFeedURL(feed: UpdateFeed): void;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void;
  on(event: 'update-downloaded' | 'error', fn: (info: unknown) => void): unknown;
}

export interface UpdaterDeps {
  feed: UpdateFeed | null;
  packaged: boolean;
  /** The "Check for updates" setting. */
  enabled: () => boolean;
  backend: () => Promise<UpdaterBackend>;
  log: { info(msg: string): void; warn(msg: string, extra?: unknown): void };
  /** Called each time the state the user sees changes. */
  onChange?: (state: UpdateState) => void;
  every?: (fn: () => void, ms: number) => { unref?(): unknown };
}

/** Checks GitHub releases on start and every few hours, and downloads a new version in the background. */
export class Updater {
  private downloaded: string | null = null;
  private backend: UpdaterBackend | null = null;
  private started = false;

  constructor(private readonly deps: UpdaterDeps) {}

  /** What the update check does in this build, in one sentence. */
  describe(): string {
    if (this.downloaded) return `Version ${this.downloaded} is ready and installs when you quit.`;
    if (!this.deps.feed) return 'Updates are off until the project publishes releases.';
    if (!this.deps.packaged) return 'Updates work in the installed app only.';
    if (!this.deps.enabled()) return 'Update checks are off in Settings.';
    return 'The app checks for updates when it starts and every few hours.';
  }

  state(): UpdateState {
    return { text: this.describe(), ready: this.downloaded };
  }

  /** Starts the checks when updates can work; does nothing otherwise or when already started. */
  async start(): Promise<void> {
    const { feed, packaged, enabled, log } = this.deps;
    if (this.started) return;
    if (!feed || !packaged || !enabled()) {
      log.info(this.describe());
      return;
    }
    this.started = true;
    try {
      const u = await this.deps.backend();
      u.autoDownload = true;
      // the app installs the update itself as it exits, see installOnExit
      u.autoInstallOnAppQuit = false;
      u.setFeedURL(feed);
      u.on('update-downloaded', (info) => {
        this.downloaded = String((info as { version?: string })?.version ?? 'new');
        log.info(`update ${this.downloaded} downloaded`);
        this.deps.onChange?.(this.state());
      });
      u.on('error', (err) => log.warn('the update check failed', err));
      this.backend = u;
      const every = this.deps.every ?? setInterval;
      every(() => void this.check(), CHECK_EVERY_MS).unref?.();
      await this.check();
    } catch (err) {
      log.warn('the update check failed', err);
    }
  }

  /** Runs the downloaded installer silently; call it right before the app exits. */
  installOnExit(restart: boolean): boolean {
    if (!this.downloaded || !this.backend) return false;
    this.deps.log.info(`installing update ${this.downloaded}${restart ? ' and restarting' : ''}`);
    this.backend.quitAndInstall(true, restart);
    return true;
  }

  private async check(): Promise<void> {
    if (!this.backend || this.downloaded || !this.deps.enabled()) return;
    try {
      await this.backend.checkForUpdates();
    } catch (err) {
      this.deps.log.warn('the update check failed', err);
    }
  }
}

/** Stands in for electron-updater in end-to-end tests: a test hook delivers a version, and an install is written to a file. */
export class TestUpdaterBackend implements UpdaterBackend {
  autoDownload = false;
  autoInstallOnAppQuit = true;
  private readonly handlers = new Map<string, (info: unknown) => void>();

  constructor(private readonly installFile: string) {}

  setFeedURL(): void {}

  async checkForUpdates(): Promise<null> {
    return null;
  }

  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void {
    writeFileSync(this.installFile, JSON.stringify({ isSilent, isForceRunAfter }));
  }

  on(event: 'update-downloaded' | 'error', fn: (info: unknown) => void): void {
    this.handlers.set(event, fn);
  }

  /** Acts as if the version finished downloading. */
  deliver(version: string): void {
    this.handlers.get('update-downloaded')?.({ version });
  }
}
