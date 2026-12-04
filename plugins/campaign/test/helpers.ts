import type { RawWorldArea } from '@divbelt/data';
import extrasEn from '../src/shared/extras.en.json';
import { extrasByZone, validateExtras } from '../src/shared/extras';
import { buildRoute, ZoneIndex } from '../src/shared/route';
import { validateRoute } from '../src/shared/route-schema';
import routeEn from '../src/shared/route.en.json';
import areasJson from './fixtures/world-areas-act1.json';

export const areas = (): Map<string, RawWorldArea> =>
  new Map(Object.entries(areasJson as unknown as Record<string, RawWorldArea>));

/** The bundled English route and extras built on the act 1 fixture. */
export function act1Index(): ZoneIndex {
  const { file } = validateRoute(routeEn);
  const extras = extrasByZone(validateExtras(extrasEn).file);
  return new ZoneIndex(buildRoute(file!, areas(), extras).route);
}
