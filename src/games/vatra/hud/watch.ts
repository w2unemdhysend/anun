import { signal } from '@preact/signals';
import type { CardId } from '../items/cards';
import { canUse, HAND_FAR, priceOf } from '../items/economy';
import { shutIn } from '../realm/masonry';
import type { FixtureKind } from '../items/fixtures';
import type { ItemId, ShardId } from '../items/items';
import type { Goal } from '../modes/course';
import type { HazardId } from '../modes/hazards';
import type { ModuleId } from '../modes/modules';
import type { SealId } from '../modes/seals';
import { FALLEN, WAIT } from '../network/revive';
import { MASTERS } from '../progression/forge';
import type { Realm } from '../realm/realm';
import type { ChaosCard, DriftEvent, FoeKind, Hero, News } from '../realm/types';
import type { Pen } from '../ui/pen';
import { clockOf } from '../ui/pen';
import { BiomeRegistry } from '../world/biomes/registry';
import type { BiomeId, Spot } from '../world/plan';
import type { WeatherId } from '../world/weather';
import { beside, choiceOf, DEAF, type Choice } from './choice';
import { project, type Lens, type Mark, type Put, type Rim } from './marks';
import { carried, type Carried } from './satchel';
import { deedOf, fallOf, flows, type Deed } from './state';

/** What the page knows of a run: the state of its module, souls and satchel, choices, what stands in front of one, who has fallen. */

export interface Status {
  module: ModuleId;
  /** Who rules this land. */
  master: Exclude<FoeKind, 'dummy'>;
  loop: number;
  step: number;
  goal: Goal;
  wave: number;
  /** How many there are of what `wave` counts, 0 for no end. */
  all: number;
  foes: number;
  /** Whole seconds until something begins by itself. */
  left: number;
  charging: boolean;
  /** The own hero stands in the ring, and how many do. */
  safe: boolean;
  inside: number;
  living: number;
  hazard: HazardId | null;
  segment: number;
  gate: number;
  next: BiomeId | null;
  seals: readonly SealId[];
}
export type Stall =
  | { of: 'device'; goal: Goal }
  | { of: 'stand'; i: number; kind: FixtureKind; size: 0 | 1 | 2; item: ItemId | null; cost: number; can: boolean; have: number; many: boolean; list: boolean; key: boolean };
export type Note = { n: number; at: number } & (
  | { of: 'item'; id: ItemId; have: number; by: number }
  | { of: 'turn'; from: ItemId | ShardId; to: ItemId | ShardId }
  | { of: 'foes'; id: ItemId }
  | { of: 'card'; id: CardId; by: number }
);
export interface Fallen {
  /** raised: somebody kneels there. back: a portal is on its way. waits: for a friend, or the time. nobody: only a friend can. */
  how: 'raised' | 'back' | 'waits' | 'nobody';
  left: number;
  can: boolean;
}

/** So long a note stays, and so many at once. */
const STAYS = 6;
const NOTES = 3;
/** Metres from which prices can be read, and from which one no longer has to be told where something is. */
const READS = 11;
const HERE = 5;
/** Metres to the device that listens to a hand. The modules say the same. */
const HAND = 3.6;
/** Times a second for everything that is no number in motion. */
const LOOKS = 1 / 8;
/** From here on the next ember burns: the health of the dead, times what it was at first. */
const HEATS = [1.25, 1.7, 2.6, 4.2, 7] as const;
const RIM: Rim = { t: 150, r: 96, b: 168, l: 96 };
const RIM_SMALL: Rim = { t: 246, r: 34, b: 320, l: 34 };
const RIM_LOW: Rim = { t: 96, r: 150, b: 70, l: 150 };

/** Seconds a card of the Deck of Chaos lies open, and those in which its text can be read. After that its sign is enough. */
const OPEN = 30;
const TOLD = 6;
/** So long the page says how something on the road has ended. */
const ENDS = 5;

const { ceil, hypot, max, abs } = Math;
export const heatStep = (hp: number): number => HEATS.filter((h) => hp >= h).length;
export const short = (n: number): string => (n < 10_000 ? String(n) : `${Math.floor(n / 1000)}k`);

/** The card of the Deck of Chaos that lies open. `told`: what it does has been read by now. */
export interface Flip {
  card: ChaosCard;
  told: boolean;
}
export interface Event {
  what: DriftEvent;
  s: 'begins' | 'won' | 'lost';
  /** Whole seconds until it is too late. */
  left: number;
  /** Everybody has read what to do: the name is enough. */
  told: boolean;
}

