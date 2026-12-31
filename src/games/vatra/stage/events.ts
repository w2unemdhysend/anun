import { CLONE } from '../classes/gifts';
import type { Ail } from '../combat/ails';
import { FOES, isBoss } from '../realm/kinds';
import type { Glow, News, Reaction, Work } from '../realm/types';
import { BiomeRegistry } from '../world/biomes/registry';
import { openAt } from '../world/ground';
import type { Spot } from '../world/plan';
import { shotHue } from './flying';
import { OWN, SPARKS } from './heroes';
import { BEAM, CHIP, MARK, SPRITE } from './glsl-fx';
import { blocked } from './habits';
import type { Scene } from './scene';
import { Moved } from './moved';
import { AIL, GLOW, HUE, PATH, ROCK, type Rgb } from './signs';
import { STAMP } from './stamps';

const { PI, sin, cos, min, hypot, random } = Math;
const DUST: Rgb = [0.075, 0.074, 0.072];
const CLAY: Rgb = [0.34, 0.135, 0.065];
const WOOD: Rgb = [0.15, 0.1, 0.06];
const SPLINTER: Rgb = [0.24, 0.34, 0.4];
const HOT: Rgb = [1, 0.3, 0.05];
const at = (q: Spot, up = 0): Spot => ({ x: q.x, y: q.y + up, z: q.z });

/** What each glow leaves on the ground: which stain, how strong, what still glows in it. */
/** Seconds between two flashes at one place: never more than three in a second. */
const REST = 0.36;
/** Fire that is about to go out. */
const DEEP: Rgb = [0.62, 0.12, 0.02];
const LEAVES: Partial<Record<Glow, { row: number; much: number; hue: Rgb | null }>> = {
  fire: { row: STAMP.soot, much: 0.9, hue: HOT }, oil: { row: STAMP.soot, much: 1, hue: HOT }, slam: { row: STAMP.crack, much: 1, hue: null }, force: { row: STAMP.crack, much: 0.8, hue: null },
  storm: { row: STAMP.soot, much: 0.6, hue: null }, light: { row: STAMP.ash, much: 0.35, hue: null }, water: { row: STAMP.damp, much: 0.8, hue: null }, steam: { row: STAMP.damp, much: 0.7, hue: null },
  cold: { row: STAMP.frost, much: 0.85, hue: null },
  arcane: { row: STAMP.crack, much: 0.9, hue: HUE.arcane }, spore: { row: STAMP.damp, much: 0.6, hue: null }, blood: { row: STAMP.damp, much: 0.6, hue: null },
};

/** Turns what has just happened into light, dust and marks. Whatever it starts goes on by itself. */
export class Events {
  /** What comes of climbing, kicking, dashing and coming down. */
  readonly moved = new Moved(this);
  /** What stood there in the last picture: whoever tells that it is gone does not say where it was. */
  private readonly known = new Map<number, Pick<Work, 'kind' | 'x' | 'y' | 'z' | 'yaw'> & { hue: Rgb }>();

  /** Where rings and stars have flashed last, and when. */
  private readonly spots = Array.from({ length: 24 }, () => ({ x: 0, z: 0, at: -9, star: false }));
  private turn = 0;

  empty(): void {
    this.known.clear();
    this.moved.empty();
    this.burns.clear();
    for (const s of this.spots) s.at = -9;
  }
  /** Whether something may flash here. Many blows on one spot would flicker, so all but the first are only sparks and dust. What happens at one moment belongs together. */
  private fresh(n: Scene, q: Spot, star = false): boolean {
    for (const s of this.spots) {
      const age = n.clock - s.at;
      if (s.star === star && age > 0.001 && age < (n.calm ? 0.7 : REST) && hypot(s.x - q.x, s.z - q.z) < 3) return false;
    }
    const s = this.spots[this.turn++ % this.spots.length]!;
    [s.x, s.z, s.at, s.star] = [q.x, q.z, n.clock, star];
    return true;
  }
  /** What burns loses a little seven times a second. That is added up, and one number tells it twice a second. */
  private readonly burns = new Map<number, { sum: number; last: number; told: number }>();
  private burnt(n: Scene, q: { id: number; n: number }): number {
    let b = this.burns.get(q.id);
    if (!b) this.burns.set(q.id, (b = { sum: 0, last: n.clock, told: -9 }));
    if (n.clock - b.last > 1.2) b.sum = 0;
    b.sum += q.n;
    b.last = n.clock;
    if (n.clock - b.told < 0.5) return 0;
    const all = Math.round(b.sum);
    [b.sum, b.told] = [0, n.clock];
    return all;
  }
  ring(n: Scene, o: Spot & { size: number; hue: Rgb; alpha?: number; life?: number; a?: number; wait?: number }): void {
    if (this.fresh(n, o)) n.fx.flat({ ...o, kind: MARK.wave, alpha: (o.alpha ?? 1) * (n.calm ? 0.6 : 1) });
  }
  knows(w: Work): void {
    if (!this.known.has(w.id)) this.known.set(w.id, { kind: w.kind, x: w.x, y: w.y, z: w.z, yaw: w.yaw, hue: w.brew ? GLOW[w.brew.how] : HUE.amber });
  }

