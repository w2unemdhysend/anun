import { BRAZIERS, type Brazier, type Choice, type ClassId, type Deed, type DropId, type FoeId, type GiftId, type Input, type Limits, type Outcome, type Sight, type ZoneId } from '../types';
import { fight, footsteps, orbsOf, skill } from './arms';
import type { Body, Fighter, Ground, Missile, Spark } from './bodies';
import { Crowd } from './crowd';
import { CHOOSE, CRAFT, crowdOf, DARK, FIRE, foeStats, GRACE, HEROES, KINDLE, LANTERN, lightOf, LUCK, MOROK, MOST, needOf, ORBS, RAISE, statsOf, strongOf, thinOf } from './data';
import { act, Director, scare } from './dead';
import { offersFor } from './gifts';
import { Log, type News } from './news';
import { things } from './things';
import { settle, walk } from './walk';

export interface Seat {
  id: number;
  cls: ClassId;
  name: string;
}

/** One step of the rules, and the most of the past that is caught up with at once. */
const STEP = 1 / 60;
const BEHIND = 1;
/** Deeds nobody asks for are not kept for ever. Blows are the first to be left out. */
const DEEDS = { hit: 400, all: 1200 };
/** A guest who was not heard for a moment may come this many seconds of walking later, and is not set back for less than `SLIP` metres. */
const LATE = 1.5;
const SLIP = 1.5;

/** The rules of the night. The host has the only one, guests see what it tells them (./wire.ts). */
export class World implements Sight {
  phase: Sight['phase'] = 'play';
  time = 0;
  fire = FIRE.start;
  fireR = lightOf(FIRE.start);
  level = 1;
  xp = 0;
  need = needOf(1);
  heroes: Fighter[];
  foes: Body[] = [];
  souls: Spark[] = [];
  drops: { id: number; kind: DropId; x: number; z: number }[] = [];
  shots: Missile[] = [];
  zones: Ground[] = [];
  braziers: (Brazier & { given: boolean })[] = BRAZIERS.map(([x, z]) => ({ x, z, lit: 0, given: false }));
  choice: Choice | null = null;
  outcome: Outcome | null = null;

  kills = 0;
  /** What guests have to hear. Alone nobody listens. */
  readonly log: Log | null;
  readonly crowd = new Crowd();
  /** 1, or less when a device cannot take all of the dead. */
  readonly thin: number;
  /** The dead that may be in the vault at once, when it is full. */
  readonly room: number;
  /** Blasts of the burning dead. They wait for the next step, so that one death does not run through the whole vault at once. */
  readonly blasts: { x: number; z: number; r: number; damage: number; by: number }[] = [];
  private readonly director: Director;
  private readonly most: number;
  private happened: Deed[] = [];
  private waiting: Choice['why'][] = [];
  private seed: number;
  private ids = 0;
  private owed = 0;
  private readonly found: Body[] = [];

  /** `waves: false` leaves the vault empty until Morok comes, for tests. */
  constructor(o: { seed: number; heroes: Seat[]; limits: Limits; waves?: boolean }) {
    this.seed = o.seed >>> 0;
    const count = o.heroes.length;
    this.log = count > 1 ? new Log() : null;
    this.thin = thinOf(o.limits.foes, count);
    this.room = Math.max(1, Math.floor(MOST.foes * Math.min(1, crowdOf(count).room) * this.thin));
    this.most = Math.max(1, Math.min(MOST.souls, o.limits.souls));
    this.heroes = o.heroes.map((seat, i) => this.arrive(seat, (i / count) * 2 * Math.PI + Math.PI / 2));
    this.director = new Director(o.waves !== false);
  }

  private arrive({ id, cls, name }: Seat, angle: number): Fighter {
    const stats = statsOf(cls, {});
    const hero: Fighter = {
      id, cls, name, stats,
      x: Math.cos(angle) * 3, z: Math.sin(angle) * 3, face: angle, moving: false,
      hp: stats.hp, maxHp: stats.hp, shield: 0, down: false, revive: 0,
      wait: 0, waitMax: stats.wait, swing: 99, cast: 99, hurt: 99, light: stats.light,
      gifts: {}, orbs: 0, orbit: 0, orbitR: 0, aura: 0, gone: false, kills: 0, dealt: 0,
      next: { arm: 0.4, sparks: 0.5, bell: 1, smite: 0.5, vow: 0, push: 0, rime: 0 },
      blows: 0, walked: 0, safe: 0, grace: 0, graceOf: 0, raised: false,
      guest: false, allow: stats.speed, silent: 0, back: 0, settled: 99,
    };
    this.fit(hero);
    return hero;
  }

