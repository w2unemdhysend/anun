import { mixer } from '../../../audio/mixer';
import { Rarely, share, swell, type BedId } from './beds';
import { CLEAR, dive } from './dive';
import type { Takes } from './takes';

/** What is heard of a place besides its drawn bed: recorded wind, water and fire, far below everything else, and now and then a single thing. */
export interface Loop {
  name: string;
  gain: number;
  /** What is left of it when no wind blows. Without this the wind does not touch it. */
  calm?: number;
  rate?: number;
}
export interface Rare {
  name: string;
  gain: number;
  /** The shortest and the longest pause, in seconds. */
  every: readonly [number, number];
}
export interface Air {
  loops: readonly Loop[];
  drops: readonly Rare[];
}

/** Insects, surf, streams and driven snow lie where a step has its edge, so they stay well under it. */
export const AIR: Record<BedId, Air> = {
  hearth: { loops: [{ name: 'air-fire', gain: 1 }], drops: [{ name: 'drip', gain: 0.5, every: [9, 26] }] },
  crypt: { loops: [{ name: 'air-wind', gain: 0.8, calm: 0.5 }], drops: [{ name: 'drip', gain: 0.8, every: [4, 13] }, { name: 'pebbles', gain: 0.7, every: [14, 40] }, { name: 'chain-far', gain: 0.6, every: [25, 70] }] },
  cavern: { loops: [{ name: 'air-wind', gain: 0.6, calm: 0.5, rate: 0.85 }], drops: [{ name: 'drip', gain: 1, every: [1.5, 7] }, { name: 'pebbles', gain: 0.9, every: [10, 30] }, { name: 'deep', gain: 0.8, every: [30, 80] }] },
  nave: { loops: [{ name: 'air-wind', gain: 1, calm: 0.4 }], drops: [{ name: 'old-door', gain: 0.8, every: [22, 60] }, { name: 'bell-far', gain: 0.7, every: [50, 130] }] },
  foundry: { loops: [{ name: 'air-lava', gain: 1 }, { name: 'air-machine', gain: 0.8 }], drops: [{ name: 'hiss', gain: 0.9, every: [8, 24] }, { name: 'clank', gain: 0.8, every: [9, 28] }] },
  pines: { loops: [{ name: 'air-trees', gain: 1, calm: 0.3 }], drops: [{ name: 'raven', gain: 0.8, every: [14, 45] }, { name: 'creak', gain: 0.9, every: [11, 34] }, { name: 'rustle', gain: 0.7, every: [9, 30] }] },
  jungle: { loops: [{ name: 'air-insects', gain: 0.5 }, { name: 'air-trees', gain: 0.55, calm: 0.4 }], drops: [{ name: 'frog', gain: 0.8, every: [8, 24] }, { name: 'rustle', gain: 0.9, every: [7, 22] }, { name: 'wings', gain: 0.7, every: [18, 50] }] },
  leaves: { loops: [{ name: 'air-trees', gain: 0.9, calm: 0.25 }], drops: [{ name: 'crow', gain: 0.8, every: [15, 48] }, { name: 'rustle', gain: 1, every: [6, 20] }, { name: 'creak', gain: 0.7, every: [18, 50] }] },
  fungal: { loops: [{ name: 'air-bubbles', gain: 0.9 }], drops: [{ name: 'pop', gain: 1, every: [3, 11] }, { name: 'frog', gain: 0.5, every: [20, 55] }] },
  city: { loops: [{ name: 'air-wind', gain: 1, calm: 0.35 }], drops: [{ name: 'flag', gain: 0.8, every: [7, 22] }, { name: 'old-door', gain: 0.7, every: [20, 55] }, { name: 'bell-far', gain: 0.8, every: [45, 120] }] },
  canal: { loops: [{ name: 'air-stream', gain: 0.65 }], drops: [{ name: 'drip', gain: 1, every: [2, 8] }, { name: 'old-door', gain: 0.6, every: [28, 70] }] },
  void: { loops: [{ name: 'air-wind', gain: 0.7, rate: 0.66 }], drops: [{ name: 'deep', gain: 1, every: [12, 34] }, { name: 'pebbles', gain: 0.5, every: [16, 44] }] },
  surf: { loops: [{ name: 'air-surf', gain: 0.6 }], drops: [{ name: 'eagle', gain: 0.7, every: [24, 70] }] },
  desert: { loops: [{ name: 'air-desert', gain: 1, calm: 0.35 }], drops: [{ name: 'eagle', gain: 0.8, every: [30, 90] }] },
  ice: { loops: [{ name: 'air-ice', gain: 0.7, calm: 0.35 }], drops: [{ name: 'ice-far', gain: 0.9, every: [10, 32] }] },
};

/** Where the drops lie. The loops lie each in a sheet of its own name. */
const DROPS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(['drip', 'pebbles', 'chain-far', 'deep'].map((n) => [n, 'drops-cave'])),
  ...Object.fromEntries(['crow', 'raven', 'frog', 'creak', 'rustle', 'pop', 'wings'].map((n) => [n, 'drops-wood'])),
  ...Object.fromEntries(['old-door', 'bell-far', 'flag', 'hiss', 'clank'].map((n) => [n, 'drops-town'])),
  ...Object.fromEntries(['eagle', 'ice-far'].map((n) => [n, 'drops-wide'])),
};
export const sheetsOf = (a: Air): string[] => [...new Set([...a.loops.map((l) => l.name), ...a.drops.map((d) => DROPS[d.name]!)])];

