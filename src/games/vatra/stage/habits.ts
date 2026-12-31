import { catches, flies, flightOf, OUT, strung } from '../animation/breeds/flung';
import { chainOf } from '../realm/habits/dead';
import { deepOf, FOES, type Blow } from '../realm/kinds';
import type { Foe, News, Omen, Zone } from '../realm/types';
import { PLAIN, SELF } from './figures';
import { BEAM, CHIP, MARK, SPRITE } from './glsl-fx';
import type { Scene } from './scene';
import { HUE, OMEN, ROCK, type Rgb } from './signs';

const { PI, sin, cos, min, max, hypot, random, floor, abs } = Math;
const ROOT: Rgb = [0.058, 0.041, 0.028];
const IRON: Rgb = [0.12, 0.09, 0.075];
const DUST: Rgb = [0.10, 0.09, 0.075];
const NIGHT: Rgb = [0, 0, 0];
const WEB: Rgb = [0.62, 0.64, 0.6];
/** Always the same number for the same thing. */
const own = (a: number, b = 0): number => {
  const s = sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - floor(s);
};
/** Metres between two links, as long as they are only splinters. */
const LINK = 0.34;

/* What everybody with a habit of its own shows besides its body. What a blow threatens is red like all other danger; what helps the dead is pale, so that nobody mistakes it for that. */

/** The announcement of the blows that are neither an arc nor a ring nor a lane. `t`: 0 to 1. True when there is nothing else to be drawn. */
export function announce(n: Scene, f: Foe, b: Blow, x: number, y: number, z: number, t: number): boolean {
  const { fx } = n;
  switch (b.does) {
    case 'roots': {
      // As far as they will run: to whoever stands there, for on this line they come.
      const long = min(b.reach + b.near, max(2, ahead(n, f, x, z, b.near)));
      const wide = b.half * 1.08;
      fx.mark(MARK.lane, x + (cos(f.yaw) * long) / 2, y, z + (sin(f.yaw) * long) / 2, long / 2, HUE.blood, 0.95, f.yaw, 0, t, (wide * 2) / long);
      fx.mark(MARK.ring, x + cos(f.yaw) * long, y, z + sin(f.yaw) * long, b.reach, HUE.blood, 0.8, 0, PI, t);
      if (n.tick) fx.debris({ x: x + cos(f.yaw) * 0.6, y: y + 0.1, z: z + sin(f.yaw) * 0.6 }, 2, 1.4, null, ROCK[n.r.place.biome], 0.09);
      return true;
    }
    case 'mend':
      // Not a danger, but a reason to go there.
      fx.mark(MARK.reach, x, y, z, b.reach, HUE.light, 0.9);
      fx.mark(MARK.aura, x, y, z, b.reach, HUE.light, 0.5 + 0.4 * t, 0, 0, t);
      fx.sprite(SPRITE.wisp, x, y + f.h * 0.75, z, 0.3 + 0.35 * t, HUE.light, 0.5 * t, f.id * 0.3);
      n.stage.lamp(x, y + 1.6, z, 7, HUE.light, 1.3 * t);
      return true;
    case 'rouse':
      fx.mark(MARK.sigil, x, y, z, f.r + 1.2, HUE.amber, 0.8, 0, 0.8, min(1, t * 1.6), 1, 1 + (f.id % 7));
      fx.mark(MARK.reach, x, y, z, b.reach * t, HUE.amber, 0.5);
      return true;
    case 'lob':
      if (t > 0.3 && n.tick) fx.debris({ x, y: y + 0.3, z }, 2, 1.2, null, ROCK[n.r.place.biome], 0.1);
      fx.mark(MARK.charge, x, y, z, f.r + 1, HUE.blood, 0.8, 0, 0, t);
      return true;
    case 'dive':
      crumbs(n, f, x, y, z, t);
      return true;
    case 'blink':
      if (n.tick) fx.mote({ x: x + (random() - 0.5) * f.r * 2, y: y + random() * f.h, z: z + (random() - 0.5) * f.r * 2, vy: 1.4, size: 0.045, life: 0.5, hue: f.kind === 'wisp' ? HUE.cold : HUE.arcane });
      return true;
    case 'pounce':
      // It crouches: a drawn line on the ground says where it will be.
      if (b.mark === 'none' && FOES[f.kind].blows.length > 1) {
        const long = min(b.reach, max(1.2, ahead(n, f, x, z, b.reach)));
        fx.mark(MARK.lane, x + (cos(f.yaw) * long) / 2, y, z + (sin(f.yaw) * long) / 2, long / 2, HUE.blood, 0.6, f.yaw, 0, t, (b.half * 1.7) / long);
        return true;
      }
      return false;
    default:
      return false;
  }
}
/** Metres to whoever stands there where it looks, at most `far`. */
function ahead(n: Scene, f: Foe, x: number, z: number, far: number): number {
  const [c, s] = [cos(f.yaw), sin(f.yaw)];
  let best = far;
  let side = 2.6;
  for (const h of n.r.heroes) {
    if (h.down || h.gone) continue;
    const [dx, dz] = [h.x - x, h.z - z];
    const [u, v] = [dx * c + dz * s, abs(dx * s - dz * c)];
    if (u > 0.5 && u < far && v < side) [best, side] = [u, v];
  }
  return best;
}

