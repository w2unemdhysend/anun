import type { Tier } from '../../../perf/tiers';
import { covered } from '../world/beyond';
import { landAt } from '../world/biomes/registry';
import { cellAt, floorAt } from '../world/ground';
import { CELL, FLOOR, type Place } from '../world/plan';

/**
 * The echo of a place. It is worked out, not recorded: a few early answers of the walls, and a tail of noise whose low, middle
 * and high part die away each at a speed of its own. Which one is heard depends on the land and on what is really around the hero.
 */
export type SpaceId = 'way' | 'crypt' | 'cathedral' | 'foundry' | 'cave' | 'wood' | 'city' | 'open' | 'sky';
export interface Space {
  id: SpaceId;
  /** Seconds until nothing is left of it. */
  tail: number;
  /** How much of a sound that is near comes back. */
  wet: number;
}

/* ------------------------------------------------------------ which one */

/** Metres: from this height on a vault is one of a church. */
export const HIGH = 9;
const HIGHER = 12;
/** How far walls are looked for, and in what steps. */
const REACH = 26;
const STRIDE = 2;
const WAYS = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2), Math.sin((i / 8) * Math.PI * 2)] as const);

/** Metres to the walls, the mean of eight ways. */
export function breadth(p: Place, x: number, y: number, z: number): number {
  let sum = 0;
  for (const [dx, dz] of WAYS) {
    let d = STRIDE;
    while (d < REACH) {
      const c = cellAt(p, x + dx * d, z + dz * d);
      // What is higher than a head sends the sound back as well.
      if (c < 0 || floorAt(p, x + dx * d, z + dz * d) > y + 2.2) break;
      d += STRIDE;
    }
    sum += d;
  }
  return sum / WAYS.length;
}

/** What a hero at that point stands in. Null: in stone, or nowhere; then whatever was heard stays. */
export function spaceAt(p: Place, x: number, z: number): Space | null {
  const c = cellAt(p, x, z);
  if (c < 0) return null;
  const land = landAt(p, c % p.w, Math.floor(c / p.w));
  const y = floorAt(p, x, z);
  const wide = breadth(p, x, y, z);
  if (!covered(p, c)) {
    if (land.rim === 'abyss') return { id: 'sky', tail: 3.2, wet: 0.17 };
    if (land.kin === 'city') return { id: 'city', tail: 1.1, wet: wide > 15 ? 0.1 : 0.17 };
    if (land.kin === 'woods') return { id: 'wood', tail: 0.6, wet: 0.11 };
    return { id: 'open', tail: 0.7, wet: 0.045 };
  }
  const up = p.high[c]! - y;
  if (land.id === 'foundry') return up >= HIGH && wide >= 5 ? { id: 'foundry', tail: 2.6, wet: 0.2 } : { id: 'foundry', tail: 1.3, wet: 0.19 };
  // A vault that nobody has built: mushroom halls, tunnels through hills and ice.
  if (land.rim === 'cliff' || land.rim === 'grove') return up >= HIGH && wide >= 5 ? { id: 'cave', tail: 2.4, wet: 0.22 } : { id: 'cave', tail: 1.2, wet: 0.21 };
  if (up >= HIGH && wide >= 5) return up >= HIGHER ? { id: 'cathedral', tail: 3.9, wet: 0.21 } : { id: 'cathedral', tail: 2.8, wet: 0.2 };
  return up >= 6.8 || wide >= 7 ? { id: 'crypt', tail: 1.6, wet: 0.2 } : { id: 'way', tail: 0.8, wet: 0.19 };
}

/** Every space of a place that is worth getting ready, those that are met most first. Looked for at a few points only, for a new place may open in the middle of a walk; a corner that is missed is made when somebody comes to it. */
export function spacesOf(p: Place): Space[] {
  const met = new Map<string, { s: Space; n: number }>();
  const step = Math.max(1, Math.floor(p.kind.length / 220));
  for (let c = 0; c < p.kind.length; c += step) {
    if (p.kind[c] !== FLOOR) continue;
    const s = spaceAt(p, ((c % p.w) + 0.5) * CELL, (Math.floor(c / p.w) + 0.5) * CELL);
    if (!s) continue;
    const key = `${s.id}:${s.tail}`;
    const was = met.get(key);
    if (was) was.n++;
    else met.set(key, { s, n: 1 });
  }
  return [...met.values()].sort((a, b) => b.n - a.n).map(({ s }) => s);
}

/* ------------------------------------------------------------ what it sounds like */

