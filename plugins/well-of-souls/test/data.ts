import raw from '../data/well-of-souls.json';
import { WosIndex, type RawData } from '../src/shared/pool';

let shared: WosIndex | null = null;
/** The trimmed real data, built once per test file. */
export const realIndex = (): WosIndex => (shared ??= new WosIndex(raw as unknown as RawData));