  tell(n: Scene, news: News, numbers: boolean): void {
    const { fx, r, stage } = n;
    this.moved.tell(n, news);
    switch (news.e) {
      case 'swing':
        return this.swing(n, news);
      case 'shot':
        if (news.s.by >= 0) {
          const hue = shotHue(news.s);
          fx.mote({ ...at(news.s), kind: SPRITE.glow, size: 0.5, life: 0.12, hue, a: 0.8, drag: 0 });
          if (news.s.look === 'slug') fx.spray(news.s, 3, news.s.vx * 0.2, news.s.vy * 0.2 + 0.6, news.s.vz * 0.2, 0.25, HUE.amber, { life: 0.25 });
        }
        return;
      case 'gone':
        return fx.sparks(news, 5, 4, HUE.bone, { life: 0.3, size: 0.035 });
      case 'hit': {
        // A beam counts as many small blows: it has its own sparks, and its damage is told like that of a fire.
        const steady = news.how === 'burn' || (news.how === 'hit' && r.beams.some((b) => b.id % CLONE === news.by));
        if (!steady) {
          fx.sparks(news, news.how === 'hit' ? 5 : 10, 7, news.how === 'crit' ? HUE.gold : HUE.bone, { life: 0.35 });
          fx.debris(news, news.how === 'hit' ? 1 : 3, 4, null, [0.3, 0.26, 0.2], 0.08);
        }
        if ((news.how === 'crit' || news.how === 'splat') && this.fresh(n, news, true)) fx.mote({ ...at(news), kind: SPRITE.star, size: 0.9, life: n.calm ? 0.35 : 0.16, hue: news.how === 'crit' ? HUE.gold : HUE.slam, a: n.calm ? 0.3 : 0.9, drag: 0, turn: random() * 3 });
        if (numbers && news.n < 1e6) {
          const sum = steady ? this.burnt(n, news) : news.n;
          if (!sum) return;
          const mine = news.by === n.me;
          const [size, hue]: [number, Rgb] = news.how === 'crit' ? [0.26, [1.5, 0.95, 0.35]] : news.how === 'splat' ? [0.27, [1.6, 0.62, 0.2]] : news.how === 'burn' ? [0.18, [1.3, 0.5, 0.14]] : news.how === 'bowl' ? [0.21, [1.1, 0.8, 0.5]] : [0.22, mine ? [1.05, 1, 0.92] : [0.5, 0.5, 0.48]];
          // Over the head, and not over the body: one wants to see whom it is about.
          const f = r.foes.find((q) => q.id === news.id);
          fx.wound(news.id, sum, news.how === 'crit' || news.how === 'splat', { x: news.x, y: f ? Math.max(news.y, f.y + f.h - 0.15) : news.y, z: news.z }, size, hue);
        }
        return;
      }
      case 'splat':
        return this.splat(n, news);
      case 'block':
        return blocked(n, news);
      case 'die':
        return this.die(n, news);
      case 'boom':
        return this.boom(n, news, news.r, news.how);
      case 'nova':
        return this.nova(n, news, news.r, news.how);
      case 'burst':
        return this.burst(n, news, news.r, news.ails);
      case 'break':
        return this.breaks(n, news);
      case 'react':
        return this.react(n, news, news.r, news.what);
      case 'cross':
        fx.burst(news, 3, 0.8);
        n.stage.impact(0.5);
        fx.mote({ ...at(news), kind: SPRITE.star, size: 1.8, life: 0.3, hue: HUE.storm, a: 0.9, drag: 0 });
        fx.sparks(news, 18, 9, HUE.storm, { life: 0.5 });
        return n.flash(news, 10, HUE.storm, 2.6, 0.4);
      case 'chain': {
        const hue = r.hero(news.by)?.cls === 'cleric' ? HUE.light : HUE.storm;
        fx.bolt(news.pts, hue, 0.42, 0.26);
        for (let i = 1; i < news.pts.length; i++) {
          fx.sparks(news.pts[i]!, 6, 6, hue, { life: 0.3 });
          fx.mote({ ...at(news.pts[i]!), kind: SPRITE.glow, size: 0.9, life: 0.16, hue, a: 0.8, drag: 0 });
        }
        if (!n.calm) n.flash(news.pts[news.pts.length >> 1]!, 9, hue, 2, 0.2);
        return;
      }
      case 'rail':
        return this.rail(n, news);
      case 'hurl': {
        // The hands push the air along with the body they throw.
        const yaw = Math.atan2(news.dz, news.dx);
        const f = n.under(news.x, news.z);
        fx.flat({ kind: MARK.slash, ...at(news), size: 2.4, yaw, a: 0.8, hue: HUE.force, alpha: 0.9, life: 0.3, flip: 1 });
        fx.smoke({ x: news.x, y: (f < 90 ? f : news.y) + 0.2, z: news.z }, 7, 0.9, DUST, 2.6);
        return fx.spray(news, 10, news.dx * 12, 1, news.dz * 12, 0.2, HUE.bone);
      }
      case 'bounce': {
        // It leaves a scratch of light on the stone and flies on.
        const v = hypot(news.vx, news.vy, news.vz) || 1;
        fx.spray(news, 9, (news.vx / v) * 8, (news.vy / v) * 8 + 1, (news.vz / v) * 8, 0.45, HUE.gold, { life: 0.4 });
        fx.mote({ ...at(news), kind: SPRITE.star, size: 0.55, life: 0.16, hue: HUE.gold, a: 0.9, drag: 0, turn: random() * 3 });
        return fx.bolt([at(news), { x: news.x + (news.vx / v) * 0.9, y: news.y + (news.vy / v) * 0.9, z: news.z + (news.vz / v) * 0.9 }], HUE.gold, 0.14, 0.2, BEAM.trail);
      }
      case 'pad': {
        const i = r.place.pads.findIndex((p) => hypot(p.x - news.x, p.z - news.z) < 1.5);
        stage.bounce?.(i);
        const cap = r.place.pads[i]?.look === 'cap';
        const hue = cap ? HUE.spore : HUE.gold;
        this.ring(n, { ...at(news), size: 2.6, hue, alpha: 1.2, life: 0.5 });
        this.column(n, news, 22, 0.7, 6, 15, hue);
        return n.flash(at(news, 1), 8, hue, 2.2, 0.4);
      }
      case 'roll':
        return fx.smoke(at(news, 0.15), 5, 0.7, DUST, 1.6);
      case 'jump':
        return fx.smoke(at(news, 0.1), 4, 0.6, DUST, 1.4);
      case 'land':
        fx.waters.stir(news.x, news.y, news.z, min(0.7, news.speed * 0.05), 0.4);
        if (news.speed > 5) fx.smoke(at(news, 0.1), 3 + news.speed * 0.4, 0.7, DUST, 1 + news.speed * 0.12);
        if (news.speed > 13) {
          n.quake(news, 0.25);
          this.sweep(n, news, 1.4);
          this.leave(n, news, STAMP.crack, 1.1, 0.7, 12);
        }
        return;
      case 'fall': {
        const h = r.hero(news.id);
        if (!h) return;
        fx.sparks(at(h, 1), 26, 6, HUE.blood, { life: 0.9 });
        return n.flash(at(h, 1), 10, HUE.blood, 2.4, 0.9);
      }
      case 'wake': {
        const h = r.hero(news.id);
        if (h) this.rays(n, h, HUE.gold, 1.6);
        return;
      }
      case 'pit':
        return this.pit(n, news);
      case 'urn': {
        const u = r.place.urns[news.i];
        if (!u) return;
        const crate = u.look === 'crate';
        fx.debris(at(u, 0.4), crate ? 12 : 9, 3.5, null, crate ? WOOD : CLAY, crate ? 0.2 : 0.15);
        return fx.smoke(at(u, 0.4), 3, 0.6, DUST);
      }
      case 'keg':
        // One more stands there: the dust comes down with it.
        if (news.on) fx.smoke(at(news, 0.1), 4, 0.7, DUST, 1.6);
        return;
      case 'spark': {
        const h = n.cast.hands.get(news.by);
        if (!h) return;
        fx.sparks(h, 9, 3, SPARKS[news.el], { fall: -2, life: 0.5 });
        return fx.mote({ ...h, kind: SPRITE.orb, size: 0.5, grow: -0.3, life: 0.25, hue: SPARKS[news.el], drag: 0 });
      }
      case 'flask': {
        const h = r.hero(news.by);
        if (h) for (let i = fx.few(16); i > 0; i--) fx.mote({ x: h.x + (random() - 0.5) * 0.8, y: h.y + random() * 1.4, z: h.z + (random() - 0.5) * 0.8, vy: 1 + random() * 1.5, size: 0.05 + random() * 0.05, life: 0.6 + random() * 0.5, hue: news.which ? HUE.wind : HUE.blood, drag: 0.4 });
        return;
      }
      case 'level':
        for (const h of r.heroes) if (!h.gone) this.rays(n, h, HUE.gold, 1.2);
        return;
      case 'drop':
        if (news.d.kind === 'chest') {
          fx.smoke(at(news.d, 0.1), 7, 1, DUST, 2.4);
          this.leave(n, news.d, STAMP.crack, 1.3, 0.8, 20);
          this.rays(n, news.d, HUE.gold, 1.3);
        }
        return;
      case 'got':
        fx.sparks(news, news.kind === 'chest' ? 24 : 7, news.kind === 'chest' ? 6 : 3, news.kind === 'globe' ? HUE.blood : HUE.gold, { fall: news.kind === 'chest' ? 9 : -1, life: news.kind === 'chest' ? 0.9 : 0.5 });
        if (news.kind === 'chest') {
          fx.debris(at(news, 0.4), 8, 4, null, WOOD, 0.16);
          n.flash(at(news, 1), 10, HUE.gold, 3, 0.7);
        }
        return;
      case 'item':
        if (news.n < 0) return;
        // What was in it rises and hangs in the air for a moment.
        fx.mote({ ...at(news, 0.7), kind: SPRITE.star, size: 0.9, vy: 1.6, drag: 1.8, life: 1.3, hue: HUE.gold, a: 1 });
        fx.mote({ ...at(news, 0.7), kind: SPRITE.orb, size: 0.34, vy: 1.6, drag: 1.8, life: 1.3, hue: HUE.bone, a: 1 });
        return this.column(n, news, 20, 0.5, 1.5, 4, HUE.gold);
      case 'gate':
        stage.bars(news.shut);
        if (news.shut) for (const g of r.place.gates) n.quake({ x: g.i * 4 + 2, z: g.k * 4 + 2 }, 0.5);
        return;
      case 'end':
        if (news.won && r.place.boss) this.nova(n, r.place.boss, 9, 'light');
        return;
      case 'ice':
        this.ring(n, { ...at(news), size: news.r * 1.2, hue: HUE.cold, life: 0.5 });
        return fx.debris(at(news, 0.2), 6, 4, null, SPLINTER, 0.16, CHIP.ice);
      case 'work': {
        const w = news.w;
        this.knows(w);
        if (w.kind === 'wall') {
          fx.smoke(at(w, 0.2), 4, 0.8, [0.15, 0.19, 0.215], 1.8);
          return fx.debris(at(w, 0.2), 4, 3.4, null, SPLINTER, 0.18, CHIP.ice);
        }
        fx.smoke(at(w, 0.1), 4, 0.6, DUST, 1.4);
        return fx.sparks(at(w, 0.3), 8, 4, HUE.amber, { life: 0.4 });
      }
      case 'unwork':
        return this.unwork(n, news.id, news.broken);
      case 'pod': {
        const p = r.place.pods[news.i];
        if (!p) return;
        fx.debris(at(p, 0.5), 9, 4.4, null, [0.13, 0.12, 0.05], 0.16);
        fx.smoke(at(p, 0.6), 8, 1.3, [0.2, 0.21, 0.07], 2.6);
        fx.sparks(at(p, 0.6), 22, 5, HUE.spore, { fall: 0.6, drag: 2.4, life: 1.3 });
        this.ring(n, { ...at(p), size: 3, hue: HUE.spore, life: 0.5 });
        return this.leave(n, p, STAMP.damp, 1.3, 0.7, 24);
      }
      case 'brush': {
        const b = r.place.brush[news.i];
        if (!b) return;
        if (news.s === 1) {
          this.ring(n, { ...at(b), size: b.r * 1.3, hue: HUE.fire, life: 0.6 });
          this.column(n, b, 16, b.r * 0.7, 2, 5, HUE.amber);
          n.flash(at(b, 1), b.r * 2 + 4, HUE.fire, 2.4, 0.5);
        } else if (news.s === 2) {
          this.leave(n, b, STAMP.ash, b.r * 1.05, 0.9, 60);
          fx.grass.burn(b.x, b.z, b.r * 1.1);
          fx.smoke(at(b, 0.3), 6, b.r * 0.5, [0.05, 0.048, 0.046], 1);
        }
        return;
      }
      case 'gift':
        return this.gift(n, news.by, news.on);
      case 'path': {
        const h = r.hero(news.by);
        if (!h) return;
        const look = PATH[news.path];
        this.ring(n, { ...at(h), size: 6, hue: look.hue, alpha: 1.4, life: 0.8 });
        this.rays(n, h, look.hue, 1.9);
        // From behind the shoulder the eye is close to it.
        fx.mote({ ...at(h, 2.2 + 0.4 * n.above), kind: SPRITE.glyph, vy: 0.35 * n.above, drag: 0, size: 0.2 + 0.55 * n.above, life: 1.9, hue: look.hue, seed: look.rune, turn: 0.6, spin: 0.5 });
        return n.quake(h, 0.35);
      }
      case 'altar':
        // It comes up out of the ground.
        fx.smoke(at(news, 0.2), 12, 1.3, DUST, 2.4);
        fx.debris(at(news, 0.3), 12, 5, null, ROCK[r.place.biome], 0.2);
        this.leave(n, news, STAMP.crack, 2.3, 1, 600, HUE.gold, 0.9);
        this.rays(n, news, HUE.gold, 2);
        return n.quake(news, 0.5);
      case 'shrine':
        return this.shrine(n, news.s);
      case 'act':
      case 'wind':
      case 'hurt':
      case 'boss':
      case 'zone':
      case 'unzone':
      case 'omen':
    }
  }

