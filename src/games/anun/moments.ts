import { sfx } from '../../audio/sfx';
import type { CallId, ShoutId } from '../../profile/design';
import type { Arena } from '../../scene/arena';
import { SUITS } from '../../scene/palette';
import { colorOf, rankOf, REVERSE, SKIP, type Color } from './engine';
import { T } from './timing';

/** What the special moments of a match look and sound like. The table and the studio's test buttons play the very same ones. */

/** The sign of a card that does something rises out of it, if there is one. +2 and +4 get theirs with the sum that is due by now. */
export function raised(a: Arena, card: number): boolean {
  const rank = rankOf(card);
  return (rank === SKIP || rank === REVERSE) && a.sign(rank === SKIP ? 'skip' : 'reverse', colorOf(card)!);
}

export function landed(a: Arena, card: number, jump = false): boolean {
  const strong = rankOf(card) >= SKIP;
  const c = colorOf(card);
  sfx.slap(strong ? 1.1 : 0.8);
  a.impact(jump ? 0.8 : strong ? 0.4 : 0.14);
  a.effect('play', c === null ? SUITS.map((s) => s.base) : [SUITS[c]!.light, SUITS[c]!.base], strong ? 34 : 14);
  return raised(a, card);
}

/** `color` is what the sum is written in. A Wild +4 has none yet: it gets its number together with its colour. */
export function stacked(a: Arena, total: number, color: Color | null): void {
  a.setDanger(total);
  sfx.stack(total);
  a.impact(0.2 + Math.min(0.8, total * 0.06));
  a.effect('stack', ['#ff3b2e', '#ffb03a'], 10 + total * 3);
  if (color !== null) a.sign(`+${total}`, color, true);
}

export function repainted(a: Arena, color: Color): void {
  const tone = SUITS[color]!;
  a.recolor(color, 1);
  sfx.shockwave(true);
  a.impact(0.8);
  a.effect('color', [tone.base, tone.light, '#ffffff'], 90);
}

/** The number of a penalty comes for whoever has to take it. Nothing waits for it: the cards are on their way already. False where there are no signs. */
export function charged(a: Arena, seat: number, count: number, color: number): boolean {
  const token = `+${count}` as const;
  return a.send(token, seat, T.send) || (a.sign(token, color) && a.send(token, seat, T.send));
}

/** `seat` counts from the viewer, who is 0. `hit` is called when the sign has reached it. */
export async function skipped(a: Arena, seat: number, hit = (): void => {}): Promise<void> {
  if (a.send('skip', seat, T.send)) await a.wait(T.send);
  hit();
  sfx.skip();
  a.impact(0.6);
  a.effect('skip', ['#ff6a4d', '#ffffff'], 26, a.seatPoint(seat, 0.5));
  a.numb(seat, T.numb);
}

export function reversed(a: Arena, dir: 1 | -1): void {
  a.ring.setDir(dir, true);
  sfx.reverse();
  a.impact(0.55);
  a.effect('reverse', ['#ffe08a', '#ffffff'], 78, undefined, dir);
}

/** `n` picks the look when the player has not: the same number on every screen, so all of them see the same. */
export function shouted(a: Arena, call: CallId, look: ShoutId, n: number, calm: boolean): void {
  a.callout.play(look, n, calm);
  sfx.call(call);
  a.impact(0.7);
  a.effect('call', ['#ffe15a', '#ff8a4d', ...SUITS.map((s) => s.light)], 60);
}
