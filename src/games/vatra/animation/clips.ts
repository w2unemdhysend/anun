import type { Pose } from '../stage/poses';
import { AT, CHEST, GRIP, HEAD, HELD, HIPS, HOLD, LIFT, LONG, nearer, pack, row, TOES, whole, type Row } from './pack';

/** One movement from its beginning to its end, looked up instead of worked out: `n` poses one after the other. */
export interface Clip {
  readonly n: number;
  readonly loop: boolean;
  readonly data: Float32Array;
}

/**
 * A blow comes out of the ground: first the hips turn, then the chest, then the arms, and what they hold comes last.
 * So parts of a pose are taken from a little later (hips) or a little earlier (weapon) in the same movement. In parts of the whole.
 */
export interface Lead {
  hips: number;
  chest: number;
  head: number;
  held: number;
}
const EVEN: Lead = { hips: 0, chest: 0, head: 0, held: 0 };

const scratch = row();
/** Works a movement out once. `soft`: how often the poses are evened out, so that no speed changes at once. */
export function bake(make: (t: number) => Pose, n: number, loop = false, lead: Lead = EVEN, soft = 1): Clip {
  const data = new Float32Array(n * LONG);
  const last = loop ? n : n - 1;
  const held = row();
  const from = (t: number, a: number, b: number, o: number): void => {
    const q = loop ? ((t % 1) + 1) % 1 : Math.max(0, Math.min(1, t));
    pack(make(q), scratch);
    for (let i = a; i < b; i++) data[o + i] = scratch[i]!;
  };
  for (let f = 0; f < n; f++) {
    const t = f / last;
    const o = f * LONG;
    from(t, 0, LONG, o);
    if (lead.hips) from(t + lead.hips, HIPS, CHEST, o);
    if (lead.chest) from(t + lead.chest, CHEST, HEAD, o);
    if (lead.head) from(t + lead.head, HEAD, HEAD + 3, o);
    if (lead.held) from(t - lead.held, HELD, HELD + 4, o);
  }
  // Both signs of a turn mean the same, but not halfway between them.
  for (let f = 0; f < n; f++) {
    for (let i = 0; i < LONG; i++) held[i] = data[(f ? f - 1 : 0) * LONG + i]!;
    nearer(data, held, f * LONG);
  }
  const before = new Float32Array(data.length);
  for (let k = 0; k < soft; k++) {
    before.set(data);
    for (let f = 0; f < n; f++) {
      const [a, b] = loop ? [(f + n - 1) % n, (f + 1) % n] : [Math.max(0, f - 1), Math.min(n - 1, f + 1)];
      for (let i = LIFT; i < LONG; i++) data[f * LONG + i] = before[a * LONG + i]! * 0.25 + before[f * LONG + i]! * 0.5 + before[b * LONG + i]! * 0.25;
    }
  }
  // A hand lets go and takes hold at once in a pose that is written down. Here it takes some time, however long the whole movement is.
  for (let k = 0; k < HANDS; k++)
    for (const i of [HOLD, GRIP]) {
      for (let f = 0; f < n; f++) before[f] = data[f * LONG + i]!;
      for (let f = 0; f < n; f++) {
        const [a, b] = loop ? [(f + n - 1) % n, (f + 1) % n] : [Math.max(0, f - 1), Math.min(n - 1, f + 1)];
        data[f * LONG + i] = before[a]! * 0.25 + before[f]! * 0.5 + before[b]! * 0.25;
      }
    }
  return { n, loop, data };
}
const HANDS = 14;

/** The pose at t, 0 to 1. */
export function sample(c: Clip, t: number, out: Row): Row {
  const { n, data } = c;
  let q = c.loop ? (((t % 1) + 1) % 1) * n : Math.max(0, Math.min(1, t)) * (n - 1);
  if (q >= n) q = 0;
  const a = Math.floor(q);
  const b = a + 1 < n ? a + 1 : c.loop ? 0 : a;
  const k = q - a;
  const [ao, bo] = [a * LONG, b * LONG];
  let d = 0;
  if (b === 0) for (let i = HELD; i < HELD + 4; i++) d += data[ao + i]! * data[bo + i]!;
  for (let i = 0; i < LONG; i++) {
    const p = data[ao + i]!;
    out[i] = p + (data[bo + i]! - p) * k;
  }
  if (d < 0) for (let i = HELD; i < HELD + 4; i++) out[i] = data[ao + i]! * (1 - k) - data[bo + i]! * k;
  whole(out);
  return out;
}

const clips = new Map<string, Clip>();
/** A movement is worked out when somebody needs it for the first time. */
export function clip(key: string, make: () => Clip): Clip {
  let c = clips.get(key);
  if (!c) clips.set(key, (c = make()));
  return c;
}
/** What comes from the hand and what from the feet: the channels a walk replaces while somebody strikes. */
export const LEGS: readonly [number, number][] = [[LIFT, LIFT + 1], [TOES, TOES + 2]];
export const ARMS: readonly [number, number][] = [[AT, LONG]];