interface Shape {
  /** Seconds before the tail begins, and how long it takes to be full. */
  late: number;
  grow: number;
  /** How long the low, the middle and the high part last against the whole, and how loud they are. */
  parts: readonly (readonly [long: number, gain: number])[];
  /** The first answers: seconds, loudness, and above how many Hz they have lost everything. */
  early: readonly (readonly [at: number, gain: number, hz: number])[];
  /** Iron that rings along: Hz, seconds, loudness. */
  ring?: readonly (readonly [hz: number, long: number, gain: number])[];
}
const SHAPES: Record<SpaceId, Shape> = {
  // Six metres of stone on either hand: it answers at once, dull, and is over.
  way: { late: 0.008, grow: 0.004, parts: [[1, 1], [0.75, 0.8], [0.3, 0.22]], early: [[0.009, 9, 2600], [0.017, 8, 2200], [0.026, 6, 1900], [0.034, 5, 1700]] },
  crypt: { late: 0.014, grow: 0.01, parts: [[1, 1], [0.85, 0.9], [0.4, 0.3]], early: [[0.013, 8, 3400], [0.024, 7, 3000], [0.037, 5, 2600], [0.051, 4, 2200]] },
  cathedral: { late: 0.034, grow: 0.06, parts: [[1, 0.9], [0.92, 1], [0.42, 0.42]], early: [[0.029, 7, 5200], [0.047, 6, 4600], [0.071, 5, 4000], [0.098, 4, 3400]] },
  foundry: { late: 0.018, grow: 0.012, parts: [[0.8, 0.7], [0.8, 0.9], [0.5, 0.6]], early: [[0.015, 8, 6500], [0.028, 7, 6500], [0.041, 6, 6000], [0.063, 5, 5500]], ring: [[287, 1, 0.055], [463, 0.8, 0.05], [741, 0.62, 0.042], [1129, 0.5, 0.034], [1868, 0.36, 0.025], [2710, 0.25, 0.018]] },
  // No two walls stand at the same distance, and water has rounded all of them.
  cave: { late: 0.02, grow: 0.03, parts: [[1, 1.15], [0.8, 0.9], [0.28, 0.2]], early: [[0.019, 7, 2600], [0.043, 6, 2200], [0.058, 4, 2000], [0.092, 5, 1700], [0.131, 3, 1500]] },
  // Trunks: many small answers from everywhere, and leaves that swallow the rest.
  wood: { late: 0.03, grow: 0.05, parts: [[0.6, 0.4], [1, 0.9], [0.6, 0.35]], early: [[0.016, 4, 3800], [0.027, 5, 3200], [0.041, 4, 3000], [0.056, 5, 2700], [0.073, 3, 2500], [0.097, 3, 2200]] },
  // House fronts across a street throw a clap back whole.
  city: { late: 0.03, grow: 0.02, parts: [[0.8, 0.6], [1, 0.8], [0.6, 0.4]], early: [[0.038, 12, 4600], [0.071, 9, 3900], [0.104, 7, 3300], [0.151, 4, 2700]] },
  // Something very far away, once.
  open: { late: 0.12, grow: 0.12, parts: [[1, 0.5], [0.8, 0.6], [0.3, 0.1]], early: [[0.236, 5, 1500], [0.41, 3, 1000]] },
  // Nothing stands there. What comes back has been under way for long and has left its weight behind.
  sky: { late: 0.09, grow: 0.34, parts: [[0.6, 0.25], [1, 1], [0.7, 0.55]], early: [[0.21, 2, 2600]] },
};

/** So many samples are worked out before the picture may go on: well under a millisecond. */
const SLICE = 4096;
/** Where the parts meet, and below which nothing comes back: a low rumble in a tail only covers what is heard. */
const [LOW, MID, TOP] = [110, 420, 2600] as const;
/** The whole of it in loudness: what is sent in comes out as loud as it was, times `wet`. */
const DB60 = Math.log(1000);

