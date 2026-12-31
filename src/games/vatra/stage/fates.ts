import { BOLT } from '../modes/fate';
import { BEACON, RUNNER } from '../modes/driftEvents';
import type { News } from '../realm/types';
import { bolt } from '../world/bolt';
import type { Spot } from '../world/plan';
import { PLAIN, SELF } from './figures';
import { BEAM, CHIP, MARK, SPRITE } from './glsl-fx';
import type { Scene } from './scene';
import { HUE, type Rgb } from './signs';

/**
 * What nobody has asked for, as one sees it: the stroke of lightning, the ghost with its sack, and the beacon. A stroke is a handful of
 * short lines and one lamp; the other two are one figure that is there anyway, one lamp and a few signs.
 */
/** Metres above the ground at which a stroke begins where there is a sky, and where there is only a hole in a vault. */
const [SKY, HOLE] = [34, 15];
/** Two weaker strokes follow the first through the same air. */
const AGAIN = [0.15, 0.34] as const;
const SACK: Rgb = [0.3, 0.19, 0.085];
/** Its sack is a few lumps that lie into each other: back, side, up, size, turn. */
const LUMPS = [[0, 0, 0, 0.4, 0.3], [0.05, 0.11, 0.1, 0.32, 1.1], [0.05, -0.11, 0.08, 0.32, 2.2], [0.02, 0, 0.24, 0.24, 0.7], [0, 0, 0.37, 0.12, 1.6]] as const;
const COLD: Rgb = [0.4, 0.55, 0.75];
/** How high the light of the beacon stands, cold and burning. */
const TALL = [16, 42] as const;

const { sin, cos, random, min, max, PI, hypot } = Math;
const none = {};

export class Fates {
  /** What of a stroke is still to come: the lines are drawn when it is their turn. */
  private later: { at: number; pts: Spot[]; wide: number; life: number }[] = [];

  empty(): void {
    this.later = [];
  }
  move(by: Spot): void {
    for (const q of this.later) q.pts = q.pts.map((p) => ({ x: p.x + by.x, y: p.y + by.y, z: p.z + by.z }));
  }

  tell(n: Scene, e: News): void {
    if (e.e === 'boom' && e.how === 'storm' && e.by === -1 && Math.abs(e.r - BOLT.r) < 0.01) this.strike(n, e);
    else if (e.e === 'event' && e.what === 'beacon' && e.s === 'won') {
      n.flash({ x: e.x, y: e.y + 5, z: e.z }, 34, HUE.light, 3, 1.6);
      n.fx.sparks({ x: e.x, y: e.y + 2, z: e.z }, 40, 9, HUE.gold, { life: 1.6 });
    }
  }

  private strike(n: Scene, q: Spot & { r: number }): void {
    const { fx, r, calm } = n;
    if (!n.near(q, 90)) return;
    const f = n.under(q.x, q.z);
    const to = { x: q.x, y: f < 90 ? f : q.y, z: q.z };
    const hole = r.place.breaches.find((b) => hypot(b.x - q.x, b.z - q.z) < b.r + 3);
    // It never comes straight down.
    const from = hole ? { x: hole.x, y: to.y + HOLE, z: hole.z } : { x: q.x + (random() - 0.5) * 14, y: to.y + SKY, z: q.z + (random() - 0.5) * 14 };
    const all = bolt(from, to, random, n.rich ? 5 : 2);
    // Two halves, because one line has no more than eight corners.
    const lines = all.flatMap((k) => (k.pts.length > 8 ? [{ ...k, pts: k.pts.slice(0, 5) }, { ...k, pts: k.pts.slice(4) }] : [k]));
    // In Eye-Comfort it is one stroke that fades slowly. Nothing flickers.
    for (const k of lines) this.later.push({ at: n.clock + (calm ? 0 : k.late), pts: k.pts, wide: k.wide * (calm ? 0.55 : 0.85), life: calm ? 0.9 : 0.24 * (0.6 + 0.4 * k.wide) });
    if (!calm) for (const t of AGAIN) for (const k of lines) if (k.wide === 1) this.later.push({ at: n.clock + t, pts: k.pts, wide: 0.45, life: 0.2 });
    n.flash({ x: to.x, y: to.y + 3, z: to.z }, calm ? 12 : 26, HUE.storm, calm ? 1.2 : 4.2, calm ? 0.9 : 0.5);
    n.quake(q, 0.5);
    fx.sparks({ x: to.x, y: to.y + 0.2, z: to.z }, 22, 11, HUE.storm, { life: 0.5 });
    fx.smoke({ x: to.x, y: to.y + 0.2, z: to.z }, 6, 0.8, HUE.steam, 1.6);
  }

