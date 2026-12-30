import type { Realm } from '../realm/realm';
import type { Spot } from '../world/plan';
import type { Cast } from './cast';
import type { Fx } from './fx';
import type { Rgb } from './signs';
import type { Stage } from './stage';

/** What the stone of a place can do beside standing there: brush and pods wither, caps spring back. */
export interface Living {
  world: number;
  wither(what: 'brush' | 'pod', i: number, gone: boolean): void;
  bounce(i: number): void;
}

/** What everybody who draws needs to know about this one picture. There is one of it, and its numbers change. */
export interface Scene {
  readonly stage: Stage & Partial<Living>;
  readonly fx: Fx;
  readonly cast: Cast;
  r: Realm;
  /** Who sits here. */
  me: number;
  /** Whose health stands at the top of the page: over that head only the signs are drawn. -1: nobody's. */
  top: number;
  /** Seconds since the start, and the time of the realm between its last two steps. */
  clock: number;
  time: number;
  dt: number;
  alpha: number;
  /** True eleven times a second: the moment to let something new fly. */
  tick: boolean;
  /** Nothing flashes. */
  calm: boolean;
  /** 1 from above, 0 behind the shoulder, and where the eye is. */
  above: number;
  eye: Spot;
  /** The device can afford more than the outline of things. */
  rich: boolean;
  /** How high the ground is, 99 where there is none. */
  under(x: number, z: number): number;
  near(q: { x: number; z: number }, far?: number): boolean;
  /** Light for a moment. */
  flash(at: Spot, reach: number, hue: Rgb, power: number, life?: number): void;
  /** Shakes the picture, the less the farther away it is. */
  quake(at: { x: number; z: number }, much: number): void;
}