  /* ------------------------------------------------------------ the clock */

  step(dt: number, inputs: Partial<Record<number, Input>>): void {
    if (!(dt > 0)) return;
    this.owed = Math.min(BEHIND, this.owed + dt);
    // A hair less than a whole step still counts, or rounding would eat one now and then.
    while (this.owed > STEP - 1e-9) {
      this.owed -= STEP;
      this.tick(STEP, inputs);
    }
  }

  private tick(dt: number, inputs: Partial<Record<number, Input>>): void {
    if (this.phase === 'over' || this.heroes.every((h) => h.gone)) return;
    if (this.choice) return this.ponder(dt);
    this.time += dt;
    this.burnDown(dt);
    this.director.send(this, dt);
    this.crowd.sort(this.foes);
    for (const h of this.heroes) if (!h.gone) this.live(h, dt, inputs[h.id]);
    things(this, dt);
    act(this, dt);
    this.kindle(dt);
    this.bury();
    if (this.outcome) return;
    if (this.heroes.every((h) => h.gone || (h.down && !this.hoped(h)))) return this.end(false);
    if (this.waiting.length) this.ask();
  }

  /** The bodies of this step go all at once, so nobody disappears from a list that is being walked through. */
  private bury(): void {
    let kept = 0;
    for (const b of this.foes) if (b.alive) this.foes[kept++] = b;
    this.foes.length = kept;
  }

  end(won: boolean): void {
    if (this.outcome) return;
    this.outcome = { won, time: this.time, level: this.level, kills: this.kills };
    this.phase = 'over';
    this.tell({ type: 'over', won });
  }