  draw(n: Scene, across: number): void {
    if (this.later.length) {
      for (const q of this.later) if (q.at <= n.clock) n.fx.bolt(q.pts, HUE.storm, q.wide, q.life);
      this.later = this.later.filter((q) => q.at > n.clock);
    }
    const e = n.r.fate.now.event;
    if (!e) return;
    if (e.what === 'runner') this.runner(n, e.id, across);
    else this.beacon(n, e, e.share);
  }

  /** Pale and cold, with a sack on its back out of which gold trickles, and a thread of light above it by which it is found again. */
  private runner(n: Scene, id: number, across: number): void {
    const f = n.r.foes.find((q) => q.id === id);
    if (!f || !n.near(f, 70)) return;
    const { fx, stage, alpha, clock } = n;
    const [x, y, z] = [f.ox + (f.x - f.ox) * alpha, f.oy + (f.y - f.oy) * alpha, f.oz + (f.z - f.oz) * alpha];
    const [dx, dz] = [cos(f.yaw), sin(f.yaw)];
    const fast = hypot(f.vx, f.vz) / RUNNER.fast;
    const bob = n.calm ? 0 : 0.05 * sin(clock * 11) * fast;
    const [bx, by, bz] = [x - dx * 0.36, y + f.h * 0.68 + bob, z - dz * 0.36];
    for (const [back, side, up, size, turn] of LUMPS) fx.block(CHIP.chip, bx - dx * back - dz * side, by + up - 0.12, bz - dz * back + dx * side, size, SACK, f.yaw + turn);
    fx.sprite(SPRITE.glow, x, y + f.h * 0.55, z, 1.5, HUE.soul, 0.3);
    fx.mark(MARK.sigil, x, n.under(x, z) < 90 ? n.under(x, z) : y, z, 1.1, HUE.gold, 0.5, 0, 0.3, 1, 1, 3);
    fx.stretch(BEAM.shine, x, y, z, x, y + 7, z, 0.22, HUE.gold, 0.55);
    fx.sprite(SPRITE.glyph, x, y + f.h + 0.85, z, 0.26, HUE.gold, 0.9, 0.35, 0, across);
    stage.lamp(x, y + 1.2, z, 8, HUE.soul, 1.5);
    if (!n.tick) return;
    for (let i = fx.few(2 + 4 * min(1, fast)); i > 0; i--) fx.mote({ x: bx + (random() - 0.5) * 0.3, y: by - 0.15, z: bz + (random() - 0.5) * 0.3, vx: (random() - 0.5) * 0.8, vy: 0.6, vz: (random() - 0.5) * 0.8, fall: 9, drag: 0.4, size: 0.035, life: 0.9, hue: HUE.gold });
    fx.mote({ x, y: y + 0.4 + random() * f.h * 0.7, z, kind: SPRITE.wisp, size: 0.5, grow: 0.5, life: 0.7, hue: HUE.soul, a: 0.35, drag: 0, vx: -dx * 0.6, vz: -dz * 0.6 });
  }

