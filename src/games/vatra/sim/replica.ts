import { BRAZIERS, type Brazier, type Choice, type Deed, type Drop, type Foe, type Hero, type Input, type Outcome, type Shot, type Sight, type Soul, type Zone } from '../types';
import { cleanDeeds, cleanState, cleanZones, dropOf, isRaw, isTime, numbers, places } from './clean';
import { FOE, foeStats, lightOf, morokHealth, needOf, ORBS, statsOf } from './data';
import { unpack, type FoeBits, type HeroBits, type Quick, type ShotBits, type ZoneBits } from './packet';
import type { State } from './sender';
import { FLASH, spreadOf, steer } from './things';
import { fly, walk } from './walk';

/** The night as a guest sees it. It is shown a moment late, so that there is always a next packet to walk towards. */

/** So far behind the host, in seconds. More when packets come seldom. */
const BEHIND = { least: 0.12, most: 0.3 };
/** The dead walk on by themselves for so long when a packet is late, and are forgotten when nothing was heard of them for `FORGET`. */
const ON = 0.45;
const FORGET = 5;
/** No picture moves anybody farther than this, unless he really is somewhere else. */
const STRIDE = 0.8;
const JUMP = 7;
/** A guest who is so far from where the host sees him for so long gives in. */
const ASTRAY = { metres: 6, seconds: 1.5 };
/** Packets with a clock that is so many seconds off are only believed when several of them agree. */
const ODD = { seconds: 3, times: 4 };
const MOST_LATER = 3000;
const MOST_THINGS = 400;

/** Where somebody was when he was last heard of, and where he was heading. */
interface Track {
  t: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Seconds since then. */
  silent: number;
}
interface FoeTrack extends Track {
  foe: Foe;
  face: number;
}
interface HeroTrack extends Track {
  hero: Hero;
  back: number;
  /** Seconds the own hero has been too far from there. */
  astray: number;
}
type Flying = Soul & { to: number; v: number };
type Burning = Zone & { full: number; grow: number };
type Loose = Shot & { goal: Foe | null; dx: number; dz: number };

export class Replica implements Sight {
  phase: Sight['phase'] = 'play';
  time = 0;
  fire = 1;
  fireR = lightOf(1);
  level = 1;
  xp = 0;
  need = needOf(1);
  heroes: Hero[] = [];
  foes: Foe[] = [];
  souls: Flying[] = [];
  drops: Drop[] = [];
  shots: Loose[] = [];
  zones: Burning[] = [];
  braziers: Brazier[] = BRAZIERS.map(([x, z]) => ({ x, z, lit: 0 }));
  choice: Choice | null = null;
  outcome: Outcome | null = null;

  private readonly tracks = new Map<number, FoeTrack>();
  private readonly leads = new Map<number, HeroTrack>();
  /** What will happen when the picture has got there. */
  private later: { t: number; run: () => void }[] = [];
  private happened: Deed[] = [];
  /** Numbers of packets, shots, zones and the dead that have already been here. */
  private readonly packets = new Known(200);
  private readonly shown = new Known(600);
  private readonly buried = new Known(600);
  private own = { x: 0, z: 3, face: 0, moving: false };

  /** The newest time heard of, the time it should be at the host now, and whether the dead walk there. */
  private latest = -1;
  private host = 0;
  private runs = true;
  private gap = 0.05;
  private since = 0;
  private odd: number[] = [];
  private flashes = 0;

  constructor(private readonly seat: number) {}

  /* ------------------------------------------------------------ what comes in */

  quick(bytes: ArrayBuffer): void {
    const q = unpack(bytes);
    if (!q || this.packets.has(q.n) || !this.hear(q.t)) return;
    this.packets.add(q.n);
    if (q.t >= this.latest) this.runs = q.runs;
    for (const h of q.heroes) this.hearHero(h, q.t);
    for (const f of q.foes) this.hearFoe(f, q.t);
    // Sounds that come far too late are left out.
    if (q.t > this.time - 0.6) this.at(q.t, () => this.show(q));
  }

