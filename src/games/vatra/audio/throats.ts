import { FOES } from '../realm/kinds';
import type { Foe, FoeKind, News } from '../realm/types';
import { Crowd, nearest } from './crowd';
import type { Layer } from './real';

/** A sound of one of the dead, at the place where it stands. */
export interface Said extends Layer {
  x: number;
  z: number;
  gain: number;
  /** Is heard however many there are. */
  must?: boolean;
}

const SAYS = ['alert', 'wind', 'hurt', 'die', 'idle'] as const;
const EXTRA: Partial<Record<FoeKind, readonly string[]>> = { hound: ['hound-howl'], ringer: ['bell'], drowned: ['chain'], scarab: ['rolling'], serpent: ['burrow'], wisp: ['blink'], glass: ['blink'] };
/** Everything a kind can say. */
export const voicesOf = (kind: FoeKind): string[] => (kind === 'dummy' ? [] : [...SAYS.map((s) => `${kind}-${s}`), ...(EXTRA[kind] ?? [])]);

/** What is heard of an arm that comes down, by the weight behind it. Claws and teeth are heard by the throat alone. */
const ARMS: Partial<Record<FoeKind, Layer>> = {
  bones: { name: 'whoosh-blade', gain: 0.7 }, lancer: { name: 'whoosh-blade', gain: 0.9, rate: 0.9 }, dancer: { name: 'whoosh-blade', gain: 0.9, rate: 1.1 }, knight: { name: 'whoosh-heavy' }, warden: { name: 'whoosh-heavy', gain: 1.2 }, regent: { name: 'whoosh-heavy', gain: 1.1, rate: 1.1 },
  morok: { name: 'whoosh-heavy', gain: 1.3, rate: 0.85 }, grove: { name: 'whoosh-heavy', gain: 1.2, rate: 0.9 }, herald: { name: 'whoosh-heavy', gain: 1.1, rate: 0.95 }, colossus: { name: 'whoosh-heavy', gain: 1.2, rate: 0.8 }, sentinel: { name: 'whoosh-heavy', gain: 0.9, rate: 0.85 }, ogre: { name: 'whoosh-heavy', gain: 1.1, rate: 0.85 },
  drowned: { name: 'whoosh-heavy', gain: 0.8, rate: 0.9 }, ringer: { name: 'whoosh-heavy', rate: 0.85 }, censer: { name: 'whoosh-heavy', gain: 0.6, rate: 1.15 }, serpent: { name: 'whoosh-heavy', rate: 0.9 }, stag: { name: 'whoosh-heavy', gain: 0.8 },
};
const ARM: Layer = { name: 'whoosh-arm', gain: 0.8 };
/** Whose blow is felt through the ground. */
const SHAKES: ReadonlySet<FoeKind> = new Set<FoeKind>(['sentinel', 'knight', 'ogre', 'colossus', 'morok', 'warden', 'grove']);

/** Metres: whoever stands farther away says nothing. */
const EAR = 26;
/** How long somebody who has just been hurt is silent, in seconds. */
const BREATH = 0.9;
/** The shortest and the longest pause between two sounds of a crowd that only stands and walks there. */
const PAUSE = [1.3, 4.2] as const;
/** How long the ball of a scarab rolls until it has to be said again. */
const ROLLS = 1.35;

interface Known {
  act: Foe['act'];
  mode: number;
  /** When it may speak again, and when its run is heard again. */
  free: number;
  rolls: number;
  seen: number;
}

/**
 * Decides who of the dead is heard. They speak when something happens to them, never all of them, and the nearest first. The
 * loudest thing in a fight stays the blow.
 */
export class Throats {
  private readonly known = new Map<number, Known>();
  private readonly alerts = new Crowd(0.7, 2, 4);
  private readonly winds = new Crowd(0.3, 2, 4);
  private readonly hurts = new Crowd(0.25, 2, 3);
  private readonly deaths = new Crowd(0.2, 2, 4);
  private readonly arms = new Crowd(0.12, 2, 5);
  private idle = -1;
  private round = 0;

  constructor(private readonly rnd: () => number = Math.random) {}

