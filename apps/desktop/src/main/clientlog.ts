import {
  detectClientLog,
  FileTail,
  parseLine,
  ZoneTracker,
  type TailStatus,
  type Zone,
} from '@divbelt/client-log';
import type { EventBus, GameEvents } from '@divbelt/core';
import type { Logger } from '@divbelt/plugin-api';

export interface ClientLogInfo {
  status: TailStatus;
  path: string | null;
  zone: Zone | null;
  error: string | null;
}

/** Follows Client.txt and publishes zone changes and status on the bus. */
export class ClientLogService {
  private tail: FileTail | null = null;
  private tracker: ZoneTracker;
  private path: string | null = null;
  private status: TailStatus = 'idle';
  private error: string | null = null;

  constructor(
    private readonly bus: EventBus<GameEvents>,
    private readonly log: Logger,
    private includeHideouts = false,
    private readonly detect: () => Promise<string | null> = () => detectClientLog(),
  ) {
    this.tracker = new ZoneTracker({ includeHideouts });
  }

  /** Starts following the given path, or the detected one when the path is empty. */
  async start(configuredPath: string, includeHideouts = this.includeHideouts): Promise<void> {
    this.stop();
    this.includeHideouts = includeHideouts;
    this.tracker = new ZoneTracker({ includeHideouts });
    this.path = configuredPath.trim() || (await this.detect());
    if (!this.path) {
      this.setStatus('not-found', 'Client.txt was not found in the usual install folders.');
      return;
    }
    this.log.info(`following ${this.path}`);
    this.tail = new FileTail(this.path, {
      pollMs: 250,
      onLines: (lines, backfill) => this.onLines(lines, backfill),
      onStatus: (s, err) => this.setStatus(s, err),
      onReset: () => this.log.info('Client.txt was truncated or replaced; reading from the top'),
    });
    await this.tail.start();
  }

  stop(): void {
    this.tail?.stop();
    this.tail = null;
    this.status = 'idle';
  }

  info(): ClientLogInfo {
    return { status: this.status, path: this.path, zone: this.tracker.current, error: this.error };
  }

  /** Feeds lines as if read from the file; the harness and tests use this. */
  feed(lines: string[], backfill = false): void {
    this.onLines(lines, backfill);
  }

  private onLines(lines: string[], backfill: boolean): void {
    let last: Zone | null = null;
    for (const line of lines) {
      const ev = parseLine(line);
      if (!ev) continue;
      if (ev.type === 'level-up' && !backfill)
        this.bus.emit('character:level', {
          character: ev.character,
          characterClass: ev.characterClass,
          level: ev.level,
          at: ev.at ?? Date.now(),
        });
      const zone = this.tracker.push(ev);
      if (!zone) continue;
      last = zone;
      if (!backfill) this.bus.emit('zone:changed', toEvent(zone));
    }
    // after a backfill only the latest zone matters: it is where the player is now
    if (backfill && last) this.bus.emit('zone:changed', toEvent(last));
    if (!backfill) for (const line of lines) this.bus.emit('clientlog:line', { text: line, at: Date.now() });
  }

  private setStatus(s: TailStatus, error?: string): void {
    this.status = s;
    this.error = error ?? null;
    if (s === 'unreadable') this.log.warn(`Client.txt unreadable: ${error ?? ''}`);
    this.bus.emit('clientlog:status', { status: s, path: this.path });
  }
}

function toEvent(z: Zone): GameEvents['zone:changed'] {
  const e: GameEvents['zone:changed'] = { name: z.name, at: z.at };
  if (z.areaLevel !== null) e.areaLevel = z.areaLevel;
  if (z.areaId !== null) e.areaId = z.areaId;
  return e;
}
