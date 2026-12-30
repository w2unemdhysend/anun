import type { Barrel, Drop, Shot } from '../realm/types';
import type { Spot } from '../world/plan';
import type { Joints } from './cast';
import { PLAIN, SELF, type How, type Hue } from './figures';
import { BEAM, CHIP, MARK, SPRITE } from './glsl-fx';
import type { Scene } from './scene';
import { EMBER, GLOW, HUE, ROCK, type Rgb } from './signs';
import { soul } from './wonders';

const { PI, sin, cos, hypot, min, max, random } = Math;
const NONE: Joints = {};
const STONE: Rgb = [0.12, 0.12, 0.125];
const IRON: Rgb = [0.2, 0.17, 0.14];
const GILT: Rgb = [0.24, 0.17, 0.08];
const LIT: Hue = [1.4, 0.9, 0.7, 2];
const SOOT: Rgb = [0.05, 0.045, 0.042];
const SILK: Rgb = [0.4, 0.4, 0.38];
const GLASS: Rgb = [0.3, 0.4, 0.46];
const WOOD: Rgb = [0.12, 0.085, 0.055];
const FUSED: How = [0, 0.7, 0, 0];

export function shotHue(s: Pick<Shot, 'brew' | 'look' | 'by'>): Rgb {
  if (s.brew) return GLOW[s.brew.how];
  switch (s.look) {
    case 'arrow':
    case 'heavy': return HUE.gold;
    case 'knife': return HUE.wind;
    case 'deadarrow': return HUE.blood;
    case 'orb':
    case 'shard': return HUE.soul;
    case 'skull': return EMBER;
    case 'bottle': return HUE.spore;
    case 'slug': return HUE.amber;
    case 'stone': return HUE.arcane;
    case 'snare': return HUE.amber;
    case 'spray': return HUE.force;
    case 'web':
    case 'spear': return HUE.bone;
    case 'venom': return HUE.spore;
    case 'glass': return HUE.cold;
    case 'rock': return HUE.force;
    default: return HUE.fire;
  }
}

/** So many moments of the way of something that was thrown are kept. */
const TAIL = 9;
interface Tail {
  at: Float32Array;
  n: number;
  /** The picture in which it was last seen. */
  seen: number;
}

/** Everything that flies, rolls or lies there to be picked up. */
export class Flying {
  private readonly tails = new Map<number, Tail>();
  private readonly spare: Tail[] = [];
  private readonly rolls = new Map<number, number[]>();
  private frame = 0;
  private readonly at: Spot = { x: 0, y: 0, z: 0 };

  empty(): void {
    for (const t of this.tails.values()) this.spare.push(t);
    this.tails.clear();
    this.rolls.clear();
  }

  shots(n: Scene): void {
    this.frame++;
    for (const s of n.r.shots) this.shot(n, s);
    for (const [id, t] of this.tails)
      if (t.seen !== this.frame) {
        this.tails.delete(id);
        this.spare.push(t);
      }
  }