  /** A stain on the ground, if there is ground. */
  leave(n: Scene, q: Spot, row: number, size: number, much: number, life: number, hue: Rgb | null = null, hot = 0): void {
    const f = n.under(q.x, q.z);
    if (f < 90 && q.y - f < 2.4 && f - q.y < 1) n.fx.stamps.put(row, q.x, f, q.z, size, much, life, hue, hot);
  }
  /** Sparks that rise in a round column. */
  column(n: Scene, q: Spot, many: number, wide: number, slow: number, fast: number, hue: Rgb): void {
    const { fx } = n;
    for (let i = fx.few(many); i > 0; i--) {
      const a = random() * PI * 2;
      const d = wide * Math.sqrt(random());
      fx.mote({ x: q.x + cos(a) * d, y: q.y + 0.1, z: q.z + sin(a) * d, vy: slow + random() * (fast - slow), drag: 1.4, size: 0.045 + random() * 0.05, life: 0.5 + random() * 0.6, hue });
    }
  }
  private rays(n: Scene, h: Spot, hue: Rgb, size: number): void {
    const { fx } = n;
    this.ring(n, { ...at(h), size: size * 1.8, hue, alpha: 1.1, life: 0.7 });
    fx.bolt([at(h, 5.5), at(h)], hue, 0.4, 0.4, BEAM.trail);
    this.column(n, h, 18, size * 0.5, 1.5, 4.5, hue);
    n.flash(at(h, 1.5), 9, hue, 2, 0.6);
  }

