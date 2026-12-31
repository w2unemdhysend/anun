import { mixer } from '../../../audio/mixer';
import type { Tier } from '../../../perf/tiers';
import type { Step } from '../animation/steps';
import type { Weight } from '../player/weight';
import type { Realm } from '../realm/realm';
import type { Hero } from '../realm/types';
import type { Deed, Sight } from '../types';
import { underSky } from '../world/weather';
import { spaceAt, spacesOf } from './acoustics';
import { Airs, CALM, type Sky } from './air';
import { Bank } from './bank';
import { Beds, type BedId } from './beds';
import type { Cue } from './cues';
import { Desk } from './desk';
import { Effects, type Beam, type Touch } from './effects';
import { dullOf, faintOf, Heart } from './heart';
import { Music } from './music';
import type { Mood } from './score';
import type { Surface } from './surface';
import { SOFT_GROUND, surfaceAt } from './surface';
import { fetched, Takes } from './takes';
import type { Said } from './throats';

export type { BedId } from './beds';
export type { Beam } from './effects';
export type { Mood } from './score';

/** Seconds between two looks at the place around the hero. */
const LOOK = 0.2;
/** Metres around the hero in which it is asked how much sky there is: a hole in a vault is heard before one stands under it. */
const AROUND = [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4], [6, 6], [-6, 6], [6, -6], [-6, -6]] as const;

/** Everything one hears in VATRA. It may be made and used before the first touch of the page: it begins once sound is allowed. */
export class Sound {
  private readonly bank = new Bank();
  private music: Music | null = null;
  private effects: Effects | null = null;
  private beds: Beds | null = null;
  private takes: Takes | null = null;
  private airs: Airs | null = null;
  private desk: Desk | null = null;
  private heart: Heart | null = null;
  private looked = -Infinity;
  private known: [place: Realm['place'], tier: Tier] | null = null;
  private clear: ((x: number, z: number) => boolean) | null = null;
  private wanted: Mood = 'off';
  private pressure = 0;
  private place: readonly [a: BedId | null, b?: BedId | null, mix?: number] = [null];
  private blow = 0;
  private gone = false;

  constructor(seed = (Math.random() * 2 ** 32) >>> 0) {
    mixer.whenReady((ctx) => {
      if (this.gone) return;
      this.desk = new Desk(ctx);
      this.heart = new Heart(ctx, this.bank);
      this.music = new Music(ctx, this.bank, seed, this.desk);
      this.takes = new Takes((file) => fetched(ctx, file));
      this.effects = new Effects(ctx, this.bank, this.takes, this.desk);
      this.effects.clear = this.clear;
      this.beds = new Beds(ctx, seed, this.desk);
      this.airs = new Airs(ctx, this.takes, this.desk);
      this.gust(this.blow);
      this.bed(...this.place);
      this.music.press(this.pressure);
      this.music.mood(this.wanted);
      void this.bank.fill();
    });
  }

  /** Changes over softly. May be called again and again with the same mood. */
  mood(m: Mood): void {
    this.wanted = m;
    if (m === 'menu' || m === 'off') this.desk?.open();
    this.music?.mood(m);
  }

  /** 0 to 1: how many dead are around and how far the night has gone. The music grows with it. */
  press(v: number): void {
    this.pressure = v;
    this.music?.press(v);
  }

  deeds(list: readonly Deed[], sight: Sight, seat: number): void {
    this.effects?.deeds(list, sight, seat);
  }

  cues(list: readonly Cue[], me: { x: number; z: number }, yaw: number): void {
    this.effects?.cues(list, me, yaw);
  }

  /** Which recordings will be needed soon, the most urgent first. Nothing is fetched for somebody who has turned the effects off. */
  need(sheets: readonly string[]): void {
    if (mixer.audible.sfx) this.takes?.need(sheets);
  }

  /** The feet that came down since the last picture. `volume` is the one of steps, 0 to 1. `wears`: how heavy a hero is dressed. */
  steps(list: readonly Step[], ground: (s: Step) => Surface, me: { x: number; z: number }, seat: number, yaw: number, volume: number, wears?: (seat: number) => Weight | undefined): void {
    this.effects?.steps(list, ground, me, seat, yaw, volume, wears);
  }

  /** Where the own hero stands and how they are: the echo of the place, the rain over it, and what fear does to the ears. Called with every picture. */
  stand(r: Realm, h: Hero | null, calm: boolean, tier: Tier): void {
    const { desk } = this;
    if (!desk || !mixer.ctx) return;
    const faint = faintOf(h, r.mode === 'haven');
    desk.dull(dullOf(faint, calm));
    this.heart?.beat(faint, calm);
    const t = mixer.ctx.currentTime;
    if (t - this.looked < LOOK) return;
    this.looked = t;
    if (this.known?.[0] !== r.place || this.known[1] !== tier) {
      this.known = [r.place, tier];
      desk.expect(spacesOf(r.place), tier);
    }
    const at = h ?? r.place.start;
    desk.space(spaceAt(r.place, at.x, at.z), tier);
    this.airs?.weather(skyOf(r, at));
  }
  /** Thunder that belongs to a flash one has seen. */
  thunder(list: readonly Cue[], me: { x: number; z: number }): void {
    this.airs?.thundered();
    this.cues(list, me, 0);
  }

  /** What the dead say, see throats.ts. */
  voices(list: readonly Said[], me: { x: number; z: number }, yaw: number): void {
    this.effects?.voices(list, me, yaw);
  }

  /** How to find out whether a wall stands between the own hero and a point. */
  walls(clear: ((x: number, z: number) => boolean) | null): void {
    this.clear = clear;
    if (this.effects) this.effects.clear = clear;
  }

  /** The beams that exist now, called with every frame. */
  beams(list: readonly Beam[], me: { x: number; z: number }, yaw: number): void {
    this.effects?.beam(list, me, yaw);
  }

  /** What the place itself sounds like. On the way to another place `mix` goes from 0, only a, to 1, only b. May be called with every frame. */
  bed(a: BedId | null, b?: BedId | null, mix?: number): void {
    this.place = [a, b, mix];
    this.beds?.play(a, b, mix);
    this.airs?.play(a, b, mix);
  }

  /** 0 to 1: how hard the wind blows now. */
  gust(v: number): void {
    this.blow = v;
    this.beds?.gust(v);
    this.airs?.gust(v);
  }

  /** Somebody goes through a portal: for a moment everything sounds as if from under water. `soft`: only a little. */
  through(soft = false): void {
    this.music?.dive(soft);
    this.beds?.dive(soft);
    this.airs?.dive(soft);
  }

  ui(what: Touch): void {
    this.effects?.ui(what);
  }

  dispose(): void {
    this.gone = true;
    this.music?.dispose();
    this.effects?.dispose();
    this.beds?.dispose();
    this.airs?.dispose();
    this.takes?.close();
    // What has begun may still ring out.
    const { desk } = this;
    if (desk) setTimeout(() => desk.dispose(), 3200);
    this.bank.close();
  }
}

/** What the sky does over somebody. */
function skyOf(r: Realm, { x, z }: { x: number; z: number }): Sky {
  const weather = r.mode === 'haven' ? 'clear' : (r.fate?.now.weather ?? 'clear');
  if (weather === 'clear') return CALM;
  const open = AROUND.reduce((n, [dx, dz]) => n + (underSky(r.place, x + dx, z + dz) ? 1 : 0), 0) / AROUND.length;
  return { weather, open, green: SOFT_GROUND.has(surfaceAt(r.place, x, z)) };
}