  private shot(n: Scene, s: Shot): void {
    const { stage, fx, alpha, clock, tick } = n;
    const [x, y, z] = [s.ox + (s.x - s.ox) * alpha, s.oy + (s.y - s.oy) * alpha, s.oz + (s.z - s.oz) * alpha];
    const v = hypot(s.vx, s.vy, s.vz) || 1;
    const [wx, wy, wz] = [s.vx / v, s.vy / v, s.vz / v];
    const hue = shotHue(s);
    const seed = s.id * 0.13;
    // What sets off the marks of others burns brighter than the rest.
    const more = s.det ? 1.25 : 1;
    const tail = (kind: number, long: number, wide: number, c: Rgb, a: number) => fx.stretch(kind, x - wx * long, y - wy * long, z - wz * long, x, y, z, wide, c, a);
    switch (s.look) {
      case 'arrow':
      case 'heavy':
      case 'deadarrow': {
        const big = s.look === 'heavy' ? 1.7 : 1;
        tail(BEAM.arrow, 2.2 * big, 0.16 * big, hue, more);
        if (s.ail || s.brew) tail(BEAM.line, 1.5, 0.2, hue, 0.45);
        if (s.look === 'heavy' || s.brew) stage.lamp(x, y, z, 6, hue, 1.4);
        if (s.ail || s.brew) this.shed(n, SPRITE.ember, x, y, z, wx, wy, wz, 0.04, hue);
        break;
      }
      case 'knife':
        tail(BEAM.arrow, 0.95, 0.13, hue, 1);
        break;
      case 'bolt':
        fx.sprite(SPRITE.orb, x, y, z, 0.3, hue, 1, seed);
        fx.rays.strand('light', this.behind(x - wx * 1.5, y - wy * 1.5, z - wz * 1.5), this.spot(x, y, z), 0.13, hue, 0.8, seed);
        this.shed(n, SPRITE.ember, x, y, z, wx, wy, wz, 0.045, hue);
        stage.lamp(x, y, z, 6, hue, 1.5);
        break;
      case 'fireball':
        fx.sprite(SPRITE.orb, x, y, z, 0.5, hue, 1.1, seed);
        fx.flame(x, y - 0.25, z, 0.8, s.id * 0.17);
        fx.rays.strand('fire', this.behind(x - wx * 2, y - wy * 2, z - wz * 2), this.spot(x, y, z), 0.24, HUE.fire, 0.8, seed);
        if (n.rich) fx.air.heat(x - wx, y - wy + 0.3, z - wz, 0.9, 0.7, seed);
        this.shed(n, SPRITE.fume, x, y, z, wx, wy, wz, 0.22, SOOT);
        stage.lamp(x, y, z, 9, HUE.fire, 2.6);
        break;
      case 'bottle':
      case 'bomb':
        fx.sprite(SPRITE.flask, x, y, z, s.look === 'bomb' ? 0.32 : 0.21, hue, 1, seed, 0, clock * 9);
        stage.lamp(x, y, z, 6, hue, 1.4);
        if (tick) fx.mote({ x, y, z, size: 0.05, life: 0.5, hue, drag: 1 });
        break;
      case 'orb':
        fx.sprite(SPRITE.orb, x, y, z, 0.55, hue, 1, seed);
        fx.sprite(SPRITE.wisp, x, y, z, 0.9, hue, 0.5, s.id * 0.31);
        this.shed(n, SPRITE.ember, x, y, z, wx, wy, wz, 0.05, hue);
        stage.lamp(x, y, z, 6, hue, 1.5);
        break;
      case 'shard':
        fx.sprite(SPRITE.orb, x, y, z, 0.36, hue, 1, seed);
        tail(BEAM.line, 0.9, 0.14, hue, 0.8);
        break;
      case 'skull':
        // It comes screaming, and a rag of light hangs behind it.
        tail(BEAM.line, 1.5, 0.3, hue, 0.32);
        fx.sprite(SPRITE.wisp, x - wx * 0.4, y - wy * 0.4, z - wz * 0.4, 0.46, hue, 0.6, seed);
        fx.sprite(SPRITE.skull, x, y + 0.03 * sin(clock * 9 + s.id), z, 0.38, hue, 1, seed);
        this.shed(n, SPRITE.smoke, x, y, z, wx, wy, wz, 0.24, SOOT);
        stage.lamp(x, y, z, 5.5, hue, 1.3);
        break;
      case 'slug':
        tail(BEAM.slug, 1.5, 0.13, hue, 1);
        if (!s.tool) stage.lamp(x, y, z, 4, hue, 0.8);
        break;
      case 'stone':
        // A ball that is heavier than it looks: dark, and the light bends around it.
        fx.block(CHIP.chip, x, y, z, 0.34, STONE, clock * 5 + s.id, clock * 3);
        fx.sprite(SPRITE.hole, x, y, z, 0.62, hue, 0.8, seed, 0.55);
        fx.air.lens(x, y, z, 1.2, 0.5);
        tail(BEAM.line, 1.3, 0.22, hue, 0.45);
        stage.lamp(x, y, z, 5, hue, 0.9);
        break;
      case 'snare':
        if (!stage.put('snare', NONE, x, y, z, clock * 9 + s.id, PLAIN, SELF, 0.7)) fx.block(CHIP.iron, x, y, z, 0.34, IRON, clock * 9 + s.id, 0.6);
        fx.sprite(SPRITE.ember, x, y + 0.1, z, 0.13, hue, 1);
        break;
      case 'spray':
        // A handful of raw magic: what is woven in gives it its colour.
        fx.sprite(SPRITE.orb, x, y, z, 0.36, hue, 0.95, seed);
        for (let i = 0; i < 3; i++) {
          const a = clock * 6 + (i * PI * 2) / 3;
          fx.sprite(SPRITE.ember, x + cos(a) * 0.3, y + 0.16 * sin(a * 1.3), z + sin(a) * 0.3, 0.09, hue, 1);
        }
        stage.lamp(x, y, z, 6, hue, 1.3);
        break;
      case 'web':
        // A clew of thread, and a few loose ends that hang behind.
        fx.sprite(SPRITE.wisp, x, y, z, 0.42, hue, 0.8, seed);
        fx.block(CHIP.chip, x, y, z, 0.24, SILK, clock * 9 + s.id, clock * 5);
        for (let i = 0; i < 3; i++) {
          const [a, l] = [s.id + i * 2.1 + clock * 3, 0.9 + i * 0.45];
          fx.stretch(BEAM.tether, x - wx * l + cos(a) * 0.12, y - wy * l + sin(a) * 0.12, z - wz * l, x, y, z, 0.05, hue, 0.7);
        }
        break;
      case 'venom':
        fx.sprite(SPRITE.orb, x, y, z, 0.3, hue, 1, seed);
        tail(BEAM.line, 0.8, 0.16, hue, 0.6);
        this.shed(n, SPRITE.ember, x, y, z, wx, wy, wz, 0.05, hue);
        stage.lamp(x, y, z, 4, hue, 0.8);
        break;
      case 'glass':
        fx.shard(CHIP.ice, x, y, z, wx, wy, wz, 0.62, GLASS, s.id + clock * 7);
        tail(BEAM.line, 1.1, 0.1, hue, 0.8);
        break;
      case 'spear':
        // As long as whoever threw it is high.
        fx.shard(CHIP.pole, x - wx * 0.95, y - wy * 0.95, z - wz * 0.95, wx, wy, wz, 2.3, WOOD);
        fx.shard(CHIP.thorn, x + wx * 0.35, y + wy * 0.35, z + wz * 0.35, wx, wy, wz, 0.55, IRON);
        tail(BEAM.line, 2.6, 0.1, HUE.blood, 0.55);
        break;
      case 'rock': {
        // Torn out of this ground, as large as it was in the hands (animation/breeds/ogre.ts).
        const turn = clock * 2.4 + s.id;
        for (let i = 0; i < 4; i++) fx.block(CHIP.chip, x + 0.13 * cos(turn + i * 1.7), y + 0.1 * sin(turn * 0.8 + i * 2.3), z + 0.13 * sin(turn + i * 1.7), 1.12 - i * 0.09, ROCK[n.r.place.biome], turn + i * 1.13, clock * 1.7 + i * 0.8);
        if (tick) fx.debris({ x, y, z }, 1, 1, null, ROCK[n.r.place.biome], 0.08);
      }
    }
    // Where it is over the ground: without this nobody can tell how high it flies.
    const f = n.under(x, z);
    if (f < 90 && y - f < 6) fx.mark(MARK.spark, x, f, z, s.by < 0 ? 0.8 : 0.6, hue, 0.5);
    if (s.fall && s.by >= 0) this.thread(n, s.id, x, y, z, hue);
  }