  /** Always the same numbers for the same seed. */
  random = (): number => {
    this.seed = (this.seed + 0x6d2b79f5) >>> 0;
    let t = this.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /** Numbers of two bytes: that is as much as goes over the line. */
  id(): number {
    this.ids = (this.ids % 65535) + 1;
    return this.ids;
  }

  tell(deed: Deed): void {
    if (this.happened.length < (deed.type === 'hit' ? DEEDS.hit : DEEDS.all)) this.happened.push(deed);
    if (deed.type !== 'hit' && deed.type !== 'kill') this.log?.push({ is: 'deed', deed });
  }
  note(news: News): void {
    this.log?.push(news);
  }

  deeds(): Deed[] {
    const all = this.happened;
    this.happened = [];
    return all;
  }

  /* ------------------------------------------------------------ light */

  /** Whether a place is in the light of the great fire or of a brazier. */
  lit(x: number, z: number): boolean {
    if (x * x + z * z < this.fireR * this.fireR) return true;
    for (const b of this.braziers) if (b.lit >= 1 && (x - b.x) ** 2 + (z - b.z) ** 2 < KINDLE.light ** 2) return true;
    return false;
  }

  private burnDown(dt: number): void {
    let saved = 0;
    for (const h of this.heroes) if (!h.gone) saved += h.gifts.lantern ?? 0;
    this.feed((-dt * (FIRE.hunger + this.fire)) / (FIRE.lasts * (1 + LANTERN.saves * saved)));
  }

  feed(more: number): void {
    this.fire = Math.min(1, Math.max(0, this.fire + more));
    this.fireR = lightOf(this.fire);
  }

  private kindle(dt: number): void {
    this.braziers.forEach((b, index) => {
      if (b.lit >= 1) return;
      let near = 0;
      for (const h of this.heroes) if (standing(h) && Math.hypot(h.x - b.x, h.z - b.z) < KINDLE.near) near++;
      // Two are a little quicker than one.
      b.lit = near ? Math.min(1, b.lit + (dt / KINDLE.time) * (1 + 0.25 * (near - 1))) : Math.max(0, b.lit - KINDLE.cools * dt);
      if (b.lit < 1) return;
      this.tell({ type: 'brazier', index, lit: true, x: b.x, z: b.z });
      if (b.given) {
        for (const h of this.heroes) if (standing(h)) this.heal(h, h.maxHp * KINDLE.heal);
        return;
      }
      b.given = true;
      this.waiting.push('brazier');
      this.director.seen(this);
    });
  }

  putOut(index: number): void {
    const b = this.braziers[index];
    if (b.lit >= 1) this.tell({ type: 'brazier', index, lit: false, x: b.x, z: b.z });
    b.lit = 0;
  }

  /* ------------------------------------------------------------ heroes */

  hero(id: number): Fighter | undefined {
    return this.heroes.find((h) => h.id === id);
  }

  private live(h: Fighter, dt: number, input: Input | undefined): void {
    h.swing += dt;
    h.cast += dt;
    h.hurt += dt;
    h.settled += dt;
    h.silent += dt;
    h.safe = Math.max(0, h.safe - dt);
    h.grace = Math.max(0, h.grace - dt);
    h.wait = Math.max(0, h.wait - dt);
    h.allow = Math.min(h.stats.speed * LATE, h.allow + h.stats.speed * dt);
    if (h.down) return this.lie(h, dt);
    if (h.guest) h.moving &&= h.silent < 0.5;
    else this.stroll(h, dt, input);
    if (this.lit(h.x, h.z)) h.hp += FIRE.heal * dt;
    h.hp = Math.min(h.maxHp, h.hp + h.stats.mend * dt);
    if (input?.act && h.wait <= 0) skill(this, h);
    fight(this, h, dt, Number.isFinite(input?.aim) ? input!.aim : null);
  }

  private stroll(h: Fighter, dt: number, input: Input | undefined): void {
    const long = input ? Math.hypot(input.x, input.z) : 0;
    h.moving = long > 0.05 && long < Infinity;
    if (!h.moving) return;
    const { x, z } = h;
    walk(h, input!.x, input!.z, h.stats.speed, dt);
    footsteps(this, h, Math.hypot(h.x - x, h.z - z));
    // For a moment after a blow the hero still looks at whom it was meant for.
    if (h.swing > 0.3) h.face = Math.atan2(input!.z, input!.x);
  }

  /** Takes over what the gifts have changed. */
  fit(h: Fighter): void {
    const stats = (h.stats = statsOf(h.cls, h.gifts));
    if (stats.hp > h.maxHp && !h.down) h.hp += stats.hp - h.maxHp;
    h.maxHp = stats.hp;
    h.wait = Math.min(h.wait, stats.wait);
    h.waitMax = stats.wait;
    h.light = stats.light;
    h.aura = h.cls === 'cleric' ? HEROES.cleric.reach * stats.size * (1 + CRAFT.halo.r * (h.gifts.halo ?? 0)) : 0;
    h.orbs = orbsOf(h);
    h.orbitR = h.orbs ? ORBS.r * stats.size : 0;
  }

  grant(h: Fighter, gift: GiftId): void {
    const level = (h.gifts[gift] ?? 0) + 1;
    h.gifts[gift] = level;
    this.fit(h);
    this.tell({ type: 'take', hero: h.id, gift, level });
  }

  heal(h: Fighter, amount: number): void {
    h.hp = Math.min(h.maxHp, h.hp + amount);
    this.tell({ type: 'heal', hero: h.id, x: h.x, z: h.z });
  }

  wound(h: Fighter, amount: number): void {
    if (h.down || h.gone || h.safe > 0) return;
    const full = amount * h.stats.guard;
    const more = h.grace > 0 ? full - h.graceOf : full;
    if (!(more > 0)) return;
    if (h.grace <= 0) h.grace = GRACE;
    h.graceOf = full;
    const held = Math.min(h.shield, more);
    h.shield -= held;
    h.hp -= more - held;
    h.hurt = 0;
    this.tell({ type: 'hurt', hero: h.id, amount: Math.max(1, Math.round(more)), x: h.x, z: h.z });
    if (h.hp > 0) return;
    Object.assign(h, { hp: 0, shield: 0, down: true, revive: 0, moving: false });
    this.tell({ type: 'down', hero: h.id, x: h.x, z: h.z });
  }

  /** Alone, the fire still has one life to give. */
  private hoped(h: Fighter): boolean {
    return this.heroes.length === 1 && !h.raised;
  }

  private lie(h: Fighter, dt: number): void {
    if (this.hoped(h)) {
      h.revive = Math.min(1, h.revive + dt / RAISE.solo);
      if (h.revive < 1) return;
      h.raised = true;
      this.feed(-this.fire / 2);
      this.raise(h, 0.5);
      return scare(this, h.x, h.z, RAISE.r, RAISE.throws, 1.5);
    }
    let help = 0;
    for (const f of this.heroes) if (standing(f) && Math.hypot(f.x - h.x, f.z - h.z) < RAISE.near) help += 1 + CRAFT.vow.raise * (f.gifts.vow ?? 0);
    h.revive = help ? Math.min(1, h.revive + (dt / RAISE.time) * help) : Math.max(0, h.revive - dt / (3 * RAISE.time));
    if (h.revive >= 1) this.raise(h, RAISE.hp);
  }

  raise(h: Fighter, share: number): void {
    Object.assign(h, { down: false, revive: 0, hp: h.maxHp * share, safe: RAISE.safe });
    this.tell({ type: 'rise', hero: h.id, x: h.x, z: h.z });
  }

  /**
   * A guest says where he is. He walks by himself, so he only has to stay within what he can walk since he was last heard.
   * Returns false when he has to be set back; his own screen learns that from `back`.
   */
  place(hero: number, x: number, z: number, face: number, moving: boolean): boolean {
    const h = this.hero(hero);
    if (!h || h.gone || ![x, z, face].every(Number.isFinite)) return false;
    h.guest = true;
    h.silent = 0;
    h.moving = moving && !h.down;
    if (h.down) return true;
    if (h.swing > 0.3) h.face = face;
    const far = Math.hypot(x - h.x, z - h.z);
    const share = far > h.allow ? h.allow / far : 1;
    const at = { x: h.x + (x - h.x) * share, z: h.z + (z - h.z) * share };
    settle(at);
    const metres = Math.hypot(at.x - h.x, at.z - h.z);
    Object.assign(h, at);
    h.allow = Math.max(0, h.allow - metres);
    footsteps(this, h, metres);
    if (Math.hypot(x - h.x, z - h.z) <= SLIP) return true;
    this.setBack(h);
    return false;
  }

  /** Once a second at most: the guest needs a moment to hear of it. */
  private setBack(h: Fighter): void {
    if (h.settled < 1) return;
    h.settled = 0;
    h.back = (h.back + 1) & 255;
  }

  gone(hero: number, gone: boolean): void {
    const h = this.hero(hero);
    if (!h || h.gone === gone) return;
    h.gone = gone;
    h.moving = false;
    if (gone) return this.choice ? this.decide(h, 0) : undefined;
    const angle = (h.id / this.heroes.length) * 2 * Math.PI + Math.PI / 2;
    Object.assign(h, { x: Math.cos(angle) * 3, z: Math.sin(angle) * 3, guest: false, allow: 0, settled: 99 });
    if (!h.down) Object.assign(h, { hp: Math.max(h.hp, h.maxHp / 2), safe: RAISE.safe });
    this.setBack(h);
  }

  /* ------------------------------------------------------------ souls and gifts */

  soul(x: number, z: number, worth: number): void {
    const at = { x, z };
    settle(at, 0.2);
    const close = this.souls.length > this.most * 0.6 ? 1.6 : 0.5;
    const near = this.lying(at.x, at.z, close);
    if (near) return this.merge(near, worth);
    if (this.souls.length >= this.most) this.gather();
    const soul: Spark = { id: this.id(), ...at, worth, to: -1, v: 0 };
    this.souls.push(soul);
    this.note({ is: 'soul', soul });
  }

  private merge(into: Spark, worth: number): void {
    into.worth += worth;
    this.note({ is: 'soul', soul: into });
  }

  /** The nearest soul on the ground, not counting `but`. */
  private lying(x: number, z: number, within: number, but?: Spark): Spark | null {
    let [best, found]: [number, Spark | null] = [within * within, null];
    for (const s of this.souls) {
      const far = (s.x - x) ** 2 + (s.z - z) ** 2;
      if (far < best && s.to < 0 && s !== but) [best, found] = [far, s];
    }
    return found;
  }

  /** There is no room for one more: the one farthest from all heroes joins its neighbour. Nothing is lost. */
  private gather(): void {
    let [most, far]: [number, Spark | null] = [-1, null];
    for (const s of this.souls) {
      if (s.to >= 0) continue;
      let near = Infinity;
      for (const h of this.heroes) if (!h.gone) near = Math.min(near, Math.hypot(h.x - s.x, h.z - s.z));
      // A small one rather than a large one.
      if (near / s.worth ** 0.25 > most) [most, far] = [near / s.worth ** 0.25, s];
    }
    if (!far) return;
    const next = this.lying(far.x, far.z, Infinity, far);
    if (!next) return;
    this.merge(next, far.worth);
    this.souls.splice(this.souls.indexOf(far), 1);
    this.note({ is: 'merged', id: far.id });
  }

  drop(kind: DropId, x: number, z: number): void {
    const at = { x, z };
    settle(at, 0.4);
    if (this.drops.length >= MOST.drops) this.clear();
    const drop = { id: this.id(), kind, ...at };
    this.drops.push(drop);
    this.note({ is: 'drop', drop });
  }

  /** Too much lies around: the oldest thing goes, embers last. */
  private clear(): void {
    const i = Math.max(0, this.drops.findIndex((d) => d.kind !== 'ember'));
    const [old] = this.drops.splice(i, 1);
    this.note({ is: 'picked', id: old.id, hero: -1 });
  }

  gain(worth: number, hero: number): void {
    const more = worth * (this.hero(hero)?.stats.wisdom ?? 1);
    this.xp += more;
    this.feed((FIRE.level * more) / this.need);
    while (this.xp >= this.need) {
      this.xp -= this.need;
      this.level++;
      this.need = needOf(this.level);
      this.waiting.push('level');
      this.tell({ type: 'level' });
    }
  }

  /** Everybody chooses at the same time. Whoever has nothing left to learn is not asked. */
  private ask(): void {
    const why = this.waiting.shift()!;
    const offers: Choice['offers'] = {};
    for (const h of this.heroes) {
      const list = offersFor(h, this.random);
      if (list.length) offers[h.id] = list;
    }
    // Gifts that nobody can take warm the fire.
    if (!Object.keys(offers).length) return this.feed(FIRE.ember / 2);
    this.choice = { why, offers, taken: {}, left: this.heroes.length === 1 ? Infinity : CHOOSE };
    this.phase = 'choose';
    for (const h of this.heroes) if (h.gone) this.decide(h, 0);
  }

  private ponder(dt: number): void {
    this.choice!.left -= dt;
    if (this.choice!.left > 0) return;
    for (const h of this.heroes) if (this.choice) this.decide(h, 0);
  }

  take(hero: number, index: number): void {
    const h = this.hero(hero);
    if (h) this.decide(h, index);
  }

  private decide(h: Fighter, index: number): void {
    const { choice } = this;
    const offer = choice?.offers[h.id]?.[index];
    if (!choice || !offer || choice.taken[h.id] !== undefined) return;
    choice.taken[h.id] = index;
    this.grant(h, offer.gift);
    if (Object.keys(choice.offers).some((seat) => choice.taken[Number(seat)] === undefined)) return;
    this.choice = null;
    this.phase = 'play';
    // The thumb has to find its way back to the stick.
    for (const one of this.heroes) one.safe = Math.max(one.safe, 0.6);
    if (this.waiting.length) this.ask();
  }

  /* ------------------------------------------------------------ the dead */

  add(kind: FoeId, x: number, z: number, o: { rank?: number; elite?: boolean } = {}): Body {
    const { rank = 0, elite = false } = o;
    const { hp: least, speed, damage, r, worth } = foeStats(kind, rank, elite, this.time, this.heroes.length);
    const strong = strongOf(this.thin);
    const hp = least * strong.hp;
    const body: Body = {
      id: this.id(), kind, x, z, face: Math.atan2(-z, -x), hp, maxHp: hp, elite, rank, hurt: 99, swing: 99, stun: 0, burning: false, slowed: false,
      alive: true, r, speed, damage: damage * strong.damage, worth: worth / (crowdOf(this.heroes.length).rate * this.thin),
      goal: -1, think: 0, next: this.random(), lift: 0, dark: !this.lit(x, z), px: 0, pz: 0, slow: 0, slowLeft: 0,
      burn: 0, burnLeft: 0, burnBy: -1, scorch: 0, ticks: 0, touch: [0, 0, 0, 0], boss: null,
    };
    this.foes.push(body);
    return body;
  }

  near(x: number, z: number, r: number, out = this.found): Body[] {
    return this.crowd.near(x, z, r, out);
  }

  /** A blow of a hero. Returns what is left of the one who was hit. */
  strike(b: Body, amount: number, by: number, fierce = true): number {
    if (!b.alive) return 0;
    const h = this.hero(by);
    let damage = amount * (h?.stats.might ?? 1);
    const crit = fierce && !!h && this.random() < h.stats.crit;
    if (crit) damage *= h.stats.cruelty;
    if (!b.dark) damage *= FIRE.weak;
    damage *= this.lanterns(b);
    if (b.kind === 'morok') damage *= MOROK.cold + MOROK.warm * this.braziers.filter((one) => one.lit >= 1).length;
    b.hp -= damage;
    b.hurt = 0;
    if (h) h.dealt += Math.min(damage, damage + b.hp);
    const seen = Math.max(1, Math.round(damage));
    this.tell({ type: 'hit', x: b.x, z: b.z, amount: seen, crit, kind: b.kind });
    this.note({ is: 'hit', id: b.id, amount: seen, crit });
    if (b.hp <= 0) this.kill(b, h);
    return b.hp;
  }

  private lanterns(b: Body): number {
    let weak = 1;
    for (const h of this.heroes) {
      const level = h.gifts.lantern;
      if (level && standing(h) && (h.x - b.x) ** 2 + (h.z - b.z) ** 2 < h.light * h.light) weak += LANTERN.weak * level;
    }
    return weak;
  }

  private kill(b: Body, h: Fighter | undefined): void {
    b.alive = false;
    this.kills++;
    if (h) h.kills++;
    this.tell({ type: 'kill', x: b.x, z: b.z, kind: b.kind, elite: b.elite, face: b.face });
    this.note({ is: 'dead', id: b.id, killed: true });
    if (b.kind === 'morok') return this.end(true);
    if (b.worth > 0) this.soul(b.x, b.z, b.worth * (b.dark ? DARK.worth : 1));
    if (b.elite) this.drop('ember', b.x, b.z);
    else if (this.random() < LUCK.heart / this.thin) this.drop('heart', b.x, b.z);
    else if (this.random() < LUCK.lure / this.thin) this.drop('lure', b.x, b.z);
    const pyre = b.burnLeft > 0 ? this.hero(b.burnBy)?.gifts.pyre : 0;
    if (pyre) this.blasts.push({ x: b.x, z: b.z, r: CRAFT.pyre.r + CRAFT.pyre.more * pyre, damage: CRAFT.pyre.damage * pyre, by: b.burnBy });
  }

  /** Takes one away without a death. */
  vanish(b: Body): void {
    b.alive = false;
    this.note({ is: 'dead', id: b.id, killed: false });
  }

  ignite(b: Body, burn: number, seconds: number, by: number): void {
    if (b.burnLeft <= 0 || burn >= b.burn) [b.burn, b.burnBy] = [burn, by];
    b.burnLeft = Math.max(b.burnLeft, seconds);
  }

  chill(b: Body, share: number, seconds: number): void {
    if (b.kind === 'morok') share *= 0.4;
    b.slow = b.slowLeft > 0 ? Math.max(b.slow, share) : share;
    b.slowLeft = Math.max(b.slowLeft, seconds);
  }

  zone(kind: ZoneId, x: number, z: number, r: number, life: number, more: Partial<Ground> = {}): Ground | null {
    // Footsteps are left out first when the ground is full.
    if (this.zones.length >= MOST.zones - (kind === 'burn' || kind === 'burst' ? 20 : 0)) return null;
    const zone: Ground = { id: this.id(), kind, x, z, r, face: 0, wide: 0, age: 0, life, by: -1, full: r, grow: 0, burn: 0, blow: 0, stays: 0, brazier: -1, next: 0, felt: null, damage: 0, ...more };
    this.zones.push(zone);
    this.note({ is: 'zone', zone });
    return zone;
  }

  shoot(shot: Omit<Missile, 'id' | 'hit' | 'sx' | 'sz'>): void {
    if (this.shots.length >= MOST.shots - (shot.by < 0 ? 0 : MOST.kept)) return;
    const one: Missile = { ...shot, id: this.id(), hit: [], sx: shot.x, sz: shot.z };
    this.shots.push(one);
    this.note({ is: 'shot', shot: one });
  }
}

export const standing = (h: { down: boolean; gone: boolean }): boolean => !h.down && !h.gone;
