import type { Work, Zone } from '../realm/types';
import type { Joints } from './cast';
import { PLAIN, SELF, type Hue } from './figures';
import { BEAM, CHIP, MARK, SPRITE } from './glsl-fx';
import { laid } from './habits';
import type { Scene } from './scene';
import { GLOW, HUE, type Rgb } from './signs';

const { PI, sin, cos, min, max, sqrt, random, floor } = Math;
const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const STEAM: Rgb = [0.215, 0.235, 0.25];
const SPORES: Rgb = [0.15, 0.135, 0.054];
const PULL: Rgb = [0.34, 0.35, 0.43];
const STILL: Rgb = [0.52, 0.5, 0.44];
const ICE: Rgb = [0.17, 0.26, 0.32];
/** Seconds in which two beams that have met go up. */
export const RIFT = 1.1;
const soft = (t: number): number => t * t * (3 - 2 * t);
/** Always the same number for the same thing. */
const own = (a: number, b = 0): number => {
  const s = sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - floor(s);
};

/** A cloud of a few large billboards. They stand still around the middle and only what is in them moves. */
function cloud(n: Scene, x: number, y: number, z: number, r: number, hue: Rgb, alpha: number, seed: number, thick: number): void {
  const { fx } = n;
  const many = fx.caps.puffs;
  for (let i = 0; i < many; i++) {
    const a = i * 2.4 + seed;
    const d = i ? r * 0.62 * sqrt(i / many) : 0;
    const size = r * (0.58 + 0.24 * own(seed, i));
    const rise = 0.45 + 0.75 * own(seed + 3, i) + 0.10 * sin(n.clock * 0.5 + i * 1.9);
    fx.puff(x + cos(a) * d, y + rise * min(1.4, r * 0.55), z + sin(a) * d, size, hue, alpha, own(seed + 9, i), thick, y);
  }
}
/** Fire that stands on a round piece of ground. */
function burning(n: Scene, x: number, y: number, z: number, r: number, left: number, seed: number, tall = 1, bed = true): void {
  const { fx } = n;
  if (bed) fx.mark(MARK.fire, x, y, z, r, HUE.fire, left);
  const many = min(fx.caps.flames, Math.round((bed ? 2 : 1) + r * (bed ? 2.4 : 1.4)));
  for (let i = 0; i < many; i++) {
    const a = i * 2.4 + seed;
    const d = r * 0.82 * sqrt((i + 0.5) / many);
    const size = (0.30 + ((i * 7) % 5) * 0.06 + 0.05 * min(2, r)) * tall;
    // The torn flame of the braziers, wide and low. The small one is a candle: many of them side by side are white drops.
    fx.flame(x + cos(a) * d, y + 0.26 * size, z + sin(a) * d, size, (i * 0.29) % 1, 0.6 * left, 0.95, null, true);
  }
  if (n.tick && random() < 0.7) fx.mote({ x: x + (random() - 0.5) * r * 1.3, y: y + 0.3, z: z + (random() - 0.5) * r * 1.3, vx: (random() - 0.5) * 0.5, vy: 1.4 + random() * 1.6, vz: (random() - 0.5) * 0.5, size: 0.035, life: 1.1, hue: HUE.amber, drag: 0.3 });
}

