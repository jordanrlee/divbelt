import { randomUUID } from 'node:crypto';
import { zoneKind } from '@divbelt/client-log';
import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { runsToCsv, runsToJson, type ExportFormat } from '../shared/export';
import { manifest } from '../shared/manifest';
import { parseTimer, sameZone, SpeedrunTimer, type Clock } from '../shared/timer';
import {
  CAMPAIGN_START,
  DEFAULT_SETTINGS,
  type LiveState,
  type RunDetail,
  type SpeedrunSettings,
} from '../shared/types';
import { MIGRATIONS, RunStore } from './runs';

const PANEL = 'panel';
const TIMER_KEY = 'timer';

const readSettings = (ctx: MainContext): SpeedrunSettings => {
  const v = ctx.settings.get();
  return {
    autoStart: typeof v.autoStart === 'boolean' ? v.autoStart : DEFAULT_SETTINGS.autoStart,
    levelSplits: typeof v.levelSplits === 'boolean' ? v.levelSplits : DEFAULT_SETTINGS.levelSplits,
    panelSplits: typeof v.panelSplits === 'number' ? v.panelSplits : DEFAULT_SETTINGS.panelSplits,
  };
};

/** Wires the timer, the run history, the game events and the hotkeys to a plugin context. */
export function wire(ctx: MainContext, now: Clock = Date.now, newId: () => string = randomUUID): void {
  const runs = new RunStore(ctx.db);
  const timer = new SpeedrunTimer(now, parseTimer(ctx.store.get<unknown>(TIMER_KEY, null)));

  const changed = () => {
    ctx.store.set(TIMER_KEY, timer.data);
    ctx.emit('changed');
  };
  const act = (done: boolean) => {
    if (done) changed();
    return done;
  };
  const stop = () => {
    if (!timer.stop()) return false;
    const t = timer.data;
    runs.add({
      id: newId(),
      startedAt: t.startedAt!,
      endedAt: t.endedAt!,
      totalMs: timer.elapsed(),
      paused: t.everPaused,
      splits: t.splits,
    });
    changed();
    ctx.emit('history');
    return true;
  };

  const zone = ctx.services.currentZone();
  if (zone && timer.state !== 'running' && timer.state !== 'paused') timer.enterZone(zone);

  ctx.bus.on('zone:changed', (z) => {
    const kind = zoneKind(z.name, z.areaId ?? null);
    if (kind === 'hideout' || kind === 'map-device') return;
    const ref = { name: z.name, areaId: z.areaId ?? null };
    const idle = timer.state === 'idle' || timer.state === 'finished';
    timer.enterZone(z);
    if (idle && readSettings(ctx).autoStart && sameZone(ref, CAMPAIGN_START)) timer.start(z.at);
    changed();
  });
  ctx.bus.on('character:level', (e) => {
    if (readSettings(ctx).levelSplits) act(timer.levelUp(e.level, e.at) !== null);
  });

  ctx.handle('state', (): LiveState => {
    const t = timer.data;
    return { timer: t, reference: runs.reference(t.splits) };
  });
  ctx.handle('start-pause', () => act(timer.toggle()));
  ctx.handle('split', () => act(timer.split() !== null));
  ctx.handle('stop', () => stop());
  ctx.handle('reset', () => act(timer.reset()));
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));

  ctx.handle('history', () => runs.list());
  ctx.handle('run', (id: string): RunDetail | null => {
    const run = runs.get(String(id));
    return run ? { run, reference: runs.reference(run.splits, run.id) } : null;
  });
  ctx.handle('delete', (id: string) => {
    const ok = runs.remove(String(id));
    if (ok) ctx.emit('history');
    return ok;
  });
  ctx.handle('mark', (id: string, on: boolean) => {
    const ok = runs.mark(String(id), on === true);
    if (ok) ctx.emit('history');
    return ok;
  });
  ctx.handle('export', (id: string | null, format: ExportFormat) => {
    const list = id === null ? runs.all() : [runs.get(String(id))].flatMap((r) => (r ? [r] : []));
    const pbs = runs.bestIds();
    return format === 'csv' ? runsToCsv(list, pbs) : runsToJson(list, pbs);
  });

  ctx.hotkeys.on('start-pause', () => act(timer.toggle()));
  ctx.hotkeys.on('split', () => act(timer.split() !== null));
  ctx.hotkeys.on('reset', () => act(timer.reset()));
  ctx.hotkeys.on('toggle', () => ctx.overlay.toggle(PANEL));
}

export default definePlugin({ manifest, migrations: MIGRATIONS, activate: (ctx) => wire(ctx) });