  sure(data: unknown): void {
    if (!isRaw(data) || !isTime(data.t)) return;
    if (data.all === true) this.begin(data.t);
    // This has to be done even if its clock is wrong, then right away.
    const t = this.hear(data.t) ? data.t : this.time;
    const state = cleanState(data.n);
    const [killed, gone, merged] = [numbers(data.k, 1), numbers(data.v, 1), numbers(data.m, 1)];
    const [souls, flights] = [places(numbers(data.s, 4), 1, 2), numbers(data.f, 2)];
    const [drops, picked] = [places(numbers(data.d, 4), 2, 3), numbers(data.p, 2)];
    const [zones, deeds] = [cleanZones(data.z), cleanDeeds(data.e)];
    const run = (): void => {
      if (state) this.become(state);
      for (const [id, x, z, worth] of souls) this.addSoul(id!, x!, z!, worth!);
      for (const [id, hero] of flights) this.call(id!, hero!);
      for (const [id] of merged) this.souls = this.souls.filter((s) => s.id !== id);
      for (const [id, kind, x, z] of drops) this.addDrop(id!, kind!, x!, z!);
      for (const [id, hero] of picked) this.pick(id!, hero!);
      for (const [id] of killed) this.bury(id!, true);
      for (const [id] of gone) this.bury(id!, false);
      for (const zone of zones) this.addZone(zone, t);
      this.tell(...deeds);
    };
    if (data.all === true) run();
    else this.at(t, run);
  }

  /** Everything from the beginning: somebody has just come, or come back. */
  private begin(t: number): void {
    Object.assign(this, { later: [], souls: [], drops: [], shots: [], zones: [], foes: [], heroes: [], choice: null, outcome: null, phase: 'play' });
    for (const known of [this.packets, this.shown, this.buried]) known.clear();
    this.tracks.clear();
    this.leads.clear();
    this.odd = [];
    this.runs = true;
    this.latest = this.host = this.time = t;
  }

  /** Sets the clock by the time of a packet. Returns false when that cannot be right. */
  private hear(t: number): boolean {
    if (this.latest < 0) this.latest = this.host = this.time = t;
    if (Math.abs(t - this.latest) > ODD.seconds && !this.agreed(t)) return false;
    if (t > this.latest) {
      this.gap += (Math.min(0.4, this.since) - this.gap) * 0.15;
      this.since = 0;
      this.latest = t;
    }
    const off = t - this.host;
    // The quickest packets tell best how late it is at the host.
    this.host += Math.abs(off) > 1 ? off : off * (off > 0 ? 0.3 : 0.04);
    return true;
  }

  private agreed(t: number): boolean {
    this.odd = this.odd.filter((one) => Math.abs(one - t) < ODD.seconds);
    this.odd.push(t);
    if (this.odd.length < ODD.times) return false;
    // The clock of the host really has gone somewhere else.
    this.odd = [];
    this.latest = this.host = this.time = t;
    return true;
  }

  private at(t: number, run: () => void): void {
    let i = this.later.length;
    while (i > 0 && this.later[i - 1].t > t) i--;
    this.later.splice(i, 0, { t, run });
    if (this.later.length > MOST_LATER) this.later.shift()!.run();
  }

  private hearHero(h: HeroBits, t: number): void {
    let lead = this.leads.get(h.id);
    if (!lead) {
      const { back, ...seen } = h;
      lead = { hero: { ...seen, name: '', gifts: {} }, t, x: h.x, z: h.z, vx: 0, vz: 0, silent: 0, back, astray: 0 };
      this.leads.set(h.id, lead);
      this.heroes = [...this.leads.values()].map((one) => one.hero).sort((a, b) => a.id - b.id);
      if (h.id === this.seat) this.stand(h.x, h.z, h.face);
      return;
    }
    const first = lead.t < 0;
    follow(lead, t, h.x, h.z);
    // Until now it was only known who he is, not where.
    if (first) Object.assign(lead.hero, { x: h.x, z: h.z, face: h.face });
    if (h.id !== this.seat || h.back === lead.back) return;
    lead.back = h.back;
    this.stand(h.x, h.z, this.own.face);
  }