  private swing(n: Scene, s: Extract<News, { e: 'swing' }>): void {
    const { fx, r } = n;
    const h = r.hero(s.by);
    const woven = h?.weave[h.weave.length - 1];
    const hue = woven && s.heavy ? SPARKS[woven] : h?.path ? PATH[h.path].hue : h ? OWN[h.cls] : HUE.amber;
    if (s.half < 0.2) {
      const [c, q] = [cos(s.yaw) * s.reach * 0.5, sin(s.yaw) * s.reach * 0.5];
      fx.bolt([{ x: s.x - c, y: s.y, z: s.z - q }, { x: s.x + c, y: s.y, z: s.z + q }], hue, 0.36, 0.26, BEAM.trail);
      fx.smoke(at(s, -0.9), 5, 0.8, DUST);
      return;
    }
    const flip = s.swing % 2 ? 1 : -1;
    // Grass that stands in its way is cut.
    if (h && h.cls !== 'warlock' && h.cls !== 'cleric') fx.grass.mow(s.x + cos(s.yaw) * s.reach * 0.55, s.z + sin(s.yaw) * s.reach * 0.55, s.reach * 0.5);
    fx.flat({ kind: MARK.slash, x: s.x, y: s.y + (s.heavy ? 0.1 : 0), z: s.z, size: s.reach * 1.06, yaw: s.yaw, a: min(PI, s.half), hue, alpha: s.heavy ? 1.15 : 0.8, life: s.heavy ? 0.34 : 0.26, flip, tilt: flip * 0.16 });
    // A heavy one carries a second, thinner edge behind it.
    if (s.heavy) fx.flat({ kind: MARK.slash, x: s.x, y: s.y - 0.12, z: s.z, size: s.reach * 0.86, yaw: s.yaw, a: min(PI, s.half), hue: HUE.bone, alpha: 0.4, life: 0.3, flip, tilt: flip * 0.16, wait: 0.05 });
  }

  /** A body against a wall: the wall keeps the mark. */
  private splat(n: Scene, s: Extract<News, { e: 'splat' }>): void {
    const { fx, r } = n;
    const spot = at(s, 0.9);
    fx.debris(spot, 7 + s.speed * 0.7, 3 + s.speed * 0.28, { x: s.nx, z: s.nz }, ROCK[r.place.biome], 0.17);
    fx.smoke(spot, 7, 1.1, DUST, 2);
    // Dust shoots out along the wall, to both sides.
    for (let i = fx.few(8); i > 0; i--) {
      const k = (random() < 0.5 ? -1 : 1) * (2 + random() * 3.4);
      fx.mote({ ...spot, y: spot.y + (random() - 0.5), kind: SPRITE.smoke, vx: -s.nz * k + s.nx, vy: random() * 1.6, vz: s.nx * k + s.nz, drag: 2.6, size: 0.35 + random() * 0.3, grow: 0.8, life: 0.9, hue: DUST, a: 0.75, turn: random() * 6 });
    }
    fx.sparks(spot, 8, 8, HUE.slam);
    for (let d = 0.1; d < 2.2; d += 0.1) {
      const [x, z] = [s.x - s.nx * d, s.z - s.nz * d];
      if (openAt(r.place, x, spot.y + 0.4, z)) continue;
      fx.stamps.put(STAMP.crack, x + s.nx * 0.12, spot.y + 0.1, z + s.nz * 0.12, 0.85 + min(1, s.speed * 0.05), 1, 26, null, 0, s.nx, s.nz);
      break;
    }
    fx.air.shock(spot.x, spot.y, spot.z, 1.6, min(0.6, s.speed * 0.03));
    if (s.speed > 9) n.stage.impact(min(0.5, s.speed * 0.03));
    n.quake(s, min(0.85, 0.25 + s.speed * 0.035));
  }

