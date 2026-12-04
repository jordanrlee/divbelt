import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { activeLayout, type RunResult, type WheelState } from '../shared/layouts';
import { manifest, PANEL_FOCUS, PANEL_QUIET } from '../shared/manifest';
import { launchablePanels, runAction } from './actions';
import { LayoutStore } from './layout-store';

/** Wires the layouts, the wheel hotkey and slice actions to a plugin context. */
export function wire(ctx: MainContext): void {
  const store = new LayoutStore(ctx.store);
  const wheels = [PANEL_FOCUS, PANEL_QUIET];
  const closeWheels = () => wheels.forEach((p) => ctx.overlay.isOpen(p) && ctx.overlay.close(p));

  ctx.handle('state', (): WheelState => store.get());
  ctx.handle('save', (raw: unknown): WheelState => {
    const s = store.save(raw);
    if (!s) return store.get();
    ctx.emit('changed', s);
    return s;
  });
  ctx.handle('panels', () => launchablePanels(ctx.services));
  ctx.handle('run', async (index: number): Promise<RunResult> => {
    const res = await runAction(ctx.services, activeLayout(store.get()).items[Number(index)]?.action);
    if (res.ok) closeWheels();
    return res;
  });

  ctx.hotkeys.on('toggle', () => {
    if (wheels.some((p) => ctx.overlay.isOpen(p))) return closeWheels();
    ctx.overlay.open(ctx.settings.get().takeFocus === false ? PANEL_QUIET : PANEL_FOCUS);
  });
}

export default definePlugin({ manifest, activate: wire });