export function zone(n: Scene, z: Zone): void {
  if (!n.near(z)) return;
  const { fx, stage, clock, tick } = n;
  const [x, y, w] = [z.x, z.y, z.z];
  // It opens quickly, and in its last second it goes.
  const open = 1 - (1 - min(1, z.t * 2.6)) ** 3;
  const left = max(0, min(1, (z.long - z.t) * 1.4));
  const seed = z.id % 97;
  const breath = 0.94 + 0.06 * sin(clock * 4 + seed);
  switch (z.kind) {
    case 'fire':
      burning(n, x, y, w, z.r, min(left, z.t * 5), seed);
      if (n.rich) fx.air.heat(x, y + 1.3, w, z.r * 1.1, 0.75 * left, seed);
      if (tick) fx.grass.burn(x, w, z.r * 0.85 * open);
      stage.lamp(x, y + 0.9, w, z.r * 2 + 3, HUE.fire, 1.8 * left * breath);
      break;
    case 'light':
    case 'cold': {
      const light = z.kind === 'light';
      const hue = light ? HUE.light : HUE.cold;
      fx.mark(light ? MARK.light : MARK.cold, x, y, w, z.r * open, hue, 0.8 * left);
      if (!light) fx.ice(x, y, w, z.r * 0.9 * open, 0.55 * left);
      if (!light && tick) fx.grass.freeze(x, w, z.r * open);
      if (tick) fx.mote({ x: x + (random() - 0.5) * z.r * 1.4, y: y + 0.1, z: w + (random() - 0.5) * z.r * 1.4, vy: light ? 0.8 + random() : 0.25, size: light ? 0.05 : 0.035, life: 1.2, hue, drag: 0.2 });
      stage.lamp(x, y + 0.9, w, z.r * 2 + 3, hue, 1.2 * left * breath);
      break;
    }
    case 'oil':
      fx.mark(MARK.oil, x, y, w, z.r * 1.12, HUE.oil, left, 0, seed * 0.13, open);
      break;
    case 'water':
      fx.mark(MARK.pool, x, y, w, z.r * 1.10, HUE.water, left, 0, seed * 0.13, open);
      break;
    case 'steam':
      cloud(n, x, y, w, z.r, STEAM, 0.7 * left * open, seed, 0.7);
      if (tick && n.rich) fx.mote({ x: x + (random() - 0.5) * z.r, y: y + 0.2, z: w + (random() - 0.5) * z.r, kind: SPRITE.smoke, vy: 1.6 + random(), drag: 0.5, size: 0.4, grow: 1.1, life: 1.3, hue: [0.13, 0.145, 0.16], a: 0.5, turn: random() * 6 });
      break;
    case 'spore':
      fx.mark(MARK.spore, x, y, w, z.r, HUE.spore, left, 0, seed * 0.13);
      cloud(n, x, y, w, z.r * 0.95, SPORES, 0.7 * left * open, seed, 0.62);
      if (tick)
        for (let i = 0; i < 2; i++) fx.mote({ x: x + (random() - 0.5) * z.r * 1.5, y: y + random() * 1.5, z: w + (random() - 0.5) * z.r * 1.5, vx: (random() - 0.5) * 0.4, vy: 0.12, vz: (random() - 0.5) * 0.4, drag: 0.1, size: 0.034, life: 1.9, hue: HUE.spore, a: 0.8 });
      break;
    case 'well': {
      const high = y + (z.more ? 1.2 : 0.75);
      const size = (z.more ? 1.5 : 0.8) * open * left;
      const hue = z.more ? HUE.arcane : PULL;
      fx.mark(MARK.well, x, y, w, z.r * open, hue, 0.85 * left);
      fx.sprite(SPRITE.hole, x, high, w, size, hue, left, seed, 1);
      fx.air.lens(x, high, w, size * 2.3, 0.75 * left);
      if (tick) fx.grass.press(x, w, z.r * 0.8 * open, 0, 0);
      if (tick) {
        // Dust and splinters go the same way as everybody else.
        const a = random() * PI * 2;
        const d = z.r * (0.55 + 0.4 * random());
        fx.mote({ x: x + cos(a) * d, y: y + 0.15 + random() * 1.3, z: w + sin(a) * d, vx: -cos(a) * d * 1.3 - sin(a) * 2.2, vy: 0.4, vz: -sin(a) * d * 1.3 + cos(a) * 2.2, drag: 0.1, size: 0.05, life: 0.72, hue });
      }
      for (let i = 0; i < 4; i++) {
        const t = (clock * 0.45 + i * 0.25) % 1;
        const [a, b] = [i * 1.7 + clock * 0.7 + t * 2.2, i * 1.7 + clock * 0.7 + t * 2.2 - 0.34];
        const [d, e] = [z.r * 0.8 * (1 - t), z.r * 0.8 * (1 - t) + 0.45];
        fx.stretch(BEAM.line, x + cos(b) * e, y + 0.3 + (high - y - 0.3) * t, w + sin(b) * e, x + cos(a) * d, y + 0.35 + (high - y - 0.35) * t, w + sin(a) * d, 0.055, hue, 0.75 * left * sin(t * PI));
      }
      stage.lamp(x, high + 0.4, w, z.r * 1.6 + 2, hue, (z.more ? 1.5 : 0.8) * left);
      break;
    }
    case 'stasis':
      fx.mark(MARK.stasis, x, y, w, z.r * open, STILL, 0.8 * left);
      fx.veils.dome(x, y, w, z.r * open, 0.82, HUE.force, 0.95 * left, 0.2, seed);
      if (tick && n.rich) fx.mote({ x: x + (random() - 0.5) * z.r * 1.3, y: y + 0.3 + random() * 2, z: w + (random() - 0.5) * z.r * 1.3, size: 0.03, life: 1.6, hue: HUE.bone, drag: 5, a: 0.8 });
      break;
    case 'web':
    case 'root':
      laid(n, z);
      break;
    case 'rift':
      rift(n, z, seed);
  }
}