  private die(n: Scene, d: Extract<News, { e: 'die' }>): void {
    const { fx, stage, cast } = n;
    const joints = stage.joints(d.kind);
    if (joints.length) cast.fall(d.id, d.kind, joints, d.x, d.y, d.z, d.yaw, d.vx, d.vy, d.vz, d.elite);
    const spot = { x: d.x, y: d.y + FOES[d.kind].h * 0.5, z: d.z };
    const big = isBoss(d.kind) ? 4 : FOES[d.kind].mass > 200 || d.elite ? 2 : 1;
    fx.smoke(spot, 4 * big, 0.9 * big, DUST);
    const hue = d.kind === 'mara' ? HUE.soul : d.kind === 'husk' ? HUE.spore : HUE.amber;
    for (let i = fx.few(5 * big); i > 0; i--) fx.mote({ x: d.x + (random() - 0.5) * big, y: d.y + random() * 1.4 * big, z: d.z + (random() - 0.5) * big, vy: 0.8 + random() * 1.4, size: 0.05 + random() * 0.05, life: 0.8 + random() * 0.9, hue, drag: 0.6 });
    // Something leaves them.
    if (n.rich || big > 1) for (let i = big > 2 ? 5 : 1; i > 0; i--) fx.mote({ ...spot, x: spot.x + (random() - 0.5) * big * 0.5, z: spot.z + (random() - 0.5) * big * 0.5, kind: SPRITE.soul, vy: 0.9 + random() * 0.6, drag: 0.5, size: 0.22 + 0.1 * big, life: 1.3 + random() * 0.6, hue: HUE.soul, a: 0.5 });
    if (big > 2) {
      this.sweep(n, d, 5);
      fx.burst(d, 6, 1);
      n.stage.impact(1);
    }
    if (big > 1) {
      n.flash(spot, 9 * big, HUE.amber, 1.6 * big, 0.6);
      n.quake(d, 0.22 * big);
      this.leave(n, d, STAMP.ash, 0.9 * big, 0.85, 40);
    }
  }

  /** Fire that rolls outwards and turns into smoke, with sparks that fly far and fall. */
  private fireball(n: Scene, q: Spot, size: number, dirty: number): void {
    const { fx } = n;
    // Nobody who wants calm sees the white moment of it.
    const born = n.calm ? 0.2 : 0;
    for (let i = fx.few(6 + size * 2.6); i > 0; i--) {
      const [a, b] = [random() * PI * 2, random() * 1.25];
      const v = size * (0.9 + random() * 1.5);
      const smoke = 0.09 + 0.07 * random();
      fx.mote({ x: q.x + cos(a) * size * 0.16, y: q.y + 0.25 + random() * size * 0.18, z: q.z + sin(a) * size * 0.16, kind: SPRITE.fume, vx: cos(a) * cos(b) * v, vy: sin(b) * v * 0.9 + 0.5, vz: sin(a) * cos(b) * v, fall: -0.5, drag: 3.6, size: size * (0.17 + random() * 0.12), grow: size * (0.26 + random() * 0.2), life: (0.75 + random() * 0.75) * dirty, age: born, hue: [smoke, smoke * 0.88, smoke * 0.8], a: 0.95 });
    }
    for (let i = fx.few(16 + size * 5); i > 0; i--) {
      const [a, b] = [random() * PI * 2, 0.15 + random() * 1.2];
      const v = (3 + size * 2.4) * (0.4 + random());
      fx.mote({ x: q.x, y: q.y + 0.4, z: q.z, vx: cos(a) * cos(b) * v, vy: sin(b) * v, vz: sin(a) * cos(b) * v, fall: 13, drag: 0.9, size: 0.03 + random() * 0.035, life: 0.4 + random() * 0.8, hue: random() < 0.7 ? HUE.amber : HUE.fire });
    }
    // A few stay in the air long after it.
    for (let i = fx.few(8); i > 0; i--) fx.mote({ x: q.x + (random() - 0.5) * size, y: q.y + random() * size * 0.7, z: q.z + (random() - 0.5) * size, vx: (random() - 0.5) * 1.2, vy: 0.5 + random() * 1.1, vz: (random() - 0.5) * 1.2, drag: 0.6, size: 0.028, life: 1.4 + random() * 1.4, hue: HUE.fire });
  }
  /** Dust that runs out over the ground in a ring. */
  sweep(n: Scene, q: Spot, size: number, hue: Rgb = DUST, much = 1): void {
    const { fx } = n;
    const many = fx.few(10 * much + size * 2);
    for (let i = 0; i < many; i++) {
      const a = (i / many) * PI * 2 + random() * 0.5;
      const v = size * (2.1 + random() * 1.1);
      fx.mote({ x: q.x + cos(a) * size * 0.25, y: q.y + 0.18 + random() * 0.15, z: q.z + sin(a) * size * 0.25, kind: SPRITE.smoke, vx: cos(a) * v, vy: 0.25 + random() * 0.4, vz: sin(a) * v, drag: 3.1, size: 0.28 + size * 0.07, grow: 0.5 + size * 0.17, life: 0.7 + random() * 0.6, hue, a: 0.72, turn: random() * 6, spin: random() - 0.5 });
    }
  }

