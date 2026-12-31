import { HEAVY } from '../animation/mixer';
import type { Eye } from '../camera/eye';
import type { Aim } from '../camera/snap';
import { pathsOf } from '../classes/paths';
import { kit } from '../classes/kit';
import { CURSE } from '../enemies/shrine';
import { isHaven } from '../hideout/haven';
import { flight, throwAt } from '../physics/flight';
import { arcOver, goal, HAND } from '../player/arms';
import { CLASSES, onGround, type ClassId } from '../player/classes';
import type { Slot } from '../player/moves';
import type { WayKind } from '../modes/modules';
import { Realm } from '../realm/realm';
import { behind, hunts, isBody } from '../rendering/seen';
import type { Foe, Hero, News } from '../realm/types';
import { floorAt } from '../world/ground';
import type { Place, Spot } from '../world/plan';
import { gearOf, STATUE } from '../art/gearMeshes';
import { Cast, onlyOf, type Joints } from './cast';
import { Hung } from './hung';
import { course, shut } from './course';
import { FIGURED } from './crew';
import { Events } from './events';
import { PLAIN, SELF, type Hue } from './figures';
import { Fates, hearth } from './fates';
import { Flying } from './flying';
import { BEAM, MARK, SPRITE } from './glsl-fx';
import { altar, Heroes } from './heroes';
import { loot } from './loot';
import { affix, broken, heads, omen, warn } from './omens';
import { poseOf, solve } from './poses';
import { rig } from './rigging';
import type { Living, Scene } from './scene';
import { grand, HUE, PATH, type Rgb } from './signs';
import type { Stage } from './stage';
import { smithy, stand } from './stands';
import { Streams } from './streams';
import { brush, Curse, work, zone } from './surfaces';
import { portal, revive, type GateKind } from './wonders';

export { crew } from './crew';
export { SEATS, SPARKS } from './heroes';

export interface Sight {
  /** The seat of whoever sits here. */
  me: number;
  aim: Aim | null;
  /** The ground skill whose landing is shown, if any. */
  plan: Slot | null;
  /** How far the ways are open, 0 to 1, and which class stands on a lit pedestal. */
  open: number;
  /** Eye comfort: nothing flashes. */
  calm: boolean;
  /** Numbers over whoever is hit. */
  numbers: boolean;
  /** The foe whose health and stagger the page itself shows. */
  top?: number;
}

const { PI, sin, cos, min, max, hypot, floor, random, atan2 } = Math;
/** The four ways out of the sanctuary. */
const WAYS: readonly Rgb[] = [[1, 0.33, 0.055], [1, 0.09, 0.045]];
/** Portals out of a place: gold leads home, blue farther, crimson where it is harder. */
const OUT: Record<WayKind, GateKind> = { home: 'home', beacon: 'home', on: 'on', loop: 'loop' };
const CAP: Rgb = [0.4, 0.62, 0.5];
const ASH: Rgb = [0.2, 0.185, 0.17];
/** How far a curse reaches: whoever goes farther gives it up. */
const FAR = 26;
/** Seconds of one step of the realm, for whatever has to stand between two of them. */
const STEP = 1 / 60;

interface Flash extends Spot {
  reach: number;
  hue: Rgb;
  power: number;
  age: number;
  life: number;
}
const FLASHES = 14;
/** Seconds in which a second flash at the same place only feeds the first. */
const FLASH_REST = 0.36;

/** Turns a realm into a picture: who stands where, what burns, what flies, and what has just happened. */
export class Show {
  readonly cast = new Cast();
  private readonly flashes: Flash[] = Array.from({ length: FLASHES }, () => ({ x: 0, y: 0, z: 0, reach: 0, hue: HUE.bone, power: 0, age: 1, life: 1 }));
  private readonly statues = new Map<ClassId, Joints>();
  private readonly carved = new Hung();
  private readonly events = new Events();
  private readonly heroes = new Heroes();
  private readonly flying = new Flying();
  private readonly streams = new Streams();
  private readonly curse = new Curse();
  private readonly fates = new Fates();
  private beat = 0;
  /** Seconds for which dust and sparks still stand in the air, because something heavy has come down. */
  private still = 0;
  /** Whether that happens at all: a choice of the player, and never in Eye-Comfort. */
  stops = true;
  /** Red at the edges of the picture, right after a wound. */
  private wound = 0;
  /** How the brush and the pods stood in the last picture. */
  private withered: boolean[] = [];
  private readonly n: Scene;
  private readonly put: Stage['put'];
  private readonly puts: Stage['put'];
  private readonly lie: Stage['lie'];
  /** The place that is shown. */
  world: Place | null = null;