/** What somebody carries around for a while, and what comes out of their hands: chains, shields that belong to others, dust over a hump. */
export function carried(n: Scene, f: Foe, x: number, y: number, z: number): void {
  if (f.act === 'dive') hump(n, f, x, z);
  else if (f.act === 'hit' && FOES[f.kind].blows[f.mode]?.does === 'dive') crumbs(n, f, x, y, z, deepOf(f));
  if (f.kind === 'drowned') {
    // Sent for as soon as there is somebody who will throw it.
    if (!sent.has(n.stage)) {
      sent.add(n.stage);
      // The line may have been down for a moment.
      n.stage.need('flung', 8).catch(() => setTimeout(() => sent.delete(n.stage), 4000));
    }
    if (f.act === 'hit' && FOES.drowned.blows[f.mode]?.does === 'anchor') anchor(n, f, x, y, z);
  }
  if (f.veil > 0) veiled(n, f, x, y, z);
  if (f.haste > 0) {
    const { fx } = n;
    const v = hypot(f.vx, f.vz);
    if (n.tick) fx.mote({ x: x + (random() - 0.5) * f.r * 2, y: y + 0.1 + random() * 0.4, z: z + (random() - 0.5) * f.r * 2, vx: -f.vx * 0.25, vy: 0.9, vz: -f.vz * 0.25, drag: 1, size: 0.045, life: 0.5, hue: HUE.amber });
    // A mark lives for one picture: drawn on the slow beat alone it would flash eleven times a second.
    if (v > 2) fx.mark(MARK.spark, x - (f.vx / v) * 0.5, n.under(x, z), z - (f.vz / v) * 0.5, f.r + 0.5, HUE.amber, 0.16);
  }
}

/** Somebody else holds a hand over it: a thin shell, and a thread to where that comes from. */
function veiled(n: Scene, f: Foe, x: number, y: number, z: number): void {
  const { fx, clock } = n;
  fx.veils.dome(x, y + 0.02, z, f.r + 0.5, (f.h * 1.08) / (f.r + 0.5), HUE.light, 0.4 + 0.06 * sin(clock * 1.7 + f.id), (clock * 0.05) % 1, f.id);
  let from: Foe | null = null;
  let best = 14;
  // A guest is not told whose it is, only that there is one.
  for (const o of n.r.foes) {
    if (o.kind !== 'censer' || o.hp <= 0 || o.act === 'sleep') continue;
    const d = o.id === f.veiler ? 0 : hypot(o.x - x, o.z - z);
    if (d < best) [from, best] = [o, d];
  }
  if (!from) return;
  // It hangs a little, like something that weighs nothing.
  const [ax, ay, az] = [from.x, from.y + from.h * 0.6, from.z];
  const [bx, by, bz] = [x, y + f.h * 0.6, z];
  let [px, py, pz] = [ax, ay, az];
  for (let i = 1; i <= 4; i++) {
    const k = i / 4;
    const [qx, qy, qz] = [ax + (bx - ax) * k, ay + (by - ay) * k + 0.35 * sin(k * PI) + 0.05 * sin(clock * 2 + k * 6 + f.id), az + (bz - az) * k];
    fx.stretch(BEAM.tether, px, py, pz, qx, qy, qz, 0.05, HUE.light, 0.45);
    [px, py, pz] = [qx, qy, qz];
  }
}

