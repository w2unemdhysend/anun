import { Vector3, type PerspectiveCamera } from 'three';
import type { Uniforms } from './shared';

/** Everything that is different from above and from behind the shoulder. All of it hangs on one number, so nothing can run ahead of the rest. */
export interface View {
  /** How far everything beyond the walls has sunk into the dark. 0 none of it, 1 all of it. */
  mask: number;
  /** How much of what hangs over heads is there: vaults, crowns, roofs. */
  cutaway: number;
  /** Where the next blow goes: a ring on the ground from above, a mark in the middle of the picture from behind the shoulder. */
  ring: number;
  reticle: number;
  /** What the camera sees, in metres. */
  near: number;
  far: number;
  /** From above the air is clear farther out, and never as thick. */
  clear: number;
  thin: number;
  /** Half the width of the ground the sun's shadows are drawn for, and how far in front of the hero its middle lies. */
  span: number;
  ahead: number;
}
const soft = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** `above`: 0 behind the shoulder, 1 up there (Eye.above). `far`: how far the tier draws. `behind`: how much of the eye is in a wall or beyond it (camera/cutaway.ts). */
export function viewOf(above: number, far: number, out = {} as View, behind = 0): View {
  // From inside of a wall there is nothing to be seen but the room of the hero.
  out.mask = Math.max(soft(0.18, 0.95, above), behind);
  // The eye flies through the vault, so that has to be gone early.
  out.cutaway = Math.min(1 - soft(0.04, 0.72, above), 1 - behind);
  out.ring = soft(0.3, 0.8, above);
  out.reticle = 1 - soft(0.3, 0.8, above);
  out.near = 0.08 * 50 ** above;
  out.far = mix(far + 24, 96, above);
  out.clear = mix(0, 11, above);
  out.thin = mix(1, 0.5, above);
  out.span = mix(22, 25, above);
  out.ahead = mix(13, 0, above);
  return out;
}

type Three = [number, number, number];
/** #050507 before the curve of film (TONE in stage/glsl.ts), and how much that multiplies everything by. */
const DEEP: Three = [0.009585, 0.009578, 0.012075];
const FILM = 1.85;
/** The colour of nothing. Every land is exposed in its own way, and the dark has to look the same in all of them. */
export function voidOf(gain: readonly number[], expose: number, out: Three): Three {
  for (const i of [0, 1, 2] as const) out[i] = DEEP[i] / (FILM * gain[i]! * expose);
  return out;
}

/** Keeps the numbers of the shaders and the camera together while the eye goes from one place to the other. */
export class CameraMask {
  readonly view: View;
  private readonly dark: Three = [0, 0, 0];
  private readonly gain: Three = [1, 1, 1];

  constructor(
    private readonly u: Uniforms,
    private readonly far: number,
  ) {
    this.view = viewOf(1, far);
  }
  follow(above: number, camera?: PerspectiveCamera, behind = 0): View {
    const { u } = this;
    const v = viewOf(above, this.far, this.view, behind);
    u.uIso!.value = above;
    u.uIsoMaskWeight!.value = v.mask;
    u.uCutawayAlpha!.value = v.cutaway;
    if (camera) [camera.near, camera.far] = [v.near, v.far];
    return v;
  }
  /** When the land has changed, and with it how its light is exposed. */
  shade(gain: Vector3, expose: number): void {
    gain.toArray(this.gain);
    const c = voidOf(this.gain, expose, this.dark);
    (this.u.uVoid!.value as Vector3).set(c[0], c[1], c[2]);
  }
}