  /** A stone with a dead light on it. The ring on the ground says where to stand and fills while somebody does. */
  private beacon(n: Scene, q: Spot, share: number): void {
    const { fx, stage, clock, calm } = n;
    const far = n.near(q, 120);
    if (!far) return;
    const breath = calm ? 0.85 : 0.72 + 0.28 * sin(clock * 1.6);
    const hue: Rgb = [COLD[0] + (HUE.gold[0] - COLD[0]) * share, COLD[1] + (HUE.gold[1] - COLD[1]) * share, COLD[2] + (HUE.gold[2] - COLD[2]) * share];
    // From far away it is a line in the sky.
    fx.stretch(BEAM.shine, q.x, q.y + 1.2, q.z, q.x, q.y + TALL[0] + (TALL[1] - TALL[0]) * share, q.z, 0.5 + 0.7 * share, hue, (0.6 + 0.5 * share) * (share ? 1 : breath));
    if (!n.near(q)) return;
    stage.put('pedestal', none, q.x, q.y, q.z, 0, PLAIN, SELF, 1.15);
    fx.mark(MARK.revive, q.x, q.y, q.z, BEACON.r, hue, share ? 0.95 : 0.75 * breath, 0, 0, share);
    fx.veils.ring(q.x, q.y, q.z, BEACON.r, share, hue, 0.3 + 0.35 * share, 0, 0.7 + share);
    // The flame: small and cold, then as high as a man.
    fx.flame(q.x, q.y + 1.05, q.z, 0.3 + 0.75 * share, 0.3, share ? 1 : 0.7, 1.1, share > 0.5 ? null : HUE.soul, share > 0.2);
    stage.lamp(q.x, q.y + 2.2, q.z, 11 + 12 * share, hue, (1.2 + 2.6 * share) * (calm ? 1 : 0.94 + 0.06 * sin(clock * 7)));
    if (!n.tick) return;
    for (let i = fx.few(1 + 5 * share); i > 0; i--) {
      const a = random() * PI * 2;
      const d = BEACON.r * (0.4 + 0.6 * random());
      fx.mote({ x: q.x + cos(a) * d, y: q.y + 0.1, z: q.z + sin(a) * d, vx: -cos(a) * d * 0.7, vz: -sin(a) * d * 0.7, vy: 1.2 + 2 * share, size: 0.05, life: 1.2, hue: max(share, 0) > 0.3 ? HUE.gold : HUE.soul, drag: 0.3 });
    }
  }
}

/**
 * The fire in the middle of the sanctuary, over the one that always burns there. 1: higher, with tongues along the rim of the bowl.
 * 2: sparks that go round it upwards. 3: a pillar of light, and small flames that hang in the air around it.
 */
export function hearth(n: Scene, q: Spot, step: number): void {
  if (!step || !n.near(q)) return;
  const { fx, stage, clock, calm } = n;
  const y = q.y + 1.02;
  const breath = calm ? 1 : 0.95 + 0.05 * sin(clock * 5.3);
  fx.flame(q.x, y, q.z, 0.75 + 0.22 * step, 0.17, 1, 1.12 + 0.06 * step, null, true);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.4;
    fx.flame(q.x + cos(a) * 0.44, y + 0.02, q.z + sin(a) * 0.44, 0.3 + 0.05 * step, (i * 0.23) % 1, 0.9, 1.1);
  }
  stage.lamp(q.x, y + 1.6, q.z, 13 + 4 * step, HUE.fire, (0.8 + 0.4 * step) * breath);
  if (step > 1)
    for (let i = 0; i < (n.rich ? 14 : 6); i++) {
      const t = (clock * (calm ? 0.07 : 0.13) + i / 14) % 1;
      const [a, r] = [i * 2.4 + t * 5, 0.95 - 0.55 * t];
      fx.sprite(SPRITE.ember, q.x + cos(a) * r, y + 0.2 + t * 3.6, q.z + sin(a) * r, 0.075, HUE.gold, sin(t * PI));
    }
  if (step > 2) {
    fx.stretch(BEAM.shine, q.x, y, q.z, q.x, y + 8.4, q.z, 0.8, HUE.gold, 0.5 * breath);
    fx.mark(MARK.sigil, q.x, q.y, q.z, 3.1, HUE.gold, 0.5, 0, calm ? 0 : 0.12, 1, 1, 6);
    for (let i = 0; i < 6; i++) {
      const a = i * (PI / 3) + (calm ? 0 : clock * 0.22);
      const up = y + 1.15 + 0.16 * sin(clock * 0.9 + i * 2);
      fx.flame(q.x + cos(a) * 1.85, up, q.z + sin(a) * 1.85, 0.24, (i * 0.31) % 1, 0.95, 1.1);
    }
  }
  if (n.tick) for (let i = fx.few(step); i > 0; i--) fx.mote({ x: q.x + (random() - 0.5) * 0.7, y: y + 0.6, z: q.z + (random() - 0.5) * 0.7, vx: (random() - 0.5) * 0.5, vy: 1.6 + random() * 1.8, vz: (random() - 0.5) * 0.5, size: 0.045, life: 2.2, hue: HUE.fire, drag: 0.2 });
}
