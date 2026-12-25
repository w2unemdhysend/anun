import { Vector3, type Camera, type InstancedBufferAttribute, type Mesh } from 'three';
import type { Oval } from './furniture';
import { dice } from './meadow';
import { reach, rimOf } from './outline';
import type { Shore } from './shore';

/**
 * Where lily pads lie. They keep together in groups, a large one with smaller ones around it, but no two of them touch, and
 * none lies on the raft, under a lantern, in the reeds or behind a painted boat. Nor is one cut in half by the side of the
 * raft that stands in front of it, or by the edge of the picture: that one is not shown.
 */

export interface Lily {
  x: number;
  z: number;
  r: number;
  /** Which way its notch is open. */
  turn: number;
  bloom: boolean;
}
/** The water around a raft: how wide its rail is, where the painted boats begin, and what else needs room. */
export interface Water {
  oval: Oval;
  wide: number;
  shore: Pick<Shore, 'x' | 'z'> | null;
  keep: readonly { x: number; z: number; r: number }[];
}

/** Water between two pads, between a pad and the raft, and between a pad and the boats. */
export const GAP = 0.07;
const [RAFT, BOATS] = [0.16, 0.42];

/** How far the top of the raft is above the water. */
const HIGH = 0.75;
/** Where a thing on the water is seen at the height of the raft's top, and how much smaller. The player looks down from about here at a table of this size. */
export function above({ x, z }: Oval, px: number, pz: number): [x: number, z: number, k: number] {
  const tall = x < z * 0.93;
  const up = (tall ? 6.1 : 2.45) * z;
  const eye = (tall ? 0.89 : 1.1) * up;
  const k = 1 / (1 + HIGH / (up - HIGH));
  return [px * k, eye + (pz - eye) * k, k];
}

/** Whether there is room for a pad. */
export function fits({ oval, wide, shore, keep }: Water, x: number, z: number, r: number): boolean {
  const off = (px: number, pz: number, far: number): boolean => rimOf(oval.form ?? 'oval', px / (oval.x + wide + far), pz / (oval.z + wide + far)) >= 1;
  const [ax, az, k] = above(oval, x, z);
  if (!off(x, z, r + RAFT) || !off(ax, az, r * k + 0.05)) return false;
  // Painted things stand behind the table and a little way round its sides, but not in front of the player.
  if (shore && Math.atan2(Math.abs(x) - r, r - z) < 1.95 && Math.hypot(x / (shore.x - r - BOATS), z / (shore.z - r - BOATS)) > 1) return false;
  return keep.every((k) => Math.hypot(x - k.x, z - k.z) >= r + k.r);
}

/** Groups: in which direction, and how far out. The far ones are for wide screens, the ones in front for tall ones. */
const GROUPS = [[2.42, 1.35], [-2.5, 1.25], [0.62, 1.5], [-0.92, 1.3], [3.05, 1.6], [-1.85, 1.2], [1.95, 2.1], [-0.3, 1.7], [1.1, 1.9], [2.75, 3.6], [0.35, 3.8], [-2.75, 3.7]] as const;
/** The sizes in a group. */
const SIZES = [0.8, 0.52, 0.64, 0.4, 0.34, 0.46] as const;

export function lilies(water: Water, count: number, seed = 7): Lily[] {
  const rnd = dice(seed);
  const out: Lily[] = [];
  const { oval } = water;
  // First the large ones of every group, then the smaller ones into what is left.
  for (const [round, size] of SIZES.entries()) {
    for (const [group, [a, far]] of GROUPS.entries()) {
      // Not every group is as large as the next.
      if (out.length >= count || (round > 2 && (group + round) % 3 === 0)) continue;
      const k = reach(oval.form ?? 'oval', a);
      const [cx, cz] = [Math.cos(a) * k * oval.x + Math.cos(a) * (far + water.wide), Math.sin(a) * k * oval.z + Math.sin(a) * (far + water.wide)];
      const r = size * (0.9 + 0.2 * rnd());
      let best: Lily | null = null;
      let near = 1.5 + round * 0.25;
      for (let i = 0; i < 60; i++) {
        const [t, d] = [rnd() * 6.2832, near * Math.sqrt(rnd())];
        const [x, z] = [cx + Math.cos(t) * d, cz + Math.sin(t) * d];
        if (d >= near || !fits(water, x, z, r) || out.some((l) => Math.hypot(l.x - x, l.z - z) < l.r + r + GAP)) continue;
        [near, best] = [d, { x, z, r, turn: rnd() * 6.2832, bloom: false }];
      }
      if (!best) continue;
      best.bloom = r > 0.45 && (out.length * 5) % 7 < 2;
      out.push(best);
    }
  }
  return out;
}

const AT = new Vector3();
/** Whether all of a round thing that lies at height `y` is in the picture. */
export function lie(cam: Camera, x: number, y: number, z: number, r: number): boolean {
  for (let i = 0; i < 12; i++) {
    AT.set(x + Math.cos(i * 0.5236) * r, y, z + Math.sin(i * 0.5236) * r).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
    if (Math.abs(AT.x) > 1 || Math.abs(AT.y) > 1 || Math.abs(AT.z) > 1) return false;
  }
  return true;
}

/**
 * Takes the pads out of the picture that its edge would cut. `at` are the numbers of every copy, and the pad each belongs to.
 * It looks again when the picture has another shape or the camera has really gone somewhere else, not when it only breathes.
 */
export function framed(mesh: Mesh, pads: readonly Lily[], y: number): Mesh {
  const a = mesh.geometry.getAttribute('iAt') as InstancedBufferAttribute;
  const home = Float32Array.from(a.array);
  const from = new Vector3(Infinity, 0, 0);
  const shape = new Float32Array(16);
  mesh.onBeforeRender = (_, __, cam) => {
    const same = cam.position.distanceToSquared(from) < 0.36 && cam.projectionMatrix.elements.every((v, i) => Math.abs(v - shape[i]!) < 1e-3);
    if (same) return;
    from.copy(cam.position);
    shape.set(cam.projectionMatrix.elements);
    pads.forEach((l, i) => {
      if (i * 4 < home.length) a.setX(i, lie(cam, l.x, y, l.z, l.r) ? home[i * 4]! : 999);
    });
    a.needsUpdate = true;
  };
  return mesh;
}
