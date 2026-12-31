import { mixer } from '../../../audio/mixer';
import type { Bank } from './bank';
import { CLEAR } from './dive';

/** Below this share of life the ears go dull and one hears the own heart. */
export const FAINT = 0.2;

/** How near to the end somebody is: 0 from a fifth of life on, 1 with nothing left. Whoever lies on the ground or stands in the sanctuary has no such fear. */
export function faintOf(h: { hp: number; max: number; down: number } | null, safe: boolean): number {
  if (!h || safe || h.down || !(h.hp > 0) || !(h.max > 0)) return 0;
  return Math.max(0, 1 - h.hp / h.max / FAINT);
}
/** Above how many Hz nothing is left. In Eye-Comfort it stays well over the voices. */
export function dullOf(faint: number, calm: boolean): number {
  if (faint <= 0) return CLEAR;
  const [from, to] = calm ? [6000, 3200] : [3200, 1400];
  return from * (to / from) ** Math.min(1, faint);
}
/** Seconds from one beat to the next: 74 a minute at first, 132 at the end. */
export const pulseOf = (faint: number): number => 60 / (74 + 58 * Math.min(1, faint));
/** How loud it is. It is felt more than heard. */
export const beatOf = (faint: number, calm: boolean): number => (faint <= 0 ? 0 : (0.55 + 0.45 * Math.min(1, faint)) * (calm ? 0.45 : 1));

/** Beats are set so far ahead, so that a slow picture does not make a heart stumble. */
const AHEAD = 0.12;

/** The heart. It is in the head, so no room answers to it and nothing dulls it. */
export class Heart {
  private next = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly bank: Pick<Bank, 'sound'>,
  ) {}

  /** Called with every picture: when the picture stands still, so does the heart. */
  beat(faint: number, calm: boolean): void {
    if (faint <= 0) {
      this.next = 0;
      return;
    }
    const t = this.ctx.currentTime;
    if (!mixer.audible.sfx || this.next > t + AHEAD) return;
    const buffer = this.bank.sound('pulse');
    if (!buffer) return;
    const at = Math.max(t, this.next);
    const s = this.ctx.createBufferSource();
    s.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = beatOf(faint, calm);
    s.connect(g).connect(mixer.sfx);
    s.onended = () => g.disconnect();
    s.start(at);
    this.next = at + pulseOf(faint);
  }
}
