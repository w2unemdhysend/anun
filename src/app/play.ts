import { sfx } from '../audio/sfx';
import { canJumpIn, canPlay, isWild, needsTarget, type Color, type EngineError, type PlayerView } from '../engine';
import type { Arena } from '../scene/arena';
import type { StickerSpam } from '../stickers/spam';
import type { Director } from './director';
import { act, sendSticker } from './session';
import { settings } from './settings';
import { hud, prompt, toast } from './state';

/** The objects behind the table, filled in by main.tsx. */
export const live: { arena: Arena | null; spam: StickerSpam | null; director: Director | null } = { arena: null, spam: null, director: null };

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

export function keep(): void {
  const v = view();
  if (v) act({ type: 'pass', seat: v.me });
}

export function challenge(): void {
  const v = view();
  if (v) act({ type: 'challenge', seat: v.me });
}

export const canCall = (v: PlayerView): boolean => v.phase !== 'roundEnd' && v.phase !== 'matchEnd' && (v.exposed[v.me] === true || (v.hand.length === 2 && !v.called[v.me]));

export function callAnun(): void {
  const v = view();
  if (!v) return;
  if (!canCall(v)) return deny('cannotCall');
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

/** Own stickers fly at once; the host relays them to everybody else. */
export function throwSticker(slot: number): void {
  const v = view();
  if (!v || !live.director || !live.spam || !settings.value.spam) return;
  live.spam.throw(slot, live.director.seatPx(v.me), v.me);
  sendSticker(slot);
}