export class Watch {
  readonly status = signal<Status | null>(null);
  readonly items = signal<Carried>([]);
  readonly foeItems = signal<Carried>([]);
  readonly shards = signal<readonly number[]>([0, 0, 0, 0]);
  readonly cards = signal<readonly (readonly [CardId, number])[]>([]);
  readonly choice = signal<Choice | null>(null);
  /** The one of the choice that is looked at. */
  readonly at = signal(0);
  readonly stall = signal<Stall | null>(null);
  readonly notes = signal<readonly Note[]>([]);
  readonly fallen = signal<Fallen | null>(null);
  readonly marks = signal<readonly Mark[]>([]);
  readonly keys = signal(0);
  /** What the hand would do right now, beside opening and buying. */
  readonly deed = signal<Deed | null>(null);
  readonly weather = signal<WeatherId>('clear');
  readonly flip = signal<Flip | null>(null);
  readonly event = signal<Event | null>(null);
  /** Times the size of everything on the page, see `--ir-zoom` in ./iron.css. The rim that signs stop at grows with it. */
  zoom = 1;

  private spots = new Map<string, { at: Spot; y: number; rim: boolean }>();
  private ended: { what: DriftEvent; s: 'won' | 'lost'; at: number } | null = null;
  private opened = 0;
  private began = 0;
  private was: Record<string, string> = {};
  private wait = 0;
  private clock = 0;
  private since = -9;
  private raise = 0;
  private count = 0;
  private shown = 0;

  constructor(private readonly pen: Pen) {}

  /** Another place. */
  clear(): void {
    this.status.value = this.choice.value = this.stall.value = this.fallen.value = null;
    this.deed.value = this.flip.value = this.event.value = this.ended = null;
    this.items.value = this.foeItems.value = this.cards.value = this.notes.value = this.marks.value = [];
    this.spots.clear();
    this.was = {};
    this.wait = this.raise = 0;
  }

  /** Whether a choice listens already. Fingers that strike shall not choose by accident. */
  get hears(): boolean {
    return !!this.choice.peek() && this.clock - this.since > DEAF;
  }
  turn(by: -1 | 1): void {
    const c = this.choice.peek();
    if (c) this.at.value = beside(c, this.at.peek(), by);
  }

  /** `quiet`: nothing shall be said of it, because somebody has just come into the place. */
  follow(r: Realm, h: Hero, news: readonly News[], dt: number, o: { at: Readonly<Record<string, number>>; open: boolean; lens: Lens; touch: boolean }): void {
    this.clock += dt;
    this.hear(r, h, news);
    this.choose(r, h);
    if ((this.wait -= dt) <= 0) {
      this.wait = LOOKS;
      this.look(r, h, o);
    }
    this.paint(r, h, dt);
    this.place(o.lens, o.touch);
  }

  private set<T>(key: string, to: { value: T }, next: T): void {
    const said = JSON.stringify(next);
    if (this.was[key] === said) return;
    this.was[key] = said;
    to.value = next;
  }

  /* ------------------------------------------------------------ what happens */

  private note(n: Note): void {
    const old = this.notes.peek().filter((q) => !(q.of === 'item' && n.of === 'item' && q.id === n.id));
    this.notes.value = [...old, n].slice(-NOTES);
  }
  private hear(r: Realm, h: Hero, news: readonly News[]): void {
    for (const e of news) {
      const n = { n: ++this.count, at: this.clock };
      if (e.e === 'item' && e.n > 0) this.note({ ...n, of: 'item', id: e.id, have: r.items[e.id] ?? 1, by: e.by });
      else if (e.e === 'print' || e.e === 'scrap') this.note({ ...n, of: 'turn', from: e.from, to: e.to });
      else if (e.e === 'evolve') this.note({ ...n, of: 'foes', id: e.id });
      else if (e.e === 'card' && e.by !== h.id) this.note({ ...n, of: 'card', id: e.id, by: e.by });
      else if (e.e === 'flip') this.opened = this.clock;
      else if (e.e === 'event') {
        if (e.s === 'begins') this.began = this.clock;
        this.ended = e.s === 'begins' ? null : { what: e.what, s: e.s, at: this.clock };
      }
    }
    if (this.notes.peek().some((q) => this.clock - q.at > STAYS)) this.notes.value = this.notes.peek().filter((q) => this.clock - q.at <= STAYS);
  }
  private choose(r: Realm, h: Hero): void {
    const c = choiceOf(r.offers, h.id, h, r.items, r.due.filter((d) => d.seat === h.id).length);
    if (c?.id !== this.choice.peek()?.id) {
      this.since = this.clock;
      this.at.value = 0;
    }
    this.set('choice', this.choice, c);
  }

  /* ------------------------------------------------------------ what there is */

