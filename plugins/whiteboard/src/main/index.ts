import { randomUUID } from 'node:crypto';
import { definePlugin } from '@divbelt/plugin-api';
import { manifest } from '../shared/manifest';
import { BoardStore, MIGRATIONS } from './boards';

export default definePlugin({
  manifest,
  migrations: MIGRATIONS,
  activate(ctx) {
    const boards = new BoardStore(ctx.db, ctx.store, randomUUID);
    const changed = () => ctx.emit('boards', boards.list());

    ctx.hotkeys.on('toggle', () => ctx.overlay.toggle('board'));
    ctx.handle('list', () => boards.list());
    ctx.handle('get', (id: string) => boards.get(id));
    ctx.handle('open', (id?: string | null) => {
      const b = boards.open(id);
      changed();
      return b;
    });
    ctx.handle('create', (name?: string) => {
      const b = boards.create(name);
      changed();
      return b;
    });
    ctx.handle('save', (id: string, strokes: unknown) => {
      const s = boards.save(id, strokes);
      if (s) changed();
      return s;
    });
    ctx.handle('rename', (id: string, name: string) => {
      const ok = boards.rename(id, name);
      if (ok) changed();
      return ok;
    });
    ctx.handle('remove', (id: string) => {
      const ok = boards.remove(id);
      if (ok) {
        changed();
        ctx.emit('removed', id);
      }
      return ok;
    });
    ctx.handle('show', (id?: string | null) => {
      const b = boards.open(id);
      ctx.emit('show', b.id);
      ctx.overlay.open('board');
    });
  },
});
