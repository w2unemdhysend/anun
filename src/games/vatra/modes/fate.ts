import { ground } from '../alchemy/surfaces';
import { omen } from '../enemies/omens';
import { SLOTS } from '../player/weave';
import { MAX_CHARGES } from '../player/moves';
import type { Harm, Realm } from '../realm/realm';
import type { ChaosCard, DriftEvent, Foe, Hero, Omen } from '../realm/types';
import { floorAt, openAt } from '../world/ground';
import type { Spot } from '../world/plan';
import { ASHEN, RAINED, underSky, weatherAt, WET, type Kind, type WeatherId } from '../world/weather';
import { OPEN, turned } from './deck';
import { Beacon, eventIn, Runner, type Happening, type Passing } from './driftEvents';
import type { FateRun } from './fateRun';
import { send } from './waves';

/**
 * What nobody has asked for: the weather, a card of the Deck of Chaos, and things that happen on the endless road. The host decides, and
 * every browser holds the same `now`.
 */
export interface FateNow {
  weather: WeatherId;
  card: ChaosCard | null;
  /** Seconds the card still lies open, and seconds until the next one, -1 without a deck. */
  open: number;
  next: number;
  event: Happening | null;
}
/** A bolt out of the sky: how long its mark lies there before, how far it reaches, and what it does to a hero and to one of the dead. */
export const BOLT = { warn: 1.5, r: 2.6, hero: 20, foe: 62 } as const;
/** Seconds between two of them in a storm, and in the one that a beacon lets loose. */
const OFTEN = [5.5, 9.5] as const;
const LOOSE = [2, 3.2] as const;
/** The same for what the wild card lets fall. */
export const WILD = { every: 0.95, warn: 1.35, r: 2.3, hero: 13, foe: 40 } as const;
/** How heavy everything is while everything is light. */
export const LIGHT = 0.42;
/** How many of the strong come with the plus card, and how much more often something rare lies there meanwhile. */
export const SURGE = 2;
const RICH = 1.6;
/** Seconds between the first and the second of them. */
const APART = 14;
/** So often a place is looked for before an event takes what there is, or stays away. */
const TRIES = 6;
/** Rain has to fall on somebody for so long to be gone again, and burns less long on them. */
const SOAKS = 1.2;
const HISSES = 0.5;
/** Seconds of clear sky after a beacon was lit. */
const BRIGHT = 60;
/** Seconds between two words about numbers that run. */
const TELLS = 0.5;

const { hypot, cos, sin, min, max, sqrt, PI } = Math;
const VOIDS: ReadonlySet<Hero['cls']> = new Set(['warlock', 'reaper', 'gravimancer']);
const FALLS = [['fire', 'fire'], ['cold', 'frost'], ['water', 'water'], ['storm', 'storm']] as const satisfies readonly (readonly [Omen['hue'], string])[];

/** What kind of damage a blow does, as far as the sky has a say in it. */
export function kindOf(o: Harm, by: Hero | null): Kind | null {
  if (o.el) return o.el;
  if (o.chill || o.ail === 'chilled') return 'frost';
  if (o.burn) return 'fire';
  return by && VOIDS.has(by.cls) && o.how !== 'splat' && o.how !== 'bowl' ? 'void' : null;
}

export class Fate {
  readonly now: FateNow;
  /** What happens on the road, only where it is decided. */
  private passing: Passing | null = null;
  private begun = false;
  private last = '';
  private word = 0;
  private bolt = 4;
  private wild = 0;
  /** How many of the strong are still to come with the plus card, and when to look for room for them again. */
  private owed = 0;
  private asks = 0;
  private flips: number;
  private lastEvent: DriftEvent | null;
  private since: number;
  private due: { what: DriftEvent; at: number } | null = null;
  /** How often there was no good place for it. */
  private tries = 0;
  /** A beacon burns: until then the sky stays clear. */
  private bright = 0;
  /** The runner has left: whatever a late packet says, it does not come back. */
  private left = -1;

  constructor(private readonly r: Realm, weather: WeatherId = 'clear') {
    this.now = { weather, card: null, open: 0, next: -1, event: null };
    const { flips, last, since } = r.run.fate;
    this.flips = flips;
    this.lastEvent = last;
    this.since = since;
  }