/** Two beams have met for too long: everything around is drawn in, and then it goes up. */
function rift(n: Scene, z: Zone, seed: number): void {
  const { fx, stage, clock } = n;
  const t = min(1, z.t / max(0.01, min(z.long, RIFT)));
  const f = n.under(z.x, z.z);
  const y = f < 90 ? max(z.y, f + 1.15) : z.y;
  const size = 0.6 + 1.3 * soft(t);
  fx.sprite(SPRITE.hole, z.x, y, z.z, size, HUE.storm, 1, seed, 0.55 + 0.45 * t);
  fx.air.lens(z.x, y, z.z, size * 2.6, 0.5 + 0.5 * t);
  if (f < 90) fx.mark(MARK.well, z.x, f, z.z, 1.4 + z.r * 0.6 * t, HUE.storm, 0.35 + 0.6 * t);
  const many = n.rich ? 6 : 3;
  for (let i = 0; i < many; i++) {
    const a = clock * 0.8 * (i % 2 ? 1 : -1) + i * 1.9;
    const b = 0.8 * sin(clock * 0.7 + i * 2.3);
    const r = size * (0.75 + 0.5 * own(seed, i));
    fx.stretch(BEAM.bolt, z.x + cos(a) * cos(b) * r * 1.5, y + sin(b) * r * 1.5, z.z + sin(a) * cos(b) * r * 1.5, z.x + cos(a) * cos(b) * size * 0.5, y + sin(b) * size * 0.5, z.z + sin(a) * cos(b) * size * 0.5, 0.10 + 0.12 * t, HUE.storm, 0.3 + 0.5 * t);
  }
  if (n.tick)
    for (let i = fx.few(6); i > 0; i--) {
      const a = random() * PI * 2;
      const d = 2.2 + random() * 1.8;
      fx.mote({ x: z.x + cos(a) * d, y: y + (random() - 0.5) * 2, z: z.z + sin(a) * d, vx: -cos(a) * d * 2.6, vz: -sin(a) * d * 2.6, vy: 0, drag: 0.2, size: 0.05, life: 0.36, hue: random() < 0.5 ? HUE.storm : HUE.bone });
    }
  stage.lamp(z.x, y, z.z, 9, HUE.storm, 1.2 + 2.6 * t);
}

