import { gifted } from '../classes/deeds';
import { hale } from '../combat/ails';
import { BROKEN } from '../combat/blows';
import { CURSE } from '../enemies/shrine';
import { withCard, type Cards } from '../items/cards';
import { WARD, type Offer, type Stand } from '../items/economy';
import { count, type Satchel } from '../items/items';
import { ends, follows, moved, shown } from '../network/coopParkour';
import { Aim, Follow, Turn } from '../network/interpolate';
import type { Loot } from '../equipment/types';
import { moves, type Slot } from '../player/moves';
import { onChain } from '../player/parkour';
import { joined } from '../player/parkourCombat';
import { SLOTS as SPARKS } from '../player/weave';
import type { Now as CourseNow, Way } from '../modes/course';
import type { FateNow } from '../modes/fate';
import type { Run } from '../modes/run';
import { FOES } from '../realm/kinds';
import { isDown, toldOf, usedUp, useUp, type Used } from '../realm/masonry';
import { OWN, type Realm } from '../realm/realm';
import type { DropKind, News, Shrine, Work, Zone } from '../realm/types';
import type { Spot } from '../world/plan';
import { DOES, type FoeNow, type HeroNow, type Me, type Now } from './pack';

/** What a guest has said about its hero, in the browser of the host. */
export class Puppet {
  private readonly follow = new Follow(20);
  private readonly turn = new Turn(24);
  private readonly aim = new Aim(20);
  private last = -1;
  /** True when it is news. */
  hear(r: Realm, seat: number, m: Me): boolean {
    const h = r.hero(seat);
    if (!h || m.n <= this.last) return false;
    this.last = m.n;
    if (h.down) return false;
    // Nobody is suddenly somewhere else: then they stand again where they were last.
    if (!h.gone && !follows(r, h, m)) {
      r.brought.push({ id: seat, ...h.safe });
      return false;
    }
    if (h.gone) Object.assign(h, { gone: false, x: m.x, y: m.y, z: m.z, ox: m.x, oy: m.y, oz: m.z });
    if (m.roll > 0 && h.m.roll <= 0) r.tell({ e: 'roll', by: seat, x: m.x, y: m.y, z: m.z, dx: m.dx, dz: m.dz });
    this.follow.hear(m, { x: m.vx, y: m.vy, z: m.vz });
    this.turn.hear(m.yaw);
    this.aim.hear(m.aim);
    Object.assign(h, { grounded: m.grounded, sprinting: m.sprinting });
    // What is woven into a blow that is on its way came with the blow.
    if (!h.m.act || h.m.act.done) h.weave = m.weave;
    // The host counts down by itself between two packets.
    Object.assign(h.m, { roll: m.roll, dx: m.dx, dz: m.dz, safe: Math.max(m.safe, m.roll > 0 ? 0 : Math.min(h.m.safe, 0.05)) });
    moved(h, m.does);
    if (m.grounded && r.place.kind.length) h.safe = { x: m.x, y: m.y, z: m.z };
    return true;
  }
  step(r: Realm, seat: number, dt: number): void {
    const h = r.hero(seat);
    if (!h || h.down || h.gone) return;
    this.follow.step(h, dt);
    ends(r, h);
    if (!this.turn.heard) return;
    h.yaw = this.turn.step(dt);
    h.aim = this.aim.step(dt);
  }
}

/** The realm of a guest: the own hero is real, all others are where the host says. */
export class Mirror {
  private readonly heroes = new Map<number, Follow>();
  private readonly turns = new Map<number, Turn>();
  private readonly aims = new Map<number, Aim>();
  private readonly foes = new Map<number, Follow>();
  private readonly kegs = new Map<number, Follow>();
  private last = -1;
  private odd = 0;
  private late = 0;

  constructor(
    readonly r: Realm,
    private readonly me: number,
  ) {}

  private of(all: Map<number, Follow>, id: number, soft: number): Follow {
    let f = all.get(id);
    if (!f) all.set(id, (f = new Follow(soft)));
    return f;
  }

