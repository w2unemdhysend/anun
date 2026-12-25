import { live } from '../../app/live';
import * as session from '../../app/session';
import { toast } from '../../app/state';
import { sfx } from '../../audio/sfx';
import { callState, type CallState } from './call';
import { canJumpIn, canPlay, isWild, momentOf, needsTarget, type Action, type Color, type EngineError, type PlayerView } from './engine';
import { pilot } from './lazy';
import { calledAt, hud, prompt } from './state';

/** A move by hand. It takes the place of an automatic one, and is dropped when that has just been made for the same turn. */
export function act(action: Action): void {
  if (action.type === 'anun' || action.type === 'catch' || pilot.claim()) session.act(action);
}

const view = (): PlayerView | null => hud.value?.view ?? null;

function deny(key: EngineError): void {
  sfx.deny();
  toast.value = { key, at: performance.now() };
}

export const isMyTurn = (): boolean => {
  const h = hud.value;
  return !!h && h.settled && h.view.turn === h.view.me && h.turn === h.view.me && h.view.phase !== 'roundEnd' && h.view.phase !== 'matchEnd';
};

export function playable(id: number): boolean {
  const v = view();
  // While the opening hands are still being dealt there is no top card to compare with.
  return !!v && v.discard.length > 0 && ((v.turn === v.me && canPlay(v, v.hand, id)) || canJumpIn(v, id));
}

/** Every way of playing a card (click, drag, key) ends up here. */
export function tryPlay(id: number): void {
  const v = view();
  if (!v || !v.hand.includes(id)) return;
  if (!playable(id)) {
    deny(v.turn === v.me ? 'notPlayable' : 'notYourTurn');
    return;
  }
  if (isWild(id)) prompt.value = { kind: 'color', card: id };
  else if (needsTarget(v.rules, id, v.counts.length, v.hand.length)) prompt.value = { kind: 'target', card: id };
  else commit(id);
}

function commit(card: number, extra: { color?: Color; target?: number } = {}): void {
  const v = view();
  if (!v) return;
  prompt.value = null;
  live.arena?.setFocus(-1);
  act({ type: 'play', seat: v.me, card, ...extra });
}

export function chooseColor(color: Color): void {
  const v = view();
  if (!v) return;
  if (prompt.value?.kind === 'color') commit(prompt.value.card, { color });
  else if (v.phase === 'openingColor' && v.turn === v.me) act({ type: 'color', seat: v.me, color });
}

export function chooseTarget(target: number): void {
  if (prompt.value?.kind === 'target') commit(prompt.value.card, { target });
}

export function draw(): void {
  const v = view();
  if (!v) return;
  if (v.turn !== v.me) return deny('notYourTurn');
  if (v.phase === 'drawn') return keep();
  if (v.phase !== 'play') return deny('wrongPhase');
  prompt.value = null;
  act({ type: 'draw', seat: v.me });
}

/** Quick Play: the whole turn at one press, with a colour, a rival and ANUN! where they are needed. */
export function quickPlay(): void {
  if (!isMyTurn()) return deny('notYourTurn');
  pilot.once();
}

export function keep(): void {
  const v = view();
  if (v) act({ type: 'pass', seat: v.me });
}

export function challenge(): void {
  const v = view();
  if (v) act({ type: 'challenge', seat: v.me });
}

/** What the ANUN! button shows: a press counts at once, before the host has answered. */
export function calling(): CallState {
  const h = hud.value;
  // The card is already on its way: the shout goes with it.
  if (!h || h.counts[h.view.me]! < h.view.hand.length) return 'none';
  const v = h.view;
  const now = callState(v);
  if (calledAt.value !== momentOf(v)) return now;
  return now === 'ready' ? 'armed' : now === 'late' ? 'none' : now;
}

/** Before the last but one card it only gets ready: the shout comes with the card. After it, at once. */
export function callAnun(): void {
  const v = view();
  const now = calling();
  if (!v || now === 'armed') return;
  if (now === 'none') return deny('cannotCall');
  calledAt.value = momentOf(v);
  if (now === 'ready') sfx.toggle(true);
  act({ type: 'anun', seat: v.me });
}

export const catchable = (v: PlayerView): number => (v.phase === 'roundEnd' || v.phase === 'matchEnd' ? -1 : v.exposed.findIndex((x, i) => x && i !== v.me));

export function catchThem(seat?: number): void {
  const v = view();
  if (!v) return;
  const target = seat ?? catchable(v);
  if (target < 0) return deny('cannotCatch');
  act({ type: 'catch', seat: v.me, target });
}
