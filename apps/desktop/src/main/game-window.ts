import type { BrowserWindow } from 'electron';
import { screen } from 'electron';
import type { GameWindowState } from '@divbelt/core';
import type { Logger } from '@divbelt/plugin-api';

export const DEFAULT_GAME_TITLE = 'Path of Exile 2';

export interface GameWindowEvents {
  onChange(state: GameWindowState): void;
}

/** Attaches the overlay window to the game window by title and reports where the game is and if it has focus. */
export class GameWindowTracker {
  state: GameWindowState = { found: false, focused: false, bounds: null, fullscreen: false };

  constructor(
    private readonly log: Logger,
    private readonly events: GameWindowEvents,
  ) {}

  async attach(overlay: BrowserWindow, title: string): Promise<void> {
    const { OverlayController } = await import('electron-overlay-window');
    const ev = OverlayController.events;
    const dip = () => {
      const b = OverlayController.targetBounds;
      return process.platform === 'win32' ? screen.screenToDipRect(overlay, b) : b;
    };
    ev.on('attach', (e: { hasAccess?: boolean; isFullscreen?: boolean }) => {
      this.update({
        found: true,
        focused: true,
        bounds: dip(),
        fullscreen: !!e.isFullscreen,
        hasAccess: e.hasAccess !== false,
      });
      if (e.hasAccess === false)
        this.log.warn('the game runs with higher rights than the app; start the app as administrator');
      this.log.info(`attached to "${title}"`);
    });
    ev.on('detach', () => {
      this.update({ found: false, focused: false, bounds: null, fullscreen: false });
      this.log.info('game window closed');
    });
    ev.on('focus', () => this.update({ ...this.state, focused: true }));
    ev.on('blur', () => this.update({ ...this.state, focused: false }));
    ev.on('moveresize', () => this.update({ ...this.state, bounds: dip() }));
    ev.on('fullscreen', (e: { isFullscreen: boolean }) =>
      this.update({ ...this.state, fullscreen: e.isFullscreen }),
    );
    OverlayController.attachByTitle(overlay, title);
  }

  async activateOverlay(): Promise<void> {
    const { OverlayController } = await import('electron-overlay-window');
    OverlayController.activateOverlay();
  }

  async focusGame(): Promise<void> {
    const { OverlayController } = await import('electron-overlay-window');
    OverlayController.focusTarget();
  }

  private update(next: GameWindowState): void {
    this.state = next;
    this.events.onChange(next);
  }
}
