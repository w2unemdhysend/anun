import { DROPS, type Choice, type ClassId, type Deed, type GiftId, type Outcome } from '../types';
import type { Body, Ground, Missile } from './bodies';
import { MOST_BYTES, pack, SIZE, SMALL, type DeedBits, type HitBits, type Small, type ZoneBits } from './packet';
import type { World } from './world';

/** What does not change often. It is sent whole whenever something in it has changed. */
export interface State {
  level: number;
  heroes: { id: number; cls: ClassId; name: string; gifts: Partial<Record<GiftId, number>> }[];
  choice: Choice | null;
  outcome: Outcome | null;
}
/** What must arrive. Lists of numbers one after another, so that the names do not have to travel every time. */
export interface Sure {
  /** The time of the night when it was sent. */
  t: number;
  /** Forget everything before. */
  all?: true;
  n?: State;
  /** Killed, and gone without a death. */
  k?: number[];
  v?: number[];
  /** Souls: number, x, z, worth. A soul that is already known has grown. Then those who fly: number, hero. And those who joined others. */
  s?: number[];
  f?: number[];
  m?: number[];
  /** Drops: number, kind, x, z. Then those picked up: number, hero. */
  d?: number[];
  p?: number[];
  /** Zones that hurt or stay long. */
  z?: ZoneBits[];
  e?: Deed[];
}

/** Shots and short zones are in every packet for so long: one of these packets will arrive. */
const REPEAT = 0.17;
/** Seconds between two messages that must arrive, unless it is urgent. */
const GATHER = 0.1;
/** By distance to the nearest hero: metres, and how often a packet about one of the dead is worth sending, in seconds. */
const OFTEN: readonly (readonly [number, number])[] = [
  [10, 0.06],
  [18, 0.14],
  [Infinity, 0.3],
];
/** More packets than this at once are never sent. */
const MOST_PACKETS = 3;
/** With fewer places than this left for the dead another packet is begun. */
const LEAST_FOES = 40;

const cut = (v: number): number => Math.round(v * 100) / 100;
const isShort = (zone: Ground): boolean => zone.kind !== 'warn' && zone.kind !== 'dark' && zone.kind !== 'ring';
const isSmall = (deed: Deed): boolean => (SMALL as readonly string[]).includes(deed.type);

/** Tells the guests what happens in the world of the host. All guests hear the same. */
export class Sender {
  private n = 0;
  private readUp: number;
  private toldUp: number;
  private toldAt = -Infinity;
  private state = '';
  private zones: Ground[] = [];
  private shots: { shot: Missile; born: number }[] = [];
  private spent: { id: number; at: number }[] = [];
  /** By the number of one of the dead: when it was last sent. */
  private readonly sent = new Map<number, number>();

  constructor(private readonly world: World) {
    this.readUp = this.toldUp = world.log?.end ?? 0;
  }

  /* ------------------------------------------------------------ what may be lost */

  quick(): ArrayBuffer[] {
    const { world: w } = this;
    const { deeds, hits } = this.read();
    const recent = (at: number): boolean => w.time - at < REPEAT;
    this.zones = this.zones.filter((zone) => zone.age < REPEAT && zone.age < zone.life);
    this.shots = this.shots.filter(({ shot, born }) => recent(born) && shot.life > 0 && !this.spent.some((s) => s.id === shot.id));
    this.spent = this.spent.filter((s) => recent(s.at));
    const rest = { zones: this.zones.map(bitsOf), shots: this.shots.map((s) => s.shot), spent: this.spent.map((s) => s.id), deeds, hits };
    const foes = this.due();
    const packets: ArrayBuffer[] = [];
    do {
      let room = MOST_BYTES - SIZE.head - SIZE.hero * w.heroes.length;
      const take = <T>(list: T[], size: number, least = 0): T[] => {
        const some = list.splice(0, Math.min(255, Math.max(0, Math.floor((room - least) / size))));
        room -= some.length * size;
        return some;
      };
      const part = { zones: take(rest.zones, SIZE.zone), shots: take(rest.shots, SIZE.shot), spent: take(rest.spent, SIZE.spent), deeds: take(rest.deeds, SIZE.deed), hits: take(rest.hits, SIZE.hit) };
      const some = take(foes, SIZE.foe);
      for (const b of some) this.sent.set(b.id, w.time);
      this.n = (this.n + 1) & 65535;
      packets.push(pack({
        n: this.n, t: w.time, runs: w.phase === 'play', fire: w.fire, xp: w.xp, need: w.need, lit: w.braziers.map((b) => b.lit), heroes: w.heroes, ...part,
        foes: some.map((b) => ({ id: b.id, kind: b.kind, rank: b.rank, elite: b.elite, x: b.x, z: b.z, face: b.face, left: b.hp / b.maxHp, burning: b.burning, slowed: b.slowed, stunned: b.stun > 0, struck: b.swing < 0.3 })),
      }));
      // Everything else had to go first, so some of the dead still wait.
      if (!Object.values(rest).some((list) => list.length) && (some.length >= LEAST_FOES || !foes.length)) break;
    } while (packets.length < MOST_PACKETS);
    return packets;
  }