  constructor(
    readonly stage: Stage & Partial<Living>,
    readonly eye: Eye,
  ) {
    this.put = stage.put.bind(stage);
    this.puts = (name, ...rest) => {
      if (this.put(name, ...rest)) return true;
      // Too far away, or not here yet. Then somebody stands in.
      if (!isBody(name)) return false;
      const body = stage.bodyOf(name);
      return !!body && body !== name && this.put(body, ...rest);
    };
    this.lie = stage.lie.bind(stage);
    const spot = { x: 0, y: 0, z: 0 };
    const n: Scene = {
      stage, fx: stage.fx, cast: this.cast, r: null as unknown as Realm, me: 0, top: -1, clock: 0, time: 0, dt: 0, alpha: 0, tick: false, calm: false, above: 1, eye: eye.at, rich: stage.fx.pool >= 300,
      under: (x, z) => {
        const f = floorAt(n.r.place, x, z);
        return Number.isFinite(f) ? f : 99;
      },
      near: (q, far = stage.grade.far) => (q.x - spot.x) ** 2 + (q.z - spot.z) ** 2 < far * far,
      flash: (at, reach, hue, power, life = 0.35) => {
        // The one that has burnt longest makes room. Many blows on one spot are one light that stays on, never a flicker.
        let old = this.flashes[0]!;
        for (const f of this.flashes) {
          if (f.age < FLASH_REST && f.age < f.life && hypot(f.x - at.x, f.z - at.z) < 4) {
            f.power = max(f.power, power * 0.8);
            f.life = max(f.life, f.age + life * 0.7);
            return;
          }
          if (f.age / f.life > old.age / old.life) old = f;
        }
        [old.x, old.y, old.z, old.reach, old.hue, old.power, old.age, old.life] = [at.x, at.y, at.z, reach, hue, power, 0, life];
      },
      quake: (at, much) => {
        const h = n.r.hero(n.me);
        if (h) eye.shake(much * max(0, 1 - hypot(at.x - h.x, at.z - h.z) / 24));
      },
    };
    this.n = n;
    this.spot = spot;
    this.cast.has = (kind) => stage.joints(kind);
    this.cast.wear = (h) => stage.wear(h.id, h.cls, h.dress);
    // The air gives metres by which something soft gives way. For a cloak that is a wind of so many metres a second.
    this.cast.wind = (x, z, out) => {
      stage.fx.gale.at(x, z, out);
      out.x *= 7;
      out.z *= 7;
    };
  }
  /** Where the hero of this picture stands. */
  private readonly spot: Spot;

  /** Another place. */
  empty(): void {
    this.cast.empty();
    this.events.empty();
    this.heroes.empty();
    this.flying.empty();
    this.streams.empty();
    this.curse.empty();
    this.fates.empty();
    this.withered = [];
    for (const f of this.flashes) f.age = f.life;
    this.wound = 0;
  }

  /** The place has been built once more under everybody: what is gone from it has to be taken away again. */
  again(): void {
    this.withered = [];
  }

  /** The world has been moved under everybody: poses, cloth and what lies there go along. */
  move(by: Spot): void {
    this.cast.move(by);
    this.events.moved.move(by);
    this.fates.move(by);
    this.n.fx.move(by);
    for (const f of this.flashes) [f.x, f.y, f.z] = [f.x + by.x, f.y + by.y, f.z + by.z];
  }

  /** Stones close the way one came. */
  shut(r: Realm, at: Spot, calm: boolean): void {
    [this.n.r, this.n.calm] = [r, calm];
    shut(this.n, at);
  }

