import type { Hero, News } from '../realm/types';
import type { Spot } from '../world/plan';
import type { Blade } from './cast';
import type { Events } from './events';
import { CHIP, MARK, SPRITE } from './glsl-fx';
import { OWN } from './heroes';
import type { Scene } from './scene';
import { HUE, PATH, ROCK, type Rgb } from './signs';
import { STAMP } from './stamps';

/** What dust, light and stones do when somebody goes over an edge, off a wall, through the air or into the ground. */
const { PI, sin, cos, min, max, hypot, random } = Math;
const DUST: Rgb = [0.075, 0.074, 0.072];
const IRON: Rgb = [0.05, 0.048, 0.045];
/** Behind the edge a hero stands so far when it is over: see player/parkour.ts. */
const BEHIND = 0.45;
/** The blow of a finisher falls so many seconds after it began, and a little earlier or later over the line. */
const [FALLS, LATE] = [0.3, 0.35] as const;
/** Ribbons are kept beside the light of the blades, under numbers of their own. */
const RIBBON = 1000;
/** Seconds a ribbon is still seen after whoever drew it has stopped. */
const FADES = 0.3;
const SEATS = 4;

interface Ribbon extends Blade {
  left: number;
}
/** A bowl of fire on its way down. */
interface Bowl extends Spot {
  i: number;
  t: number;
  on: boolean;
}

export class Moved {
  private readonly ribbons: Ribbon[] = Array.from({ length: SEATS }, () => ({ bx: 0, by: 0, bz: 0, tx: 0, ty: 0, tz: 0, live: 0, left: 0 }));
  /** Who is about to end somebody: when it began, and whether they are two. */
  private readonly ends = Array.from({ length: SEATS }, () => ({ at: -9, duo: false }));
  private readonly bowls: Bowl[] = Array.from({ length: 4 }, () => ({ i: -1, x: 0, y: 0, z: 0, t: 0, on: false }));

  constructor(private readonly ev: Events) {}

  empty(): void {
    for (const r of this.ribbons) r.left = r.live = 0;
    for (const e of this.ends) e.at = -9;
    for (const b of this.bowls) b.on = false;
  }
  move(by: Spot): void {
    for (const b of this.bowls) [b.x, b.y, b.z] = [b.x + by.x, b.y + by.y, b.z + by.z];
  }
  /** How high the bowl number `i` is while it falls: for whoever draws the iron. Null: it hangs, or it has landed. */
  falling(i: number): number | null {
    for (const b of this.bowls) if (b.on && b.i === i) return b.y - 11 * b.t * b.t;
    return null;
  }

  /** Whether this blast is the blow that ends somebody. */
  ending(n: Scene, e: Extract<News, { e: 'boom' }>): boolean {
    const q = this.ends[e.by];
    return !!q && e.how === 'slam' && n.clock - q.at > FALLS * 0.6 && n.clock - q.at < FALLS + LATE;
  }

