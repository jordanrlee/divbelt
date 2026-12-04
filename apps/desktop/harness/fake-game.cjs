// A stand-in game window for tests: its own process, controlled over a localhost HTTP port it prints on start.
const { app, BrowserWindow } = require('electron');
const http = require('node:http');

const title = process.env.DIVBELT_GAME_TITLE || 'DivBelt fake game';
const bounds = JSON.parse(process.env.FAKE_GAME_BOUNDS || '{"x":120,"y":80,"width":1280,"height":720}');

app.disableHardwareAcceleration();
app.whenReady().then(() => {
  const win = new BrowserWindow({
    ...bounds,
    title,
    show: true,
    frame: true,
    backgroundColor: '#1d2a1f',
    useContentSize: true,
  });
  // no menu bar: the Alt tap in focus would show it and shrink the client area without a move event
  win.removeMenu();
  win.on('page-title-updated', (e) => e.preventDefault());
  const html = `<html><head><title>${title}</title></head><body style="margin:0;background:radial-gradient(circle at 50% 60%,#3b4a34,#121811);color:#c8c8c8;font:14px sans-serif;height:100vh;display:grid;place-items:center">fake game<script>window.keys='';addEventListener('keydown',(e)=>{window.keys+=e.key.length===1?e.key:'['+e.key+']'})</script></body></html>`;
  void win.loadURL(`data:text/html,${encodeURIComponent(html)}`);

  const isForeground = () => {
    try {
      return require('electron').BrowserWindow.getFocusedWindow() === win;
    } catch {
      return null;
    }
  };
  // types like a dictation app: one OS key press per character, into whatever window has focus
  const type = (text) => {
    const { uIOhook, UiohookKey } = require('uiohook-napi');
    for (const ch of text) {
      if (ch === '\n') uIOhook.keyTap(UiohookKey.Enter);
      else if (ch === ' ') uIOhook.keyTap(UiohookKey.Space);
      else if (/^[a-z0-9]$/.test(ch)) uIOhook.keyTap(UiohookKey[ch.toUpperCase()]);
      else throw new Error(`cannot type "${ch}"`);
    }
  };
  const run = async (cmd) => {
    if (cmd.move) win.setPosition(cmd.move.x, cmd.move.y);
    if (cmd.resize) win.setContentSize(cmd.resize.width, cmd.resize.height);
    if (cmd.focus) {
      // one Alt tap lifts the Windows foreground lock so a test window can come to the front
      const { uIOhook, UiohookKey } = require('uiohook-napi');
      uIOhook.keyTap(UiohookKey.Alt);
      win.show();
      win.setAlwaysOnTop(true);
      win.focus();
      win.moveTop();
      win.setAlwaysOnTop(false);
    }
    if (cmd.minimize) win.minimize();
    if (cmd.restore) win.restore();
    if (cmd.press) {
      // one OS key press with modifiers, such as a player's hotkey
      const { uIOhook, UiohookKey } = require('uiohook-napi');
      uIOhook.keyTap(
        UiohookKey[cmd.press.key],
        (cmd.press.mods ?? []).map((m) => UiohookKey[m]),
      );
    }
    if (cmd.type) type(cmd.type);
    if (cmd.close) setTimeout(() => app.quit(), 50);
    return {
      keys: await win.webContents.executeJavaScript('window.keys'),
      done: cmd,
      bounds: win.getContentBounds(),
      focused: win.isFocused(),
      foreground: isForeground(),
    };
  };

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', async () => {
      let out;
      try {
        out = await run(JSON.parse(body || '{}'));
      } catch (err) {
        out = { error: String(err) };
      }
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(out));
    });
  });
  win.webContents.once('did-finish-load', () => {
    server.listen(0, '127.0.0.1', () => {
      process.stdout.write(
        `${JSON.stringify({ ready: true, port: server.address().port, bounds: win.getContentBounds() })}\n`,
      );
    });
  });
});