  news(r: Realm, list: readonly News[], s: Sight): void {
    const { n } = this;
    [n.r, n.me, n.calm] = [r, s.me, s.calm];
    this.cast.stops = this.stops && !s.calm;
    for (const e of list) {
      this.cast.tell(r, e);
      if (this.cast.stops && (e.e === 'plunge' || e.e === 'break' || (e.e === 'boom' && this.events.moved.ending(n, e)))) {
        this.cast.stand(e.x, e.z, (e.e === 'break' ? 4 : e.r) + 1, HEAVY);
        this.still = HEAVY;
      }
      this.events.tell(n, e, s.numbers);
      this.fates.tell(n, e);
      if (e.e === 'hurt' && e.id === s.me) {
        this.wound = min(1, this.wound + 0.25 + (e.n / (r.hero(e.id)?.max ?? 100)) * 2);
        this.eye.shake(0.3);
      } else if (e.e === 'boss') this.eye.shake(0.8);
    }
  }

  /** A soft shadow at the feet, and a thread down to it from whoever is high up in the air: from above nobody could tell how high. Behind the shoulder one sees that. */
  private readonly shade = (x: number, y: number, z: number, size: number): void => {
    const { fx, stage } = this.n;
    const f = this.n.under(x, z);
    const up = max(0, y - f);
    if (up > 30 || f > 90) return;
    fx.mark(MARK.blob, x, f, z, size * (1 + up * 0.06), HUE.bone, (stage.grade.shadow ? 0.34 : 0.62) / (1 + up * 0.16) + (up > 0.7 ? 0.2 : 0));
    const thread = min(1, (up - 0.7) * 2) * (0.05 + 0.29 * this.n.above);
    if (thread > 0) fx.stretch(BEAM.tether, x, f + 0.05, z, x, y, z, 0.03, HUE.bone, thread);
  };

  draw(r: Realm, alpha: number, dt: number, s: Sight): void {
    const { stage, eye, cast, n, spot, shade } = this;
    const p = r.place;
    const me = r.hero(s.me) ?? r.heroes[0];
    if (me) [spot.x, spot.y, spot.z] = [me.ox + (me.x - me.ox) * alpha, me.oy + (me.y - me.oy) * alpha, me.oz + (me.z - me.oz) * alpha];
    else [spot.x, spot.y, spot.z] = [p.start.x, p.start.y, p.start.z];
    [n.r, n.me, n.calm, n.dt, n.alpha, n.above, n.eye] = [r, s.me, s.calm, dt, alpha, eye.above, eye.at];
    n.top = s.top ?? -1;
    this.cast.calm = s.calm;
    n.clock += dt;
    n.time = r.time - STEP * (1 - alpha);
    this.beat -= dt;
    n.tick = this.beat <= 0;
    if (n.tick) this.beat = 0.09;
    this.wound = max(0, this.wound - dt * 1.7);
    stage.wound = this.wound * (s.calm ? 0.5 : 1);
    if ('world' in stage) stage.world = r.time;
    stage.weather = r.weather;
    stage.begin(eye, spot, dt);
    const across = atan2(eye.way.x, -eye.way.z);

    this.stands(r, p);
    this.lamps(p);
    if (isHaven(p)) this.haven(p, me, s, across);
    r.ways.forEach((w, i) => portal(n, OUT[w.kind], w, across, max(0, min(1, s.open * 1.5 - i * 0.25)), i));
    course(n, across);
    this.fates.draw(n, across);
    cast.ghost = r.fate.now.event?.id ?? -1;

    /* Who lives, and who does not. */
    [cast.eye.x, cast.eye.y, cast.eye.z] = [spot.x, spot.y, spot.z];
    cast.begin(dt, r, eye.above);
    for (const h of r.heroes) {
      if (h.gone) continue;
      const [x, y, z] = [h.ox + (h.x - h.ox) * alpha, h.oy + (h.y - h.oy) * alpha, h.oz + (h.z - h.oz) * alpha];
      // Before a wall the hero gives way to the eye bit by bit (stage/glsl-figure.ts). Only with the eye inside the head there is nothing to be seen.
      const hidden = h.id === s.me && eye.above < 0.35 && eye.inside;
      stage.hides = h.id === s.me ? (eye.above > 0.5 ? 3 : 0) : 2;
      cast.hero(h, alpha, dt, this.puts, hidden, this.heroes.dress(h), this.heroes.arm(h, n));
      shade(x, y, z, 0.62);
      this.events.moved.hero(n, h, x, y, z);
      if (!h.down) this.heroes.draw(n, h, x, y, z, hidden);
      // Whoever plays alone has nobody who could kneel there.
      else if (r.heroes.length > 1) revive(n, h, h.raise);
    }
    for (const f of r.foes) if (n.near(f)) this.foe(f);
    stage.hides = 0;
    cast.remains(r, dt, this.lie);
    cast.end();

    /* What flies, what lies there, what burns. */
    for (const b of r.barrels) if (n.near(b)) this.flying.barrel(n, b, shade);
    this.flying.shots(n);
    for (const d of r.drops) this.flying.drop(n, d);
    loot(n);
    this.events.moved.draw(n);
    rig(n, this.events.moved);
    r.fixtures.forEach((f, i) => stand(n, f, i, i < p.fixtures.length));
    for (const z of r.zones) zone(n, z);
    for (let i = 0; i < p.brush.length; i++) if (r.brush[i] === 1) brush(n, p.brush[i]!, i);
    for (const w of r.works) {
      this.events.knows(w);
      const h = r.hero(w.by);
      work(n, w, h?.path ? PATH[h.path].hue : HUE.amber);
    }
    for (const o of r.omens) omen(n, o);
    this.streams.draw(n);
    if (r.altar && me) altar(n, r.altar, pathsOf(me.cls), me.path, across);
    this.shrine(r);

    if (me && !me.down) this.aim(r, me, s);
    for (const f of this.flashes) {
      if ((f.age += dt) >= f.life) continue;
      const k = 1 - f.age / f.life;
      stage.lamp(f.x, f.y, f.z, f.reach, f.hue, f.power * k * k * (s.calm ? 0.5 : 1));
    }
    const slow = this.still > 0 ? 0.12 : 1;
    this.still = max(0, this.still - dt);
    stage.end(dt * slow, n.under);
  }

