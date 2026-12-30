import { CROSS_GAP, near3 } from '../alchemy/beams';
import { CLONE } from '../classes/gifts';
import type { Spot } from '../world/plan';
import { BEAM, CHIP, MARK, SPRITE } from './glsl-fx';
import type { Scene } from './scene';
import { HUE, RAY } from './signs';

const { PI, sin, cos, min, max, random, hypot } = Math;
const ICE = [0.24, 0.34, 0.4] as const;
/** Four seats, and their mirror clones after them. */
const slot = (id: number): number => ((id % CLONE) & 3) + (id >= CLONE ? 4 : 0);

/** Beams, the place where they end, and what happens where two of them come too close to each other. */
export class Streams {
  /** For how long each pair has been crackling, 0 to 1. */
  private readonly heat = new Float32Array(64);
  private readonly to: Spot = { x: 0, y: 0, z: 0 };

  empty(): void {
    this.heat.fill(0);
  }

  draw(n: Scene): void {
    const { fx, stage, clock } = n;
    const { beams } = n.r;
    for (const b of beams) {
      const hue = RAY[b.el];
      const seed = slot(b.id) * 1.7;
      const ghost = b.id >= CLONE;
      fx.rays.beam(b.el, b.from, b.to, hue, ghost ? 0.62 : 1, seed, n.rich);
      this.start(n, b.from, b.el === 'oil' ? HUE.oil : hue, seed);
      this.end(n, b.el, b.from, b.to, seed);
      if (b.el === 'frost' && n.rich) this.needles(n, b.from, b.to, seed);
      else if (b.el === 'fire') fx.air.heat(b.to.x, b.to.y + 0.7, b.to.z, 1.3, 0.8, seed);
      else if (b.el === 'force') fx.air.lens(b.to.x, b.to.y, b.to.z, 1.1, 0.28);
      const strong = b.el === 'oil' || b.el === 'water' || b.el === 'force' ? 0.5 : 1;
      const breath = 0.94 + 0.06 * sin(clock * 5 + seed);
      stage.lamp(b.to.x, b.to.y + 0.3, b.to.z, 8, hue, 2.3 * strong * breath);
      stage.lamp((b.from.x * 2 + b.to.x) / 3, b.from.y + 0.3, (b.from.z * 2 + b.to.z) / 3, 8, hue, 0.85 * strong * breath);
    }
    const { heat } = this;
    for (let i = 0; i < heat.length; i++) heat[i] = max(0, heat[i]! - n.dt * 1.4);
    for (let i = 0; i < beams.length; i++)
      for (let k = i + 1; k < beams.length; k++) {
        const [a, b] = [beams[i]!, beams[k]!];
        const at = near3(a.from, a.to, b.from, b.to);
        if (at.gap > CROSS_GAP) continue;
        const o = min(slot(a.id), slot(b.id)) * 8 + max(slot(a.id), slot(b.id));
        heat[o] = min(1, heat[o]! + n.dt * 2.6);
        // Once it has torn open, there is only the hole.
        if (!n.r.zones.some((z) => z.kind === 'rift' && Math.abs(z.x - at.x) + Math.abs(z.z - at.z) < 2)) this.crackle(n, at, heat[o]!, HUE.storm, o);
      }
  }

  /** Ice that grows out of the air along the way of the cold, and goes along with it. */
  private needles(n: Scene, a: Spot, b: Spot, seed: number): void {
    const { fx, clock } = n;
    const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
    const l = hypot(dx, dy, dz);
    if (l < 1) return;
    const flat = max(0.05, hypot(dx, dz));
    const many = min(12, Math.floor(l * 1.1));
    for (let i = 0; i < many; i++) {
      const t = (i / many + clock * 0.22) % 1;
      const [w, r] = [i * 2.4 + seed, 0.10 + 0.05 * sin(i * 7)];
      // Aside and up, seen along the beam.
      const [u, v] = [cos(w), sin(w)];
      const [sx, sy, sz] = [(-dz / flat) * u - ((dx * dy) / (l * flat)) * v, (flat / l) * v, (dx / flat) * u - ((dz * dy) / (l * flat)) * v];
      fx.shard(CHIP.ice, a.x + dx * t + sx * r, a.y + dy * t + sy * r, a.z + dz * t + sz * r, sx + (dx / l) * 1.5, sy + (dy / l) * 1.5, sz + (dz / l) * 1.5, (0.16 + 0.14 * Math.abs(sin(i * 3.1 + seed))) * sin(t * PI), ICE, w);
    }
  }

  private start(n: Scene, q: Spot, hue: readonly [number, number, number], seed: number): void {
    n.fx.sprite(SPRITE.wisp, q.x, q.y, q.z, 0.2, hue, 0.6, seed);
  }

