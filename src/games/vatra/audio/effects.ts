import { mixer } from '../../../audio/mixer';
import type { Step } from '../animation/steps';
import type { Weight } from '../player/weight';
import type { Deed, Sight } from '../types';
import type { Bank } from './bank';
import type { Cue } from './cues';
import { Crowd, hear, nearest, Pool, soulStep } from './crowd';
import type { Outs } from './desk';
import { loudOf, OTHERS, tread } from './feet';
import { REAL, type Layer, type Real } from './real';
import { BEAMS, type BeamElement, type EffectId } from './recipes';
import type { Surface } from './surface';
import { homeOf, type Take, type Takes } from './takes';
import type { Said } from './throats';

type Of<T extends Deed['type']> = Extract<Deed, { type: T }>;
type Place = { x: number; z: number };

/** Places from left to right. A few fixed ones serve all sounds, so a blow costs two nodes. */
const LANES = [-0.8, -0.53, -0.27, 0, 0.27, 0.53, 0.8] as const;
/** More than this at once is only noise. What matters pushes out what does not. */
export const MOST = 32;
/** The same for what is recorded, and how many of it may be steps. */
export const MOST_REAL = 26;
export const MOST_STEPS = 8;

/** How a sound comes to the ear: from close by, across a room, from afar, from the other end of a hall, or round a corner. The air and the walls take the high part away, and the farther off, the more of it is echo. */
export const WAYS = [{ hz: 0, gain: 1, echo: 1 }, { hz: 7000, gain: 1, echo: 1.4 }, { hz: 3200, gain: 1, echo: 2 }, { hz: 1600, gain: 1, echo: 2.7 }, { hz: 800, gain: 0.6, echo: 1.8 }] as const;
type Way = 0 | 1 | 2 | 3 | 4;
const [STRAIGHT, BEHIND] = [0, 4] as const;
/** Softer than this by distance alone it is one way farther: some seven, fifteen and twenty-six metres. */
const FARTHER = [0.62, 0.27, 0.107] as const;
/** What is left of a sound two metres away: what is so near is never behind a wall, even when it hangs on one. */
const BESIDE = 0.95;
/** By how far off something is, without walls. `gain` is what distance has left of it. */
export const wayOf = (gain: number): Way => (gain >= FARTHER[0] ? 0 : gain >= FARTHER[1] ? 1 : gain >= FARTHER[2] ? 2 : 3);

/** Metres: farther off one hears the foot, but no longer what lies under it. And farther than the last nothing at all. */
const UNDER = 8;
const LAST = 19;

/** After these everything small steps back for a moment. */
const BIG: ReadonlySet<EffectId> = new Set<EffectId>(['roar', 'collapse', 'breakdown', 'down', 'level', 'plate', 'whoomp', 'chest', 'dawn', 'dusk']);
const HUSH = { long: 0.9, gain: 0.45 };
/** And a little after everything that is about oneself: what is being gathered up for a blow, what was found, a dodge at the last moment. */
const ASIDE = { long: 0.4, gain: 0.68 };
/** Seconds in which a voice that has to go goes. */
const CUT = 0.014;

const SWING = { warrior: 'maul', warlock: 'flare', ranger: 'bow', cleric: 'shimmer' } as const;
const CAST = { warrior: 'slam', warlock: 'ring', ranger: 'rain', cleric: 'bless' } as const;
const UI = { move: 'uiMove', pick: 'uiPick', gift: 'uiGift', start: 'uiStart', back: 'uiBack', ready: 'uiReady' } as const;
export type Touch = keyof typeof UI;

/** A beam that exists now, and whether it is the own one. */
export interface Beam {
  el: BeamElement;
  x: number;
  z: number;
  own: boolean;
}
export const BEAM_ELEMENTS = Object.keys(BEAMS) as BeamElement[];
/** Beams are held for seconds, so only so many of them sound at once. */
const BEAM_VOICES = 2;
/** A time constant in seconds: after three of it, 0.08 s, a beam is there or gone. */
const BEAM_EASE = 0.027;
/** Seconds after which a beam that nobody speaks of any more falls silent by itself. */
const BEAM_STILL = 0.5;