/** Dry brush in flames. */
export function brush(n: Scene, q: { x: number; y: number; z: number; r: number }, i: number): void {
  if (!n.near(q)) return;
  // The fire on the ground is a zone of its own: here are only the tall flames of what stands there.
  const bedded = n.r.zones.some((z) => z.kind === 'fire' && Math.abs(z.x - q.x) + Math.abs(z.z - q.z) < 0.5);
  burning(n, q.x, q.y, q.z, q.r * 0.8, 1, i * 3.1, 1.45, !bedded);
  if (n.rich) n.fx.air.heat(q.x, q.y + 2, q.z, q.r * 1.3, 0.9, i * 0.7);
  if (n.tick && random() < 0.6) n.fx.mote({ x: q.x + (random() - 0.5) * q.r, y: q.y + 1.1, z: q.z + (random() - 0.5) * q.r, kind: SPRITE.smoke, vy: 1.4, vx: 0.3, drag: 0.4, size: 0.6, grow: 1.4, life: 1.6, hue: [0.03, 0.027, 0.025], a: 0.7, turn: random() * 6 });
  n.stage.lamp(q.x, q.y + 1, q.z, q.r * 2.4 + 3, HUE.fire, 2 * (0.94 + 0.06 * sin(n.clock * 4 + i)));
}

const HEAD: number[] = [...ONE];
const TURRET: Joints = { root: ONE, head: HEAD, chest: HEAD, weapon: HEAD, off: HEAD };
const BRASS: Hue = [1.1, 1, 0.85, 1.7];

/** What a hero has set up: a guard that turns its head, a trap, a piece of a wall of ice. */
export function work(n: Scene, w: Work, hue: Rgb): void {
  if (!n.near(w)) return;
  const { fx, stage, clock } = n;
  const come = soft(min(1, w.t / 0.35));
  const left = max(0, min(1, (w.long - w.t) / 0.5));
  if (w.kind === 'wall') {
    // It breaks out of the floor in spikes, the middle ones first.
    const [c, s] = [cos(w.yaw + PI / 2), sin(w.yaw + PI / 2)];
    const many = n.rich ? 5 : 3;
    for (let i = 0; i < many; i++) {
      const off = (i / (many - 1) - 0.5) * 1.5;
      const k = soft(max(0, min(1, w.t / 0.30 - Math.abs(off) * 0.4))) * left;
      if (k <= 0) continue;
      const tall = 2.5 + 0.9 * own(w.id, i) - Math.abs(off) * 0.5;
      const back = (own(w.id + 5, i) - 0.5) * 0.35;
      fx.block(CHIP.ice, w.x + c * off - s * back, w.y - 0.15 + tall * (k - 0.5), w.z + s * off + c * back, tall, ICE, own(w.id + 2, i) * 6.28, (own(w.id + 7, i) - 0.5) * 0.34);
    }
    fx.mark(MARK.cold, w.x, w.y, w.z, 1.35, HUE.cold, 0.32 * left);
    if (n.tick && random() < 0.25) fx.mote({ x: w.x + (random() - 0.5) * 1.6, y: w.y + 0.3 + random(), z: w.z + (random() - 0.5) * 1.6, kind: SPRITE.smoke, vy: -0.25, drag: 0.6, size: 0.35, grow: 0.5, life: 1.4, hue: [0.15, 0.19, 0.215], a: 0.4 });
    return;
  }
  if (w.kind === 'guard') {
    const turn = PI / 2 - w.yaw;
    [HEAD[0], HEAD[2], HEAD[8], HEAD[10]] = [cos(turn), sin(turn), -sin(turn), cos(turn)];
    // Its legs stand still, whatever its head looks at.
    if (!stage.put('guard', TURRET, w.x, w.y - 0.9 * (1 - come), w.z, 0, PLAIN, BRASS, 0.6 + 0.4 * come)) {
      fx.block(CHIP.iron, w.x, w.y + 0.42 * come, w.z, 0.8, [0.2, 0.14, 0.07], 0.4);
      fx.block(CHIP.slab, w.x, w.y + 1.05 * come, w.z, 0.55, [0.34, 0.24, 0.11], -w.yaw);
    }
    fx.mark(MARK.own, w.x, w.y, w.z, 0.85, hue, 0.55 * left, w.yaw);
    fx.sprite(SPRITE.ember, w.x + cos(w.yaw) * 0.42, w.y + 1.12 * come, w.z + sin(w.yaw) * 0.42, 0.11, HUE.amber, 0.9);
    if (n.tick && random() < 0.12) fx.mote({ x: w.x, y: w.y + 1.3, z: w.z, kind: SPRITE.smoke, vy: 0.7, size: 0.16, grow: 0.4, life: 0.9, hue: [0.1, 0.1, 0.1], a: 0.4 });
    return;
  }
  // A trap. While it is being set its jaws open, afterwards it waits and only breathes.
  const glow = w.brew ? GLOW[w.brew.how] : HUE.amber;
  if (!stage.put('snare', LIES, w.x, w.y, w.z, w.id * 1.3, PLAIN, SELF, 0.35 + 0.65 * come)) fx.block(CHIP.iron, w.x, w.y + 0.08, w.z, 0.5, [0.16, 0.13, 0.1], w.id * 1.3);
  const wait = 0.5 + 0.5 * sin(clock * 2.6 + w.id);
  fx.mark(MARK.sigil, w.x, w.y, w.z, 0.95, glow, (0.28 + 0.24 * wait) * come * left, 0, 0.4, come, 1, 1 + (w.id % 7));
  fx.sprite(SPRITE.glow, w.x, w.y + 0.12, w.z, 0.34, glow, 0.35 + 0.25 * wait);
}
const LIES: Joints = {};