  now(n: Now): void {
    const { r } = this;
    if (n.n <= this.last) return;
    this.last = n.n;
    r.time = Math.abs(n.time - r.time) > 0.25 ? n.time : r.time + (n.time - r.time) * 0.2;
    r.level = n.level;
    r.portals = n.portals;
    r.shareSeen = n.xp;
    for (const h of n.heroes) this.hero(h);
    for (const f of n.foes) this.foe(f);
    for (const k of n.kegs) {
      const b = r.barrels.find((q) => q.id === k.id);
      if (!b) continue;
      b.fuse = k.fuse;
      this.of(this.kegs, k.id, 18).hear(k);
    }
  }
  private hero(q: HeroNow): void {
    const h = this.r.hero(q.seat);
    if (!h) return;
    if (h.cls === q.cls && h.path !== q.path) h.path = q.path;
    Object.assign(h, { hp: q.hp, max: q.max, shield: q.shield, gone: q.gone, gauge: q.gauge, raise: q.raise });
    // Only whoever comes later has missed the word that says when it began.
    if (q.gifted !== h.gift > 0 && (this.late = this.late + 1) > 20) gifted(h, q.gifted);
    if (q.gifted === h.gift > 0) this.late = 0;
    if (h.local) {
      // Falling and getting up are told by the news. Only somebody who comes back has missed them.
      this.odd = q.down !== h.down > 0 ? this.odd + 1 : 0;
      if (this.odd > 15) h.down = q.down ? 0.001 : 0;
      return;
    }
    if (h.cls !== q.cls) this.r.swap(h.id, q.cls);
    if (q.down !== h.down > 0) h.down = q.down ? 0.001 : 0;
    Object.assign(h, { grounded: q.grounded, sprinting: q.sprinting, weave: q.weave, ray: q.ray ? 0.3 : 0 });
    let turn = this.turns.get(h.id);
    if (!turn) this.turns.set(h.id, (turn = new Turn()));
    turn.hear(q.yaw);
    let aim = this.aims.get(h.id);
    if (!aim) this.aims.set(h.id, (aim = new Aim()));
    aim.hear(q.aim);
    Object.assign(h.m, { roll: q.roll, dx: q.dx, dz: q.dz, flow: q.does & DOES.flow ? 0.3 : 0 });
    moved(h, q.does);
    this.of(this.heroes, h.id, 16).hear(q, { x: q.vx, y: q.vy, z: q.vz });
  }
  private foe(q: FoeNow): void {
    const { r } = this;
    let f = r.foes.find((o) => o.id === q.id);
    if (!f) {
      f = r.spawn(q.kind, q.x, q.y, q.z, q.id) ?? undefined;
      if (!f) return;
    }
    // An act that goes on runs smoothly here, and only a new one begins where the host is.
    // Those who are suddenly elsewhere do not glide there.
    if (q.act === 'hit' && f.act !== 'hit' && FOES[q.kind].blows[q.mode]?.does === 'blink') {
      this.foes.delete(f.id);
      Object.assign(f, { x: q.x, y: q.y, z: q.z, ox: q.x, oy: q.y, oz: q.z });
    }
    const same = f.act === q.act && f.mode === q.mode && Math.abs(f.t - q.t) < 0.2;
    Object.assign(f, { act: q.act, mode: q.mode, long: q.long, yaw: q.yaw, hp: q.hp * f.max, elite: q.elite, affix: q.affix, keeper: q.keeper, jar: q.jar, broken: q.broken ? (f.broken > 0 ? f.broken : BROKEN) : 0, burning: q.burning ? 1 : 0, stun: q.stun ? 0.2 : 0, thrown: q.thrown ? 0.2 : 0, grounded: !q.thrown, guard: q.guard ? 1 : 0, veil: q.veil ? 1 : 0, haste: q.haste ? 1 : 0 });
    if (!same) f.t = q.t;
    f.ail = hale();
    for (const k of q.ails) f.ail[k] = 1;
    this.of(this.foes, f.id, q.thrown ? 26 : 14).hear(q);
  }

