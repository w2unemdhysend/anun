import type { Realm } from '../realm/realm';
import type { Cue } from './cues';
import { real } from './real';

/** Metres a second from which on somebody runs, and seconds between two sounds of the purse then and while they only stand and look around. */
const RUNS = 1.5;
const STRIDE = [0.27, 0.36] as const;
const FIDGET = [0.9, 1.7] as const;
/** Farther off than this nothing is heard of it, and it asks for no voice. */
const EARSHOT = 42;

/** Somebody runs over the roofs with a full purse and small bells on it. One hears where they are before one sees them. */
export class Purse {
  private next = 0;
  private x = 0;
  private z = 0;
  private at = 0;

  constructor(private readonly rnd: () => number = Math.random) {}

  hear(r: Pick<Realm, 'fate' | 'foes'>, me: { x: number; z: number }, now: number): Cue[] {
    const on = r.fate?.now.event;
    const f = on?.what === 'runner' ? r.foes.find((q) => q.id === on.id) : undefined;
    if (!f || f.hp <= 0) return [];
    if (now < this.next) return [];
    const speed = Math.hypot(f.x - this.x, f.z - this.z) / Math.max(0.05, now - this.at);
    [this.x, this.z, this.at] = [f.x, f.z, now];
    const [a, b] = speed > RUNS ? STRIDE : FIDGET;
    this.next = now + a + (b - a) * this.rnd();
    if (Math.hypot(f.x - me.x, f.z - me.z) > EARSHOT) return [];
    // Never quite gone, or one would look for it in the wrong place.
    return [{ id: 'ember', x: f.x, z: f.z, gain: 0.9, floor: 0.3, rate: 1.3, must: true, clear: true, kind: null, real: real(0, { name: 'purse', gain: speed > RUNS ? 3 : 1.8 }) }];
  }
}
