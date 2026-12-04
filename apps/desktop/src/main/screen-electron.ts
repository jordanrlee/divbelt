import { desktopCapturer, nativeImage, screen, type BrowserWindow } from 'electron';
import type { GameWindowState, Rect } from '@divbelt/core';
import type { GameImage } from '@divbelt/plugin-api';
import { cropImage, physicalRect, type ImageCodec } from './screen';

/** PNG encoding through Electron's image type; enlarging uses its best filter. */
export const electronCodec: ImageCodec = {
  png(img, scale) {
    const src = nativeImage.createFromBitmap(Buffer.from(img.bgra), { width: img.width, height: img.height });
    const out =
      scale === 1
        ? src
        : src.resize({
            width: Math.round(img.width * scale),
            height: Math.round(img.height * scale),
            quality: 'best',
          });
    return out.toPNG();
  },
};

const toGameImage = (img: Electron.NativeImage, scale: number): GameImage => {
  const { width, height } = img.getSize();
  return { width, height, bgra: new Uint8Array(img.toBitmap()), scale };
};

/** Captures the game window without the overlay; DIVBELT_FAKE_SCREEN replaces the screen with a PNG for tests. */
export function createGameCapture(
  overlay: BrowserWindow,
  game: () => GameWindowState,
  fakeScreen = process.env.DIVBELT_FAKE_SCREEN,
): (region?: Rect) => Promise<GameImage | null> {
  let busy: Promise<unknown> = Promise.resolve();
  const capture = async (region?: Rect): Promise<GameImage | null> => {
    if (fakeScreen) {
      const img = toGameImage(nativeImage.createFromPath(fakeScreen), 1);
      return region ? cropImage(img, region) : img;
    }
    const st = game();
    if (!st.found || !st.bounds) return null;
    const display = screen.getDisplayMatching(st.bounds);
    const sf = display.scaleFactor;
    // the overlay leaves the capture only while it runs, so screen recordings still show it
    overlay.setContentProtection(true);
    let shot: Electron.NativeImage | null;
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: {
          width: Math.round(display.size.width * sf),
          height: Math.round(display.size.height * sf),
        },
      });
      shot = (sources.find((s) => s.display_id === String(display.id)) ?? sources[0])?.thumbnail ?? null;
    } finally {
      if (!overlay.isDestroyed()) overlay.setContentProtection(false);
    }
    if (!shot || shot.isEmpty()) return null;
    const r = physicalRect(st.bounds, { id: display.id, bounds: display.bounds, scaleFactor: sf }, region);
    if (!r.width || !r.height) return null;
    return toGameImage(shot.crop(r), sf);
  };
  // one capture at a time, so overlapping requests never fight over the overlay's protection
  return (region) => {
    const job = busy.then(() => capture(region));
    busy = job.catch(() => undefined);
    return job;
  };
}

/** Decodes an image data URL (PNG or WebP) to BGRA pixels in a renderer, which reads every format Chromium reads. */
export async function decodeImage(win: BrowserWindow, dataUrl: string): Promise<GameImage | null> {
  if (win.isDestroyed()) return null;
  const script = `(async () => {
    const img = new Image();
    img.src = ${JSON.stringify(dataUrl)};
    await img.decode();
    const c = new OffscreenCanvas(img.naturalWidth, img.naturalHeight);
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let s = '';
    for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000));
    return { width: c.width, height: c.height, rgba: btoa(s) };
  })()`;
  try {
    const r = (await win.webContents.executeJavaScript(script, true)) as {
      width: number;
      height: number;
      rgba: string;
    };
    const px = Buffer.from(r.rgba, 'base64');
    // the canvas gives RGBA; captures and plugins use BGRA
    for (let i = 0; i < px.length; i += 4) {
      const red = px[i]!;
      px[i] = px[i + 2]!;
      px[i + 2] = red;
    }
    return { width: r.width, height: r.height, bgra: new Uint8Array(px), scale: 1 };
  } catch {
    return null;
  }
}