/** The answer of a space, in slices. Two channels that know nothing of each other, so it comes from all around. */
export function* forge(id: SpaceId, tail: number, rate: number): Generator<void, [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>]> {
  const s = SHAPES[id];
  const last = Math.max(...s.early.map(([at]) => at)) + 0.05;
  const n = Math.ceil(Math.max(tail, last) * rate);
  const out: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] = [new Float32Array(n), new Float32Array(n)];
  const late = Math.round(s.late * rate);
  const [k0, k1, k2] = [LOW, MID, TOP].map((hz) => 1 - Math.exp((-2 * Math.PI * hz) / rate)) as [number, number, number];
  const falls = s.parts.map(([long]) => Math.exp(-DB60 / (long * tail * rate)));
  // Low noise is weaker than high noise by nature, because its part is narrower.
  const even = [3.4, 1.5, 0.75];
  let power = 0;
  for (let ch = 0; ch < 2; ch++) {
    const d = out[ch]!;
    let seed = (id.length * 7919 + id.charCodeAt(0) * 104729 + ch * 1299709) | 1;
    let [a, b, c] = [0, 0, 0];
    const now = s.parts.map(([, gain], i) => gain * even[i]!);
    let tone = 0;
    for (let i = late; i < n; i++) {
      seed = Math.imul(seed ^ (seed << 13), 1);
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const v = seed / 2147483648;
      a += (v - a) * k0;
      b += (v - b) * k1;
      c += (v - c) * k2;
      const at = i - late;
      const up = at < s.grow * rate ? at / (s.grow * rate) : 1;
      const w = up * ((b - a) * now[0]! + (c - b) * now[1]! + (v - c) * now[2]!);
      d[i] = w;
      tone += w * w;
      now[0]! *= falls[0]!;
      now[1]! *= falls[1]!;
      now[2]! *= falls[2]!;
      if (i % SLICE === 0) yield;
    }
    // The early answers and the iron are measured against the tail, so they are put in after it.
    const unit = Math.sqrt(tone / rate) * 1.6;
    for (const [hz, long, gain] of s.ring ?? []) {
      const [w, fall] = [(2 * Math.PI * hz * (1 + ch * 0.0013)) / rate, Math.exp(-DB60 / (long * tail * rate))];
      let g = gain * unit * 22;
      for (let i = late; i < n; i++, g *= fall) {
        d[i]! += Math.sin(i * w + ch * 1.7) * g * Math.min(1, (i - late) / (0.004 * rate));
        if (i % SLICE === 0) yield;
      }
    }
    for (const [j, [at, gain, hz]] of s.early.entries()) {
      // Never at the same moment in both ears: left and right are nearer to different walls.
      const from = Math.round(at * (1 + (ch ? 0.055 : -0.03) * (j % 2 ? -1 : 1)) * rate);
      const soft = Math.exp((-2 * Math.PI * hz) / rate);
      let g = gain * unit * 0.42 * (ch === j % 2 ? 1 : 0.72);
      for (let i = from; i < Math.min(n, from + 400); i++, g *= soft) d[i]! += g * (1 - soft) * 9;
    }
    // It ends in silence, not at a cut.
    const end = Math.round(0.02 * rate);
    for (let i = 0; i < end; i++) d[n - 1 - i]! *= i / end;
    for (let i = 0; i < n; i++) {
      power += d[i]! * d[i]!;
      if (i % SLICE === 0) yield;
    }
  }
  const by = 1 / Math.sqrt(power / 2);
  for (const d of out)
    for (let i = 0; i < n; i++) {
      d[i]! *= by;
      if (i % SLICE === 0) yield;
    }
  return out;
}
/** The same at once. */
export function impulse(id: SpaceId, tail: number, rate: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const f = forge(id, tail, rate);
  for (;;) {
    const s = f.next();
    if (s.done) return s.value;
  }
}

/* ------------------------------------------------------------ hearing it */

/** The longest tail on each step of the settings. A long one costs what a dozen voices cost. */
export const LONGEST: Record<Tier, number> = { lite: 0, low: 1.1, balanced: 2.2, high: 3, ultra: 4 };
/** Seconds: how long somebody has to be there before the echo changes, how long it takes, and when the old one is taken away. */
const STAY = 0.35;
const CROSS = 0.9;
const GONE = 1.5;
/** So many rooms are kept ready. A long one is a few megabytes. */
const KEPT = 6;
/** Milliseconds of one picture that may go into working one out. */
const WORK = 2;

interface Slot {
  key: string;
  verb: ConvolverNode;
  send: GainNode;
  out: GainNode;
}
const keyOf = (s: Space, cap: number): string => `${s.id}:${Math.min(s.tail, cap)}`;

/**
 * Plays it. Never more than two rooms are at work: the one that somebody leaves, and the one that they enter. To hand an answer to
 * a convolver takes the browser up to forty milliseconds, so that is done once for every room of a place while the place opens, and
 * the rooms wait unplugged, where they cost nothing.
 */
export class Echo {
  readonly in: GainNode;
  private on: Slot | null = null;
  private going: Slot | null = null;
  private goneAt = 0;
  private want = '';
  private since = 0;
  private wet = 0;
  private readonly made = new Map<string, Slot>();
  private readonly due: { key: string; id: SpaceId; tail: number }[] = [];
  private busy = false;
  private gone = false;

  constructor(
    private readonly ctx: AudioContext,
    private readonly to: AudioNode,
  ) {
    this.in = ctx.createGain();
    // The place answers to the sound, not to where it comes from. One channel in is half of the work.
    this.in.channelCount = 1;
    this.in.channelCountMode = 'explicit';
  }

  /** How many rooms are heard at this moment. */
  get rooms(): number {
    return (this.on ? 1 : 0) + (this.going ? 1 : 0);
  }