  /** What is new since the last packet. The blows on one of the dead become one number. */
  private read(): { deeds: DeedBits[]; hits: HitBits[] } {
    const { log, time } = this.world;
    const deeds: DeedBits[] = [];
    const hits = new Map<number, HitBits>();
    if (!log) return { deeds, hits: [] };
    for (const one of log.since(this.readUp)) {
      if (one.is === 'hit') {
        const hit = hits.get(one.id);
        if (!hit) hits.set(one.id, { id: one.id, amount: one.amount, crit: one.crit });
        else [hit.amount, hit.crit] = [hit.amount + one.amount, hit.crit || one.crit];
      } else if (one.is === 'deed' && isSmall(one.deed)) deeds.push(smallOf(one.deed));
      // The deed of a blast already says where and how large it is.
      else if (one.is === 'zone' && isShort(one.zone) && one.zone.kind !== 'burst') this.zones.push(one.zone);
      else if (one.is === 'shot') this.shots.push({ shot: one.shot, born: time });
      else if (one.is === 'spent') this.spent.push({ id: one.id, at: time });
    }
    this.readUp = log.end;
    return { deeds, hits: [...hits.values()] };
  }

  /** The dead it is time to speak of, the most urgent first. */
  private due(): Body[] {
    const { foes, heroes, time } = this.world;
    const list: { b: Body; late: number }[] = [];
    for (const b of foes) {
      if (!b.alive) continue;
      let near = Infinity;
      for (const h of heroes) if (!h.gone) near = Math.min(near, Math.hypot(h.x - b.x, h.z - b.z));
      const often = b.elite || b.kind === 'morok' ? OFTEN[0][1] : OFTEN.find(([far]) => near < far)![1];
      const late = (time - (this.sent.get(b.id) ?? -Infinity)) / often;
      if (late >= 0.75) list.push({ b, late });
    }
    if (this.sent.size > foes.length * 2 + 200) this.forget();
    return list.sort((a, b) => b.late - a.late || a.b.id - b.b.id).map((one) => one.b);
  }

  private forget(): void {
    const here = new Set(this.world.foes.map((b) => b.id));
    for (const id of this.sent.keys()) if (!here.has(id)) this.sent.delete(id);
  }

  /* ------------------------------------------------------------ what must arrive */

  /** Ten times a second at most, at once when there is something to choose or to wait for. */
  sure(): Sure | null {
    const { world: w } = this;
    if (!w.log) return null;
    const { state, text } = this.look();
    const changed = text !== this.state;
    if (!changed && (w.log.end === this.toldUp || Math.abs(w.time - this.toldAt) < GATHER)) return null;
    this.state = text;
    const said = this.gather();
    if (changed) said.n = state;
    return changed || Object.keys(said).length > 1 ? said : null;
  }

  private look(): { state: State; text: string } {
    const { level, heroes, choice, outcome } = this.world;
    const state: State = { level, heroes: heroes.map(({ id, cls, name, gifts }) => ({ id, cls, name, gifts })), choice, outcome };
    // The seconds that are left run on both sides by themselves.
    return { state: { ...state, choice: choice && { ...choice, left: Number.isFinite(choice.left) ? cut(choice.left) : 1e6 } }, text: JSON.stringify(state, (key, value: unknown) => (key === 'left' ? 0 : value)) };
  }

  private gather(): Sure {
    const { world: w } = this;
    const said: Sure = { t: w.time };
    const list = (key: 'k' | 'v' | 's' | 'f' | 'm' | 'd' | 'p'): number[] => (said[key] ??= []);
    for (const one of w.log!.since(this.toldUp)) {
      if (one.is === 'dead') list(one.killed ? 'k' : 'v').push(one.id);
      else if (one.is === 'soul') list('s').push(one.soul.id, cut(one.soul.x), cut(one.soul.z), cut(one.soul.worth));
      else if (one.is === 'fly') list('f').push(one.id, one.hero);
      else if (one.is === 'merged') list('m').push(one.id);
      else if (one.is === 'drop') list('d').push(one.drop.id, DROPS.indexOf(one.drop.kind), cut(one.drop.x), cut(one.drop.z));
      else if (one.is === 'picked') list('p').push(one.id, one.hero);
      else if (one.is === 'zone' && !isShort(one.zone)) (said.z ??= []).push(bitsOf(one.zone));
      // A guest sees by himself when a soul or a drop has arrived.
      else if (one.is === 'deed' && !isSmall(one.deed) && one.deed.type !== 'soul' && one.deed.type !== 'drop') (said.e ??= []).push(one.deed);
    }
    this.toldUp = w.log!.end;
    this.toldAt = w.time;
    return said;
  }

  /** The dead are left out: they come with the next quick packets. */
  whole(): Sure {
    const { world: w } = this;
    this.sent.clear();
    return {
      t: w.time,
      all: true,
      n: this.look().state,
      s: w.souls.flatMap((s) => [s.id, cut(s.x), cut(s.z), cut(s.worth)]),
      f: w.souls.flatMap((s) => (s.to < 0 ? [] : [s.id, s.to])),
      d: w.drops.flatMap((d) => [d.id, DROPS.indexOf(d.kind), cut(d.x), cut(d.z)]),
      z: w.zones.filter((zone) => zone.kind !== 'burst').map(bitsOf),
    };
  }
}

const bitsOf = ({ id, kind, by, x, z, full, face, wide, age, life, grow }: Ground): ZoneBits => ({ id, kind, by, x: cut(x), z: cut(z), full: cut(full), face: cut(face), wide: cut(wide), age: cut(age), life, grow });

function smallOf(deed: Deed): DeedBits {
  const hero = 'hero' in deed ? deed.hero : 0;
  const amount = deed.type === 'burst' ? deed.r : deed.type === 'hurt' ? deed.amount : 0;
  const { x, z } = deed as { x: number; z: number };
  return { type: deed.type as Small, hero, x, z, amount };
}
