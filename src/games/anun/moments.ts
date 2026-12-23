import { t } from '../../app/settings';
import { sfx } from '../../audio/sfx';
import type { CallId } from '../../profile/design';
import type { Arena } from '../../scene/arena';
import { SUITS } from '../../scene/palette';
import * as fx from '../../ui/fx';
import { colorOf, rankOf, SKIP, type Color } from './engine';

/** What the special moments of a match look and sound like. The table and the studio's test buttons play the very same ones. */

export function landed(a: Arena, card: number, jump = false): void {
  const strong = rankOf(card) >= SKIP;
  const c = colorOf(card);
  sfx.slap(strong ? 1.1 : 0.8);
  a.impact(jump ? 0.8 : strong ? 0.4 : 0.14);
  a.effect('play', c === null ? SUITS.map((s) => s.base) : [SUITS[c]!.light, SUITS[c]!.base], strong ? 34 : 14);
}

export function stacked(a: Arena, total: number): void {
  a.setDanger(total);
  sfx.stack(total);
  a.impact(0.2 + Math.min(0.8, total * 0.06));
  a.effect('stack', ['#ff3b2e', '#ffb03a'], 10 + total * 3);
}

export function repainted(a: Arena, color: Color): void {
  const tone = SUITS[color]!;
  a.recolor(color, 1);
  sfx.shockwave(true);
  a.impact(0.8);
  a.effect('color', [tone.base, tone.light, '#ffffff'], 90);
}

/** `seat` counts from the viewer, who is 0. */
export function skipped(a: Arena, seat: number): void {
  sfx.skip();
  a.impact(0.6);
  a.effect('skip', ['#ff6a4d', '#ffffff'], 26, a.seatPoint(seat, 0.5));
}

export function reversed(a: Arena, dir: 1 | -1): void {
  a.ring.setDir(dir, true);
  sfx.reverse();
  a.impact(0.55);
  a.effect('reverse', ['#ffe08a', '#ffffff'], 78, undefined, dir);
}

export function shouted(a: Arena, call: CallId, calm: boolean): void {
  if (calm) fx.banner(t.value.games.anun.table.anun, 'yellow', 1300, a.free);
  else a.callout.play();
  sfx.call(call);
  a.impact(0.7);
  a.effect('call', ['#ffe15a', '#ff8a4d', ...SUITS.map((s) => s.light)], 60);
}
