import type { Spot } from '../world/plan';
import { BEAM, MARK, SPRITE } from './glsl-fx';
import type { GATE } from './gates';
import type { Scene } from './scene';
import { LOOKS } from './looks';
import { HUE, type Rgb } from './signs';

/** Large things of light that several modules need: ways out, treasure, souls, the ring around a fallen friend, the wall of an arena, safe ground. */
const { PI, sin, cos, min, max, random } = Math;

export type GateKind = keyof typeof GATE;
const GATES: Record<GateKind, Rgb> = { home: [1, 0.60, 0.20], loop: [1, 0.07, 0.05], on: [0.20, 0.50, 1], gate: [0.62, 0.78, 1] };
/** Half the height of a way out, in metres. */
const TALL = 1.8;

/** A way out. It opens from 0 to 1. `turn`: which way it looks. Costs one plate, one sign and one lamp. */
export function portal(n: Scene, kind: GateKind, q: Spot, turn: number, open: number, seed: number, hue: Rgb = GATES[kind]): void {
  if (open <= 0 || !n.near(q)) return;
  const { fx, stage, clock } = n;
  const tall = TALL * (0.3 + 0.7 * open);
  const y = q.y + tall * 1.12 + 0.12;
  fx.gates.put(kind, q.x, y, q.z, tall, turn, open, hue, 1, seed);
  fx.mark(MARK.rift, q.x, q.y, q.z, 1.9, hue, 0.6 * open, turn);
  stage.lamp(q.x, q.y + 1.7, q.z, 11, hue, 2.4 * open * (n.calm ? 1 : 0.95 + 0.05 * sin(clock * 3 + seed)));
  if (n.rich) fx.air.heat(q.x, y + tall * 0.6, q.z, tall * 1.1, 0.5 * open, seed);
  if (!n.tick) return;
  // Gold rises like sparks from a hearth, crimson falls into it, the others drift.
  const [c, s] = [cos(turn), sin(turn)];
  for (let i = fx.few(3); i > 0; i--) {
    const a = random() * PI * 2;
    const [u, v] = [cos(a) * tall * 0.86, sin(a) * tall * 1.05];
    const out = kind === 'loop' ? -1.1 : 0.35;
    fx.mote({ x: q.x + c * u, y: y + v, z: q.z + s * u, vx: c * u * out, vy: (kind === 'loop' ? -v * 1.1 : 0.7 + random() * 0.9), vz: s * u * out, size: 0.05, life: 0.9 + random() * 0.6, hue, drag: 0.4 });
  }
}

/** Something that lies there to be taken. rarity 0 to 4: the rarer, the higher the light over it, and from 3 on it can be heard with the eyes. */
export function treasure(n: Scene, q: Spot, rarity: number, hue: Rgb, seed: number): void {
  if (!n.near(q)) return;
  const { fx, stage, clock } = n;
  const breath = n.calm ? 1 : 0.9 + 0.1 * sin(clock * 1.8 + seed);
  const f = n.under(q.x, q.z);
  const y = f < 90 ? f : q.y;
  fx.mark(MARK.beacon, q.x, y, q.z, 0.62 + 0.14 * rarity, hue, 0.8 * breath, 0, rarity);
  const high = 1.7 + 1.35 * rarity;
  fx.stretch(BEAM.shine, q.x, y, q.z, q.x, y + high, q.z, 0.17 + 0.07 * rarity, hue, (0.55 + 0.12 * rarity) * breath);
  if (rarity > 0) stage.lamp(q.x, y + 0.9, q.z, 4 + rarity * 1.4, hue, (0.6 + 0.4 * rarity) * breath);
  // The best of them carry a crown of sparks that circles upwards.
  for (let i = rarity > 2 ? (n.rich ? 6 : 3) : 0; i > 0; i--) {
    const t = (clock * 0.32 + i / 6 + seed) % 1;
    const [a, r] = [i * 2.1 + clock * 1.3, 0.62 * (1 - 0.6 * t)];
    fx.sprite(SPRITE.ember, q.x + cos(a) * r, y + 0.2 + t * high * 0.6, q.z + sin(a) * r, 0.06, hue, sin(t * PI));
  }
  if (n.tick && random() < 0.12 + 0.14 * rarity) fx.mote({ x: q.x + (random() - 0.5) * 0.6, y: y + 0.15, z: q.z + (random() - 0.5) * 0.6, vy: 0.7 + random() * 0.8, size: 0.032, life: 1.3, hue, drag: 0.2 });
}