  /** What each of them does where it meets something. */
  private end(n: Scene, el: keyof typeof RAY, from: Spot, q: Spot, seed: number): void {
    const { fx, tick, clock } = n;
    const hue = RAY[el];
    const l = hypot(q.x - from.x, q.y - from.y, q.z - from.z) || 1;
    const [bx, by, bz] = [(from.x - q.x) / l, (from.y - q.y) / l, (from.z - q.z) / l];
    const f = n.under(q.x, q.z);
    const low = f < 90 && q.y - f < 2.4;
    if (low) fx.mark(MARK.spark, q.x, f, q.z, 1.5, hue, 0.55);
    // What glows there glows in every picture, or it would blink.
    if (el === 'fire') fx.sprite(SPRITE.wisp, q.x, q.y, q.z, 0.62, HUE.amber, 0.9, seed);
    else if (el === 'light') fx.sprite(SPRITE.glow, q.x, q.y, q.z, 0.75, hue, 0.8);
    else if (el === 'storm') fx.sprite(SPRITE.wisp, q.x, q.y, q.z, 0.55, hue, 0.9, seed);
    else if (el === 'frost') fx.sprite(SPRITE.wisp, q.x, q.y, q.z, 0.45, hue, 0.7, seed);
    if (!tick) return;
    switch (el) {
      case 'fire':
        fx.mote({ x: q.x, y: q.y, z: q.z, kind: SPRITE.wisp, vx: bx * 1.4 + (random() - 0.5) * 3, vy: 1.4 + random() * 1.4, vz: bz * 1.4 + (random() - 0.5) * 3, drag: 2.4, size: 0.34, grow: 0.5, life: 0.4, hue: random() < 0.5 ? HUE.fire : HUE.amber, a: 0.9 });
        fx.spray(q, 3, bx * 4, by * 4 + 2, bz * 4, 0.6, HUE.amber);
        break;
      case 'water':
        fx.waters.stir(q.x, low ? f : q.y, q.z, 0.2);
        fx.spray(q, 4, bx * 3.4, by * 3 + 2.4, bz * 3.4, 0.55, [0.3, 0.4, 0.44], { size: 0.04, life: 0.6, fall: 14 });
        if (random() < 0.4) fx.mote({ x: q.x, y: q.y, z: q.z, kind: SPRITE.smoke, vx: bx * 1.2, vy: 0.5, vz: bz * 1.2, drag: 2, size: 0.45, grow: 0.8, life: 1.1, hue: [0.14, 0.17, 0.19], a: 0.55 });
        break;
      case 'oil':
        fx.debris(q, 2, 3, { x: bx, z: bz }, [0.018, 0.015, 0.012], 0.09);
        fx.spray(q, 2, bx * 2, 1.6, bz * 2, 0.5, HUE.oil, { size: 0.05, life: 0.45, a: 0.6 });
        break;
      case 'frost':
        fx.debris(q, 2, 3.4, { x: bx, z: bz }, [0.24, 0.34, 0.4], 0.16, CHIP.ice);
        fx.mote({ x: q.x, y: q.y, z: q.z, kind: SPRITE.smoke, vx: (random() - 0.5) * 1.6, vy: 0.2, vz: (random() - 0.5) * 1.6, drag: 2, size: 0.4, grow: 0.8, life: 0.7, hue: [0.2, 0.25, 0.28], a: 0.5 });
        break;
      case 'storm': {
        const a = random() * PI * 2;
        this.to.x = q.x + cos(a) * 1.1;
        this.to.y = low ? f + 0.05 : q.y + (random() - 0.5);
        this.to.z = q.z + sin(a) * 1.1;
        this.pair[0] = q;
        this.pair[1] = this.to;
        if (random() < 0.24) fx.bolt(this.pair, hue, 0.22, 0.5);
        fx.spray(q, 2, bx * 4, 2, bz * 4, 0.7, hue);
        break;
      }
      case 'force':
        // Pressed air spreads out where it is stopped.
        if (low && random() < 0.22) fx.flat({ kind: MARK.wave, x: q.x, y: f, z: q.z, size: 1.5, hue, alpha: 0.6, life: 0.6, a: clock });
        fx.smoke(q, 2, 0.5, [0.09, 0.09, 0.088], 2.2);
        break;
      case 'light':
        fx.mote({ x: q.x + (random() - 0.5) * 0.7, y: q.y + (random() - 0.5) * 0.7, z: q.z + (random() - 0.5) * 0.7, vy: 0.7 + random() * 0.6, drag: 0.2, size: 0.045, life: 0.9, hue });
    }
  }
  private readonly pair: Spot[] = [this.to, this.to];

  /** Where two of them touch: first a few sparks, at the end a knot of lightning. */
  crackle(n: Scene, at: Spot, k: number, hue: readonly [number, number, number], seed: number): void {
    const { fx, clock } = n;
    const { to } = this;
    const many = 2 + Math.round(4 * k);
    const r = 0.45 + 1.15 * k;
    // Between them the air gives way: a small hole that grows, and everything behind it is bent around.
    fx.air.lens(at.x, at.y, at.z, 0.7 + 1.1 * k, 0.3 + 0.4 * k);
    if (k > 0.25) fx.sprite(SPRITE.hole, at.x, at.y, at.z, 0.25 + 0.55 * k, hue, 0.9, seed, 0.3 + 0.5 * k);
    for (let i = 0; i < many; i++) {
      const a = clock * (0.7 + (i % 3) * 0.25) * (i % 2 ? -1 : 1) + i * 2.4 + seed;
      const b = 0.9 * sin(clock * 0.9 + i * 1.7);
      to.x = at.x + cos(a) * cos(b) * r;
      to.y = at.y + sin(b) * r;
      to.z = at.z + sin(a) * cos(b) * r;
      fx.stretch(BEAM.bolt, at.x, at.y, at.z, to.x, to.y, to.z, 0.10 + 0.07 * k, hue, 0.26 + 0.3 * k);
    }
    fx.sprite(SPRITE.wisp, at.x, at.y, at.z, 0.22 + 0.34 * k, hue, 0.24 + 0.22 * k, seed);
    if (n.tick) fx.sparks(at, 2 + 4 * k, 3 + 4 * k, hue, { life: 0.35 });
    n.stage.lamp(at.x, at.y, at.z, 8, hue, 0.7 + 1.3 * k);
  }
}