  private stand(x: number, z: number, face: number): void {
    this.own = { x, z, face, moving: false };
  }

  private hearFoe(f: FoeBits, t: number): void {
    if (this.buried.has(f.id)) return;
    const { kind, rank, elite } = f;
    let track = this.tracks.get(f.id);
    if (!track) {
      const maxHp = kind === 'morok' ? morokHealth(this.heroes.length) : foeStats(kind, rank, elite, this.time, this.heroes.length).hp;
      const foe: Foe = { id: f.id, kind, rank, elite, x: f.x, z: f.z, face: f.face, hp: maxHp * f.left, maxHp, hurt: 99, swing: 99, stun: 0, burning: f.burning, slowed: f.slowed };
      // Most of them walk where they look.
      const speed = f.stunned || kind === 'archer' ? 0 : FOE[kind].speed * 0.9;
      track = { foe, face: f.face, t, x: f.x, z: f.z, vx: Math.cos(f.face) * speed, vz: Math.sin(f.face) * speed, silent: 0 };
      this.tracks.set(f.id, track);
      this.foes.push(foe);
      return;
    }
    if (!follow(track, t, f.x, f.z)) return;
    const { foe } = track;
    track.face = f.face;
    const hp = foe.maxHp * f.left;
    if (hp < foe.hp - 1e-6) foe.hurt = 0;
    if (f.struck && foe.swing > 0.5) foe.swing = 0;
    Object.assign(foe, { hp, burning: f.burning, slowed: f.slowed, stun: f.stunned ? 0.3 : 0 });
  }

  /** The rest of a packet, at the moment it belongs to. */
  private show(q: Quick): void {
    Object.assign(this, { fire: q.fire, fireR: lightOf(q.fire), xp: q.xp, need: q.need });
    q.lit.forEach((lit, i) => (this.braziers[i].lit = lit));
    for (const h of q.heroes) this.dress(h);
    for (const zone of q.zones) this.addZone(zone, q.t);
    for (const s of q.shots) this.addShot(s, q.t);
    if (q.spent.length) this.shots = this.shots.filter((s) => !q.spent.includes(s.id));
    for (const id of q.spent) this.shown.add(id);
    for (const { id, amount, crit } of q.hits) {
      const foe = this.tracks.get(id)?.foe;
      if (foe) this.tell({ type: 'hit', x: foe.x, z: foe.z, amount, crit, kind: foe.kind });
    }
    for (const { type, hero, x, z, amount } of q.deeds) {
      if (type === 'burst') this.flash(x, z, amount);
      else this.tell(type === 'hurt' ? { type, hero, amount, x, z } : { type, hero, x, z });
    }
  }

  private dress(h: HeroBits): void {
    const hero = this.leads.get(h.id)?.hero;
    if (!hero) return;
    const { x, z, face, moving, back, ...rest } = h;
    Object.assign(hero, rest);
    if (h.id !== this.seat) Object.assign(hero, { face, moving });
    // The host decides whom a blow is meant for.
    else if (h.swing < 0.3) this.own.face = face;
  }

  private become({ level, heroes, choice, outcome }: State): void {
    this.level = level;
    for (const h of heroes) {
      const hero = this.leads.get(h.id)?.hero ?? this.expect(h);
      Object.assign(hero, h);
    }
    this.choice = choice;
    this.outcome = outcome;
    this.phase = outcome ? 'over' : choice ? 'choose' : 'play';
  }