  private foe(f: Foe): void {
    const { n } = this;
    const { fx, alpha, stage } = n;
    stage.hides = behind(hunts(f), hypot(f.x - this.spot.x, f.z - this.spot.z), n.above);
    this.cast.foe(f, alpha, n.dt, this.puts);
    if (f.act === 'sleep') return;
    const [x, y, z] = [f.ox + (f.x - f.ox) * alpha, f.oy + (f.y - f.oy) * alpha, f.oz + (f.z - f.oz) * alpha];
    this.shade(x, y, z, f.r * 1.5);
    if (f.burning > 0) fx.flame(x, y + f.h * 0.3, z, 0.36 * min(1.8, f.h / 1.8), (f.id * 0.31) % 1, 0.6, 1.15, null, true);
    if (f.ail.wet > 0 && n.tick && random() < 0.35) fx.mote({ x: x + (random() - 0.5) * f.r * 1.4, y: y + f.h * (0.4 + random() * 0.5), z: z + (random() - 0.5) * f.r * 1.4, fall: 9, vy: 0, size: 0.03, life: 0.5, hue: HUE.steam, drag: 0 });
    if (f.kind === 'censer' && n.tick && random() < 0.55) {
      // What hangs on its chain smokes, and the smoke stays where it has been.
      const at = this.cast.vessel(f.id);
      if (at) fx.smoke({ x: at[0], y: at[1] - 0.05, z: at[2] }, 1, 0.16, HUE.steam, 0.34);
    }
    // A cold flame loses sparks upwards while it is there.
    if (f.kind === 'wisp' && n.tick && hunts(f) && random() < 0.3) fx.mote({ x: x + (random() - 0.5) * 0.3, y: y + 0.8 + random() * 0.4, z: z + (random() - 0.5) * 0.3, vy: 0.5 + random() * 0.5, size: 0.025, life: 0.9, hue: HUE.cold, drag: 0.4 });
    if (f.broken > 0) broken(n, f, x, y, z);
    else {
      if (f.affix) affix(n, f, x, y, z);
      else if (f.elite || f.keeper) fx.mark(MARK.light, x, n.under(x, z), z, f.r + 0.55, HUE.blood, 0.55);
      if (grand(f) || !f.stun) warn(n, f, x, y, z);
    }
    heads(n, f, x, y, z);
  }