  private look(r: Realm, h: Hero, o: { at: Readonly<Record<string, number>>; open: boolean }): void {
    const deep = r.mode === 'depths';
    const q = r.course.now;
    const ring = q.r > 0 && hypot(h.x - q.x, h.z - q.z) < q.r;
    this.set('status', this.status, deep ? {
      module: r.run.module, master: BiomeRegistry[r.place.biome].boss as Status['master'], loop: r.run.loop, step: r.run.step, goal: q.goal, wave: q.wave, all: r.run.module === 'masters' ? MASTERS.length : 0, foes: q.foes, left: ceil(q.left), charging: q.charge > 0 && q.charge < 1,
      safe: ring || q.r <= 0, inside: q.inside, living: q.living, hazard: q.hazard, segment: q.segment, gate: q.gate, next: q.next, seals: r.run.seals,
    } : null);
    this.set('items', this.items, carried(r.items));
    this.set('foeItems', this.foeItems, carried(r.foeItems));
    this.set('shards', this.shards, [r.items.ironshard ?? 0, r.items.silvershard ?? 0, r.items.goldshard ?? 0, r.items.embershard ?? 0]);
    this.set('cards', this.cards, Object.entries(h.cards) as [CardId, number][]);
    this.set('keys', this.keys, r.keys);
    const { now } = r.fate;
    this.weather.value = now.weather;
    this.set('flip', this.flip, deep && now.card ? { card: now.card, told: this.clock - this.opened > TOLD } : null);
    if (this.ended && this.clock - this.ended.at > ENDS) this.ended = null;
    this.set('event', this.event, now.event ? { what: now.event.what, s: 'begins', left: ceil(now.event.left), told: this.clock - this.began > TOLD } : this.ended && { what: this.ended.what, s: this.ended.s, left: 0, told: false });
    this.set('stall', this.stall, deep ? this.reach(r, h) : null);
    this.set('fallen', this.fallen, this.lies(r, h));
    this.sign(r, h, o, deep);
  }

  private reach(r: Realm, h: Hero): Stall | null {
    if (h.down) return null;
    const { now } = r.course;
    if ((now.goal === 'call' || (now.goal === 'pause' && now.module === 'gauntlet')) && r.place.device && hypot(h.x - now.x, h.z - now.z) < HAND && abs(h.y - now.y) < 2) return { of: 'device', goal: now.goal };
    const q = canUse(r, h);
    if (!q) return null;
    const { f, i, cost, can } = q;
    return { of: 'stand', i, kind: f.kind, size: f.size, item: f.item, cost, can, have: f.item ? (r.items[f.item] ?? 0) : 0, many: f.set >= 0 && r.fixtures.some((s, k) => k !== i && s.set === f.set && !s.used), list: f.kind === 'chest' && r.sealed('command'), key: f.kind === 'chest' && !cost && r.keys > 0 };
  }

  private lies(r: Realm, h: Hero): Fallen | null {
    if (!h.down) return (this.raise = 0), null;
    const up = h.raise > this.raise + 1e-4 || h.raise >= 1;
    this.raise = h.raise;
    const friends = r.heroes.some((o) => o !== h && !o.gone && !o.down);
    if (up) return { how: 'raised', left: 0, can: false };
    if (!friends) return { how: r.portals > 0 ? 'back' : 'nobody', left: max(0, ceil(FALLEN - h.down)), can: false };
    if (r.portals <= 0) return { how: 'nobody', left: 0, can: false };
    return h.begs ? { how: 'back', left: 0, can: false } : { how: 'waits', left: max(0, ceil(WAIT - h.down)), can: h.down > 1.5 };
  }