/** Where the model of the anchor and its chain has been sent for. */
const sent = new WeakSet<object>();
/** The anchor on its way out and back, and whoever hangs on it. Where it is stands in animation/breeds/flung.ts. */
function anchor(n: Scene, f: Foe, x: number, y: number, z: number): void {
  const { fx, r, alpha, stage } = n;
  const b = FOES[f.kind].blows[f.mode]!;
  const t = min(1, f.t / max(0.01, f.long));
  const [c, s] = [cos(f.yaw), sin(f.yaw)];
  const far = chainOf(r.place, f, b.reach);
  const o = flightOf(f);
  const before = o.hero;
  const h = catches(o, f, r.heroes, far, b.half, r.auth);
  const spot = [x, y, z] as [number, number, number];
  const under = (px: number, pz: number): number => n.under(px, pz);
  const lies = flies(o, f, spot, far, h && [h.ox + (h.x - h.ox) * alpha, h.oy + (h.y - h.oy) * alpha, h.oz + (h.z - h.oz) * alpha], under);
  const [bx, by, bz] = lies.ring;
  if (!stage.put('flung', strung(o, lies, spot, n.clock, under), x, y, z, 0, PLAIN, SELF)) links(n, o.fist!, lies.ring, c, s);
  const g = under(bx, bz);
  if (g < 90) fx.mark(MARK.blob, bx + c * 0.3, g, bz + s * 0.3, 0.5, NIGHT, 0.4);
  if (n.tick) fx.mote({ x: bx, y: by, z: bz, fall: 9, vy: 0.4, vx: c, vz: s, size: 0.035, life: 0.5, hue: HUE.water, drag: 0.4 });
  // It has them: the water flies off it. Nobody there: it digs into the ground on its way back.
  if (h && before < 0) for (let i = 0; i < 7; i++) fx.mote({ x: bx, y: by, z: bz, fall: 9, vx: (random() - 0.5) * 3, vy: 1 + random() * 1.6, vz: (random() - 0.5) * 3, size: 0.04, life: 0.45, hue: HUE.water, drag: 0.4 });
  if (!h && t > OUT + 0.1 && n.tick && g < 90) fx.debris({ x: bx + c * 0.5, y: g + 0.08, z: bz + s * 0.5 }, 3, 1.5, null, ROCK[r.place.biome], 0.08);
  if (t < OUT && !h) fx.mark(MARK.lane, x + (c * b.reach) / 2, n.under(x, z), z + (s * b.reach) / 2, b.reach / 2, HUE.blood, 0.5, f.yaw, 0, 1, (b.half * 2.16) / b.reach);
}
/** The same out of splinters, as long as the model is not here. */
function links(n: Scene, [ax, ay, az]: readonly number[], [bx, by, bz]: readonly number[], c: number, s: number): void {
  const { fx } = n;
  const [dx, dy, dz] = [bx! - ax!, by! - ay!, bz! - az!];
  const long = hypot(dx, dy, dz);
  const many = min(n.rich ? 26 : 12, Math.ceil(long / LINK));
  for (let i = 0; i < many; i++) {
    const k = (i + 0.5) / many;
    fx.shard(CHIP.iron, ax! + dx * k, ay! + dy * k, az! + dz * k, dx, dy, dz, max(0.24, (long / many) * 0.8), IRON, i % 2 ? PI / 2 : 0);
  }
  // Shank, stock and two arms.
  fx.shard(CHIP.iron, bx! + c * 0.2, by!, bz! + s * 0.2, c, 0, s, 0.62, IRON);
  fx.shard(CHIP.iron, bx! - c * 0.05, by!, bz! - s * 0.05, -s, 0.1, c, 0.5, IRON);
  for (const k of [-1, 1]) fx.shard(CHIP.iron, bx! + c * 0.42 - s * 0.17 * k, by!, bz! + s * 0.42 + c * 0.17 * k, -s * k - c * 0.7, 0, c * k - s * 0.7, 0.46, IRON);
}