  /** Everything that only stands there. */
  private stands(r: Realm, p: Place): void {
    const { stage, n } = this;
    const { fx } = stage;
    for (const d of p.decor) if (FIGURED.has(d.kind) && n.near(d)) stage.put(d.kind, NOTHING, d.x, d.y, d.z, PI / 2 - d.turn, PLAIN, SELF, d.size);
    for (let i = 0; i < p.urns.length; i++) {
      const u = p.urns[i]!;
      if (r.urns[i] && n.near(u)) stage.put(u.look, NOTHING, u.x, u.y, u.z, i * 1.7, PLAIN, SELF, 0.9 + (i % 5) * 0.06);
    }
    for (const v of p.pads) {
      if (!n.near(v)) continue;
      const cap = v.look === 'cap';
      if (!cap) stage.put('vent', NOTHING, v.x, v.y, v.z, 0, PLAIN, SELF);
      if (!cap) fx.mark(MARK.vent, v.x, v.y + 0.06, v.z, 1.0, HUE.gold, 0.9);
      if (n.tick && random() < 0.6) fx.mote({ x: v.x + (random() - 0.5) * 1.1, y: v.y + (cap ? 0.7 : 0.1), z: v.z + (random() - 0.5) * 1.1, vy: 1.4 + random() * 1.8, size: 0.04, life: 0.9, hue: cap ? HUE.spore : HUE.gold, drag: 0.3 });
    }
    for (const k of p.spikes) {
      if (!n.near(k, 34)) continue;
      const { out, warn: soon } = Realm.points(k.at, r.time);
      const y = -0.8 + 0.8 * out + (soon ? 0.09 + 0.03 * sin(n.clock * 50) : 0);
      stage.put('spikes', { root: ONE, weapon: [1, 0, 0, 0, 0, 1, 0, y, 0, 0, 1, 0] }, k.x, k.y, k.z, 0, PLAIN, SELF);
      if (soon) fx.mark(MARK.spark, k.x, k.y + 0.07, k.z, 1.3, HUE.blood, 0.5);
    }
    for (let i = 0; i < p.ice.length; i++) {
      const q = p.ice[i]!;
      if (n.near(q)) fx.ice(q.x, n.under(q.x, q.z), q.z, q.r, r.iceLeft(i));
    }
    // Brush that has burnt and pods that have burst are no longer drawn by whoever draws the land.
    if (!stage.wither) return;
    const all = p.brush.length;
    for (let i = 0; i < all + p.pods.length; i++) {
      const gone = i < all ? r.brush[i] === 2 : r.pods[i - all] === false;
      if (gone === (this.withered[i] ?? false)) continue;
      this.withered[i] = gone;
      stage.wither(i < all ? 'brush' : 'pod', i < all ? i : i - all, gone);
    }
  }

  /** What burns and glows in the lamps. */
  private lamps(p: Place): void {
    const { n } = this;
    const { fx, tick } = n;
    for (let i = 0; i < p.lamps.length; i++) {
      const l = p.lamps[i]!;
      if (l.kind === 'lava') {
        if (tick && n.near(l, 20) && random() < 0.12) fx.mote({ x: l.x + (random() - 0.5) * 3, y: l.y - 0.4, z: l.z + (random() - 0.5) * 3, vy: 1.2 + random() * 2, size: 0.05, life: 1.6, hue: HUE.fire, drag: 0.2 });
        continue;
      }
      if (!n.near(l, 40)) continue;
      const seed = (i * 0.37) % 1;
      switch (l.kind) {
        case 'hearth':
          fx.flame(l.x, l.y - 0.28, l.z, 0.62, seed, 1, 1.05, null, true);
          fx.flame(l.x + 0.14, l.y - 0.28, l.z + 0.1, 0.44, seed + 0.4, 0.8, 1, null, true);
          break;
        case 'brazier':
          // It stands on the coals, not below the bowl.
          fx.flame(l.x, l.y - 0.14, l.z, 0.36, seed, 1, 1, null, true);
          break;
        case 'torch':
          fx.flame(l.x + cos(l.turn ?? 0) * 0.2, l.y - 0.13, l.z + sin(l.turn ?? 0) * 0.2, 0.72, seed, 1);
          break;
        case 'lantern':
          // One small flame behind old glass.
          fx.flame(l.x, l.y - 0.1, l.z, 0.2, seed, 0.8);
          fx.sprite(SPRITE.glow, l.x, l.y, l.z, 0.42, HUE.amber, 0.45);
          break;
        case 'glowcap':
        case 'crystal': {
          const cap = l.kind === 'glowcap';
          fx.sprite(SPRITE.glow, l.x, l.y, l.z, cap ? 0.75 : 0.6, cap ? CAP : HUE.cold, 0.24 + 0.05 * sin(n.clock * 1.1 + i));
          if (tick && random() < 0.05) fx.mote({ x: l.x + (random() - 0.5) * 0.8, y: l.y, z: l.z + (random() - 0.5) * 0.8, vy: cap ? 0.3 : 0.1, size: 0.03, life: 2, hue: cap ? CAP : HUE.cold, drag: 0.1 });
          continue;
        }
        default:
          for (const [a, b] of CANDLES) fx.flame(l.x + a, l.y - 0.05, l.z + b, 0.16, seed + a, 0.9);
          continue;
      }
      if (tick && random() < (l.kind === 'torch' || l.kind === 'lantern' ? 0.1 : 0.4)) fx.mote({ x: l.x + (random() - 0.5) * 0.4, y: l.y + 0.3, z: l.z + (random() - 0.5) * 0.4, vx: (random() - 0.5) * 0.5, vy: 1.1 + random() * 1.5, vz: (random() - 0.5) * 0.5, size: 0.011 + random() * 0.012, life: 1 + random(), hue: HUE.amber, drag: 0.2 });
    }
  }