  /** What falls off it on its way: eleven times a second, a little aside. */
  private shed(n: Scene, kind: number, x: number, y: number, z: number, wx: number, wy: number, wz: number, size: number, hue: Rgb): void {
    if (!n.tick) return;
    const spark = kind === SPRITE.ember;
    n.fx.mote({ x: x - wx * 0.3, y: y - wy * 0.3, z: z - wz * 0.3, kind, vx: wx * 1.5 + (random() - 0.5) * 1.4, vy: (random() - 0.2) * 1.2, vz: wz * 1.5 + (random() - 0.5) * 1.4, fall: spark ? 4 : -0.4, drag: 1.6, size, grow: spark ? 0 : size * 2, life: spark ? 0.55 : 0.8, hue, a: spark ? 1 : 0.6, turn: random() * 6 });
  }
  private behind(x: number, y: number, z: number): Spot {
    [this.tail.x, this.tail.y, this.tail.z] = [x, y, z];
    return this.tail;
  }
  private readonly tail: Spot = { x: 0, y: 0, z: 0 };

  /** The way something has come through the air. */
  private thread(n: Scene, id: number, x: number, y: number, z: number, hue: Rgb): void {
    let t = this.tails.get(id);
    if (!t) {
      t = this.spare.pop() ?? { at: new Float32Array(TAIL * 3), n: 0, seen: 0 };
      t.n = 0;
      this.tails.set(id, t);
    }
    t.seen = this.frame;
    t.at.copyWithin(3, 0, (TAIL - 1) * 3);
    [t.at[0], t.at[1], t.at[2]] = [x, y, z];
    t.n = min(TAIL, t.n + 1);
    for (let i = 1; i < t.n; i++) {
      const o = i * 3;
      n.fx.stretch(BEAM.tether, t.at[o - 3]!, t.at[o - 2]!, t.at[o - 1]!, t.at[o]!, t.at[o + 1]!, t.at[o + 2]!, 0.05, hue, 0.6 * (1 - i / t.n));
    }
  }

