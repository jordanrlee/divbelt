import extrasEn from './extras.en.json';
import routeEn from './route.en.json';

/** The bundled route files by language code; add a route.<lang>.json and list it here. */
export const ROUTE_FILES: Record<string, unknown> = { en: routeEn };

/** The bundled extras files by language code; add an extras.<lang>.json and list it here. */
export const EXTRAS_FILES: Record<string, unknown> = { en: extrasEn };

export const LANGUAGES = [{ value: 'en', label: 'English' }] as const;

export const DEFAULT_LANGUAGE = 'en';

/** The route file for a language, falling back to English. */
export const routeFileFor = (lang: unknown): unknown =>
  (typeof lang === 'string' ? ROUTE_FILES[lang] : undefined) ?? ROUTE_FILES[DEFAULT_LANGUAGE];

/** The extras file for a language, falling back to English. */
export const extrasFileFor = (lang: unknown): unknown =>
  (typeof lang === 'string' ? EXTRAS_FILES[lang] : undefined) ?? EXTRAS_FILES[DEFAULT_LANGUAGE];