  /** What has happened there, done here. Gives back what is worth looking at. */
  news(list: readonly News[]): News[] {
    const { r, me } = this;
    return list.filter((n) => {
      const mine = r.hero(me);
      switch (n.e) {
        case 'act': {
          const h = r.hero(n.by);
          if (!h || h.local) return false;
          h.m.act = { slot: n.slot as Slot, t: 0, long: n.long, done: false };
          h.swing++;
          h.yaw = n.yaw;
          return true;
        }
        case 'climb':
        case 'kick':
        case 'dash':
        case 'slide':
        case 'plunge':
        case 'launch':
        case 'finish': {
          const h = r.hero(n.by);
          if (h && !h.local) shown(h, n);
          if (h && n.e === 'finish') joined(r, h, n);
          return true;
        }
        case 'dress': {
          // The own clothes are known here before anybody else knows them.
          const h = r.hero(n.by);
          if (h && !h.local) r.looks(h, n.look);
          return true;
        }
        case 'secret':
        case 'hanging':
          toldOf(r, n);
          return true;
        case 'lift': {
          // Whoever is pulled up here pulls themselves. For friends only hands and feet are shown.
          const h = r.hero(n.by);
          const to = isDown(r, n.i) ? r.place.lifts[n.i]?.to : undefined;
          toldOf(r, n);
          if (h && !h.local && to) onChain(h, to);
          return true;
        }
        case 'loot':
          r.loot.push({ ...n.l });
          return true;
        case 'taken': {
          const i = r.loot.findIndex((l) => l.id === n.id);
          if (i >= 0) r.loot.splice(i, 1);
          return true;
        }
        case 'shot':
          if (n.s.id < OWN && !r.shots.some((s) => s.id === n.s.id)) r.shots.push({ ...n.s, met: [], ghost: true });
          return true;
        case 'gone': {
          const i = r.shots.findIndex((s) => s.id === n.id);
          if (i >= 0) r.shots.splice(i, 1);
          return true;
        }
        case 'hit': {
          const f = r.foes.find((o) => o.id === n.id);
          if (f) f.still = 0;
          if (f?.kind === 'dummy') r.count(n.n);
          // About as much as it was. The way home brings the exact number along.
          const by = r.hero(n.by);
          if (by && f && f.kind !== 'dummy') by.dealt += Math.min(n.n, Math.max(0, f.hp));
          if (n.by === me && mine && (n.how === 'splat' || n.how === 'crit')) mine.hold = 0.035;
          return true;
        }
        case 'die': {
          const i = r.foes.findIndex((f) => f.id === n.id);
          if (i >= 0) r.foes.splice(i, 1);
          this.foes.delete(n.id);
          const h = r.hero(n.by);
          if (h) r.credit(h, n.kind);
          r.mourn(n.kind);
          return true;
        }
        case 'fall': {
          const h = r.hero(n.id);
          if (h) {
            Object.assign(h, { hp: 0, down: 0.001, wx: 0, wz: 0, heal: 0, gift: 0, ray: 0 });
            h.m = moves();
          }
          return true;
        }
        case 'wake': {
          const h = r.hero(n.id);
          if (h) {
            Object.assign(h, { down: 0, stun: 0, thrown: 0 });
            h.m = moves();
            h.m.safe = 2;
          }
          return true;
        }
        case 'urn':
          if (n.i in r.urns) r.urns[n.i] = false;
          if (n.by === me && mine) r.fill(mine, 0.06);
          return true;
        case 'keg': {
          const i = r.barrels.findIndex((b) => b.id === n.id);
          if (n.on && i < 0) r.barrel(n, n.id);
          else if (!n.on && i >= 0) r.barrels.splice(i, 1);
          this.kegs.delete(n.id);
          return false;
        }
        case 'drop':
          r.drops.push({ ...n.d });
          return false;
        case 'got': {
          const i = r.drops.findIndex((d) => d.id === n.id);
          if (i >= 0) r.drops.splice(i, 1);
          if (n.kind === 'ash') r.ash += n.n;
          else if (n.kind === 'stone') r.stones.push(n.n);
          else if (n.kind === 'soul') r.souls += n.n;
          return true;
        }
        case 'zone':
          r.zones.push({ ...n.z });
          return true;
        case 'unzone': {
          const i = r.zones.findIndex((z) => z.id === n.id);
          if (i >= 0) r.zones.splice(i, 1);
          return true;
        }
        case 'work':
          r.stand({ ...n.w });
          return true;
        case 'unwork': {
          const w = r.works.find((q) => q.id === n.id);
          if (w) r.unwork(w, n.broken);
          return true;
        }
        case 'omen':
          r.omens.push({ ...n.o, met: [] });
          return true;
        case 'pod':
          if (n.i in r.pods) r.pods[n.i] = false;
          return true;
        case 'brush':
          if (n.i in r.brush) r.brush[n.i] = n.s;
          return true;
        case 'bounce': {
          const s = r.shots.find((q) => q.id === n.id);
          if (s) Object.assign(s, { x: n.x, y: n.y, z: n.z, vx: n.vx, vy: n.vy, vz: n.vz, home: -1, life: Math.max(s.life, 0.5) });
          return true;
        }
        case 'gift': {
          const h = r.hero(n.by);
          if (h) gifted(h, n.on);
          return true;
        }
        case 'path': {
          const h = r.hero(n.by);
          if (h) Object.assign(h, { path: n.path, gift: 0, ray: 0 });
          return true;
        }
        case 'altar':
          r.altar = { x: n.x, y: n.y, z: n.z };
          return true;
        case 'shrine':
          if (r.shrine) Object.assign(r.shrine, { state: n.s, left: n.s === 'on' ? CURSE : 0 });
          return true;
        case 'item':
          r.items[n.id] = Math.max(0, count(r.items, n.id) + n.n);
          return true;
        case 'print':
        case 'scrap':
          r.items[n.from] = Math.max(0, count(r.items, n.from) - 1);
          r.items[n.to] = count(r.items, n.to) + 1;
          return true;
        case 'offer': {
          r.offers.push({ ...n.o });
          const h = r.hero(n.o.seat);
          if (h && n.o.of === 'card') h.ward = WARD;
          return n.o.seat === me;
        }
        case 'picked': {
          const i = r.offers.findIndex((o) => o.id === n.id);
          if (i >= 0) r.offers.splice(i, 1);
          return true;
        }
        case 'card': {
          const h = r.hero(n.by);
          if (h) h.cards = withCard(h.cards, n.id);
          return true;
        }
        case 'souls':
          Object.assign(r, { souls: n.n, keys: n.keys });
          return true;
        case 'fixture': {
          const f = r.fixtures[n.i];
          if (f) for (const o of r.fixtures) if (o === f || (f.set >= 0 && o.set === f.set)) o.used = true;
          return true;
        }
        case 'stand':
          r.fixtures.push({ ...n.f });
          return true;
        case 'ways':
          r.ways = n.list.map((w) => ({ ...w }));
          return true;
        case 'mode':
          r.course.hear(n.now);
          return false;
        case 'fate':
          r.fate.hear(n.now);
          return false;
        case 'flip':
          r.fate.flipped(n.card);
          return true;
        case 'evolve':
          r.foeItems[n.id] = count(r.foeItems, n.id) + 1;
          return true;
        case 'break': {
          const f = r.foes.find((q) => q.id === n.id);
          if (f) f.broken = BROKEN;
          return true;
        }
        case 'ice':
          r.freeze(n, n.r, n.by);
          return true;
        case 'gate':
          r.shut(n.shut);
          return true;
        case 'boss':
          r.phase = 'boss';
          return true;
        case 'end':
          r.phase = n.won ? 'won' : 'lost';
          if (n.won) r.toll.done = true;
          return true;
        case 'level':
          r.level = n.n;
          return true;
        default:
          return true;
      }
    });
  }

