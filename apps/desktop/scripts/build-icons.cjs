// Renders the app icons from build/icon-source/divine-orb.jpg. Run with: pnpm --filter @divbelt/desktop icons
const { app, BrowserWindow } = require('electron');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const ROOT = join(__dirname, '..');
const SOURCE = join(ROOT, 'build/icon-source/divine-orb.jpg');
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const GLOW = '#ffd27a';

/** Runs in the page: cuts the bust out of its black background and cyan glow, then draws it with a gold glow. */
function render(src, sizes, glow) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.width;
      const h = img.height;
      const full = document.createElement('canvas');
      full.width = w;
      full.height = h;
      const q = full.getContext('2d');
      q.drawImage(img, 0, 0);
      const d = q.getImageData(0, 0, w, h);
      const p = d.data;
      // background: near black or the cyan glow; everything it reaches from the border is outside
      const isBg = (i) => {
        const [r, g, b] = [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]];
        // black and cool dark tones; the bust is warm bronze even in its shadows
        return Math.max(r, g, b) < 22 || (r + g + b < 120 && b >= r * 0.8) || (g > r * 1.05 && b > r * 1.05);
      };
      const outside = new Uint8Array(w * h);
      const stack = [];
      for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
      for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
      while (stack.length) {
        const i = stack.pop();
        if (outside[i] || !isBg(i)) continue;
        outside[i] = 1;
        const x = i % w;
        if (x > 0) stack.push(i - 1);
        if (x < w - 1) stack.push(i + 1);
        if (i >= w) stack.push(i - w);
        if (i < w * (h - 1)) stack.push(i + w);
      }
      // keeps only the largest inside region, so specks in the background drop out
      const region = new Int32Array(w * h).fill(-1);
      let best = -1;
      let bestSize = 0;
      for (let start = 0, id = 0; start < w * h; start++) {
        if (outside[start] || region[start] >= 0) continue;
        let size = 0;
        const todo = [start];
        region[start] = id;
        while (todo.length) {
          const i = todo.pop();
          size++;
          const x = i % w;
          for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
            if (n >= 0 && n < w * h && !outside[n] && region[n] < 0) {
              region[n] = id;
              todo.push(n);
            }
        }
        if (size > bestSize) {
          bestSize = size;
          best = id;
        }
        id++;
      }
      for (let i = 0; i < w * h; i++) if (region[i] !== best) outside[i] = 1;
      // a 3x3 blur of the mask softens the cut edge
      let minX = w,
        minY = h,
        maxX = 0,
        maxY = 0;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          let sum = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const xx = Math.min(w - 1, Math.max(0, x + dx));
              const yy = Math.min(h - 1, Math.max(0, y + dy));
              sum += outside[yy * w + xx] ? 0 : 1;
            }
          const a = Math.round((sum / 9) * 255);
          p[(y * w + x) * 4 + 3] = a;
          if (a) {
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
          }
        }
      q.putImageData(d, 0, 0);
      // centers the cut bust on a square canvas that it just fits
      const side = Math.max(maxX - minX, maxY - minY) + 1;
      const square = document.createElement('canvas');
      square.width = square.height = side;
      square
        .getContext('2d')
        .drawImage(
          full,
          minX,
          minY,
          maxX - minX + 1,
          maxY - minY + 1,
          (side - (maxX - minX + 1)) / 2,
          (side - (maxY - minY + 1)) / 2,
          maxX - minX + 1,
          maxY - minY + 1,
        );
      const out = {};
      for (const size of sizes) {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        const face = size * 0.8;
        const at = (size - face) / 2;
        g.save();
        g.shadowColor = glow;
        g.shadowBlur = Math.max(2.5, size * 0.1);
        for (let i = 0; i < 3; i++) g.drawImage(square, at, at, face, face);
        g.restore();
        g.drawImage(square, at, at, face, face);
        out[size] = c.toDataURL('image/png').split(',')[1];
      }
      resolve(out);
    };
    img.src = src;
  });
}

/** Packs PNG images into one Windows .ico file. */
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e);
    head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...pngs.map((p) => p.data)]);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('data:text/html,<!doctype html><title>icons</title>');
  const src = `data:image/png;base64,${readFileSync(SOURCE).toString('base64')}`;
  const sizes = [...ICO_SIZES, 512];
  const out = await win.webContents.executeJavaScript(
    `(${render.toString()})(${JSON.stringify(src)}, ${JSON.stringify(sizes)}, ${JSON.stringify(GLOW)})`,
  );
  const png = (size) => Buffer.from(out[size], 'base64');
  writeFileSync(join(ROOT, 'build/icon.png'), png(512));
  writeFileSync(join(ROOT, 'build/icon.ico'), ico(ICO_SIZES.map((size) => ({ size, data: png(size) }))));
  writeFileSync(join(ROOT, 'src/renderer/shared/logo.png'), png(64));
  process.stdout.write('wrote build/icon.png, build/icon.ico and src/renderer/shared/logo.png\n');
  app.quit();
});
