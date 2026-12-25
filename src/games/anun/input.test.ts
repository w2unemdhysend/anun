import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Arena } from '../../scene/arena';

const tryPlay = vi.hoisted(() => vi.fn());
vi.mock('./play', () => ({ callAnun() {}, calling: () => 'none', catchThem() {}, chooseColor() {}, draw() {}, isMyTurn: () => true, playable: () => true, quickPlay() {}, tryPlay }));
vi.mock('../../app/state', () => ({ modal: { value: null } }));
vi.mock('./state', () => ({ hud: { value: null }, prompt: { value: null } }));
vi.mock('../../audio/sfx', () => ({ sfx: { hover() {} } }));
vi.mock('./lazy', () => ({ lazy: { value: false }, pilot: { hold() {} }, setLazy() {} }));
vi.mock('./notes', () => ({ linger() {} }));

/** Something events can be sent to, without a page. */
const target = (): EventTarget => new EventTarget();
const send = (to: EventTarget, type: string, how: object): void => void to.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, button: 0, clientX: 0, clientY: 0, ...how }));

describe('a finger on the own hand', () => {
  let page: EventTarget;
  let canvas: EventTarget & { setPointerCapture(): void; style: { cursor: string } };
  let arena: { focus: number };
  let hand: { dispose(): void };

  beforeEach(async () => {
    tryPlay.mockClear();
    page = target();
    vi.stubGlobal('window', target());
    vi.stubGlobal('document', page);
    canvas = Object.assign(target(), { setPointerCapture() {}, style: { cursor: '' } });
    const it = {
      canvas,
      focus: -1,
      hands: [[{ id: 10 }, { id: 11 }, { id: 12 }]],
      setFocus(i: number) {
        it.focus = i;
      },
      // Each card is 100 pixels wide.
      pick: (x: number, y: number) => (y > 100 ? Math.floor(x / 100) : -1),
      aside: () => 0,
    };
    arena = it;
    const { mountHand } = await import('./input');
    hand = mountHand(it as unknown as Arena);
  });
  afterEach(() => {
    hand.dispose();
    vi.unstubAllGlobals();
  });
  /** What a browser tells when a finger touches the screen for a moment. Returns whether a click follows, on whatever is there by then. */
  const tap = (x: number, y = 150): boolean => {
    const how = { pointerType: 'touch', clientX: x, clientY: y };
    send(canvas, 'pointerdown', how);
    send(canvas, 'pointerup', how);
    send(page, 'pointerleave', how);
    return canvas.dispatchEvent(new Event('touchend', { cancelable: true }));
  };

  it('lifts a card and leaves it lifted when the finger goes away', () => {
    tap(150);
    expect(arena.focus).toBe(1);
    expect(tryPlay).not.toHaveBeenCalled();
  });

  it('plays the lifted card when it is touched again, and only that one', () => {
    tap(150);
    tap(250);
    expect(arena.focus).toBe(2);
    expect(tryPlay).not.toHaveBeenCalled();
    tap(250);
    expect(tryPlay).toHaveBeenCalledExactlyOnceWith(12);
  });

  it('sends no click after a touched card: it would hit the colour wheel that has just opened there, and close it', () => {
    expect(tap(150)).toBe(false);
    expect(tap(150)).toBe(false);
    expect(tap(150, 50)).toBe(true);
  });

  it('puts the card down when the table is touched, or when a mouse leaves the page', () => {
    tap(150);
    tap(150, 50);
    expect(arena.focus).toBe(-1);
    tap(150);
    send(page, 'pointerleave', { pointerType: 'mouse' });
    expect(arena.focus).toBe(-1);
  });
});