  /** The host has pushed the own hero, or set it down somewhere. */
  push(j: Spot): void {
    const h = this.r.hero(this.me);
    if (h && !h.down) this.r.shoved(h, j.x, j.y, j.z);
  }
  put(at: Spot): void {
    const h = this.r.hero(this.me);
    if (!h) return;
    Object.assign(h, { x: at.x, y: at.y, z: at.z, ox: at.x, oy: at.y, oz: at.z, vx: 0, vy: 0, vz: 0, grounded: true, thrown: 0, stun: 0, camp: { ...at }, safe: { ...at } });
    h.sparks = Math.max(h.sparks, SPARKS);
  }

  /** Before every step of the rules. */
  step(dt: number): void {
    const { r } = this;
    for (const h of r.heroes) {
      if (h.local || h.down) continue;
      this.heroes.get(h.id)?.step(h, dt);
      ends(r, h);
      const [turn, aim] = [this.turns.get(h.id), this.aims.get(h.id)];
      if (turn) h.yaw = turn.step(dt);
      if (aim) h.aim = aim.step(dt);
    }
    for (const f of r.foes) {
      if (f.act === 'sleep') continue;
      f.t += dt;
      f.still += dt;
      if (f.broken > 0) f.broken = Math.max(0.01, f.broken - dt);
      this.foes.get(f.id)?.step(f, dt);
    }
    for (const b of r.barrels) {
      if (b.fuse > 0) b.fuse = Math.max(0.01, b.fuse - dt);
      this.kegs.get(b.id)?.step(b, dt);
    }
  }
}

/* ------------------------------------------------------------ for whoever comes later */