/** Which loops are heard and how loud. One that belongs to both lands goes on through the way between them. */
export function heard(a: BedId | null, b?: BedId | null, mix = 0): Map<string, Loop> {
  const out = new Map<string, Loop>();
  for (const [id, part] of share(a, b, mix))
    for (const l of AIR[id].loops) {
      const was = out.get(l.name);
      out.set(l.name, { ...l, gain: Math.hypot(was?.gain ?? 0, l.gain * part) });
    }
  return out;
}

/** Time constants in seconds. */
const SLOW = 0.7;
const SOFT = 0.25;
const TICK = 250;

interface Playing {
  source: AudioBufferSourceNode;
  gain: GainNode;
  level: number;
}

/** Plays it. It goes the same way as the beds: effects volume, and under water when somebody walks through a portal. */
export class Airs {
  private readonly out: BiquadFilterNode;
  private readonly timer: ReturnType<typeof setInterval>;
  private readonly playing = new Map<string, Playing>();
  private readonly rare = new Map<Rare, Rarely>();
  private place: readonly [a: BedId | null, b?: BedId | null, mix?: number] = [null];
  private blow = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly takes: Takes,
  ) {
    this.out = ctx.createBiquadFilter();
    this.out.type = 'lowpass';
    this.out.frequency.value = CLEAR;
    this.out.connect(mixer.sfx);
    this.timer = setInterval(() => this.tick(), TICK);
  }

  play(a: BedId | null, b?: BedId | null, mix?: number): void {
    this.place = [a, b, mix];
  }

  gust(v: number): void {
    this.blow = v;
  }

  dive(soft: boolean): void {
    dive(this.out, this.ctx.currentTime, soft);
  }

  dispose(): void {
    clearInterval(this.timer);
    for (const name of [...this.playing.keys()]) this.end(name, 0.2);
    setTimeout(() => this.out.disconnect(), 3000);
  }

  /** Four times a second is enough for what comes and goes over seconds. While the page is hidden nothing runs, so nothing piles up. */
  private tick(): void {
    if (this.ctx.state !== 'running') return;
    const on = mixer.audible.sfx;
    const wish = on ? heard(...this.place) : new Map<string, Loop>();
    for (const name of [...this.playing.keys()]) if (!wish.has(name)) this.end(name, on ? SLOW : 0.05);
    const t = this.ctx.currentTime;
    for (const [name, loop] of wish) {
      const p = this.playing.get(name) ?? this.begin(name, loop.rate);
      const level = loop.gain * swell(loop, this.blow);
      if (!p || Math.abs(p.level - level) < 0.01) continue;
      p.gain.gain.setTargetAtTime((p.level = level), t, p.level ? SOFT : SLOW);
    }
    if (!on) return;
    for (const [id, part] of share(...this.place)) for (const d of AIR[id].drops) if (this.due(d, t)) this.fall(d, part);
  }

  private due(d: Rare, t: number): boolean {
    let r = this.rare.get(d);
    if (!r) this.rare.set(d, (r = new Rarely(Math.random, d.every)));
    return r.due(t);
  }

  private begin(name: string, rate = 1): Playing | null {
    const take = this.takes.take(name);
    if (!take) return null;
    const { ctx } = this;
    const source = ctx.createBufferSource();
    source.buffer = take.buffer;
    source.loop = true;
    source.loopStart = take.at;
    source.loopEnd = take.at + take.long;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    // The list says how loud a loop is meant to be, the land how much of it.
    const size = ctx.createGain();
    size.gain.value = take.gain;
    source.connect(size).connect(gain).connect(this.out);
    source.onended = () => gain.disconnect();
    source.start(ctx.currentTime, take.at + Math.random() * take.long);
    const p: Playing = { source, gain, level: 0 };
    this.playing.set(name, p);
    return p;
  }

  private end(name: string, ease: number): void {
    const p = this.playing.get(name)!;
    this.playing.delete(name);
    const t = this.ctx.currentTime;
    p.gain.gain.setTargetAtTime(0, t, ease);
    p.source.stop(t + ease * 7);
  }

  private fall(d: Rare, part: number): void {
    const take = this.takes.take(d.name);
    if (!take) return;
    const { ctx } = this;
    const s = ctx.createBufferSource();
    s.buffer = take.buffer;
    s.playbackRate.value = 0.94 + Math.random() * 0.12;
    const g = ctx.createGain();
    g.gain.value = take.gain * d.gain * part * (0.55 + 0.45 * Math.random());
    const at = ctx.createStereoPanner();
    at.pan.value = (Math.random() * 2 - 1) * 0.8;
    s.connect(g).connect(at);
    at.connect(this.out);
    // It comes from somewhere in the hall, so the hall answers.
    at.connect(mixer.room);
    s.onended = () => at.disconnect();
    s.start(0, take.at, take.long);
  }
}
