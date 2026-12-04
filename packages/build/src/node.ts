import { decodePobCode } from './code';
import { parsePobXml } from './pob';
import type { BuildSnapshot } from './types';

export * from './code';
export * from './import';

/** Reads a build from a PoB export code. */
export const parsePobCode = (code: string, origin = 'Pasted code'): BuildSnapshot =>
  parsePobXml(decodePobCode(code), origin);