  private nova(n: Scene, q: Spot, r: number, how: Glow): void {
    const { fx } = n;
    const hue = GLOW[how];
    fx.burst(q, r * 0.7, 0.35);
    this.ring(n, { ...at(q), size: r, hue, alpha: 1.3, life: 0.5, a: random() * 9 });
    if (how === 'light') fx.bolt([at(q, 7), at(q)], HUE.light, 0.36, 0.4, BEAM.trail);
    if (how === 'blood') {
      // It is torn out of everybody and comes back.
      for (let i = fx.few(26); i > 0; i--) {
        const a = random() * PI * 2;
        const d = r * (0.6 + 0.4 * random());
        fx.mote({ x: q.x + cos(a) * d, y: q.y + 0.3 + random() * 1.4, z: q.z + sin(a) * d, vx: -cos(a) * d * 2, vy: 0.6, vz: -sin(a) * d * 2, drag: 0.4, size: 0.06, life: 0.55, hue: HUE.blood });
      }
    } else if (how === 'force' || how === 'wind') this.sweep(n, q, r * 0.7);
    else fx.sparks(at(q, 0.5), 18, r * 1.3, hue);
    if (how === 'cold') fx.grass.freeze(q.x, q.z, r * 0.8);
    n.flash(at(q, 1), r * 2 + 3, hue, 2.4, 0.4);
  }

  private boom(n: Scene, q: Spot, size: number, how: Glow): void {
    const { fx, r } = n;
    const hue = GLOW[how];
    const f = n.under(q.x, q.z);
    const low = { x: q.x, y: f < 90 && q.y - f < 2 ? f : q.y - 0.4, z: q.z };
    const hot = how === 'fire' || how === 'oil';
    const rock = ROCK[r.place.biome];
    fx.burst(low, size, how === 'oil' ? 1 : how === 'slam' || how === 'force' ? 0.75 : hot ? 0.7 : 0.3);
    if (how === 'slam') n.stage.impact(0.3);
    this.ring(n, { ...low, size: size * 1.15, hue, alpha: 1.2, life: 0.45, a: random() * 9 });
    const mark = LEAVES[how];
    if (mark) this.leave(n, q, mark.row, size * (mark.row === STAMP.crack ? 0.7 : 0.85), mark.much, hot ? 24 : 16, mark.hue, 1.6);
    switch (how) {
      case 'fire':
      case 'oil':
        // It hangs so high that the floor never cuts it in a straight line.
        if (!n.calm && this.fresh(n, q, true)) fx.mote({ ...at(low, min(size, 2.7) * 0.7), kind: SPRITE.glow, size: min(size, 2.7), life: 0.16, hue: [1, 0.40, 0.10], a: 0.5, drag: 0 });
        this.fireball(n, low, min(size, 4.5), how === 'oil' ? 1.5 : 1);
        // Tongues of fire run outwards over the ground.
        for (let i = fx.few(min(30, 8 + size * 4)); i > 0; i--) {
          const a = random() * PI * 2;
          const d = (0.35 + 0.35 * random()) * size;
          fx.mote({ x: q.x + cos(a) * d, y: low.y, z: q.z + sin(a) * d, kind: SPRITE.tongue, vx: cos(a) * size, vz: sin(a) * size, drag: 3.4, size: 0.5 + random() * 0.5, grow: 0.3, life: 0.3 + random() * 0.3, hue: HUE.fire, a: 0.9 });
        }
        this.sweep(n, low, size * 0.7, DUST, 0.5);
        fx.grass.burn(q.x, q.z, size * 0.75);
        break;
      case 'steam':
      case 'water':
        fx.smoke(at(low, 0.5), 14, size * 0.6, how === 'steam' ? [0.3, 0.34, 0.37] : [0.12, 0.17, 0.19], 3);
        fx.sparks(at(low, 0.4), 18, 8, how === 'steam' ? HUE.steam : [0.5, 0.64, 0.68]);
        break;
      case 'cold':
        fx.debris(at(low, 0.5), 16, 7, null, SPLINTER, 0.26, CHIP.ice);
        fx.sparks(at(low, 0.5), 14, 7, HUE.cold);
        // Cold air is heavy: it runs along the ground.
        this.sweep(n, low, size * 0.75, [0.15, 0.19, 0.21]);
        fx.grass.freeze(q.x, q.z, size * 0.9);
        break;
      case 'light':
        fx.sparks(at(low, 0.5), 18, 7, HUE.light);
        break;
      case 'storm':
        if (this.fresh(n, q, true)) this.fan(n, at(low, 0.6), 6, size * 0.8, HUE.storm);
        fx.sparks(at(low, 0.6), 16, 8, HUE.storm, { life: 0.4 });
        break;
      case 'spore':
        fx.smoke(at(low, 0.5), 10, size * 0.55, [0.115, 0.105, 0.042], 2.4);
        fx.sparks(at(low, 0.5), 18, 5, HUE.spore, { fall: 0.6, drag: 2.4, life: 1.3 });
        break;
      case 'arcane':
        fx.mote({ ...at(low, 0.8), kind: SPRITE.wisp, size: size * 0.5, grow: size * 0.4, life: 0.4, hue: HUE.arcane, a: 0.9, drag: 0 });
        fx.sparks(at(low, 0.6), 20, 8, HUE.arcane, { life: 0.6 });
        break;
      case 'blood':
        fx.sparks(at(low, 0.7), 24, 7, HUE.blood, { life: 0.6 });
        break;
      default:
        // Only air and stone.
        this.sweep(n, low, size);
        if (how === 'force' || how === 'wind') this.ring(n, { ...low, size: size * 0.8, hue: HUE.bone, alpha: 0.6, life: 0.4, wait: 0.06 });
    }
    if (hot || how === 'slam' || how === 'force') fx.debris(at(low, 0.3), 12, 5 + size, null, rock, 0.18);
    n.flash(at(low, 1.2), size * 2.4 + 3, hue, hot ? 4.2 : 2.2, 0.42);
    n.quake(q, how === 'oil' ? 0.85 : 0.22 + size * 0.07);
  }
  /** Lightning from the middle to all sides, down to the ground. */
  private fan(n: Scene, q: Spot, many: number, far: number, hue: Rgb): void {
    for (let i = 0; i < many; i++) {
      const a = (i / many) * PI * 2 + random();
      const [x, z] = [q.x + cos(a) * far, q.z + sin(a) * far];
      const f = n.under(x, z);
      n.fx.bolt([at(q), { x, y: f < 90 ? f + 0.05 : q.y, z }], hue, 0.3, 0.32);
    }
  }