/** Where something is on the screen for somebody who looks along `yaw`. */
const seen = (me: Place, at: Place, yaw: number): { gain: number; pan: number } => {
  const [dx, dz] = [at.x - me.x, at.z - me.z];
  return hear({ x: 0, z: 0 }, dz * Math.cos(yaw) - dx * Math.sin(yaw), dx * Math.cos(yaw) + dz * Math.sin(yaw));
};

/** Which beams are heard, the most important first: the own one, then the nearest. One voice for each element. What sounds already is given up only for something clearly nearer. */
export function beamVoices(on: readonly Beam[], me: Place, yaw: number, held: readonly BeamElement[]): { el: BeamElement; gain: number; pan: number }[] {
  const best = new Map<BeamElement, { el: BeamElement; gain: number; pan: number; rank: number }>();
  for (const b of on) {
    const { gain, pan } = seen(me, b, yaw);
    const voice = { el: b.el, gain: gain * (b.own ? 1 : 0.55), pan, rank: (b.own ? 10 : 0) + gain * (held.includes(b.el) ? 1.25 : 1) };
    if (voice.gain > 0.03 && voice.rank > (best.get(b.el)?.rank ?? 0)) best.set(b.el, voice);
  }
  return [...best.values()].sort((p, q) => q.rank - p.rank).slice(0, BEAM_VOICES).map(({ el, gain, pan }) => ({ el, gain, pan }));
}

interface BeamVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  place: StereoPannerNode;
  level: number;
  pan: number;
}

interface How {
  gain?: number;
  pan?: number;
  /** Seconds from now. */
  at?: number;
  rate?: number;
  /** Is heard however much is going on. */
  must?: boolean;
  /** How much it matters, see Voice. Without it: 2 for what must be heard, else 1. */
  rank?: number;
  real?: Real;
  way?: Way;
}