  private shrine(r: Realm): void {
    const q = r.shrine;
    if (!q) return;
    const { n } = this;
    const { fx, stage, clock, tick } = n;
    if (q.state === 'on') {
      const left = max(0, min(1, q.left / CURSE));
      this.curse.draw(n, q.x, q.y, q.z, FAR, left);
      fx.mark(MARK.sigil, q.x, q.y, q.z, 3, HUE.blood, 0.95, 0, -0.5, 1, 1, 6);
      fx.sprite(SPRITE.wisp, q.x, q.y + 1.9, q.z, 0.9, HUE.blood, 0.8, 2);
      stage.lamp(q.x, q.y + 2, q.z, 14, HUE.blood, 2.6 * (0.93 + 0.07 * sin(clock * 3)));
      if (!tick) return;
      // Ash drifts through the air around everybody as long as it lasts.
      for (let i = fx.few(3); i > 0; i--) {
        const [x, z] = [this.spot.x + (random() - 0.5) * 24, this.spot.z + (random() - 0.5) * 24];
        fx.mote({ x, y: this.spot.y + 1 + random() * 4, z, vx: 0.5 + random() * 0.5, vy: -0.35, vz: 0.25, drag: 0, size: 0.03 + random() * 0.03, life: 2.6, hue: random() < 0.3 ? HUE.blood : ASH });
      }
      fx.mote({ x: q.x + (random() - 0.5), y: q.y + 0.6, z: q.z + (random() - 0.5), vy: 1.6 + random() * 1.4, size: 0.06, life: 1.2, hue: HUE.blood, drag: 0.2 });
      return;
    }
    if (!n.near(q) || q.state === 'lost') return;
    // Embers that have not gone out. Won, it burns calmly in gold.
    const won = q.state === 'won';
    const hue = won ? HUE.gold : HUE.fire;
    const breath = 0.8 + 0.2 * sin(clock * 1.4);
    fx.mark(MARK.sigil, q.x, q.y, q.z, 1.9, won ? HUE.gold : HUE.blood, 0.4 * breath, 0, 0.1, 1, 1, 6);
    fx.sprite(SPRITE.glow, q.x, q.y + 1.75, q.z, 0.75, hue, 0.4 * breath);
    stage.lamp(q.x, q.y + 1.9, q.z, 7, hue, 1.1 * breath);
    if (tick && random() < 0.3) fx.mote({ x: q.x + (random() - 0.5) * 0.5, y: q.y + 1.7, z: q.z + (random() - 0.5) * 0.5, vy: 0.6 + random() * 0.6, size: 0.035, life: 1.5, hue, drag: 0.2 });
  }