  /* ------------------------------------------------------------ what others ask */

  /** Times the gravity. */
  get lift(): number {
    return this.now.card === 'reverse' ? LIGHT : 1;
  }
  /** Times the chance that something rare lies in what is found. */
  get rare(): number {
    return (this.now.weather === 'ash' ? ASHEN.rare : 1) * (this.now.card === 'plus' ? RICH : 1);
  }
  /** How far the dead notice somebody, times what is usual. */
  get sight(): number {
    return this.now.weather === 'ash' ? ASHEN.sight : 1;
  }
  /** Whether rain falls on this spot. */
  rains(q: { x: number; z: number }): boolean {
    return this.now.weather === 'storm' && underSky(this.r.place, q.x, q.z);
  }
  /** Times the harm somebody of the dead takes. */
  against(f: Foe, by: Hero | null, o: Harm): number {
    const what = kindOf(o, by);
    if (what === 'void') return this.now.weather === 'ash' ? ASHEN.void : 1;
    if (what === 'fire') return this.rains(f) ? RAINED : 1;
    return what && f.ail.wet > 0 ? WET[what] : 1;
  }
  /** No single blow ends the one who runs: it is there to be chased. */
  spares(f: Foe, n: number): number {
    return this.passing instanceof Runner && this.passing.foe === f && n < 1e9 ? min(n, f.max * 0.13) : n;
  }
  /** Fire on somebody in the rain: it takes, but not for long. Tells how much of it is left. */
  hisses(f: Foe): number {
    return this.rains(f) ? HISSES : 0;
  }
  /** Whether somebody of the dead is led from here and by nobody else. */
  leads(f: Foe): boolean {
    return this.passing instanceof Runner && this.passing.foe === f;
  }
  /** What goes along into the next place. */
  carry(): FateRun {
    const { r, flips, lastEvent, since } = this;
    return { ...r.run.fate, flips, last: lastEvent, since };
  }

  /* ------------------------------------------------------------ steps */

  step(dt: number): void {
    const { r, now } = this;
    if (r.mode !== 'depths') return;
    if (now.card) {
      now.open = max(0, now.open - dt);
      // Everything comes back twice as fast.
      if (now.card === 'skip') for (const h of r.heroes) for (const k of ['heavy', 'special'] as const) h.cool[k] = max(0, h.cool[k] - dt);
      if (!r.auth && now.open <= 0) now.card = null;
    }
    if (now.next > 0) now.next = max(0, now.next - dt);
    if (!r.auth) return void this.vanished();
    if (!this.begun) this.begin();
    this.deals();
    this.turns();
    if (now.weather === 'storm') this.pours(dt);
    if (now.card === 'wild') this.rages(dt);
    this.happens(dt);
    this.tells(dt);
  }

  private begin(): void {
    const { r } = this;
    this.begun = true;
    const { fate } = r.run;
    // A party may have come through a tunnel since this place was made.
    [this.flips, this.lastEvent, this.since] = [fate.flips, fate.last, fate.since];
    if (r.run.module === 'drift' && !r.place.boss) this.due ??= eventIn(r.run.seed, r.run.step, fate.last, fate.since);
  }

  /** Turns a card over when it is time. */
  private deals(): void {
    const { r, now } = this;
    if (!r.sparks || r.phase === 'won' || r.phase === 'lost') return void Object.assign(now, { card: null, open: 0, next: -1 });
    const t = turned(r.run.seed, r.run.time + r.time);
    const fresh = t.n > this.flips;
    Object.assign(now, t.card ? { card: t.card, open: t.open } : { card: null, open: 0 }, { next: t.next });
    if (!fresh) return this.calls();
    this.flips = t.n;
    // After a long tunnel it may be over already.
    if (!t.card) return;
    r.tell({ e: 'flip', card: t.card, long: t.open });
    this.flipped(t.card);
    if (t.card === 'plus') {
      this.owed = SURGE;
      this.calls();
    }
  }
  /** The strong of the plus card come one after the other: two at once cost a lonely hero two and a half lives in a minute. */
  private calls(): void {
    const { r, now } = this;
    if (now.card !== 'plus') this.owed = 0;
    if (!this.owed || r.time < this.asks || now.open > OPEN - (SURGE - this.owed) * APART) return;
    this.asks = r.time + 0.5;
    const h = this.somebody();
    if (h && send(r, h, 1, 7, 13, 1)) this.owed--;
  }
  /** What a card does at the moment it turns, in every browser. */
  flipped(card: ChaosCard): void {
    this.wild = 0.8;
    if (card !== 'skip') return;
    for (const h of this.r.heroes) {
      if (h.down) continue;
      Object.assign(h, { rest: 0, gauge: 1, sparks: SLOTS });
      Object.assign(h.cool, { heavy: 0, special: 0 });
      h.m.charges = MAX_CHARGES;
    }
  }