export interface Whole {
  time: number;
  level: number;
  phase: Realm['phase'];
  portals: number;
  /** The numbers of those who are still there. */
  foes: number[];
  kegs: { id: number; x: number; y: number; z: number }[];
  loot: Loot[];
  /** The numbers of the broken ones. */
  urns: number[];
  drops: { id: number; kind: DropKind; n: number; x: number; y: number; z: number }[];
  pods: number[];
  /** How every patch of it is. */
  brush: number[];
  shrine: Pick<Shrine, 'state' | 'left'> | null;
  altar: Spot | null;
  items: Satchel;
  foeItems: Satchel;
  souls: number;
  keys: number;
  dear: number;
  /** Fixtures of the place that are used up, and those that came later. */
  used: number[];
  stands: Stand[];
  offers: Offer[];
  cards: { seat: number; cards: Cards }[];
  works: Work[];
  zones: Zone[];
  /** What the party came here with, and what has been added since. */
  run: Run;
  xp: number;
  ash: number;
  stones: number[];
  toll: Realm['toll'];
  ways: Way[];
  now: CourseNow;
  fate: FateNow;
  /** Walls that have fallen, bowls that have come down, chains that hang. */
  masonry: Used;
}
export const wholeOf = (r: Realm): Whole => ({
  time: r.time, level: r.level, phase: r.phase, portals: r.portals,
  foes: r.foes.filter((f) => f.hp > 0).map((f) => f.id),
  kegs: r.barrels.map(({ id, x, y, z }) => ({ id, x, y, z })),
  loot: r.loot.map((l) => ({ ...l })),
  urns: r.urns.flatMap((whole, i) => (whole ? [] : [i])),
  drops: r.drops.map(({ id, kind, n, x, y, z }) => ({ id, kind, n, x, y, z })),
  pods: r.pods.flatMap((whole, i) => (whole ? [] : [i])),
  brush: [...r.brush],
  shrine: r.shrine && { state: r.shrine.state, left: r.shrine.left },
  altar: r.altar && { ...r.altar },
  items: { ...r.items }, foeItems: { ...r.foeItems }, souls: r.souls, keys: r.keys, dear: r.dear,
  used: r.fixtures.flatMap((f, i) => (f.used ? [i] : [])),
  stands: r.fixtures.slice(r.place.fixtures?.length ?? 0).map((f) => ({ ...f })),
  offers: r.offers.map((o) => ({ ...o, list: [...o.list] })),
  cards: r.heroes.map((h) => ({ seat: h.id, cards: { ...h.cards } })),
  works: r.works.map((w) => ({ ...w })),
  zones: r.zones.map((z) => ({ ...z })),
  run: r.run, xp: r.xp, ash: r.ash, stones: [...r.stones], toll: { ...r.toll, masters: [...r.toll.masters] }, ways: r.ways.map((q) => ({ ...q })), now: { ...r.course.now }, fate: r.fate.told(), masonry: usedUp(r),
});
export function adopt(r: Realm, w: Whole): void {
  r.resume(w.run);
  Object.assign(r, { time: w.time, level: w.level, phase: w.phase, portals: w.portals });
  const alive = new Set(w.foes);
  for (let i = r.foes.length - 1; i >= 0; i--) if (!alive.has(r.foes[i]!.id)) r.foes.splice(i, 1);
  for (let i = r.barrels.length - 1; i >= 0; i--) if (!w.kegs.some((k) => k.id === r.barrels[i]!.id)) r.barrels.splice(i, 1);
  for (const k of w.kegs) {
    const b = r.barrels.find((q) => q.id === k.id);
    if (b) Object.assign(b, { x: k.x, y: k.y, z: k.z, ox: k.x, oy: k.y, oz: k.z });
    else r.barrel(k, k.id);
  }
  for (const i of w.urns) if (i in r.urns) r.urns[i] = false;
  for (const d of w.drops) r.drops.push({ ...d, ox: d.x, oy: d.y, oz: d.z, vy: 0, t: 1 });
  r.loot.push(...w.loot.map((l) => ({ ...l })));
  for (const i of w.pods) if (i in r.pods) r.pods[i] = false;
  w.brush.forEach((s, i) => i in r.brush && (r.brush[i] = s));
  if (r.shrine && w.shrine) Object.assign(r.shrine, w.shrine);
  r.altar = w.altar;
  Object.assign(r.items, w.items);
  Object.assign(r.foeItems, w.foeItems);
  Object.assign(r, { souls: w.souls, keys: w.keys, dear: w.dear });
  r.fixtures.push(...w.stands.map((f) => ({ ...f })));
  for (const i of w.used) if (r.fixtures[i]) r.fixtures[i].used = true;
  r.offers.push(...w.offers.map((o) => ({ ...o })));
  for (const c of w.cards) {
    const h = r.hero(c.seat);
    if (h) h.cards = c.cards;
  }
  for (const q of w.works) r.stand({ ...q });
  r.zones.push(...w.zones.map((z) => ({ ...z })));
  if (w.phase === 'boss') r.shut(true);
  Object.assign(r, { xp: w.xp, ash: w.ash, stones: [...w.stones], ways: w.ways.map((q) => ({ ...q })) });
  Object.assign(r.toll, w.toll);
  r.course.hear(w.now);
  r.fate.hear(w.fate);
  useUp(r, w.masonry);
}
