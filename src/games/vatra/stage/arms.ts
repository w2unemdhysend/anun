import type { PathId } from '../classes/paths';
import type { ClassId } from '../player/classes';

/** What a hero holds is a model of its own: the plain one, one for each of the two paths, and one for those who have gone far. */
export type Arm = `${ClassId}-arm` | `${ClassId}-arm-${PathId | 'high'}` | 'warrior-arm-blade';
/** From this level on, or from the second time around, a hero holds the last of the four. */
export const FAR = 20;
export const armOf = (cls: ClassId, path: PathId | null = null, level = 1, loop = 0): Arm => (level >= FAR || loop > 0 ? `${cls}-arm-high` : path ? `${cls}-arm-${path}` : `${cls}-arm`);

/** The line that cuts, in the space of the weapon: aside, along the shaft, ahead; from its root to its tip. */
export type Edge = readonly [number, number, number, number, number, number];
const EDGES: Record<ClassId, Edge> = {
  warrior: [0, 0.3, 0, 0, 0.92, 0], warlock: [0, 0.25, 0, 0, 0.8, 0], ranger: [0, -0.6, 0.12, 0, 0.6, 0.12], cleric: [0, 0.3, 0, 0, 0.98, 0],
  gravimancer: [0, 0.2, 0, 0, 0.76, 0], reaper: [-0.05, 1.02, 0, -0.84, 0.52, 0], weaver: [0, 0.3, 0, 0, 1.0, 0], artificer: [0, 0.1, 0, 0, 0.72, 0],
};
const OWN: { [K in Arm]?: Edge } = {
  'warrior-arm-titan': [0, 0.3, 0, 0, 1.04, 0], 'warrior-arm-blade': [0, 0.3, 0, 0, 1.36, 0], 'gravimancer-arm-chronoblade': [0, 0.42, 0, 0.125, 1.25, 0], 'warlock-arm-infernalist': [0, 0.25, 0, 0, 0.74, 0],
};
export const edgeOf = (arm: Arm, cls: ClassId): Edge => OWN[arm] ?? EDGES[cls];
