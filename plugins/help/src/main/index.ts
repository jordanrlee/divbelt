import { definePlugin } from '@divbelt/plugin-api';
import { manifest } from '../shared/manifest';
import type { TourInfo } from '../shared/tour';

const TOUR_SEEN = 'tourSeen';

export default definePlugin({
  manifest,
  activate(ctx) {
    const info = (): TourInfo => ({ seen: ctx.store.get<unknown>(TOUR_SEEN, false) === true });
    ctx.handle('tour', info);
    ctx.handle('tour-seen', (): TourInfo => {
      ctx.store.set(TOUR_SEEN, true);
      return info();
    });
  },
});