  hear(foes: readonly Foe[], news: readonly News[], me: { x: number; z: number }, now: number): Said[] {
    const out: Said[] = [];
    const near = foes.filter((f) => f.kind !== 'dummy' && (f.x - me.x) ** 2 + (f.z - me.z) ** 2 < EAR * EAR);
    this.round++;
    const woke: Foe[] = [];
    const struck: Foe[] = [];
    for (const f of near) {
      const was = this.known.get(f.id);
      if (!was) {
        this.known.set(f.id, { act: f.act, mode: f.mode, free: 0, rolls: 0, seen: this.round });
        if (f.act === 'rise') woke.push(f);
        continue;
      }
      was.seen = this.round;
      const began = was.act !== f.act || (was.mode !== f.mode && f.act !== 'walk');
      if (was.act === 'sleep' && f.act !== 'sleep') woke.push(f);
      was.act = f.act;
      was.mode = f.mode;
      if (f.kind === 'scarab' && f.act === 'dash' && now >= was.rolls) {
        was.rolls = now + ROLLS;
        out.push(at(f, 'rolling', 1));
      }
      if (began) this.deed(f, out, struck);
    }
    if (this.round % 240 === 0) for (const [id, k] of this.known) if (k.seen !== this.round) this.known.delete(id);

    const { count: arms, gain: soft } = this.arms.take(now, struck.length);
    for (const f of nearest(me, struck, arms)) {
      const a = ARMS[f.kind] ?? ARM;
      out.push({ ...a, x: f.x, z: f.z, gain: (a.gain ?? 1) * soft });
    }
    for (const f of this.some(this.alerts, woke, me, now)) out.push(this.say(f, 'alert', now));

    const by = new Map(near.map((f) => [f.id, f] as const));
    const winding: Foe[] = [];
    const hurt = new Set<Foe>();
    const dead: Extract<News, { e: 'die' }>[] = [];
    for (const n of news) {
      if (n.e === 'die') {
        this.known.delete(n.id);
        if (n.kind !== 'dummy' && (n.x - me.x) ** 2 + (n.z - me.z) ** 2 < EAR * EAR) dead.push(n);
      } else if (n.e === 'wind') {
        const f = by.get(n.id);
        // The common ones do not cry before every blow, the large ones always do.
        if (f && (FOES[f.kind].poise > 0 || f.elite || calls(f) || this.rnd() < 0.75)) winding.push(f);
      } else if (n.e === 'hit' && n.how !== 'burn') {
        const f = by.get(n.id);
        if (f && now >= (this.known.get(f.id)?.free ?? 0) && this.rnd() < 0.4) hurt.add(f);
      }
    }
    for (const f of this.some(this.winds, winding, me, now)) {
      if (f.kind === 'hound' && calls(f)) out.push(at(f, 'hound-howl', 1, true));
      else out.push(this.say(f, 'wind', now));
    }
    for (const f of this.some(this.hurts, [...hurt], me, now)) out.push(this.say(f, 'hurt', now));
    const { count, gain } = this.deaths.take(now, dead.length);
    for (const n of nearest(me, dead, count)) out.push({ name: `${n.kind}-die`, x: n.x, z: n.z, gain, rate: 0.95 + this.rnd() * 0.1, must: n.elite || !!FOES[n.kind].boss });

    if (this.idle < 0) this.idle = now + PAUSE[0];
    else if (now >= this.idle) {
      this.idle = now + PAUSE[0] + this.rnd() * (PAUSE[1] - PAUSE[0]);
      const awake = nearest(me, near.filter((f) => f.act === 'walk' || f.act === 'rest'), 6);
      const f = awake[Math.floor(this.rnd() * awake.length)];
      if (f) out.push(this.say(f, 'idle', now));
    }
    return out;
  }

  /** What is heard of a deed besides the throat. */
  private deed(f: Foe, out: Said[], struck: Foe[]): void {
    const does = FOES[f.kind].blows[f.mode]?.does;
    if (f.act === 'dive') out.push(at(f, 'burrow', 1, true));
    else if (f.act === 'daze') out.push(at(f, 'thud', 1), at(f, `${f.kind}-hurt`, 1));
    else if (f.act === 'dash' && f.kind !== 'scarab') struck.push(f);
    if (f.act !== 'hit') return;
    if (does === 'anchor') out.push(at(f, 'chain', 1, true));
    else if (does === 'blink') out.push(at(f, 'blink', 1));
    else if (does === 'dive') out.push(at(f, 'burrow', 1, true), at(f, 'rock', 0.6));
    else if (f.kind === 'ringer' && does === 'wave') {
      // Three strokes on the bell, and each of them sends out a ring.
      for (const t of [0, 0.4, 0.8]) out.push({ ...at(f, 'bell', t ? 0.8 : 1, true), at: t * f.long });
    } else if (f.kind === 'ringer' && does === 'rouse') out.push(at(f, 'bell', 1, true));
    else if (does === 'swing' || does === 'pounce' || does === 'dash' || does === 'wave') {
      struck.push(f);
      if (SHAKES.has(f.kind)) out.push(at(f, 'slam', FOES[f.kind].boss ? 0.8 : 0.45));
    } else if (does === 'roots') out.push(at(f, 'root-step', 1), at(f, 'rock', 0.4));
    else if (does === 'rain') out.push(at(f, 'slam', 0.6));
  }

  private some(crowd: Crowd, list: readonly Foe[], me: { x: number; z: number }, now: number): Foe[] {
    return nearest(me, list, crowd.take(now, list.length).count);
  }

  private say(f: Foe, what: (typeof SAYS)[number], now: number): Said {
    const k = this.known.get(f.id);
    if (k) k.free = now + BREATH;
    const big = f.elite || !!FOES[f.kind].boss;
    // A champion is the same beast, only larger.
    return { name: `${f.kind}-${what}`, x: f.x, z: f.z, gain: big ? 1.15 : 1, rate: (f.elite ? 0.88 : 1) * (0.95 + this.rnd() * 0.1), must: big && what !== 'idle' };
  }
}

const calls = (f: Foe): boolean => FOES[f.kind].blows[f.mode]?.does === 'rouse';
const at = (f: Foe, name: string, gain: number, must = false): Said => ({ name, x: f.x, z: f.z, gain, must });
