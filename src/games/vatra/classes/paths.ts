import type { ClassId } from '../player/classes';

/** The two ways a class can go on from the middle of a run. */
export const PATHS = {
  titan: 'warrior', forgemaster: 'warrior',
  infernalist: 'warlock', plagueweaver: 'warlock',
  deadeye: 'ranger', windrunner: 'ranger',
  inquisitor: 'cleric', zealot: 'cleric',
  archon: 'weaver', cryoarchitect: 'weaver',
  swarm: 'artificer', striker: 'artificer',
  singularity: 'gravimancer', chronoblade: 'gravimancer',
  whirl: 'reaper', collector: 'reaper',
} as const satisfies Record<string, ClassId>;
export type PathId = keyof typeof PATHS;
export const PATH_IDS = Object.keys(PATHS) as PathId[];
export const pathsOf = (cls: ClassId): [PathId, PathId] => PATH_IDS.filter((p) => PATHS[p] === cls) as [PathId, PathId];
export const isPath = (v: unknown): v is PathId => typeof v === 'string' && Object.hasOwn(PATHS, v);
/** From this level on the stone with the two ways stands there, or as soon as the keeper of the middle has fallen. */
export const PATH_LEVEL = 10;