/** Turns what happened into sounds, heard from where the own hero stands. */
export class Effects {
  private readonly lanes: StereoPannerNode[][];
  private readonly filters: AudioNode[] = [];
  private readonly drawnOn = new Pool(MOST);
  private readonly voicesOn = new Pool(MOST_REAL);
  private readonly stepsOn = new Pool(MOST_STEPS);
  /** One pair of feet is heard clearly, forty of them are a murmur. */
  private readonly herd = new Crowd(0.05, 3, 3);
  /** Until when small things are softer. */
  private hush = -Infinity;
  private aside = -Infinity;
  /** Does nothing stand between the own hero and that point? Whoever knows the place says it. */
  clear: ((x: number, z: number) => boolean) | null = null;
  private readonly hits = new Crowd(0.05, 4, 6);
  private readonly crits = new Crowd(0.09, 1, 4);
  private readonly kills = new Crowd(0.06, 2, 4);
  private readonly bursts = new Crowd(0.1, 2, 3);
  private readonly plates = new Crowd(0.15, 1, 2);
  private readonly mine = new Crowd(0.07, 1, 6);
  private readonly friends = new Crowd(0.12, 1, 4);
  private readonly wounds = new Crowd(0.22, 1, 3);
  private readonly heals = new Crowd(1.4, 1, 3);
  /** Souls in a row without a pause, and when the last one sounds. */
  private run = 0;
  private lastSoul = -Infinity;
  private readonly beams = new Map<BeamElement, BeamVoice>();
  private still: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly ctx: AudioContext,
    private readonly bank: Bank,
    private readonly takes: Takes | null = null,
    private readonly outs: Outs = mixer,
  ) {
    this.lanes = WAYS.map(({ hz, echo }) => {
      const send = ctx.createGain();
      send.gain.value = echo;
      send.connect(outs.room);
      let out: AudioNode | null = null;
      if (hz) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = hz;
        f.Q.value = 0.3;
        f.connect(outs.sfx);
        f.connect(send);
        this.filters.push((out = f));
      }
      this.filters.push(send);
      return LANES.map((pan) => {
        const p = ctx.createStereoPanner();
        p.pan.value = pan;
        if (out) p.connect(out);
        else {
          p.connect(outs.sfx);
          p.connect(send);
        }
        return p;
      });
    });
  }

  /** How many voices there are at this moment, and never can be more of. */
  get living(): { drawn: number; real: number; steps: number } {
    return { drawn: this.drawnOn.size, real: this.voicesOn.size, steps: this.stepsOn.size };
  }

  /** What has begun may still ring out. */
  dispose(): void {
    this.beam([], { x: 0, z: 0 }, 0);
    setTimeout(() => [...this.lanes.flat(), ...this.filters].forEach((p) => p.disconnect()), 3000);
  }

  ui(what: Touch): void {
    if (mixer.audible.sfx) this.play(UI[what], { must: true, rate: what === 'move' ? this.near(0.06) : 1 });
  }

  deeds(list: readonly Deed[], sight: Sight, seat: number): void {
    if (!list.length || !mixer.audible.sfx) return;
    const me: Place = sight.heroes.find((h) => h.id === seat) ?? { x: 0, z: 0 };
    const hits: Of<'hit'>[] = [];
    const crits: Of<'hit'>[] = [];
    const kills: Of<'kill'>[] = [];
    const plates: Of<'kill'>[] = [];
    const bursts: Of<'burst'>[] = [];
    let souls = 0;
    for (const d of list) {
      if (d.type === 'hit') (d.crit ? crits : hits).push(d);
      else if (d.type === 'kill') (d.elite || d.kind === 'knight' || d.kind === 'morok' ? plates : kills).push(d);
      else if (d.type === 'burst') bursts.push(d);
      else if (d.type === 'soul') souls++;
      else this.single(d, me, sight, seat);
    }
    this.few(this.hits, hits, me, (d, how) => this.play('hit', { ...how, gain: how.gain! * (d.kind === 'mara' ? 0.55 : 1) }));
    this.few(this.crits, crits, me, (_, how) => this.play('crit', how));
    this.few(this.kills, kills, me, (d, how) => this.play(d.kind === 'mara' ? 'shade' : 'kill', { ...how, rate: how.rate! * (d.kind === 'crawler' ? 1.16 : 1) }));
    // The fall of a champion is heard from everywhere.
    this.few(this.plates, plates, me, (_, how) => this.play('plate', { ...how, gain: Math.max(0.3, how.gain!), must: true }));
    this.few(this.bursts, bursts, me, (d, how) => this.play('burst', { ...how, gain: how.gain! * Math.min(1, 0.55 + d.r * 0.13), rate: how.rate! * Math.max(0.8, 1.16 - d.r * 0.06) }));
    if (souls) this.collect(souls);
  }

  private readonly kinds: Record<NonNullable<Cue['kind']>, Crowd> = { hit: this.hits, crit: this.crits, kill: this.kills, burst: this.bursts, swing: this.mine, step: new Crowd(0.06, 2, 6), wound: this.wounds };

  /** The same for the realm behind the portals. `yaw` is where the picture looks, so that left is left on the screen. */
  cues(list: readonly Cue[], me: Place, yaw: number): void {
    if (!list.length || !mixer.audible.sfx) return;
    const t = this.ctx.currentTime;
    for (const [i, c] of list.entries()) {
      const { count, gain } = c.kind ? this.kinds[c.kind].take(t, 1) : { count: 1, gain: 1 };
      if (!count) continue;
      const from = seen(me, c.x === undefined ? me : { x: c.x, z: c.z! }, yaw);
      const way = c.x === undefined ? STRAIGHT : c.clear ? (Math.min(1, wayOf(from.gain)) as Way) : this.way(c.x, c.z!, from.gain);
      if (c.breath) this.outs.breath?.(...c.breath);
      const back = c.must || c.mine || t >= this.aside ? 1 : ASIDE.gain;
      if (c.mine) this.aside = t + ASIDE.long;
      this.play(c.id, { gain: Math.max(from.gain, c.floor) * c.gain * gain * back, pan: from.pan, at: (i % 4) * 0.011 + (c.at ?? 0), rate: c.rate * this.near(0.07), must: c.must, rank: c.mine ? 3 : undefined, real: c.real, way });
    }
  }

  /** Feet that came down since the last picture. There is nothing drawn for them: until the recordings are there one walks in silence, as before. */
  steps(list: readonly Step[], ground: (s: Step) => Surface, me: Place, seat: number, yaw: number, volume: number, wears?: (seat: number) => Weight | undefined): void {
    if (!list.length || volume <= 0 || !this.takes || !mixer.audible.sfx) return;
    const own = list.filter((s) => s.hero && s.id === seat);
    const others = nearest(me, list.filter((s) => !(s.hero && s.id === seat) && (s.x - me.x) ** 2 + (s.z - me.z) ** 2 < LAST * LAST), 3);
    const full = loudOf(volume) * this.small();
    const { count, gain: each } = this.herd.take(this.ctx.currentTime, others.length);
    for (const s of own) for (const l of tread(s, ground(s), wears?.(s.id))) this.layer(l, full * this.near(0.05), 0, this.near(0.04), 0, STRAIGHT, 2, this.stepsOn);
    for (const s of others.slice(0, count)) {
      const d = (s.x - me.x) ** 2 + (s.z - me.z) ** 2;
      const { pan } = seen(me, s, yaw);
      // Whoever makes the ground shake is heard twice as far.
      const gain = (full * each * (s.hero ? OTHERS.friend : OTHERS.foe)) / (1 + d / (OTHERS.half * (s.heavy > 0.85 ? 4 : 1)));
      const layers = tread(s, ground(s), s.hero ? wears?.(s.id) : undefined);
      const way = this.way(s.x, s.z, 1 / (1 + d / 81));
      for (const l of d < UNDER * UNDER || s.heavy > 0.85 ? layers : layers.slice(0, 1)) this.layer(l, gain * this.near(0.16), pan, this.near(0.06), 0, way, 0, this.stepsOn);
    }
  }

  /** What the dead say. */
  voices(list: readonly Said[], me: Place, yaw: number): void {
    if (!list.length || !this.takes || !mixer.audible.sfx) return;
    for (const v of list) {
      const from = seen(me, v, yaw);
      const gain = Math.max(from.gain, v.must ? 0.3 : 0) * v.gain * (v.must ? 1 : this.small());
      this.layer(v, gain, from.pan, 1, 0, this.way(v.x, v.z, from.gain), v.must ? 2 : 0, this.voicesOn);
    }
  }

  private small(): number {
    const t = this.ctx.currentTime;
    return t < this.hush ? HUSH.gain : t < this.aside ? ASIDE.gain : 1;
  }

  private way(x: number, z: number, gain: number): Way {
    return gain < BESIDE && this.clear && !this.clear(x, z) ? BEHIND : wayOf(gain);
  }

  /** The beams that exist in this frame. A voice is made when a beam begins and then only moved. */
  beam(on: readonly Beam[], me: Place, yaw: number): void {
    if (!on.length && !this.beams.size) return;
    clearTimeout(this.still);
    const t = this.ctx.currentTime;
    const wish = mixer.audible.sfx ? beamVoices(on, me, yaw, [...this.beams.keys()]) : [];
    for (const [el, v] of this.beams) {
      if (wish.some((w) => w.el === el)) continue;
      this.beams.delete(el);
      v.gain.gain.setTargetAtTime(0, t, BEAM_EASE);
      v.source.stop(t + BEAM_EASE * 8);
    }
    for (const { el, gain, pan } of wish) {
      const v = this.beams.get(el);
      if (!v) this.begin(el, gain, pan);
      else if (Math.abs(gain - v.level) > 0.03 || Math.abs(pan - v.pan) > 0.04) {
        v.gain.gain.setTargetAtTime((v.level = gain), t, BEAM_EASE);
        v.place.pan.setTargetAtTime((v.pan = pan), t, BEAM_EASE);
      }
    }
    // Should the picture stop in the middle of a beam, the beam does not hum on under a menu.
    if (this.beams.size) this.still = setTimeout(() => this.beam([], me, yaw), BEAM_STILL * 1000);
  }

  private begin(el: BeamElement, level: number, pan: number): void {
    const buffer = this.bank.beam(el);
    if (!buffer) return;
    const t = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.setTargetAtTime(level, t, BEAM_EASE);
    const place = this.ctx.createStereoPanner();
    place.pan.value = pan;
    source.connect(gain).connect(place);
    place.connect(this.outs.sfx);
    place.connect(this.outs.room);
    source.onended = () => place.disconnect();
    source.start(t, Math.random() * buffer.duration);
    this.beams.set(el, { source, gain, place, level, pan });
  }

  /** Out of many of a kind the nearest few, a moment apart from each other so that they do not melt into one click. */
  private few<T extends Place>(crowd: Crowd, list: readonly T[], me: Place, sound: (d: T, how: How) => void): void {
    const { count, gain } = crowd.take(this.ctx.currentTime, list.length);
    if (count) nearest(me, list, count).forEach((d, i) => sound(d, this.from(me, d, 0, { gain, at: (i + Math.random() * 0.8) * 0.012, rate: this.near(0.12) })));
  }

  private single(d: Exclude<Deed, Of<'hit' | 'kill' | 'burst' | 'soul'>>, me: Place, sight: Sight, seat: number): void {
    const t = this.ctx.currentTime;
    switch (d.type) {
      case 'swing': {
        const own = d.hero === seat;
        const { count, gain } = (own ? this.mine : this.friends).take(t, 1);
        const cls = sight.heroes.find((h) => h.id === d.hero)?.cls;
        if (count && cls) this.play(SWING[cls], this.from(me, d, 0, { gain: gain * (own ? 1 : 0.45), rate: this.near(0.07) }));
        return;
      }
      case 'cast': {
        const cls = sight.heroes.find((h) => h.id === d.hero)?.cls;
        if (cls) this.play(CAST[cls], this.from(me, d, 0.2, { gain: d.hero === seat ? 1 : 0.6, must: true }));
        return;
      }
      case 'hurt': {
        if (d.hero !== seat) return;
        const { count, gain } = this.wounds.take(t, 1);
        const max = sight.heroes.find((h) => h.id === seat)?.maxHp ?? 100;
        if (count) this.play('hurt', { gain: gain * Math.min(1, 0.5 + (d.amount / max) * 4), rate: this.near(0.08), must: true });
        return;
      }
      case 'heal':
        if (d.hero === seat && this.heals.take(t, 1).count) this.play('heal');
        return;
      case 'down':
      case 'rise':
        return this.play(d.type, this.from(me, d, 0.5, { gain: d.hero === seat ? 1 : 0.75, must: true }));
      case 'drop':
        return this.play(d.kind, this.from(me, d, 0.15, { gain: d.hero === seat ? 1 : 0.6, must: true }));
      case 'brazier':
        return this.play(d.lit ? 'kindle' : 'snuff', this.from(me, d, 0.45, { must: true }));
      case 'level':
        return this.play('level', { must: true });
      case 'take':
        return this.play('take', { gain: d.hero === seat ? 1 : 0.4, rate: d.hero === seat ? 1 : 0.94, must: true });
      case 'elite':
        return this.play('horn', this.from(me, d, 0.6, { must: true }));
      case 'morok':
        return this.play('roar', this.from(me, d, 0.8, { rate: Math.max(0.84, 1 - Math.max(0, d.stage - 1) * 0.05), must: true }));
      case 'over':
        return this.play(d.won ? 'dawn' : 'dusk', { must: true });
    }
  }

  /** Souls that come quickly climb a scale. After a pause it begins at the bottom again. */
  private collect(asked: number): void {
    const t = this.ctx.currentTime;
    if (t - this.lastSoul > 0.7) this.run = 0;
    // Many at once stand in a line, but a short one: what would come too late is not heard at all.
    for (let i = 0; i < asked; i++) {
      const at = Math.max(t, this.lastSoul + 0.05 + Math.random() * 0.02);
      if (at > t + 0.24) return;
      this.play('soul', { at: at - t, gain: Math.max(0.5, 1 / Math.sqrt(1 + this.run / 8)), pan: (Math.random() - 0.5) * 0.5, rate: 2 ** (soulStep(this.run) / 12) });
      this.lastSoul = at;
      this.run++;
    }
  }

  /** Where it is and how loud, never softer than `floor`. */
  private from(me: Place, d: Place, floor: number, how: How): How {
    const { gain, pan } = hear(me, d.x, d.z);
    return { ...how, gain: Math.max(gain, floor) * (how.gain ?? 1), pan };
  }

  /** A pitch near the written one. */
  private near(by: number): number {
    return 1 + (Math.random() * 2 - 1) * by;
  }

  private play(id: EffectId, { gain = 1, pan = 0, at = 0, rate = 1, must = false, rank = must ? 2 : 1, real, way = STRAIGHT }: How = {}): void {
    if (gain < 0.03) return;
    if (must && BIG.has(id)) this.hush = this.ctx.currentTime + HUSH.long;
    // A recording made for this very deed has its pitch already. What the table offers follows the drawn one.
    const said = real ?? REAL[id];
    const tone = real ? this.near(0.05) : rate;
    let heard = false;
    if (said) for (const l of said.layers) heard = this.layer(l, gain, pan, tone, at, way, rank, this.voicesOn) || heard;
    this.drawn(id, heard ? gain * said!.keep : gain, pan, at, rate, rank, way);
  }

  /** One recorded sound. False: it is not there yet, or there is no room for it. */
  private layer(l: Layer, gain: number, pan: number, rate: number, at: number, way: Way, rank: number, pool: Pool): boolean {
    if (!this.takes) return false;
    const loud = gain * (l.gain ?? 1);
    if (loud < 0.03) return false;
    if (!this.takes.has(l.name)) {
      const home = homeOf(l.name);
      if (home) this.takes.need([home]);
      return false;
    }
    const speed = rate * (l.rate ?? 1);
    const now = this.ctx.currentTime;
    const t = now + at + (l.at ?? 0);
    const take: Take | null = this.takes.take(l.name);
    if (!take || !pool.room(now, rank)) return false;
    const s = this.ctx.createBufferSource();
    s.buffer = take.buffer;
    s.playbackRate.value = speed;
    const g = this.ctx.createGain();
    g.gain.value = loud * take.gain * WAYS[way].gain;
    s.connect(g).connect(this.lane(pan, way));
    s.onended = () => g.disconnect();
    s.start(t, take.at, take.long);
    pool.add({ end: t + take.long / speed, rank, cut: (at) => this.cut(s, g, at) });
    return true;
  }

  /** Not at once: that would click. */
  private cut(s: AudioBufferSourceNode, g: GainNode, now: number): void {
    g.gain.setTargetAtTime(0, now, CUT);
    s.stop(now + CUT * 4);
  }

  private lane(pan: number, way: Way): StereoPannerNode {
    return this.lanes[way]![Math.round(((pan + 0.8) / 1.6) * (LANES.length - 1))]!;
  }

  private drawn(id: EffectId, gain: number, pan: number, at: number, rate: number, rank: number, way: Way): void {
    if (gain < 0.03) return;
    const buffer = this.bank.sound(id);
    const now = this.ctx.currentTime;
    if (!buffer || !this.drawnOn.room(now, rank)) return;
    const s = this.ctx.createBufferSource();
    s.buffer = buffer;
    s.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain * WAYS[way].gain;
    s.connect(g).connect(this.lane(pan, way));
    s.onended = () => g.disconnect();
    s.start(now + at);
    this.drawnOn.add({ end: now + at + buffer.duration / rate, rank, cut: (at) => this.cut(s, g, at) });
  }
}