  private turns(): void {
    const { r, now } = this;
    if (r.beat % 30) return;
    const loose = this.passing instanceof Beacon && this.passing.loose;
    const id = loose ? 'storm' : r.time < this.bright ? 'clear' : weatherAt(r.place.biome, r.run.seed, r.run.time + r.time, r.run.fate.sky, r.place.breaches.length > 0);
    if (id === now.weather) return;
    now.weather = id;
    this.bolt = 3;
    r.tell({ e: 'weather', id });
  }

  /** Everybody under the open sky gets wet, and now and then lightning looks for somebody. */
  private pours(dt: number): void {
    const { r } = this;
    for (const f of r.foes) if ((r.beat + f.id) % 20 === 0 && f.act !== 'sleep' && f.kind !== 'dummy' && this.rains(f)) f.ail.wet = max(f.ail.wet, SOAKS);
    if ((this.bolt -= dt) > 0 || r.phase === 'won' || r.phase === 'lost') return;
    const loose = this.passing instanceof Beacon && this.passing.loose;
    const [least, most] = loose ? LOOSE : OFTEN;
    this.bolt = least + r.rnd() * (most - least);
    const at = this.target(loose);
    if (at) this.strike(at, 'storm', BOLT.warn, BOLT.r, BOLT.hero, BOLT.foe);
  }
  /** Where the next one comes down: more often among the dead than beside a hero. */
  private target(anywhere: boolean): Spot | null {
    const { r } = this;
    const h = this.somebody();
    if (!h) return null;
    const free = (x: number, z: number): Spot | null => {
      const y = floorAt(r.place, x, z);
      return Number.isFinite(y) && Math.abs(y - h.y) < 7 && openAt(r.place, x, y + 0.9, z, 0.2) && (anywhere || underSky(r.place, x, z)) ? { x, y, z } : null;
    };
    if (r.rnd() < 0.6) {
      const f = r.nearest(h, 22, (q) => q.act !== 'sleep' && q.hp > 0 && !this.leads(q) && hypot(q.x - h.x, q.z - h.z) > 3.4);
      const at = f && free(f.x, f.z);
      if (at) return at;
    }
    for (let n = 0; n < 8; n++) {
      // Now and then it is meant for somebody: the mark lies there long enough to step aside.
      const [a, d] = [r.rnd() * PI * 2, n === 0 && r.rnd() < 0.3 ? 0.5 : 2.5 + r.rnd() * 8];
      const at = free(h.x + cos(a) * d, h.z + sin(a) * d);
      if (at) return at;
    }
    // Under a vault it comes through a hole, when there is one.
    const holes = r.place.breaches.filter((b) => hypot(b.x - h.x, b.z - h.z) < 26);
    const b = holes[Math.floor(r.rnd() * holes.length)];
    return b ? free(b.x + (r.rnd() - 0.5) * b.r, b.z + (r.rnd() - 0.5) * b.r) : null;
  }

  /** The storm of all elements: one after the other comes down around the party, each with its mark before. */
  private rages(dt: number): void {
    const { r } = this;
    if ((this.wild -= dt) > 0) return;
    this.wild += WILD.every;
    const h = this.somebody();
    if (!h) return;
    const [hue] = FALLS[Math.floor(r.rnd() * FALLS.length)]!;
    const [a, d] = [r.rnd() * PI * 2, sqrt(r.rnd()) * 9];
    const [x, z] = [h.x + cos(a) * d, h.z + sin(a) * d];
    const y = floorAt(r.place, x, z);
    if (Math.abs(y - h.y) < 4.5 && openAt(r.place, x, y + 0.9, z, 0.2)) this.strike({ x, y, z }, hue, WILD.warn, WILD.r, WILD.hero, WILD.foe);
  }