  /** A hero whose first quick packet is still on the way. */
  private expect({ id, cls, name, gifts }: State['heroes'][number]): Hero {
    const stats = statsOf(cls, gifts);
    this.hearHero({ id, cls, x: 0, z: 3, face: 0, moving: false, hp: stats.hp, maxHp: stats.hp, shield: 0, down: false, revive: 0, wait: 0, waitMax: stats.wait, swing: 99, cast: 99, hurt: 99, light: stats.light, orbs: 0, orbit: 0, orbitR: 0, aura: 0, gone: false, kills: 0, dealt: 0, back: -1 }, -1);
    return Object.assign(this.leads.get(id)!.hero, { name, gifts });
  }

  /* ------------------------------------------------------------ things */

  /** What the own hero throws begins where he is on this screen, not where he was a moment ago. */
  private ahead(by: number): { dx: number; dz: number } {
    const lead = by === this.seat ? this.leads.get(by) : undefined;
    if (!lead) return { dx: 0, dz: 0 };
    const [dx, dz] = [this.own.x - lead.x, this.own.z - lead.z];
    return Math.hypot(dx, dz) < 4 ? { dx, dz } : { dx: 0, dz: 0 };
  }

  private addZone({ id, kind, by, x, z, full, face, wide, age, life, grow }: ZoneBits, t: number): void {
    if (this.shown.has(id) || this.zones.length > MOST_THINGS) return;
    this.shown.add(id);
    const now = age + Math.max(0, this.time - t);
    if (now >= life) return;
    const { dx, dz } = kind === 'burn' ? { dx: 0, dz: 0 } : this.ahead(by);
    const zone: Burning = { id, kind, x: x + dx, z: z + dz, r: 0, face, wide, age: now, life, full, grow };
    zone.r = spreadOf(zone);
    this.zones.push(zone);
  }

  private flash(x: number, z: number, r: number): void {
    if (this.zones.length > MOST_THINGS) return;
    this.zones.push({ id: -1 - (this.flashes++ % 1e6), kind: 'burst', x, z, r, face: 0, wide: 0, age: 0, life: FLASH, full: r, grow: 0 });
    this.tell({ type: 'burst', x, z, r });
  }

  private addShot({ id, kind, by, x, z, vx, vz, life }: ShotBits, t: number): void {
    if (this.shown.has(id) || this.shots.length > MOST_THINGS) return;
    this.shown.add(id);
    const late = Math.max(0, this.time - t);
    const { dx, dz } = this.ahead(by);
    const goal = kind === 'spark' ? this.nearest(x + vx * 0.4, z + vz * 0.4) : null;
    this.shots.push({ id, kind, x: x + vx * late + dx, z: z + vz * late + dz, vx, vz, life: life - late, goal, dx, dz });
  }

  private nearest(x: number, z: number): Foe | null {
    let [best, found]: [number, Foe | null] = [12, null];
    for (const f of this.foes) {
      const far = Math.hypot(f.x - x, f.z - z);
      if (far < best) [best, found] = [far, f];
    }
    return found;
  }

  private addSoul(id: number, x: number, z: number, worth: number): void {
    const known = this.souls.find((s) => s.id === id);
    if (known) known.worth = worth;
    else if (this.souls.length < MOST_THINGS) this.souls.push({ id, x, z, worth, to: -1, v: 0 });
  }

  private call(id: number, hero: number): void {
    const soul = this.souls.find((s) => s.id === id);
    if (soul) Object.assign(soul, { to: hero, v: 0 });
  }

  private addDrop(id: number, i: number, x: number, z: number): void {
    const kind = dropOf(i);
    if (kind && this.drops.length < MOST_THINGS && !this.drops.some((d) => d.id === id)) this.drops.push({ id, kind, x, z });
  }

  private pick(id: number, hero: number): void {
    const drop = this.drops.find((d) => d.id === id);
    if (!drop) return;
    this.drops.splice(this.drops.indexOf(drop), 1);
    if (hero >= 0) this.tell({ type: 'drop', hero, kind: drop.kind, x: drop.x, z: drop.z });
  }

