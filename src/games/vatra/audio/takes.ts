import { BiomeRegistry } from '../world/biomes/registry';
import type { ClassId } from '../player/classes';
import type { FoeKind } from '../realm/types';
import type { Place } from '../world/plan';
import { AIR, sheetsOf } from './air';
import recorded from './recorded.json';
import { groundsOf } from './surface';

/**
 * Sounds that somebody has recorded. They lie in sheets: one file for steps on stone, one for the throat of a hound. A sheet
 * is fetched when it is needed for the first time, and until it is there (or if it never comes) the drawn sound is heard alone.
 * scripts/vatra/sound/build.py makes the files and the list.
 */
export interface Sheet {
  file: string;
  /** Seconds. */
  long: number;
  /** `gain` brings the takes to the loudness they are meant to have. `at`: where each one begins and how long it is. */
  takes: Readonly<Record<string, { gain: number; at: readonly (readonly [from: number, long: number])[] }>>;
}
export const SHEETS = recorded as unknown as Readonly<Record<string, Sheet>>;

/** Every file begins with a short tone in the middle of which this second lies. Decoders put a little silence before it, not all of them the same. */
export const MARK = 0.06;
/** The tone is looked for in so many seconds. The first sound comes later. */
const LOOK = 0.2;

const HOMES = new Map(Object.entries(SHEETS).flatMap(([id, s]) => Object.keys(s.takes).map((name) => [name, id] as const)));
/** In which sheet a sound lies. */
export const homeOf = (name: string): string | undefined => HOMES.get(name);

/** By how many seconds everything in a file has moved, or null: this is not one of our files. */
export function shiftOf(b: AudioBuffer): number | null {
  const d = b.getChannelData(0);
  const n = Math.min(d.length, Math.round(LOOK * b.sampleRate));
  let top = 0;
  for (let i = 0; i < n; i++) top = Math.max(top, d[i]! * d[i]!);
  if (top < 1e-3) return null;
  let sum = 0;
  let at = 0;
  for (let i = 0; i < n; i++) {
    const e = d[i]! * d[i]!;
    if (e < top * 0.02) continue;
    sum += e;
    at += e * i;
  }
  return at / sum / b.sampleRate - MARK;
}

/** What a place, its heroes and its dead need, what is heard first in front. */
export function sheetsFor(place: Place, _classes: readonly ClassId[], kinds: Iterable<FoeKind>): string[] {
  const out = [...groundsOf(place).map((s) => `steps-${s}`), 'gear', 'blows'];
  const crew = [...new Set(kinds)].filter((k) => k !== 'dummy');
  if (crew.length) out.push('feet');
  out.push('things', 'elements');
  for (const land of place.from ? [place.biome, place.from] : [place.biome]) out.push(...sheetsOf(AIR[BiomeRegistry[land].bed]));
  for (const k of crew) out.push(`voice-${k}`);
  // What a hero does with walls and ledges is heard in the first minute, what a place throws at them a little later.
  out.push('moves', 'spoils');
  if (place.secrets?.length || place.hangings?.length || place.lifts?.length) out.push('place');
  return [...new Set(out)].filter((id) => id in SHEETS);
}

export interface Take {
  buffer: AudioBuffer;
  at: number;
  long: number;
  gain: number;
}

/** Two at a time, so that the picture keeps room for its own files. */
const LINES = 2;
/** Seconds after which it is tried again when a file did not come, and each time twice as many, up to the last. */
const AGAIN = 15;
const LATEST = 240;
/** A sheet nobody has wanted for so many seconds is let go: a minute of sound is 8 MB. */
const STALE = 150;

export class Takes {
  private readonly ready = new Map<string, { buffer: AudioBuffer; shift: number }>();
  /** From when on a sheet may be asked for: never while it is there or on its way. */
  private readonly free = new Map<string, number>();
  private readonly failed = new Map<string, number>();
  private readonly wanted = new Map<string, number>();
  private readonly last = new Map<string, number>();
  private readonly homes: ReadonlyMap<string, string>;
  private line: string[] = [];
  private busy = 0;
  private gone = false;

  constructor(
    private readonly fetcher: (file: string) => Promise<AudioBuffer>,
    private readonly sheets: Readonly<Record<string, Sheet>> = SHEETS,
    private readonly now: () => number = () => performance.now() / 1000,
  ) {
    this.homes = sheets === SHEETS ? HOMES : new Map(Object.entries(sheets).flatMap(([id, s]) => Object.keys(s.takes).map((n) => [n, id] as const)));
  }

  /** Asks for sheets, in this order. May be called with every picture. */
  need(list: readonly string[]): void {
    const now = this.now();
    let more = false;
    for (const id of list) {
      if (!this.sheets[id]) continue;
      this.wanted.set(id, now);
      if (now < (this.free.get(id) ?? -Infinity)) continue;
      this.free.set(id, Infinity);
      this.line.push(id);
      more = true;
    }
    if (more) this.next();
  }

  has(name: string): boolean {
    return this.ready.has(this.homes.get(name) ?? '');
  }

  /** One of the takes, never the one that was heard last. Null: it is not there. */
  take(name: string): Take | null {
    const home = this.homes.get(name);
    const here = home === undefined ? undefined : this.ready.get(home);
    if (!here) return null;
    this.wanted.set(home!, this.now());
    const { gain, at } = this.sheets[home!]!.takes[name]!;
    const was = this.last.get(name) ?? -1;
    let i = Math.floor(Math.random() * (was < 0 || at.length < 2 ? at.length : at.length - 1));
    if (was >= 0 && at.length > 1 && i >= was) i++;
    this.last.set(name, i);
    const [from, long] = at[i]!;
    return { buffer: here.buffer, at: from + here.shift, long, gain };
  }

  close(): void {
    this.gone = true;
    this.line = [];
    this.ready.clear();
  }

  private next(): void {
    while (this.busy < LINES && this.line.length && !this.gone) {
      const id = this.line.shift()!;
      this.busy++;
      void this.bring(id).then(() => {
        this.busy--;
        this.next();
      });
    }
  }

  private async bring(id: string): Promise<void> {
    try {
      const buffer = await this.fetcher(this.sheets[id]!.file);
      const shift = shiftOf(buffer);
      if (shift === null) throw new Error(`${id}: no mark`);
      if (this.gone) return;
      this.ready.set(id, { buffer, shift });
      this.failed.delete(id);
      this.clear();
    } catch {
      const times = (this.failed.get(id) ?? 0) + 1;
      this.failed.set(id, times);
      this.free.set(id, this.now() + Math.min(LATEST, AGAIN * 2 ** (times - 1)));
    }
  }

  /** Lets go of what belongs to lands that lie behind. The browser still has the files. */
  private clear(): void {
    const now = this.now();
    for (const id of [...this.ready.keys()])
      if (now - (this.wanted.get(id) ?? now) > STALE) {
        this.ready.delete(id);
        this.free.delete(id);
      }
  }
}

const BASE = `${import.meta.env?.BASE_URL ?? './'}vatra/sound/`;
/** Lower than what most speakers run at: it is enough for what is in the files, and it takes a third less of the memory. */
const RATE = 32000;

/** Fetches one file and makes sound of it. */
export async function fetched(ctx: BaseAudioContext, file: string): Promise<AudioBuffer> {
  const answer = await fetch(BASE + file);
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
  const bytes = await answer.arrayBuffer();
  let desk: BaseAudioContext = ctx;
  try {
    desk = new OfflineAudioContext(1, 1, RATE);
  } catch {
    // An old browser that knows only the usual rates: then as it runs.
  }
  return desk.decodeAudioData(bytes);
}
