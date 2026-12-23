import { colorOf, COLORS, DRAW2, isWild, pointsOf, rankOf, REVERSE, SKIP, WILD4, type Color } from './cards';
import { canJumpIn, canPlay, isHonestWild4, mustPlayDrawn, needsTarget } from './engine';
import type { Action, BotLevel, PlayerView } from './types';

/** Bots only ever see a PlayerView, so they play with exactly the information a human has. */

interface Temper {
  announce: number;
  catches: number;
  jumps: number;
  bluffs: number;
  tactics: number;
}

const TEMPER: Record<BotLevel, Temper> = {
  chill: { announce: 0.6, catches: 0.3, jumps: 0.35, bluffs: 0.25, tactics: 0.25 },
  smart: { announce: 0.9, catches: 0.65, jumps: 0.7, bluffs: 0.12, tactics: 0.85 },
  ruthless: { announce: 0.985, catches: 0.95, jumps: 0.97, bluffs: 0.3, tactics: 1 },
};

type Rand = () => number;

export function bestColor(hand: readonly number[], fallback: Color = 0): Color {
  const weight = [0, 0, 0, 0];
  for (const id of hand) {
    const c = colorOf(id);
    if (c !== null) weight[c]! += 1 + pointsOf(id) / 40;
  }
  const best = Math.max(...weight);
  return best === 0 ? fallback : (weight.indexOf(best) as Color);
}

const seatStep = (v: PlayerView, from: number): number => {
  const n = v.counts.length;
  return (from + v.dir + n) % n;
};

function swapTarget(v: PlayerView, level: BotLevel, rand: Rand): number {
  const others = v.counts.map((count, seat) => ({ count, seat })).filter((o) => o.seat !== v.me);
  if (level === 'chill' && rand() < 0.5) return others[Math.floor(rand() * others.length)]!.seat;
  return others.sort((a, b) => a.count - b.count)[0]!.seat;
}

function score(v: PlayerView, card: number, rand: Rand, temper: Temper): number {
  const rest = v.hand.filter((id) => id !== card);
  const rank = rankOf(card);
  const next = v.counts[seatStep(v, v.me)]!;
  const threat = next <= 2;
  let value = 4 + pointsOf(card) / 12;

  if (isWild(card)) {
    value = rank === WILD4 ? (threat ? 16 : 1) : threat ? 5 : 1.5;
    if (rank === WILD4 && v.stack === 0 && !isHonestWild4(v.color, v.hand)) value -= 8;
    if (v.hand.length <= 3) value += 4;
  } else {
    // Staying in the colour we hold most of keeps the next turns open.
    value += rest.filter((id) => colorOf(id) === colorOf(card)).length * 0.9;
    if (rank === DRAW2) value += threat ? 12 : 2;
    if (rank === SKIP || (rank === REVERSE && v.counts.length > 2)) value += threat ? 9 : 1;
    if (rank === REVERSE && v.counts.length === 2) value += 6;
    if (v.rules.sevenZero && rest.length > 0) {
      const smallest = Math.min(...v.counts.filter((_, i) => i !== v.me));
      if (rank === 7) value += (rest.length - smallest) * 2.4;
      if (rank === 0) {
        const incoming = v.counts[(v.me - v.dir + v.counts.length) % v.counts.length]!;
        value += (rest.length - incoming) * 2;
      }
    }
  }
  return value * temper.tactics + rand() * (1 - temper.tactics) * 14 + rand() * 0.5;
}

function playAction(v: PlayerView, card: number, level: BotLevel, rand: Rand): Action {
  const rest = v.hand.filter((id) => id !== card);
  const action: Extract<Action, { type: 'play' }> = { type: 'play', seat: v.me, card };
  if (isWild(card)) {
    action.color =
      level === 'chill' && rand() < 0.4 ? COLORS[Math.floor(rand() * 4)]! : bestColor(rest, COLORS[Math.floor(rand() * 4)]!);
  }
  if (needsTarget(v.rules, card, v.counts.length, v.hand.length)) action.target = swapTarget(v, level, rand);
  return action;
}

/** The move for a bot (or an absent human) whose turn it is. Always legal. */
export function chooseAction(v: PlayerView, level: BotLevel, rand: Rand): Action {
  const temper = TEMPER[level];
  const seat = v.me;
  if (v.phase === 'openingColor') return { type: 'color', seat, color: bestColor(v.hand) };

  if (v.phase === 'drawn' && v.drawn !== null) {
    const bluffing = rankOf(v.drawn) === WILD4 && !isHonestWild4(v.color, v.hand);
    if (mustPlayDrawn(v, v.hand) || (!bluffing && rand() < 0.9)) return playAction(v, v.drawn, level, rand);
    return { type: 'pass', seat };
  }

  const options = v.hand.filter((id) => canPlay(v, v.hand, id));

  if (v.stack > 0) {
    if (options.length) {
      const counter = options.sort((a, b) => rankOf(a) - rankOf(b))[0]!;
      return playAction(v, counter, level, rand);
    }
    if (v.challengeable >= 0) {
      // The more cards the offender still holds, the likelier one of them matched.
      const suspicion = Math.min(0.75, v.counts[v.challengeable]! * 0.055) * (level === 'ruthless' ? 1.15 : level === 'smart' ? 0.9 : 0.5);
      if (rand() < suspicion) return { type: 'challenge', seat };
    }
    return { type: 'draw', seat };
  }

  const fair = options.filter((id) => rankOf(id) !== WILD4 || isHonestWild4(v.color, v.hand));
  const bluffs = options.length > fair.length && rand() < temper.bluffs * (v.counts[seatStep(v, seat)]! <= 2 ? 2 : 0.4);
  const pool = bluffs || fair.length === 0 ? options.filter((id) => bluffs || fair.includes(id)) : fair;
  if (pool.length === 0) return { type: 'draw', seat };
  const ranked = pool.map((id) => ({ id, s: score(v, id, rand, temper) })).sort((a, b) => b.s - a.s);
  return playAction(v, ranked[0]!.id, level, rand);
}

/** Should the bot announce before or right after going down to one card? */
export const remembersAnun = (level: BotLevel, rand: Rand): boolean => rand() < TEMPER[level].announce;

/** Out-of-turn reactions: a cut-in or catching someone who forgot to announce. */
export function chooseReaction(v: PlayerView, level: BotLevel, rand: Rand): Action | null {
  const temper = TEMPER[level];
  const target = v.exposed.findIndex((e, i) => e && i !== v.me);
  if (target >= 0 && rand() < temper.catches) return { type: 'catch', seat: v.me, target };
  if (v.turn !== v.me) {
    const card = v.hand.find((id) => canJumpIn(v, id));
    if (card !== undefined && rand() < temper.jumps) return playAction(v, card, level, rand);
  }
  return null;
}

/** Safe default when a human runs out of time: never plays a card they did not pick, unless forced. */
export function timeoutAction(v: PlayerView, rand: Rand): Action {
  const seat = v.me;
  if (v.phase === 'openingColor') return { type: 'color', seat, color: bestColor(v.hand) };
  if (v.phase === 'drawn') {
    return mustPlayDrawn(v, v.hand) && v.drawn !== null ? playAction(v, v.drawn, 'smart', rand) : { type: 'pass', seat };
  }
  return { type: 'draw', seat };
}