  private bury(id: number, killed: boolean): void {
    this.buried.add(id);
    const foe = this.tracks.get(id)?.foe;
    if (!foe) return;
    this.tracks.delete(id);
    this.foes.splice(this.foes.indexOf(foe), 1);
    if (killed) this.tell({ type: 'kill', x: foe.x, z: foe.z, kind: foe.kind, elite: foe.elite, face: foe.face });
  }

  private tell(...deeds: Deed[]): void {
    // Numbers are the first to be left out when nobody asks.
    for (const deed of deeds) if (this.happened.length < (deed.type === 'hit' ? 400 : 1200)) this.happened.push(deed);
  }

  deeds(): Deed[] {
    const all = this.happened;
    this.happened = [];
    return all;
  }

  /* ------------------------------------------------------------ between packets */

  step(dt: number, input: Input): void {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.25);
    const before = this.time;
    this.turn(dt);
    const passed = this.time - before;
    while (this.later.length && this.later[0].t <= this.time + 1e-4) this.later.shift()!.run();
    this.stroll(dt, input);
    for (const lead of this.leads.values()) this.lead(lead, dt, passed);
    for (const track of this.tracks.values()) this.chase(track, dt, passed);
    this.burn(passed);
    if (this.choice) this.choice.left = Math.max(0, this.choice.left - dt);
  }

  /** The clock of the picture: as even as possible, a little behind the host, and never back. */
  private turn(dt: number): void {
    this.since += dt;
    this.host = Math.min(this.host + dt, this.latest + (this.runs ? ON : 0));
    if (this.latest < 0) return;
    const behind = this.runs ? Math.min(BEHIND.most, Math.max(BEHIND.least, this.gap * 1.1 + 0.04)) : 0;
    const off = this.host - behind - (this.time + dt);
    const next = this.time + dt + (Math.abs(off) > 1 ? off : Math.min(dt * 0.6, Math.max(-dt * 0.6, off * Math.min(1, dt * 4))));
    this.time = Math.max(this.time, this.runs ? next : Math.min(next, this.latest));
  }

  private stroll(dt: number, input: Input): void {
    const lead = this.leads.get(this.seat);
    if (!lead) return;
    const { hero } = lead;
    const free = this.phase === 'play' && !hero.down && !hero.gone;
    const [x, z] = [Number.isFinite(input.x) ? input.x : 0, Number.isFinite(input.z) ? input.z : 0];
    this.own.moving = free && Math.hypot(x, z) > 0.05;
    if (this.own.moving) {
      walk(this.own, x, z, statsOf(hero.cls, hero.gifts).speed, dt);
      if (hero.swing > 0.3) this.own.face = Math.atan2(z, x);
    }
    if (free && input.aim !== null && Number.isFinite(input.aim)) this.own.face = input.aim;
    // Whoever has fallen lies where the host saw him fall.
    const far = Math.hypot(lead.x - this.own.x, lead.z - this.own.z);
    lead.astray = far > ASTRAY.metres ? lead.astray + dt : 0;
    if ((hero.down && far > 0.05) || lead.astray > ASTRAY.seconds) this.stand(lead.x, lead.z, this.own.face);
  }

  private lead(lead: HeroTrack, dt: number, passed: number): void {
    const { hero } = lead;
    hero.swing += passed;
    hero.cast += passed;
    hero.hurt += passed;
    hero.wait = Math.max(0, hero.wait - passed);
    if (hero.orbs) hero.orbit = (hero.orbit + ORBS.turn * passed) % (2 * Math.PI);
    if (hero.id === this.seat) Object.assign(hero, this.own);
    else glide(hero, lead, this.time, dt, passed, statsOf(hero.cls, hero.gifts).speed * 1.1);
  }

  private chase(track: FoeTrack, dt: number, passed: number): void {
    const { foe } = track;
    foe.hurt += passed;
    foe.swing += passed;
    foe.stun = Math.max(0, foe.stun - passed);
    // Nothing is sent while everybody chooses, so nobody is forgotten then.
    track.silent += passed;
    if (track.silent > FORGET) {
      this.tracks.delete(foe.id);
      this.foes.splice(this.foes.indexOf(foe), 1);
      return;
    }
    glide(foe, track, this.time, dt, passed, FOE[foe.kind].speed * 1.5);
    const turn = ((track.face - foe.face + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    foe.face += turn * Math.min(1, dt * 12);
  }

  private burn(passed: number): void {
    for (const zone of this.zones) {
      zone.age += passed;
      zone.r = spreadOf(zone);
    }
    this.zones = this.zones.filter((zone) => zone.age < zone.life);
    const settle = 1 - Math.exp(-5 * passed);
    for (const s of this.shots) {
      if (s.goal && !this.tracks.has(s.goal.id)) s.goal = null;
      steer(s, passed);
      // A shot from the own hand slides over to where the host sees it.
      s.x += s.vx * passed - s.dx * settle;
      s.z += s.vz * passed - s.dz * settle;
      s.dx -= s.dx * settle;
      s.dz -= s.dz * settle;
      s.life -= passed;
    }
    this.shots = this.shots.filter((s) => s.life > 0);
    this.souls = this.souls.filter((s) => s.to < 0 || !this.arrives(s, passed));
  }

  private arrives(s: Flying, passed: number): boolean {
    const hero = this.leads.get(s.to)?.hero;
    if (hero && passed > 0 && !fly(s, hero, passed)) return false;
    if (hero && passed <= 0) return false;
    if (hero) this.tell({ type: 'soul', hero: hero.id, worth: s.worth, x: hero.x, z: hero.z });
    return true;
  }

  /** Where the own hero stands, for the host. */
  here(): { x: number; z: number; face: number; moving: boolean } {
    return { ...this.own };
  }
}

/** Takes note of where somebody was at a time. Returns false when something newer is already known. */
function follow(track: Track, t: number, x: number, z: number): boolean {
  if (t <= track.t) return false;
  const gap = t - track.t;
  const share = gap < 1 ? 0.7 : 1;
  track.vx += ((x - track.x) / gap - track.vx) * share;
  track.vz += ((z - track.z) / gap - track.vz) * share;
  Object.assign(track, { t, x, z, silent: 0 });
  return true;
}

/** Moves somebody on to where he should be now, without a jerk. `most` is as fast as he can be when nobody throws him. */
function glide(at: { x: number; z: number }, track: Track, time: number, dt: number, passed: number, most: number): void {
  const ahead = Math.min(ON, time - track.t);
  const speed = Math.hypot(track.vx, track.vz);
  // What lies behind is known. What lies ahead is a guess, so a throw does not go on for ever.
  const share = ahead > 0 && speed > most ? most / speed : 1;
  const [vx, vz] = [track.vx * share, track.vz * share];
  const [dx, dz] = [track.x + vx * ahead - at.x, track.z + vz * ahead - at.z];
  const far = Math.hypot(dx, dz);
  if (far > JUMP) return void Object.assign(at, { x: track.x, z: track.z });
  // Along with it first, and then what is still missing.
  const pull = 1 - Math.exp(-14 * dt);
  const [mx, mz] = [vx * passed * (1 - pull) + dx * pull, vz * passed * (1 - pull) + dz * pull];
  const step = Math.hypot(mx, mz);
  const fit = step > STRIDE ? STRIDE / step : 1;
  at.x += mx * fit;
  at.z += mz * fit;
}

/** Remembers the last so many numbers. */
class Known {
  private readonly set = new Set<number>();
  constructor(private readonly most: number) {}
  has(id: number): boolean {
    return this.set.has(id);
  }
  add(id: number): void {
    this.set.add(id);
    if (this.set.size > this.most) this.set.delete(this.set.values().next().value!);
  }
  clear(): void {
    this.set.clear();
  }
}
