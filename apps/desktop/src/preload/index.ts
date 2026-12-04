import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { CHANNEL_PREFIX, type BridgeApi } from '@divbelt/plugin-api';

const surface = process.argv.includes('--divbelt-surface=overlay') ? 'overlay' : 'app';

const api: BridgeApi = {
  invoke: (channel, ...args) => ipcRenderer.invoke(CHANNEL_PREFIX + channel, ...args),
  on: (channel, fn) => {
    const listener = (_e: IpcRendererEvent, payload: unknown) => fn(payload as never);
    ipcRenderer.on(CHANNEL_PREFIX + channel, listener);
    return () => {
      ipcRenderer.removeListener(CHANNEL_PREFIX + channel, listener);
    };
  },
  surface,
};

contextBridge.exposeInMainWorld('divbelt', api);
