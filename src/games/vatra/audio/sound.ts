import { mixer } from '../../../audio/mixer';
import type { Step } from '../animation/steps';
import type { Deed, Sight } from '../types';
import { Airs } from './air';
import { Bank } from './bank';
import { Beds, type BedId } from './beds';
import type { Cue } from './cues';
import { Effects, type Beam, type Touch } from './effects';
import { Music } from './music';
import type { Mood } from './score';
import type { Surface } from './surface';
import { fetched, Takes } from './takes';
import type { Said } from './throats';

export type { BedId } from './beds';
export type { Beam } from './effects';
export type { Mood } from './score';

/** Everything one hears in VATRA. It may be made and used before the first touch of the page: it begins once sound is allowed. */
export class Sound {
  private readonly bank = new Bank();
  private music: Music | null = null;
  private effects: Effects | null = null;
  private beds: Beds | null = null;
  private takes: Takes | null = null;
  private airs: Airs | null = null;
  private clear: ((x: number, z: number) => boolean) | null = null;
  private wanted: Mood = 'off';
  private pressure = 0;
  private place: readonly [a: BedId | null, b?: BedId | null, mix?: number] = [null];
  private blow = 0;
  private gone = false;

  constructor(seed = (Math.random() * 2 ** 32) >>> 0) {
    mixer.whenReady((ctx) => {
      if (this.gone) return;
      this.music = new Music(ctx, this.bank, seed);
      this.takes = new Takes((file) => fetched(ctx, file));
      this.effects = new Effects(ctx, this.bank, this.takes);
      this.effects.clear = this.clear;
      this.beds = new Beds(ctx, seed);
      this.airs = new Airs(ctx, this.takes);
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

  /** The feet that came down since the last picture. `volume` is the one of steps, 0 to 1. */
  steps(list: readonly Step[], ground: (s: Step) => Surface, me: { x: number; z: number }, seat: number, yaw: number, volume: number): void {
    this.effects?.steps(list, ground, me, seat, yaw, volume);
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
    this.bank.close();
  }
}