  barrel(n: Scene, b: Barrel, shade: (x: number, y: number, z: number, size: number) => void): void {
    const { stage, fx, alpha, dt } = n;
    const [x, y, z] = [b.ox + (b.x - b.ox) * alpha, b.oy + (b.y - b.oy) * alpha, b.oz + (b.z - b.oz) * alpha];
    let m = this.rolls.get(b.id);
    if (!m) this.rolls.set(b.id, (m = [1, 0, 0, 0, 1, 0, 0, 0, 1]));
    const v = hypot(b.vx, b.vz);
    if (v > 0.3) {
      // It rolls over the way it goes.
      const a = (v / 0.45) * dt;
      const [ax, az] = [(b.vz / v) * a, (-b.vx / v) * a];
      for (let q = 0; q < 3; q++) {
        const [p0, p1, p2] = [m[q]!, m[3 + q]!, m[6 + q]!];
        const [n0, n1, n2] = [p0 - az * p1, p1 + az * p0 - ax * p2, p2 + ax * p1];
        const l = hypot(n0, n1, n2);
        [m[q], m[3 + q], m[6 + q]] = [n0 / l, n1 / l, n2 / l];
      }
    }
    const c = 0.48;
    const root = [m[0]!, m[1]!, m[2]!, -m[1]! * c, m[3]!, m[4]!, m[5]!, c - m[4]! * c, m[6]!, m[7]!, m[8]!, -m[7]! * c];
    const lit = b.fuse >= 0;
    stage.put('barrel', { root }, x, y, z, 0, lit ? FUSED : PLAIN, lit ? LIT : SELF);
    shade(x, y, z, 0.7);
    if (!lit) return;
    const f = n.under(x, z);
    fx.flame(x, y + 0.85, z, 0.6, b.id * 0.3, 1);
    if (n.tick) fx.sparks(this.spot(x, y + 0.95, z), 4, 3, HUE.amber, { life: 0.4 });
    fx.mark(MARK.ring, x, f < 90 ? f : y, z, 4.2, HUE.fire, 0.6, 0, PI, max(0, 1 - b.fuse));
    fx.veils.ring(x, f < 90 ? f : y, z, 4.2, max(0, 1 - b.fuse), HUE.fire, 0.45, 1 + (b.id % 7), 1.2);
    stage.lamp(x, y + 1, z, 7, HUE.fire, 2);
  }
  private spot(x: number, y: number, z: number): Spot {
    [this.at.x, this.at.y, this.at.z] = [x, y, z];
    return this.at;
  }

  drop(n: Scene, d: Drop): void {
    if (!n.near(d)) return;
    const { stage, fx, alpha, clock } = n;
    const [x, y, z] = [d.ox + (d.x - d.ox) * alpha, d.oy + (d.y - d.oy) * alpha, d.oz + (d.z - d.oz) * alpha];
    if (d.kind === 'chest') {
      // Gold comes out of the gap under its lid, and it can be seen from the other end of a hall.
      const turn = (d.id * 1.7) % 6.28;
      if (!stage.put('chest', NONE, x, y, z, turn, PLAIN, SELF)) {
        fx.block(CHIP.iron, x, y + 0.28, z, 0.92, GILT, turn);
        fx.sprite(SPRITE.glow, x, y + 0.5, z, 0.7, HUE.gold, 0.6);
      }
      const f = n.under(x, z);
      const breath = 0.88 + 0.12 * sin(clock * 1.9 + d.id);
      fx.mark(MARK.sigil, x, f < 90 ? f : y, z, 1.35, HUE.gold, 0.5 * breath, 0, 0.3, 1, 1, 3);
      fx.sprite(SPRITE.glow, x, y + 0.62, z, 0.95, HUE.gold, 0.3 * breath);
      fx.stretch(BEAM.shine, x, y + 0.4, z, x, y + 6.2, z, 0.42, HUE.gold, 0.9 * breath);
      stage.lamp(x, y + 1.1, z, 8, HUE.gold, 1.8 * breath);
      if (n.tick && random() < 0.5) fx.mote({ x: x + (random() - 0.5) * 0.9, y: y + 0.5, z: z + (random() - 0.5) * 0.6, vy: 0.8 + random() * 0.7, size: 0.035, life: 1.3, hue: HUE.gold, drag: 0.2 });
      return;
    }
    if (d.kind === 'soul') return soul(n, this.spot(x, y, z), d.id * 0.37);
    const up = y + 0.12 + 0.12 * sin(clock * 3 + d.id);
    const hue = d.kind === 'globe' ? HUE.blood : d.kind === 'ash' ? HUE.bone : HUE.amber;
    fx.sprite(d.kind === 'stone' ? SPRITE.star : SPRITE.orb, x, up, z, d.kind === 'stone' ? 0.55 : d.kind === 'globe' ? 0.36 : 0.22, hue, 1, d.id * 0.21, 0, clock);
    fx.mark(MARK.spark, x, n.under(x, z), z, 0.8, hue, 0.7);
    if (d.kind === 'stone') {
      fx.stretch(BEAM.shine, x, y, z, x, y + 5, z, 0.34, HUE.amber, 0.9);
      stage.lamp(x, y + 1, z, 7, HUE.amber, 1.6);
    }
  }
}