/** Something large goes along right under the ground. */
function hump(n: Scene, f: Foe, x: number, z: number): void {
  const { fx, clock } = n;
  const y = n.under(x, z);
  if (y > 90) return;
  const rock = ROCK[n.r.place.biome];
  const v = hypot(f.vx, f.vz);
  const [c, s] = v > 0.3 ? [f.vx / v, f.vz / v] : [cos(f.yaw), sin(f.yaw)];
  const many = n.rich ? 9 : 5;
  for (let i = 0; i < many; i++) {
    // The clods stay where they are on the ground, and rise and fall as it goes by.
    const back = (i / many) * 2.2;
    const side = (own(f.id, i) - 0.5) * (1.5 - back * 0.35);
    const [px, pz] = [x - c * back - s * side, z - s * back + c * side];
    const up = 0.34 * max(0, 1 - back / 2.4) * (0.75 + 0.25 * sin(clock * 9 + i * 2.1));
    fx.block(CHIP.chip, px, y + up - 0.12, pz, 0.46 + 0.3 * own(f.id + 3, i), rock, own(f.id, i + 9) * 6 + floor(clock * 6 + i) * 0.4, 0.4 * sin(i * 3));
  }
  fx.mark(MARK.blob, x - c * 0.6, y, z - s * 0.6, 1.7, NIGHT, 0.5);
  if (n.tick)
    for (let i = fx.few(2); i > 0; i--)
      fx.mote({ x: x - c * random(), y: y + 0.25, z: z - s * random(), kind: SPRITE.smoke, vx: (random() - 0.5) * 1.6, vy: 0.8 + random() * 0.8, vz: (random() - 0.5) * 1.6, drag: 1.8, size: 0.4, grow: 0.8, life: 0.8, hue: DUST, a: 0.65, turn: random() * 6 });
}
/** It goes into the ground or comes out of it: the ground around it breaks up. */
function crumbs(n: Scene, f: Foe, x: number, y: number, z: number, t: number): void {
  const { fx } = n;
  const rock = ROCK[n.r.place.biome];
  const many = n.rich ? 10 : 6;
  for (let i = 0; i < many; i++) {
    const a = (i / many) * PI * 2 + own(f.id, i) * 0.4;
    const r = f.r + 0.35 + 0.2 * own(f.id, i + 5);
    fx.block(CHIP.chip, x + cos(a) * r, y - 0.2 + 0.26 * min(1, t * 2), z + sin(a) * r, 0.4 + 0.3 * own(f.id, i + 2), rock, a + i, 0.5);
  }
  fx.mark(MARK.blob, x, y, z, f.r + 0.9, NIGHT, 0.55 * min(1, t * 2));
  if (n.tick) fx.debris({ x, y: y + 0.2, z }, 3, 3.4, null, rock, 0.12);
}