  /** What others have laid on somebody goes off, in the colour of each of them. */
  private burst(n: Scene, q: Spot, size: number, ails: readonly Ail[]): void {
    const { fx } = n;
    const f = n.under(q.x, q.z);
    const low = { x: q.x, y: f < 90 && q.y - f < 3 ? f : q.y - 0.8, z: q.z };
    fx.mote({ ...at(q), kind: SPRITE.star, size: 1.9, life: 0.24, hue: HUE.bone, a: 0.9, drag: 0, turn: random() * 3 });
    for (let i = 0; i < ails.length; i++) {
      const k = ails[i]!;
      const hue = AIL[k];
      this.ring(n, { ...low, size: size * (1.15 - i * 0.16), hue, alpha: 1.5, life: 0.5, a: random() * 9, wait: i * 0.07 });
      // The sign that was over the head breaks out of it.
      fx.sparks(q, 14, 9, hue, { life: 0.55 });
      switch (k) {
        case 'chilled':
          fx.debris(q, 9, 6, null, SPLINTER, 0.26, CHIP.ice);
          break;
        case 'oiled':
          for (let o = fx.few(7); o > 0; o--) fx.mote({ ...at(q, (random() - 0.5) * 0.8), kind: SPRITE.wisp, vx: (random() - 0.5) * size * 2, vy: 1 + random() * 2, vz: (random() - 0.5) * size * 2, drag: 3, size: size * 0.2, grow: size * 0.22, life: 0.42, hue: random() < 0.5 ? DEEP : HUE.fire, a: 0.6 });
          break;
        case 'wet':
          fx.smoke(q, 7, 0.9, [0.16, 0.2, 0.22], 3);
          break;
        case 'bleeding':
          fx.sparks(q, 16, 6, HUE.blood, { size: 0.07, life: 0.7 });
          break;
        case 'marked':
          fx.bolt([at(q, 5), at(q)], HUE.light, 0.26, 0.34, BEAM.trail);
      }
    }
    const first = ails[0];
    this.leave(n, low, first === 'oiled' ? STAMP.soot : STAMP.crack, 0.9 + size * 0.42, 1, 22, first ? AIL[first] : null, 1.4);
    fx.burst(low, size, min(1, 0.4 + ails.length * 0.2));
    // The more was laid on somebody, the more the picture feels it.
    n.stage.impact(min(1, 0.15 + ails.length * 0.22));
    n.flash(q, size * 2.4 + 3, first ? AIL[first] : HUE.bone, 3, 0.4);
    n.quake(q, 0.3 + ails.length * 0.08);
  }

  /** Somebody big goes down on a knee: the ground feels it. */
  private breaks(n: Scene, q: Extract<News, { e: 'break' }>): void {
    const { fx, r } = n;
    const f = r.foes.find((o) => o.id === q.id);
    const high = f?.h ?? 2.2;
    this.ring(n, { ...at(q), size: 5.5, hue: HUE.bone, alpha: 1, life: 0.6 });
    this.ring(n, { ...at(q), size: 3.6, hue: HUE.gold, alpha: 1, life: 0.6, wait: 0.12 });
    fx.mote({ ...at(q, high * 0.7), kind: SPRITE.star, size: 2.3, life: 0.36, hue: HUE.gold, a: 1, drag: 0 });
    fx.debris(at(q, high * 0.6), 16, 7, null, [0.3, 0.26, 0.18], 0.2);
    fx.sparks(at(q, high * 0.7), 26, 9, HUE.gold, { life: 0.8 });
    this.sweep(n, q, 3.4);
    fx.burst(q, 4, 0.7);
    n.stage.impact(0.8);
    this.leave(n, q, STAMP.crack, (f?.r ?? 0.7) + 1.5, 1, 26);
    n.flash(at(q, high * 0.7), 12, HUE.gold, 3.4, 0.6);
    n.quake(q, 0.7);
  }

  private react(n: Scene, q: Spot, r: number, what: Reaction): void {
    const { fx } = n;
    const f = n.under(q.x, q.z);
    const low = { x: q.x, y: f < 90 ? f : q.y, z: q.z };
    switch (what) {
      case 'slick':
        fx.flat({ kind: MARK.slick, ...low, size: r * 1.05, hue: HUE.cold, alpha: 1.1, life: 1.5, a: random() });
        fx.debris(at(low, 0.15), 8, 4, null, SPLINTER, 0.2, CHIP.ice);
        fx.smoke(at(low, 0.15), 7, r * 0.4, [0.15, 0.19, 0.215], 1.6);
        return n.flash(at(low, 0.8), r * 2 + 3, HUE.cold, 1.8, 0.5);
      case 'cascade':
        fx.flat({ kind: MARK.cascade, ...low, size: r, hue: HUE.storm, alpha: 1.1, life: 0.95, a: random() });
        fx.sparks(at(low, 0.2), 24, 7, HUE.storm, { life: 0.5 });
        if (!n.calm) n.flash(at(low, 1), r + 5, HUE.storm, 2.6, 0.45);
        return;
      case 'steam':
        fx.smoke(at(low, 0.4), 16, r * 0.55, [0.27, 0.3, 0.325], 3.4);
        this.ring(n, { ...low, size: r * 1.3, hue: HUE.steam, alpha: 0.8, life: 0.6 });
        return this.column(n, low, 16, r * 0.5, 2, 6, HUE.steam);
      case 'blaze':
        return this.boom(n, at(low, 0.4), r, 'oil');
    }
  }

