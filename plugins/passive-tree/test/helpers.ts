import fixture from '../../../packages/tree/test/fixtures/tree-witch.json';
import { compactTree, treeModel } from '../src/shared/compact';

/** GGG's tree export cut to the Witch start, every class start and the Blood Mage, as downloaded text. */
export const RAW_TEXT = JSON.stringify(fixture);
export const raw = (): unknown => JSON.parse(RAW_TEXT);
export const compact = () => compactTree(raw(), 'v1', 1_000);
export const model = () => treeModel(compact());

export const WITCH = 1;
export const WITCH_START = 54447;
export const BLOOD_MAGE = 'Witch2';
export const BLOOD_MAGE_START = 59822;
export const PURE_ENERGY = 2254;
