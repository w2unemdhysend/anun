import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { footOf, landing, openRoom, tableRoom, type Landing } from './landing';
import { bite, solveLayout, type Rect } from './layout';
import { deckShape, heapShape, placePiles, SPREADS } from './piles';

const box = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
const SCREEN = [{ x: 0, y: 0 }, { x: 800, y: 0 }, { x: 800, y: 600 }, { x: 0, y: 600 }];
const middle = (): number => 0.5;

describe('a place for a sticker', () => {
  it('is the free one nearest to whoever threw it', () => {
    const spot = landing({ near: { x: 100, y: 100 }, within: SCREEN, taken: [], size: 100, flat: 0.8 }, middle)!;
    expect(spot.size).toBe(100);
    expect(Math.hypot(spot.x - 100, spot.y - 100)).toBeLessThan(40);
  });

  it('gives way to everything that is already there', () => {
    const taken = [box(0, 0, 400, 600), box(400, 0, 400, 300)];
    const spot = landing({ near: { x: 100, y: 100 }, within: SCREEN, taken, size: 100, flat: 0.8 }, middle)!;
    for (const t of taken) expect(bite(footOf(spot, 0.8), t)).toBe(0);
  });

  it('shrinks a little where it is tight, and says so when there is no place at all', () => {
    const slot = [box(0, 0, 800, 260), box(0, 330, 800, 270)];
    const spot = landing({ near: { x: 400, y: 300 }, within: SCREEN, taken: slot, size: 100, flat: 0.9 }, middle)!;
    expect(spot.size).toBeLessThan(100);
    expect(spot.size).toBeGreaterThanOrEqual(60);
    expect(landing({ near: { x: 400, y: 300 }, within: SCREEN, taken: [box(0, 0, 800, 600)], size: 100, flat: 0.9 }, middle)).toBeNull();
  });
});

describe('a place around the boards of a game that covers its table', () => {
  const [W, H, flat] = [1280, 720, 0.7];
  /** What is seen of a sticker while it rocks: its far edge stands up from the ground. */
  const seen = (l: Landing): Rect => ({ ...footOf(l, flat), y: l.y - (l.size * flat) / 2 - l.size * 0.12, h: l.size * (flat + 0.12) });

  it('lies where no board hides it, not even while it rocks', () => {
    const boards = [box(12, 60, 220, 300), box(250, 100, 780, 510), box(1050, 60, 218, 150)];
    for (const near of [{ x: 40, y: 200 }, { x: 640, y: 400 }, { x: 1100, y: 180 }]) {
      const spot = landing(openRoom(near, boards, [], flat, W, H), middle)!;
      for (const b of boards) expect(bite(seen(spot), b)).toBe(0);
      expect(seen(spot).y).toBeGreaterThanOrEqual(0);
    }
  });

  it('leaves out boards that are not there, and does not cover other stickers', () => {
    const first = landing(openRoom({ x: 640, y: 400 }, [box(0, 0, 0, 0)], [], flat, W, H), middle)!;
    expect(Math.hypot(first.x - 640, first.y - 400)).toBeLessThan(40);
    const second = landing(openRoom({ x: 640, y: 400 }, [], [first], flat, W, H), middle)!;
    expect(bite(footOf(first, flat), footOf(second, flat))).toBe(0);
  });
});

const SCREENS: [string, number, number][] = [
  ['small phone', 320, 568],
  ['phone', 390, 844],
  ['phone on its side', 844, 390],
  ['tablet', 768, 1024],
  ['laptop', 1280, 720],
  ['desktop', 1920, 1080],
  ['ultrawide', 2560, 1080],
];

describe.each(SCREENS)('stickers on the table of a %s (%i x %i)', (_, W, H) => {
  it.each([1, 3, 5, 8, 11])('with %i rivals they cover no card, face or count, and not one another', (n) => {
    const cam = new PerspectiveCamera();
    const plain = solveLayout(cam, W, H, n);
    let alone = 0;
    let asked = 0;
    let small = Infinity;
    // Each of the seven ways to lay out the piles, with another player beginning.
    SPREADS.forEach((id, first) => {
      const l = placePiles(plain, id, cam);
      const things = { heap: heapShape(l, cam), dock: l.docks[0]!, ...(l.deck ? { deck: deckShape(l, cam) } : {}) };
      const lying: Landing[] = [];
      for (let i = 0; i <= Math.min(n, 3); i++) {
        const seat = (first * 2 + i * 3) % (n + 1);
        const room = tableRoom(l, cam, seat, lying);
        const spot = landing(room, middle);
        if (!i) asked++;
        if (!spot) continue;
        if (!i) alone++;
        if (!i) small = Math.min(small, spot.size);
        const foot = footOf(spot, room.flat);
        for (const [name, thing] of Object.entries(things)) expect(bite(foot, thing), `${id}, seat ${seat}: ${name}`).toBeLessThanOrEqual(0.5);
        for (const s of l.seats) for (const thing of [s.fan, s.badge]) expect(bite(foot, thing), `${id}, seat ${seat}`).toBeLessThanOrEqual(0.5);
        for (const other of lying) expect(bite(foot, footOf(other, room.flat))).toBeLessThanOrEqual(0.5);
        lying.push(spot);
      }
    });
    expect(alone).toBe(asked);
    expect(small).toBeGreaterThanOrEqual(40);
  });
});