  /** Somebody has gone over the edge. What comes back up tells what lies down there. */
  private pit(n: Scene, q: Spot): void {
    const { fx } = n;
    const down = at(q, -1.6);
    switch (BiomeRegistry[n.r.place.biome].pit) {
      case 'lava':
        fx.sparks(down, 30, 11, HUE.fire, { life: 0.9 });
        fx.smoke(down, 6, 1.6, [0.07, 0.04, 0.03], 2);
        return n.flash(at(q, -1), 9, HUE.fire, 3, 0.5);
      case 'deep':
        fx.spray(down, 30, 0, 9, 0, 0.35, [0.5, 0.64, 0.68], { life: 0.8, fall: 14 });
        return fx.smoke(down, 6, 1.4, [0.13, 0.17, 0.19], 2.4);
      case 'abyss':
        fx.sparks(down, 24, 6, HUE.arcane, { fall: -1, life: 1.1 });
        return n.flash(at(q, -1), 9, HUE.arcane, 2, 0.6);
      default:
        fx.smoke(down, 9, 1.5, DUST, 1.8);
        fx.debris(at(q, -0.3), 6, 2, null, ROCK[n.r.place.biome], 0.14);
    }
  }

  /** Straight through everybody. The way it took stays in the air for a moment. */
  private rail(n: Scene, q: Extract<News, { e: 'rail' }>): void {
    const { fx } = n;
    const hue = GLOW[q.how];
    const to = { x: q.tx, y: q.ty, z: q.tz };
    const l = hypot(to.x - q.x, to.y - q.y, to.z - q.z) || 1;
    const [dx, dy, dz] = [(to.x - q.x) / l, (to.y - q.y) / l, (to.z - q.z) / l];
    fx.bolt([at(q), to], hue, 0.5, 0.42, BEAM.trail);
    fx.bolt([at(q), to], HUE.bone, 0.13, 0.55, BEAM.trail);
    if (q.how === 'storm') fx.bolt([at(q), to], hue, 0.75, 0.36);
    const many = fx.few(26);
    for (let i = 0; i < many; i++) {
      const d = (i / many) * l;
      const a = i * 0.9;
      // What it has pushed aside winds around the way.
      fx.mote({ x: q.x + dx * d - dz * cos(a) * 0.18, y: q.y + dy * d + sin(a) * 0.18, z: q.z + dz * d + dx * cos(a) * 0.18, vx: -dz * cos(a) * 1.4 + dx * 2, vy: sin(a) * 1.4, vz: dx * cos(a) * 1.4 + dz * 2, drag: 2, size: 0.05, life: 0.5 + random() * 0.3, hue });
    }
    fx.mote({ ...at(q), kind: SPRITE.star, size: 1.2, life: 0.18, hue, a: 0.9, drag: 0 });
    fx.sparks(to, 16, 8, hue, { life: 0.5 });
    fx.smoke(to, 5, 0.8, DUST, 2);
    n.flash(at(q), 8, hue, 2.4, 0.3);
    n.flash(to, 9, hue, 2.4, 0.4);
    n.quake(q, 0.35);
  }

  private unwork(n: Scene, id: number, broken: boolean): void {
    const w = this.known.get(id);
    this.known.delete(id);
    if (!w) return;
    const { fx } = n;
    if (w.kind === 'wall') {
      fx.debris(at(w, 1.2), broken ? 14 : 6, broken ? 6 : 2.4, null, SPLINTER, broken ? 0.42 : 0.3, CHIP.ice);
      fx.smoke(at(w, 0.8), broken ? 6 : 3, 0.9, [0.15, 0.19, 0.215], 2);
      if (broken) fx.sparks(at(w, 1.2), 12, 6, HUE.cold);
      return this.leave(n, w, STAMP.damp, 1.1, 0.6, 14);
    }
    if (w.kind === 'guard') {
      fx.debris(at(w, 0.7), 10, 4.4, null, [0.3, 0.21, 0.1], 0.2, CHIP.iron);
      fx.smoke(at(w, 0.6), 5, 0.7, [0.05, 0.048, 0.045], 1.6);
      return fx.sparks(at(w, 0.9), 14, 5, HUE.amber);
    }
    if (broken) {
      fx.debris(at(w, 0.2), 6, 5, null, [0.16, 0.13, 0.1], 0.14, CHIP.iron);
      fx.sparks(at(w, 0.3), 12, 7, w.hue);
    } else fx.smoke(at(w, 0.1), 2, 0.4, DUST);
  }

  private gift(n: Scene, by: number, on: boolean): void {
    const h = n.r.hero(by);
    if (!h) return;
    const { fx } = n;
    if (!on) return fx.smoke(at(h, 0.4), 6, 0.8, h.path === 'infernalist' ? [0.05, 0.042, 0.038] : DUST, 1.4);
    const hue = h.path === 'infernalist' ? HUE.fire : h.path ? PATH[h.path].hue : OWN[h.cls];
    this.ring(n, { ...at(h), size: 3.6, hue, alpha: 1.3, life: 0.55 });
    this.column(n, h, 26, 0.8, 2.5, 7, hue);
    fx.mote({ ...at(h, 1.1), kind: SPRITE.star, size: 1.7, life: 0.3, hue, a: 0.8, drag: 0 });
    n.flash(at(h, 1.4), 9, hue, 2.6, 0.6);
    n.quake(h, 0.25);
  }

  private shrine(n: Scene, s: Extract<News, { e: 'shrine' }>['s']): void {
    const q = n.r.shrine;
    if (!q) return;
    const { fx } = n;
    if (s === 'on') {
      // The curse runs over the ground as far as it will reach.
      fx.flat({ kind: MARK.wave, ...at(q), size: 26, hue: HUE.blood, alpha: 1.4, life: 1.3 });
      fx.flat({ kind: MARK.wave, ...at(q), size: 9, hue: HUE.blood, alpha: 1.4, life: 0.7 });
      this.column(n, q, 40, 1.4, 3, 9, HUE.blood);
      this.leave(n, q, STAMP.crack, 3.2, 1, 90, HUE.blood, 1.2);
      n.flash(at(q, 2), 18, HUE.blood, 4, 1.1);
      return n.quake(q, 0.8);
    }
    if (s === 'won') {
      this.nova(n, q, 9, 'light');
      return this.rays(n, q, HUE.gold, 2.4);
    }
    fx.smoke(at(q, 1), 14, 1.4, [0.05, 0.048, 0.046], 2);
    fx.sparks(at(q, 1.4), 16, 4, HUE.blood, { fall: 5, life: 0.8 });
  }
}