/** Danger with a place of its own, of the kinds that only came with habits. True when that was it. */
export function marked(n: Scene, o: Omen): boolean {
  const { fx, clock } = n;
  const hue = OMEN[o.hue];
  const t = min(1, o.t / max(0.01, o.long));
  if (o.shape === 'spot') {
    // Here somebody will be standing: everything runs inwards, and it grows out of the ground.
    fx.mark(MARK.well, o.x, o.y, o.z, o.r + 0.35, hue, 0.9 * min(1, t * 3));
    fx.sprite(SPRITE.wisp, o.x, o.y + 0.2 + 0.9 * t, o.z, 0.35 + 0.55 * t, hue, 0.25 + 0.6 * t, o.id * 0.31);
    if (n.tick) fx.mote({ x: o.x + (random() - 0.5) * o.r * 1.6, y: o.y + 0.1, z: o.z + (random() - 0.5) * o.r * 1.6, vy: 1.8, size: 0.05, life: 0.6, hue });
    n.stage.lamp(o.x, o.y + 1, o.z, 4, hue, 1.1 * t);
    return true;
  }
  if (o.shape === 'line') {
    const [c, s] = [cos(o.yaw), sin(o.yaw)];
    const far = max(0, min(o.r, (o.t - o.long) * o.fast));
    // Only what lies ahead is dangerous.
    const left = o.r - far;
    if (left > 0.6) fx.mark(MARK.lane, o.x + c * (far + left / 2), o.y, o.z + s * (far + left / 2), left / 2, HUE.blood, 0.95, o.yaw, 0, 1, (o.half * 2.16) / left);
    // Roots break up behind the front and sink again.
    for (let d = far; d > max(0, far - 3.4); d -= 0.36) {
      const i = floor((o.r - d) / 0.36);
      const side = (own(o.id, i) - 0.5) * o.half * 1.5;
      const [px, pz] = [o.x + c * d - s * side, o.z + s * d + c * side];
      const y = n.under(px, pz);
      if (y > 90) continue;
      const high = 1 - (far - d) / 3.4;
      fx.shard(CHIP.thorn, px, y + 0.42 * high - 0.12, pz, c * 0.8 + (own(o.id, i + 7) - 0.5), 1.1, s * 0.8 + (own(o.id, i + 13) - 0.5), 0.35 + 1.05 * high, ROOT, i * 1.7);
    }
    if (n.tick) fx.debris({ x: o.x + c * far, y: n.under(o.x + c * far, o.z + s * far) + 0.1, z: o.z + s * far }, 3, 2.6, { x: c, z: s }, ROCK[n.r.place.biome], 0.1);
    return true;
  }
  if (o.shape !== 'disc') return false;
  const by = o.by >= 0 ? n.r.foes.find((f) => f.id === o.by) : null;
  if (by && (by.act === 'dive' || FOES[by.kind].blows[by.mode]?.does === 'dive')) {
    // It comes from below: nothing falls here, the ground lifts.
    fx.mark(MARK.ring, o.x, o.y, o.z, o.r, HUE.blood, 0.95, 0, PI, t, 1, 0);
    fx.mark(MARK.blob, o.x, o.y, o.z, o.r * (0.5 + 0.4 * t), NIGHT, 0.5 * t);
    if (n.tick) fx.debris({ x: o.x, y: o.y + 0.1, z: o.z }, 2 + 3 * t, 1.5 + 2.5 * t, null, ROCK[n.r.place.biome], 0.11);
    return true;
  }
  if (o.leaves === 'root') {
    fx.mark(MARK.ring, o.x, o.y, o.z, o.r, HUE.blood, 0.95, 0, PI, t, 1, 0);
    if (n.tick) fx.debris({ x: o.x, y: o.y + 0.1, z: o.z }, 1 + 3 * t, 1.6, null, ROCK[n.r.place.biome], 0.09);
    return true;
  }
  const rock = n.r.shots.find((q) => q.look === 'rock' && q.fall && hypot(q.x - o.x, q.z - o.z) < 26);
  if (o.hue === 'force' && o.by < 0 && rock) {
    // The shadow of what is coming down gets smaller and darker.
    fx.mark(MARK.ring, o.x, o.y, o.z, o.r, HUE.blood, 0.95, 0, PI, t, 1, 0);
    fx.mark(MARK.blob, o.x, o.y, o.z, o.r * (1.5 - 0.8 * t), NIGHT, 0.25 + 0.55 * t);
    fx.sprite(SPRITE.ember, o.x, o.y + 0.1, o.z, 0.06 + 0.03 * sin(clock * 6), hue, 0.6);
    return true;
  }
  return false;
}

/** Threads across the ground, and roots around the feet. */
export function laid(n: Scene, z: Zone): void {
  const { fx } = n;
  const open = 1 - (1 - min(1, z.t * 3)) ** 3;
  const left = max(0, min(1, (z.long - z.t) * 2.5));
  if (z.kind === 'web') {
    fx.mark(MARK.web, z.x, z.y, z.z, z.r * open * 1.05, WEB, left, (z.id % 63) * 0.1, z.id % 17);
    return;
  }
  const many = n.rich ? 11 : 7;
  for (let i = 0; i < many; i++) {
    const a = (i / many) * PI * 2 + own(z.id, i) * 0.5;
    const d = 0.42 + 0.45 * own(z.id, i + 4);
    // They lean inwards: a hand that closes.
    fx.shard(CHIP.thorn, z.x + cos(a) * d, z.y + 0.42 * open * left - 0.15, z.z + sin(a) * d, -cos(a + 0.5) * 0.7, 1.2, -sin(a + 0.5) * 0.7, (0.9 + 0.7 * own(z.id, i + 8)) * open * left + 0.05, ROOT, i * 1.7);
  }
  fx.mark(MARK.blob, z.x, z.y, z.z, z.r, NIGHT, 0.45 * left);
}

/** A shield has held, or armour: iron on iron, and nothing else has happened. */
export function blocked(n: Scene, s: Extract<News, { e: 'block' }>): void {
  const { fx } = n;
  fx.spray({ x: s.x, y: s.y, z: s.z }, s.down ? 14 : 8, -s.dx * 5, 2, -s.dz * 5, 0.5, HUE.slam);
  if (!n.calm) fx.mote({ x: s.x, y: s.y, z: s.z, kind: SPRITE.glow, size: s.down ? 0.6 : 0.35, life: 0.1, hue: HUE.slam, a: 0.6, drag: 0 });
  if (s.down) fx.debris({ x: s.x, y: s.y, z: s.z }, 6, 3, null, IRON, 0.12, CHIP.iron);
}