  private haven(p: Extract<Realm['place'], object>, me: Hero | undefined, s: Sight, across: number): void {
    if (!isHaven(p)) return;
    const { stage, n } = this;
    const { fx } = stage;
    p.pedestals.forEach((q, i) => {
      const cls = CLASSES[i]!;
      let joints = this.statues.get(cls);
      if (!joints) this.statues.set(cls, (joints = solve(cls, poseOf(cls, { what: 'stand', t: 0.6 }))));
      const mine = me?.cls === cls;
      const close = !!me && hypot(me.x - q.x, me.z - q.z) < 2.6;
      const hue: Hue = mine ? [1.9, 1.35, 0.85, 1] : close ? [1.5, 1.45, 1.4, 1] : SELF;
      // The statue of one's own class wears what one wears.
      const hide = mine ? stage.wear(STATUE, cls, me.dress, true) : 0;
      stage.put(`${cls}!`, joints, q.x, q.y + 0.49, q.z, 0, PLAIN, hue, 1, onlyOf(hide));
      if (mine) stage.put(gearOf(STATUE), this.carved.follow(joints, q.x, q.y + 0.49, q.z, 0, 0.016, 0, me.dress?.look.off, me.dress?.tuck), q.x, q.y + 0.49, q.z, 0, PLAIN, hue);
      if (!stage.joints(`${cls}!`).some((j) => j === 'weapon' || j === 'bow')) stage.put(`${cls}-arm!`, joints, q.x, q.y + 0.49, q.z, 0, PLAIN, hue);
      if (mine || close) fx.mark(MARK.light, q.x, q.y + 0.03, q.z, 1.15, mine ? HUE.amber : HUE.bone, mine ? 0.8 : 0.5);
      if (mine) stage.lamp(q.x, q.y + 2.6, q.z + 1.5, 6, HUE.amber, 1.5);
      if (mine && n.tick && random() < 0.5) fx.mote({ x: q.x + (random() - 0.5) * 1.1, y: q.y + 0.4, z: q.z + (random() - 0.5) * 1.1, vy: 0.5 + random() * 0.8, size: 0.03, life: 1.6, hue: HUE.amber, drag: 0.2 });
    });
    hearth(n, p.altar, p.grown?.fire ?? 0);
    smithy(n, p.forge, !!me && hypot(me.x - p.forge.x, me.z - p.forge.z) < 2.8);
    p.portals.forEach((q, i) => {
      fx.mark(MARK.vent, q.x, q.y + 0.02, q.z, 1.35, s.open > 0 ? WAYS[i % 2]! : HUE.bone, s.open > 0 ? 0.35 + 0.65 * s.open : 0.1);
      const t = max(0, min(1, s.open * 1.9 - i * 0.3));
      portal(n, i % 2 ? 'loop' : 'home', q, across, t, i);
    });
  }

  /** Where the next blow goes. */
  private aim(r: Realm, h: Hero, s: Sight): void {
    const { aim } = s;
    const { n } = this;
    const { fx } = n;
    if (!aim) return;
    const target = aim.id >= 0 ? r.foes.find((f) => f.id === aim.id) : undefined;
    if (target) fx.mark(MARK.landing, target.x, n.under(target.x, target.z), target.z, target.r + 0.32, HUE.amber, 0.75);
    if (this.eye.above > 0.5 && !target) {
      const f = n.under(aim.x, aim.z);
      if (f < 90) fx.mark(MARK.aim, aim.x, f, aim.z, 0.42, HUE.bone, 0.62);
    }
    if (!s.plan) return;
    const skill = kit(h, s.plan);
    if (!onGround(skill)) return;
    const to = goal(r, h, skill, aim);
    fx.mark(MARK.landing, to.x, to.y, to.z, skill.r ?? 1, HUE.amber, 0.8);
    if (this.eye.above > 0.5 || (skill.kind !== 'lob' && skill.kind !== 'leap' && skill.kind !== 'mine')) return;
    const leap = skill.kind === 'leap';
    const from = leap ? { x: h.x, y: h.y + 0.3, z: h.z } : (this.cast.hands.get(h.id) ?? { x: h.x, y: h.y + HAND, z: h.z });
    const far = hypot(to.x - from.x, to.z - from.z);
    const { points } = flight(r.place, from, throwAt(from, to, r.g, leap ? 1.2 + far * 0.1 : arcOver(far)), r.g, 3);
    const step = max(1, floor(points.length / 22));
    for (let i = step; i < points.length; i += step) fx.beam(BEAM.dash, points[i - step]!, points[i]!, 0.04, HUE.gold, 0.35 + (0.5 * i) / points.length);
  }
}

const NOTHING: Joints = {};
const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const CANDLES = [[0.15, 0], [-0.12, 0.1], [0, -0.16]] as const;