/** The floor around a shrine whose curse is awake: pieces of a ring that keep to the ground, however it rises. */
export class Curse {
  private readonly at = new Float32Array(PIECES * 3);
  private on = NaN;
  /** Where the ring lies, reckoned once. */
  private lay(n: Scene, x: number, y: number, z: number, r: number): void {
    if (this.on === x * 1e4 + z) return;
    this.on = x * 1e4 + z;
    for (let i = 0; i < PIECES; i++) {
      const a = (i / PIECES) * PI * 2;
      const [px, pz] = [x + cos(a) * r, z + sin(a) * r];
      const f = n.under(px, pz);
      this.at[i * 3] = px;
      // Where there is rock or a hole there is no piece of it.
      this.at[i * 3 + 1] = f > 90 || Math.abs(f - y) > 6 ? NaN : f;
      this.at[i * 3 + 2] = pz;
    }
  }
  /** `left` is how much of the time is left, 0 to 1. */
  draw(n: Scene, x: number, y: number, z: number, r: number, left: number): void {
    const { fx, tick } = n;
    this.lay(n, x, y, z, r);
    const half = (PI * r) / PIECES;
    for (let i = 0; i < PIECES; i++) {
      const [px, py, pz] = [this.at[i * 3]!, this.at[i * 3 + 1]!, this.at[i * 3 + 2]!];
      if (Number.isNaN(py)) continue;
      // Its outer edge looks away from the shrine.
      fx.mark(MARK.curse, px, py, pz, half, HUE.blood, 0.9, (i / PIECES) * PI * 2 - PI / 2, i / PIECES, left, 0.62 / half);
    }
    if (tick && n.rich)
      for (let i = 0; i < 2; i++) {
        const a = random() * PI * 2;
        const k = r * 0.95;
        const [px, pz] = [x + cos(a) * k, z + sin(a) * k];
        const f = n.under(px, pz);
        if (f < 90) fx.mote({ x: px, y: f + 0.1, z: pz, vy: 1 + random(), size: 0.05, life: 1.4, hue: HUE.blood, drag: 0.2 });
      }
  }
  empty(): void {
    this.on = NaN;
  }
}
const PIECES = 52;