  /** Which signs stand where. */
  private sign(r: Realm, h: Hero, o: { at: Readonly<Record<string, number>>; open: boolean }, deep: boolean): void {
    const out: Mark[] = [];
    this.spots.clear();
    // What walks takes its sign along.
    const over = (m: Mark, at: Spot, y: number, rim = false): void => {
      out.push(m);
      this.spots.set(m.id, { at, y, rim });
    };
    const put = (m: Mark, x: number, y: number, z: number, rim = false): void => over(m, { x, y, z }, 0, rim);
    const deed = deedOf(r, h);
    this.deed.value = deed?.what ?? null;
    if (deed) over({ id: 'deed', of: 'deed', what: deed.what }, deed.at, deed.high + 0.35);
    for (const f of r.heroes) if (f !== h && f.down && !f.gone) put({ id: `f${f.id}`, of: 'fallen', name: f.name, cls: f.cls }, f.x, f.y + 1.5, f.z, true);
    if (deep) {
      const { now } = r.course;
      const far = (q: { x: number; z: number }): number => hypot(q.x - h.x, q.z - h.z);
      const all = r.heroes.filter((q) => !q.gone && !q.down).length;
      const near = this.stall.peek();
      const { event } = r.fate.now;
      if (event) over({ id: 'event', of: 'event', what: event.what }, r.foes.find((f) => f.id === event.id) ?? event, event.what === 'runner' ? 2.6 : 3.4, true);
      if (r.ways.length && o.open) {
        const next = [...r.ways].sort((a, b) => far(a) - far(b))[0]!;
        for (const w of r.ways) if (far(w) < 26 || (w === next && now.goal === 'leave')) put({ id: `w${w.id}`, of: 'way', kind: w.kind, near: w === next && far(w) < READS, in: o.at[w.kind] ?? 0, all }, w.x, w.y + 3.5, w.z, w === next && now.goal === 'leave' && far(w) > HERE);
      }
      if (r.place.device && now.goal === 'call' && near?.of !== 'device') put({ id: 'device', of: 'goal', what: 'device' }, now.x, now.y + 3.4, now.z, true);
      else if (now.goal === 'hold' && now.r > 0 && far(now) > now.r) put({ id: 'device', of: 'goal', what: 'device' }, now.x, now.y + 3.4, now.z, true);
      r.fixtures.forEach((f, i) => {
        if (f.used || (near?.of === 'stand' && near.i === i) || far(f) > READS || far(f) < HAND_FAR * 0.4 || abs(f.y - h.y) > 3 || shutIn(r, f)) return;
        const cost = priceOf(r, f);
        put({ id: `p${i}`, of: 'price', kind: f.kind, item: f.kind === 'stall' ? f.item : null, cost, poor: cost > r.souls }, f.x, f.y + (f.kind === 'stall' ? 2 : f.kind === 'chest' ? 1.5 : 2.1), f.z);
      });
    }
    this.set('marks', this.marks, out);
  }

  /* ------------------------------------------------------------ what moves */

  private paint(r: Realm, h: Hero, dt: number): void {
    const { pen } = this;
    const { now } = r.course;
    pen.text('w-time', clockOf(r.run.time + r.time));
    pen.bar('w-charge', now.charge);
    pen.text('w-charged', `${Math.floor(now.charge * 100)}%`);
    if (r.mode === 'depths') {
      const { hp } = r.heat;
      pen.text('w-heat', `×${(Math.round(hp * 10) / 10).toLocaleString(document.documentElement.lang || undefined)}`);
      pen.mark('w-heats', String(heatStep(hp)));
    }
    // Souls run up to their number, so one sees that some have come.
    const gap = r.souls - this.shown;
    this.shown = abs(gap) < 1 ? r.souls : this.shown + Math.sign(gap) * Math.min(abs(gap), max(1, abs(gap) * dt * 9));
    pen.text('w-souls', short(Math.round(this.shown)));
    pen.text('w-keys', r.keys ? String(r.keys) : '');
    pen.bar('w-left', (r.offers.find((o) => o.seat === h.id)?.left ?? 0) / 15);
    pen.bar('w-open', r.fate.now.open / OPEN);
    // A sure blow, and how deep a plunge would go. Both only say that something is there.
    pen.mark('flow', flows(h) ? 'on' : 'off');
    const fall = fallOf(r, h);
    // The last height stays there while its sign fades away.
    if (fall) pen.text('fall', String(fall));
    pen.mark('falls', fall ? (h.m.plunge === null ? 'on' : 'goes') : 'off');
    pen.bar('w-raise', this.fallen.peek()?.how === 'back' ? h.down / FALLEN : h.raise);
    for (const f of r.heroes) {
      if (!f.down || f === h) continue;
      pen.bar(`w-raise${f.id}`, f.raise);
      pen.text(`w-wait${f.id}`, r.portals > 0 && f.raise <= 0 ? String(max(0, ceil(WAIT - f.down))) : '');
    }
  }
  private place(l: Lens, touch: boolean): void {
    const own = !touch ? RIM : l.h < 500 ? RIM_LOW : l.w < 700 ? RIM_SMALL : RIM;
    const k = this.zoom;
    const rim = k === 1 ? own : { t: own.t * k, r: own.r * k, b: own.b * k, l: own.l * k };
    for (const [id, { at, y, rim: stays }] of this.spots) {
      const q = { x: at.x, y: at.y + y, z: at.z };
      let p: Put = project(l, q, rim);
      // The sign over a thing leaves the picture before the thing does: then it hangs lower.
      if (p.out) {
        const foot = project(l, { x: q.x, y: q.y - 2.4, z: q.z }, rim);
        if (!foot.out) p = { ...foot, y: max(rim.t, foot.y - 60) };
      }
      this.pen.place(`m-${id}`, !stays && (p.out || l.sees?.(q.x, q.z) === false) ? null : { x: p.x, y: p.y, turn: 0 });
      this.pen.mark(`m-${id}`, p.out ? 'out' : 'in');
      this.pen.place(`a-${id}`, p.out ? { x: 0, y: 0, turn: p.turn } : null);
    }
  }
}
