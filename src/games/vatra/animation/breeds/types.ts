import type { Foe } from '../../realm/types';
import type { Doing, Joint } from '../../stage/poses';
import type { Pose } from '../../stage/posing';
import type { Around } from '../drive';
import { SOUND, type Manner } from '../gait';
import type { Mover } from '../mover';
import type { Size } from '../skeleton';

/** How each kind walks, and how it carries itself. The dead are not in good health. */
export interface Bearing extends Manner {
  /** How much it leans when it walks and when it runs, degrees. */
  lean: number;
  /** It has no legs to walk with: it floats or crawls, and its own movement is all there is. */
  floats: boolean;
  /** How far one of its kind may differ from the other: 1 for the common dead, less for those who are whole. */
  odd: number;
  /** How far and how quickly the head turns to whoever it hunts. Degrees, and how stiff. */
  looks: number;
  quick: number;
  /** How a blow moves it: 1 a man, less for whoever is heavy. */
  soft: number;
  /** How it ends: its bones fall apart, or it goes down in one piece. */
  ends: 'apart' | 'whole';
}
/** What the common dead have in common. */
export const DEAD: Bearing = { ...SOUND, lean: 0, floats: false, odd: 1, looks: 48, quick: 6, soft: 1, ends: 'apart' };

/** All the picture has to know about one kind of foe that has a file of its own in here. */
export interface Breed {
  /** How much larger than it was built. Times the height of the body this gives FOES[kind].h. */
  size: number;
  /** Where a body with two arms and two legs differs from that of a man. */
  built?: Partial<Size>;
  bearing: Bearing;
  /** Something is in its right hand, and a shield on its left arm. */
  holds?: boolean;
  shield?: boolean;
  /** How it stands, walks and strikes. A beast needs only the standing one (for whoever asks before it has moved). */
  pose(d: Doing): Pose;
  /** A body that is no human one works out its joints by itself. One of these is made for every foe. */
  beast?: () => Beast;
  /** How many of ten wear each numbered part of the model, see stage/wear.ts. */
  wears?: readonly number[];
  /**
   * Called for every picture right after the joints have been worked out, before cloth and before it is drawn: moves joints of `m.joints` or writes further
   * ones (s1, t1 ...), for whatever hangs in the air around a body or lies in its hands. Has to be cheap, and does not add up from picture to picture.
   */
  after?(m: Mover, f: Foe, dt: number): void;
  /**
   * A body whose skin is one piece may not fly apart when it dies: the skin would be drawn out between the pieces. It falls by bones of its own (beast-fall.ts).
   * `names` and `world`: every joint of the model and how it stands in the world. `throwAt`: how fast each point is thrown. `frozen`: it topples over like a statue.
   */
  falls?(names: readonly Joint[], world: readonly (readonly number[])[], throwAt: (i: number, x: number, y: number, z: number) => readonly [number, number, number], size: number, frozen: boolean): Falling;
}
/** Somebody who falls: stage/cast.ts lets it go on and draws `out`. */
export interface Falling {
  readonly out: (readonly number[])[];
  /** Seconds it has lain still. */
  still: number;
  step(dt: number, under: (x: number, z: number) => number): void;
  shift(x: number, y: number, z: number): void;
}
export interface Beast {
  /**
   * Called for every picture instead of `driveFoe`. Writes the joints of its model into `m.joints` (in the space of the body: y up, it looks to +z,
   * metres, twelve numbers each as in skeleton.ts), and moves `m.high`, `m.yaw`. `m.place(...)` does the first half of that. `far`: nobody sees it closely.
   */
  drive(m: Mover, f: Foe, x: number, y: number, z: number, dt: number, far: boolean, slow: number, around: Around): void;
  /** The world has been moved: what it knows of places goes along. Whoever finds that out by itself has none. */
  shift?(x: number, y: number, z: number): void;
}