/** What is left of somebody: a pale flame with two hollows in it. */
export function soul(n: Scene, q: Spot, seed: number, size = 0.42): void {
  if (!n.near(q)) return;
  const { fx, clock } = n;
  const up = q.y + 0.42 + (n.calm ? 0 : 0.09 * sin(clock * 1.7 + seed * 5));
  fx.sprite(SPRITE.soul, q.x, up, q.z, size, HUE.soul, 0.95, seed % 1);
  const f = n.under(q.x, q.z);
  if (f < 90) fx.mark(MARK.spark, q.x, f, q.z, size * 2, HUE.soul, 0.55);
  if (n.tick && random() < 0.12) fx.mote({ x: q.x + (random() - 0.5) * 0.2, y: up + size * 0.5, z: q.z + (random() - 0.5) * 0.2, vy: 0.6, size: 0.03, life: 0.9, hue: HUE.soul, drag: 0.4 });
}

/** A friend has fallen. The ring says where to stand, and fills as long as somebody does. */
export function revive(n: Scene, q: Spot, share: number, r = 2.4): void {
  if (!n.near(q)) return;
  const { fx, stage, clock } = n;
  const f = n.under(q.x, q.z);
  const y = f < 90 ? f : q.y;
  const wait = n.calm ? 0.8 : 0.72 + 0.28 * sin(clock * 2);
  const k = share > 0 ? 1 : wait;
  fx.mark(MARK.revive, q.x, y, q.z, r, HUE.gold, 0.9 * k, 0, 0, share);
  fx.veils.ring(q.x, y, q.z, r, share, HUE.gold, 0.30 + 0.35 * share, 0, 0.7 + 0.9 * share);
  fx.stretch(BEAM.shine, q.x, y, q.z, q.x, y + 3.6 + 3 * share, q.z, 0.30 + 0.35 * share, HUE.gold, (0.45 + 0.5 * share) * k);
  stage.lamp(q.x, y + 1.4, q.z, 7, HUE.gold, (0.9 + 1.8 * share) * k);
  if (!n.tick || share <= 0) return;
  for (let i = fx.few(3); i > 0; i--) {
    const a = random() * PI * 2;
    fx.mote({ x: q.x + cos(a) * r * 0.9, y: y + 0.1, z: q.z + sin(a) * r * 0.9, vx: -cos(a) * 1.5, vy: 0.9 + 2 * share, vz: -sin(a) * 1.5, size: 0.045, life: 1.1, hue: HUE.gold, drag: 0.6 });
  }
}

const VAULTS = new Map<string, Rgb>();
/** The colour of a vault of light: what glows in that land by itself, a little paler. */
export function vault(biome: keyof typeof LOOKS): Rgb {
  let hue = VAULTS.get(biome);
  if (!hue) {
    const [a, b] = [LOOKS[biome].glow, HUE.bone];
    VAULTS.set(biome, (hue = [a[0] * 0.85 + b[0] * 0.15, a[1] * 0.85 + b[1] * 0.15, a[2] * 0.85 + b[2] * 0.15]));
  }
  return hue;
}

/** The wall of light around an arena. `share` of its cells burn. */
export function dome(n: Scene, q: Spot, r: number, share: number, hue: Rgb = vault(n.r.place.biome), alpha = 1): void {
  n.fx.domes.put(q.x, q.y, q.z, r, 0.62, share, 1, hue, alpha, 3);
}

/** Ground on which nothing can happen to anybody. `left` 0 to 1: how much of its time is left. */
export function haven(n: Scene, q: Spot, r: number, left: number, hue: Rgb = HUE.light): void {
  n.fx.mark(MARK.haven, q.x, q.y, q.z, r, hue, 0.9, 0, 0, max(0, min(1, left)));
}