  /** Something comes down out of the air: first its mark, then it hits foes and heroes alike. */
  strike(at: Spot, hue: (typeof FALLS)[number][0], warn: number, rad: number, hero: number, foe: number): void {
    const { r } = this;
    omen(r, at, { r: rad, long: warn, dmg: hero * r.terms.dmg * r.heat.dmg, push: 360, up: 240, hue, leaves: hue === 'storm' ? null : hue, by: -1 });
    r.after(warn, () => {
      const more: Harm = hue === 'fire' ? { burn: 6 } : hue === 'cold' ? { chill: 4 } : hue === 'water' ? { wet: 5 } : { el: 'storm', stun: 0.6 };
      for (const f of r.near(at.x, at.z, rad)) {
        if (Math.abs(f.y - at.y) > 2.2 || f.act === 'sleep') continue;
        const d = hypot(f.x - at.x, f.z - at.z) || 0.01;
        r.harm(f, foe * (this.leads(f) ? 0.4 : 1), null, { ...more, dx: (f.x - at.x) / d, dz: (f.z - at.z) / d, push: 360, up: 240, heavy: true });
      }
      if (hue === 'storm') {
        ground(r, 'storm', at, rad, null);
        for (const b of r.barrels) if (hypot(b.x - at.x, b.z - at.z) < rad) r.light(b, 0.12, -1);
      }
    });
  }

  /* ------------------------------------------------------------ on the road */

  private happens(dt: number): void {
    const { r, now, due } = this;
    if (!this.passing) {
      if (!due || r.phase !== 'seek' || r.time < due.at) return;
      const it = due.what === 'runner' ? new Runner(r) : new Beacon(r);
      // Those who go on come to a better place for it.
      if (!it.begin(this.tries >= TRIES)) {
        this.due = this.tries++ < TRIES ? { what: due.what, at: r.time + 4 } : null;
        return;
      }
      this.due = null;
      this.passing = it;
      Object.assign(this, { lastEvent: due.what, since: 0 });
      now.event = it.now;
      r.tell({ e: 'event', what: it.now.what, s: 'begins', x: it.now.x, y: it.now.y, z: it.now.z });
      return;
    }
    const s = r.phase === 'lost' ? 'lost' : this.passing.step(dt);
    if (s === 'on') return;
    const { what, x, y, z } = this.passing.now;
    this.passing.end(s === 'won');
    if (what === 'beacon' && s === 'won') this.bright = r.time + BRIGHT;
    this.passing = null;
    now.event = null;
    r.tell({ e: 'event', what, s, x, y, z });
  }
  /** Something happens now, whatever the road has planned. For tests and for looking at it. */
  force(what: DriftEvent): void {
    this.due = { what, at: 0 };
  }

  /* ------------------------------------------------------------ over the line */

  private tells(dt: number): void {
    const { r, now } = this;
    this.word -= dt;
    const what = `${now.weather} ${now.card} ${now.event?.what} ${now.next < 0}`;
    if (what === this.last && (!now.event || this.word > 0)) return;
    this.last = what;
    this.word = TELLS;
    r.tell({ e: 'fate', now: this.told() });
  }
  told(): FateNow {
    return { ...this.now, event: this.now.event && { ...this.now.event } };
  }
  hear(n: FateNow): void {
    const was = this.now.event;
    if (was?.what === 'runner' && n.event?.id !== was.id) this.left = was.id;
    Object.assign(this.now, n);
  }
  /** On the other end of the line nobody says that the runner has gone, only that it is over. */
  private vanished(): void {
    if (this.left < 0) return;
    const { foes } = this.r;
    const i = foes.findIndex((f) => f.id === this.left);
    if (i >= 0) foes.splice(i, 1);
  }

  private somebody(): Hero | undefined {
    const all = this.r.heroes.filter((h) => !h.down && !h.gone);
    return all[Math.floor(this.r.rnd() * all.length)];
  }
}
