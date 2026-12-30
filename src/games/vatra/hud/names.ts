import type { Affix } from '../enemies/champions';
import { hall } from '../words/now';
import type { BiomeId } from '../world/plan';

export const biomeName = (id: BiomeId): string => hall.value.biomes[id];
export const affix = (id: Affix): string => hall.value.affixes[id];