  /** Which rooms will be met here. They are made one after the other, a little with every picture. */
  expect(list: readonly Space[], tier: Tier): void {
    const cap = LONGEST[tier];
    if (!cap || this.gone) return;
    for (const s of list.slice(0, KEPT)) this.order(s, cap);
  }

  tell(s: Space | null, tier: Tier): void {
    if (this.gone) return;
    const t = this.ctx.currentTime;
    if (this.going && t >= this.goneAt) this.drop();
    const cap = LONGEST[tier];
    if (!cap) {
      this.want = '';
      if (this.on) this.leave(t);
      return;
    }
    if (!s) return;
    const key = keyOf(s, cap);
    if (key !== this.want) {
      this.want = key;
      this.since = t;
    }
    if (this.on?.key === key) {
      if (Math.abs(s.wet - this.wet) > 0.01) this.on.send.gain.setTargetAtTime((this.wet = s.wet), t, 0.3);
      return;
    }
    if (this.on && t - this.since < STAY) return;
    const made = this.made.get(key);
    if (!made) this.order(s, cap, true);
    else if (!this.going) this.enter(made, s.wet, t);
  }

  dispose(): void {
    this.gone = true;
    for (const s of [this.on, this.going]) if (s) this.unplug(s);
    this.on = this.going = null;
    this.made.clear();
    this.due.length = 0;
    this.in.disconnect();
  }

  private enter(s: Slot, wet: number, t: number): void {
    const { send, verb, out } = s;
    this.in.connect(send).connect(verb).connect(out).connect(this.to);
    if (this.on) this.leave(t);
    for (const g of [send.gain, out.gain]) {
      g.cancelScheduledValues(t);
      g.setValueAtTime(0, t);
    }
    send.gain.linearRampToValueAtTime(wet, t + CROSS);
    // A room that was unplugged may have the end of an old sound in it. It comes in as softly as the room does.
    out.gain.linearRampToValueAtTime(1, t + CROSS);
    this.wet = wet;
    this.on = s;
  }

  /** What has been said in the old room rings out there, while nothing new gets in. */
  private leave(t: number): void {
    const s = this.on!;
    if (this.going) this.drop();
    this.on = null;
    this.going = s;
    this.goneAt = t + GONE;
    s.send.gain.cancelScheduledValues(t);
    s.send.gain.setTargetAtTime(0, t, CROSS / 4);
    s.out.gain.setTargetAtTime(0, t + CROSS * 0.7, 0.15);
  }

  private drop(): void {
    if (this.going) this.unplug(this.going);
    this.going = null;
  }

  private unplug({ verb, send, out }: Slot): void {
    this.in.disconnect(send);
    for (const n of [send, verb, out]) n.disconnect();
  }

  private order(s: Space, cap: number, first = false): void {
    const key = keyOf(s, cap);
    const at = this.due.findIndex((d) => d.key === key);
    if (this.made.has(key) || (at >= 0 && !first)) return;
    if (at > 0) this.due.splice(at, 1);
    // The one at the head is being made just now.
    if (at !== 0) this.due.splice(first && this.busy ? 1 : first ? 0 : this.due.length, 0, { key, id: s.id, tail: Math.min(s.tail, cap) });
    if (!this.busy) void this.make();
  }

  /** One at a time, and with room for the picture in between. */
  private async make(): Promise<void> {
    this.busy = true;
    const { ctx } = this;
    for (let job = this.due[0]; job; job = this.due[0]) {
      const work = forge(job.id, job.tail, ctx.sampleRate);
      for (let s = work.next(); ; s = work.next()) {
        const from = performance.now();
        while (!s.done && performance.now() - from < WORK) s = work.next();
        if (this.gone) return;
        if (s.done) {
          this.keep(job.key, s.value);
          break;
        }
        await new Promise((go) => setTimeout(go, 8));
      }
      this.due.shift();
      await new Promise((go) => setTimeout(go, 30));
      if (this.gone) return;
    }
    this.busy = false;
  }

  private keep(key: string, data: readonly Float32Array<ArrayBuffer>[]): void {
    const { ctx } = this;
    const b = ctx.createBuffer(2, data[0]!.length, ctx.sampleRate);
    data.forEach((d, ch) => b.copyToChannel(d, ch));
    const verb = ctx.createConvolver();
    verb.normalize = false;
    verb.buffer = b;
    const send = ctx.createGain();
    send.channelCount = 1;
    send.channelCountMode = 'explicit';
    this.made.set(key, { key, verb, send, out: ctx.createGain() });
    for (const old of this.made.keys()) if (this.made.size > KEPT && old !== key && old !== this.on?.key && old !== this.going?.key) this.made.delete(old);
  }
}