  tell(n: Scene, e: News): void {
    const { fx, r } = n;
    const { ev } = this;
    const rock = ROCK[r.place.biome];
    switch (e.e) {
      case 'climb': {
        // Dust under both hands, a few crumbs that fall past the feet, and the boots scrape along the wall.
        const [dx, dz] = [e.tx - e.x, e.tz - e.z];
        const l = hypot(dx, dz) || 1;
        const [ux, uz] = [dx / l, dz / l];
        const [x, y, z] = [e.tx - ux * (BEHIND - 0.06), e.ty + 0.05, e.tz - uz * (BEHIND - 0.06)];
        for (const s of [-0.25, 0.25]) fx.smoke({ x: x - uz * s, y, z: z + ux * s }, 2, 0.26, DUST, 0.8);
        fx.debris({ x: x - ux * 0.12, y: y - 0.1, z: z - uz * 0.12 }, 3, 1.5, { x: -ux, z: -uz }, rock, 0.07);
        return fx.smoke({ x: x - ux * 0.2, y: e.y + 0.5, z: z - uz * 0.2 }, 2, 0.34, DUST, 0.7);
      }
      case 'kick': {
        // It shoots out along the wall, to all sides of the foot.
        for (let i = fx.few(9); i > 0; i--) {
          const a = random() * PI * 2;
          const v = 1.2 + random() * 2.2;
          fx.mote({ x: e.x + e.nx * 0.06, y: e.y, z: e.z + e.nz * 0.06, kind: SPRITE.smoke, vx: -e.nz * cos(a) * v + e.nx * 0.7, vy: sin(a) * v, vz: e.nx * cos(a) * v + e.nz * 0.7, drag: 3.2, size: 0.16 + random() * 0.14, grow: 0.5, life: 0.5 + random() * 0.4, hue: DUST, a: 0.72, turn: random() * 6 });
        }
        fx.debris({ x: e.x + e.nx * 0.1, y: e.y, z: e.z + e.nz * 0.1 }, 4, 2.6, { x: e.nx, z: e.nz }, rock, 0.08);
        return;
      }
      case 'dash': {
        const q = { x: e.x - e.dx * 0.3, y: e.y + 0.7, z: e.z - e.dz * 0.3 };
        fx.spray(q, 6, -e.dx * 5, 0.4, -e.dz * 5, 0.22, HUE.wind, { fall: 0, drag: 3, life: 0.35 });
        fx.smoke(q, 3, 0.5, DUST, 1.2);
        return;
      }
      case 'slide':
        return fx.smoke({ x: e.x, y: e.y + 0.12, z: e.z }, 5, 0.6, DUST, 1.5);
      case 'plunge':
        return this.plunge(n, e);
      case 'flow': {
        const h = n.cast.hands.get(e.by);
        if (h) fx.sparks(h, 9, 4, HUE.gold, { fall: 5, life: 0.45, size: 0.04 });
        return;
      }
      case 'finish': {
        const q = this.ends[e.by];
        if (q) [q.at, q.duo] = [n.clock, e.duo];
        const h = r.hero(e.by);
        if (h) fx.smoke({ x: h.x, y: h.y + 0.1, z: h.z }, 4, 0.6, DUST, 1.8);
        return;
      }
      case 'boom':
        if (this.ending(n, e)) this.end(n, e, this.ends[e.by]!);
        return;
      case 'launch':
        return this.launch(n, e);
      case 'secret': {
        const s = r.place.secrets[e.i];
        if (!s) return;
        // The whole wall comes into the room, and dust rolls out of what was shut in.
        const way = { x: sin(s.turn), z: cos(s.turn) };
        for (const up of [0.7, 1.7, 2.7]) fx.debris({ x: s.x, y: s.y + up, z: s.z }, 9, 5.5, way, rock, 0.34, CHIP.chip);
        fx.debris({ x: s.x, y: s.y + 1.4, z: s.z }, 6, 4, way, rock, 0.5, CHIP.chip);
        for (let i = fx.few(16); i > 0; i--) {
          const k = (random() - 0.5) * 3;
          fx.mote({ x: s.x + way.z * k, y: s.y + 0.2 + random() * 2.4, z: s.z - way.x * k, kind: SPRITE.smoke, vx: way.x * (1.4 + random() * 2.6), vy: 0.2 + random() * 0.7, vz: way.z * (1.4 + random() * 2.6), drag: 1.7, size: 0.6 + random() * 0.6, grow: 1.5, life: 1.3 + random() * 1.1, hue: DUST, a: 0.75, turn: random() * 6, spin: random() - 0.5 });
        }
        ev.leave(n, { x: s.x + way.x, y: s.y, z: s.z + way.z }, STAMP.crack, 2.2, 1, 90);
        fx.burst({ x: s.x + way.x, y: s.y + 0.4, z: s.z + way.z }, 3.4, 0.55);
        n.stage.impact(0.35);
        return n.quake(s, 0.6);
      }
      case 'hanging':
        return this.hanging(n, e.i, e.s);
      case 'lift': {
        const l = r.place.lifts[e.i];
        if (!l) return;
        fx.sparks({ x: l.x, y: l.to.y + 0.5, z: l.z }, 12, 4, HUE.amber, { life: 0.5 });
        fx.smoke({ x: l.x, y: l.y + 0.1, z: l.z }, 5, 0.7, DUST, 1.6);
        return fx.debris({ x: l.x, y: l.to.y + 0.3, z: l.z }, 4, 2, null, rock, 0.09);
      }
    }
  }

