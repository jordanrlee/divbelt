// Runs Path of Building's own Lua runtime (lua51.dll) in this process and passes the app's requests to worker.lua.
// Started by the app with ELECTRON_RUN_AS_NODE; requests and answers travel over the Node IPC channel.
const path = require('node:path');

const send = (msg) => process.send({ ...msg, rss: Math.round(process.memoryUsage().rss / 1048576) });

function boot() {
  const dir = process.env.DIVBELT_POB_ENGINE;
  const koffi = require(process.env.DIVBELT_KOFFI);
  process.chdir(dir);
  process.env.PATH = `${dir}${path.delimiter}${process.env.PATH || ''}`;
  const lib = koffi.load(path.join(dir, 'lua51.dll'));
  const newState = lib.func('void* luaL_newstate()');
  const openLibs = lib.func('void luaL_openlibs(void*)');
  const loadBuffer = lib.func('int luaL_loadbuffer(void*, const char*, size_t, const char*)');
  const pcall = lib.func('int lua_pcall(void*, int, int, int)');
  const toString = lib.func('const char* lua_tolstring(void*, int, _Out_ size_t*)');
  const setTop = lib.func('void lua_settop(void*, int)');
  const getField = lib.func('void lua_getfield(void*, int, const char*)');
  const pushString = lib.func('void lua_pushlstring(void*, const char*, size_t)');
  const GLOBALS = -10002;
  const L = newState();
  openLibs(L);

  const result = (status) => {
    const text = toString(L, -1, [0]);
    setTop(L, 0);
    if (status !== 0) throw new Error(text || 'Lua error');
    return text || '';
  };
  const run = (source, name) => {
    const buf = Buffer.from(source, 'utf8');
    let status = loadBuffer(L, buf, buf.length, name);
    if (status === 0) status = pcall(L, 0, 1, 0);
    return result(status);
  };
  const push = (text) => {
    const buf = Buffer.from(text, 'utf8');
    pushString(L, buf, buf.length);
  };

  run("dofile('divbelt_worker.lua') return ''", '=boot');
  const startup = run("return divbelt_startup_error and tostring(divbelt_startup_error) or ''", '=startup');
  return {
    startup,
    call(op, args) {
      getField(L, GLOBALS, 'divbelt_call');
      push(op);
      push(JSON.stringify(args ?? {}));
      return JSON.parse(result(pcall(L, 2, 1, 0)));
    },
  };
}

let engine;
try {
  engine = boot();
  send(engine.startup ? { ready: false, error: engine.startup } : { ready: true });
} catch (err) {
  send({ ready: false, error: String((err && err.message) || err) });
}

process.on('message', (msg) => {
  if (!engine || !msg || typeof msg !== 'object') return;
  let answer;
  try {
    answer = engine.call(String(msg.op), msg.args);
  } catch (err) {
    answer = { ok: false, error: String((err && err.message) || err) };
  }
  send({ ...answer, id: msg.id });
});
process.on('disconnect', () => process.exit(0));
