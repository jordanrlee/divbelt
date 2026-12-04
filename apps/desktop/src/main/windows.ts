import {
  app,
  BrowserWindow,
  Menu,
  nativeImage,
  shell,
  Tray,
  type BrowserWindowConstructorOptions,
} from 'electron';
import { join } from 'node:path';

const preload = join(__dirname, '../preload/index.cjs');
const isDev = !!process.env.ELECTRON_RENDERER_URL;

function loadPage(win: BrowserWindow, page: 'app' | 'overlay', hash = ''): void {
  if (isDev) void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}/${page}.html${hash}`);
  else
    void win.loadFile(
      join(__dirname, `../renderer/${page}.html`),
      hash ? { hash: hash.slice(1) } : undefined,
    );
}

/** Keeps every window from navigating away or opening new windows; links go to the browser. */
function lockNavigation(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file:') && !(isDev && url.startsWith(process.env.ELECTRON_RENDERER_URL!)))
      e.preventDefault();
  });
}

const webPreferences = (surface: 'app' | 'overlay'): BrowserWindowConstructorOptions['webPreferences'] => ({
  preload,
  // the overlay is hidden whenever the game is not in front, and must still update at once
  backgroundThrottling: surface === 'app',
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  spellcheck: false,
  additionalArguments: [`--divbelt-surface=${surface}`],
});

export function createOverlayWindow(): BrowserWindow {
  const win = new BrowserWindow({
    fullscreenable: true,
    skipTaskbar: true,
    frame: false,
    show: false,
    transparent: true,
    resizable: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    focusable: true,
    title: 'DivBelt overlay',
    webPreferences: webPreferences('overlay'),
  });
  win.setMenu(null);
  lockNavigation(win);
  loadPage(win, 'overlay');
  return win;
}

/** The app window; `icon` is the window and taskbar icon file. */
export function createAppWindow(icon: string, onClose: (e: Electron.Event) => void): BrowserWindow {
  const win = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'DivBelt',
    icon,
    backgroundColor: '#0b090a',
    autoHideMenuBar: true,
    webPreferences: webPreferences('app'),
  });
  win.setMenu(null);
  lockNavigation(win);
  win.on('close', onClose);
  win.once('ready-to-show', () => {
    if (!process.argv.includes('--hidden')) win.show();
  });
  loadPage(win, 'app');
  return win;
}

/** The tray icon; `icon` is an .ico file, so Windows picks the size for the screen scale. */
export function createTray(icon: string, onOpen: () => void, onQuit: () => void): Tray {
  const tray = new Tray(nativeImage.createFromPath(icon));
  tray.setToolTip('DivBelt');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open DivBelt', click: onOpen },
      { type: 'separator' },
      { label: 'Quit', click: onQuit },
    ]),
  );
  tray.on('click', onOpen);
  return tray;
}

export const appVersion = (): string => app.getVersion();