  /** The line in the ground stands exactly where the blow ends. */
  private plunge(n: Scene, e: Extract<News, { e: 'plunge' }>): void {
    const { fx, r } = n;
    const { ev } = this;
    const f = n.under(e.x, e.z);
    const low = { x: e.x, y: f < 90 ? f : e.y, z: e.z };
    const hard = min(1, 0.45 + e.high * 0.07);
    const h = r.hero(e.by);
    const hue = h?.path ? PATH[h.path].hue : HUE.slam;
    fx.flat({ ...low, kind: MARK.strike, size: e.r, hue, alpha: n.calm ? 0.5 : 1.1, life: 0.75, a: random() * 9 });
    ev.leave(n, low, STAMP.crack, 1.1 + e.r * 0.32, 1, 22);
    ev.sweep(n, low, e.r * 0.72);
    // Stones jump up in a ring, those farther out a little lower.
    const rock = ROCK[r.place.biome];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + random();
      fx.debris({ x: e.x + cos(a) * e.r * 0.4, y: low.y + 0.3, z: e.z + sin(a) * e.r * 0.4 }, 2, 3.4, { x: cos(a), z: sin(a) }, rock, 0.15);
    }
    fx.sparks({ x: low.x, y: low.y + 0.15, z: low.z }, 14, 8, hue, { life: 0.4 });
    fx.burst(low, e.r, 0.7 * hard);
    fx.waters.stir(e.x, e.y, e.z, 0.9, e.r * 0.4);
    n.flash({ x: low.x, y: low.y + 1, z: low.z }, e.r * 2 + 3, hue, 2.2, 0.35);
    n.stage.impact(0.35 * hard);
    n.quake(e, 0.35 + 0.35 * hard);
  }

  /** The heavy moment of a finisher: a fan of sparks the way the blow goes, and a wave. The dust and the crack come with the `boom` itself. */
  private end(n: Scene, e: Extract<News, { e: 'boom' }>, about: { at: number; duo: boolean }): void {
    const { fx, r } = n;
    about.at = -9;
    const duo = about.duo || !!r.hero(e.by)?.m.finish?.duo;
    const h = r.hero(e.by);
    const yaw = h?.yaw ?? 0;
    const q = { x: e.x, y: e.y + 0.7, z: e.z };
    const hue = duo ? HUE.gold : h?.path ? PATH[h.path].hue : HUE.slam;
    fx.spray(q, duo ? 34 : 24, cos(yaw) * 13, 5, sin(yaw) * 13, 0.36, HUE.gold, { life: 0.6, size: 0.05 });
    fx.sparks(q, 12, 8, HUE.bone, { life: 0.4 });
    fx.flat({ x: e.x, y: e.y - 0.4, z: e.z, kind: MARK.strike, size: e.r, hue, alpha: n.calm ? 0.4 : 1, life: 0.7, a: random() * 9 });
    if (duo) fx.flat({ x: e.x, y: e.y - 0.4, z: e.z, kind: MARK.wave, size: e.r * 1.25, hue: HUE.gold, alpha: n.calm ? 0.5 : 1, life: 0.7, wait: 0.09 });
    fx.air.shock(q.x, q.y, q.z, 2.4, 0.4);
    n.stage.impact(duo ? 0.7 : 0.5);
    n.quake(e, duo ? 0.6 : 0.45);
  }

  private launch(n: Scene, e: Extract<News, { e: 'launch' }>): void {
    const { fx } = n;
    const { ev } = this;
    const low = { x: e.x, y: e.y + 0.05, z: e.z };
    if (e.how === 'chain') {
      fx.sparks({ x: e.x, y: e.y + 2, z: e.z }, 10, 4, HUE.amber, { life: 0.5 });
      return fx.smoke(low, 5, 0.7, DUST, 1.8);
    }
    const hue = e.how === 'shield' ? HUE.gold : HUE.arcane;
    ev.ring(n, { ...low, size: 2.2, hue, alpha: 1.1, life: 0.4 });
    ev.column(n, low, 20, 0.55, 5, 13, hue);
    if (e.how === 'shield') fx.sparks(low, 12, 6, HUE.bone, { life: 0.4 });
    fx.smoke(low, 5, 0.8, DUST, 2.2);
    n.flash({ x: e.x, y: e.y + 1, z: e.z }, 7, hue, 1.8, 0.35);
  }

  private hanging(n: Scene, i: number, s: number): void {
    const { fx, r } = n;
    const q = r.place.hangings[i];
    if (!q) return;
    if (s === 1) {
      const b = this.bowls.find((o) => !o.on) ?? this.bowls[0]!;
      [b.i, b.x, b.y, b.z, b.t, b.on] = [i, q.x, q.y, q.z, 0, true];
      // The last link gives way.
      return fx.sparks({ x: q.x, y: q.y + 0.9, z: q.z }, 12, 5, HUE.amber, { life: 0.5 });
    }
    for (const b of this.bowls) if (b.i === i) b.on = false;
    const f = n.under(q.x, q.z);
    const low = { x: q.x, y: (f < 90 ? f : q.y) + 0.2, z: q.z };
    fx.debris(low, 9, 6.5, null, IRON, 0.26, CHIP.iron);
    // Burning oil runs out to all sides and stays there for a while.
    for (let k = fx.few(14); k > 0; k--) {
      const a = random() * PI * 2;
      const v = q.r * (0.9 + random() * 1.4);
      fx.mote({ x: low.x, y: low.y - 0.1, z: low.z, kind: SPRITE.tongue, vx: cos(a) * v, vz: sin(a) * v, drag: 2.4, size: 0.5 + random() * 0.4, grow: 0.2, life: 0.7 + random() * 0.8, hue: HUE.fire, a: 0.85 });
    }
  }

  /** Whatever goes along with a hero in this picture. */
  hero(n: Scene, h: Hero, x: number, y: number, z: number): void {
    const { fx, tick } = n;
    const { m } = h;
    this.ribbon(n, h, x, y, z);
    if (m.slide > 0 && tick) {
      const f = n.under(x, z);
      if (f < 90 && y - f < 0.6) {
        fx.smoke({ x: x - m.dx * 0.3, y: f + 0.1, z: z - m.dz * 0.3 }, 2, 0.5, DUST, 1.1);
        if (random() < 0.5) fx.debris({ x, y: f + 0.2, z }, 1, 2.4, { x: -m.dx, z: -m.dz }, ROCK[n.r.place.biome], 0.07);
      }
    }
    if (m.flow > 0 || m.act?.flow) this.glint(n, h, min(1, (m.act?.flow ? 1 : m.flow) * 3));
  }
  /** Air that is still torn open behind somebody who dashes or comes straight down. */
  private ribbon(n: Scene, h: Hero, x: number, y: number, z: number): void {
    const b = this.ribbons[h.id];
    if (!b) return;
    const falls = h.m.plunge !== null && h.vy < -4;
    const flies = h.m.dash > 0 || falls;
    if (flies) b.left = FADES;
    else if (b.left <= 0) return;
    b.left -= n.dt;
    // It comes and goes softly, or it would end in a straight cut.
    b.live += ((flies ? (n.calm ? 0.35 : 0.7) : 0) - b.live) * (1 - Math.exp(-n.dt * (flies ? 30 : 22)));
    if (falls) {
      // Across the way it falls.
      const [s, c] = [sin(h.yaw) * 0.34, cos(h.yaw) * 0.34];
      [b.bx, b.by, b.bz, b.tx, b.ty, b.tz] = [x + s, y + 1.5, z - c, x - s, y + 1.5, z + c];
    } else [b.bx, b.by, b.bz, b.tx, b.ty, b.tz] = [x, y + 0.62, z, x, y + 1.36, z];
    n.fx.blades.follow(RIBBON + h.id, b, n.dt, h.path ? PATH[h.path].hue : OWN[h.cls], 1.1, true);
  }
  /** Gold runs along the edge as long as the next blow is a sure one. */
  private glint(n: Scene, h: Hero, much: number): void {
    const { fx, clock } = n;
    const b = n.cast.blades.get(h.id);
    if (!b) return;
    fx.sprite(SPRITE.glow, (b.bx + b.tx) / 2, (b.by + b.ty) / 2, (b.bz + b.tz) / 2, 0.36, HUE.gold, 0.1 * much);
    if (n.calm) return;
    const k = (clock * 1.5 + h.id * 0.3) % 1;
    fx.sprite(SPRITE.star, b.bx + (b.tx - b.bx) * k, b.by + (b.ty - b.by) * k, b.bz + (b.tz - b.bz) * k, 0.05 + 0.07 * sin(PI * k), HUE.gold, 0.6 * much * sin(PI * k), 0, 0, clock * 2);
    if (n.tick && random() < 0.5) {
      const q = random();
      fx.mote({ x: b.bx + (b.tx - b.bx) * q, y: b.by + (b.ty - b.by) * q, z: b.bz + (b.tz - b.bz) * q, vy: 0.5 + random() * 0.5, size: 0.024, life: 0.5, hue: HUE.gold, drag: 0.6 });
    }
  }
  /** What falls by itself. */
  draw(n: Scene): void {
    const { fx } = n;
    for (const b of this.bowls) {
      if (!b.on) continue;
      b.t += n.dt;
      const f = n.under(b.x, b.z);
      const y = max(f < 90 ? f + 0.3 : -99, b.y - 11 * b.t * b.t);
      // The fire is torn upwards by the fall.
      fx.flame(b.x, y + 0.1, b.z, 0.62, 0.3, 1, 1.9, null, true);
      fx.flame(b.x + 0.16, y + 0.3, b.z - 0.1, 0.44, 0.7, 0.8, 1.7, null, true);
      n.stage.lamp(b.x, y + 0.5, b.z, 10, HUE.fire, 2.4);
      if (n.tick) fx.sparks({ x: b.x, y: y + 0.5, z: b.z }, 5, 2, HUE.amber, { fall: -1, life: 0.7 });
      if (b.t > 3) b.on = false;
    }
  }
}
