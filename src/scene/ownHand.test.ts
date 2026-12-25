import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Arena } from './arena';
import { Card3D, THICK } from './cardMesh';
import { CARD_H, CARD_W, solveLayout } from './layout';

const SCREENS: [string, number, number][] = [
  ['desktop', 1600, 900],
  ['laptop', 1280, 720],
  ['phone', 390, 844],
  ['phone on its side', 844, 390],
];
const COUNTS = [2, 3, 7, 12, 20, 30];

/** Real cards in a real hand, without a picture. */
function holding(W: number, H: number, n: number) {
  const cam = new PerspectiveCamera();
  const layout = solveLayout(cam, W, H, 3);
  const a = Object.create(Arena.prototype) as Arena;
  const cards = Array.from({ length: n }, (_, i) => Object.assign(new Card3D(), { id: i, local: true }));
  Object.assign(a, { layout, baseCam: cam, screen: { k: 1 }, hands: [cards], backs: [54], grips: [], focus: -1, closed: false, calm: false });
  a.arrange(0);
  const settle = (): void => cards.forEach((c) => (c.p.copy(c.tp), c.q.copy(c.tq), (c.s = c.ts)));
  settle();
  const inside = a as unknown as { stepCard(c: Card3D, dt: number): void };
  const step = (dt = 1 / 60): void => cards.forEach((c) => inside.stepCard(c, dt));
  /** A point of the face of a card, in shares of its size, on the screen in pixels. */
  const spot = (c: Card3D, u: number, v: number): { x: number; y: number } => {
    const p = new Vector3(u * CARD_W, v * CARD_H, THICK / 2).multiplyScalar(c.s).applyQuaternion(c.q).add(c.p).project(cam);
    return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
  };
  return { a, cards, layout, cam, step, spot, settle };
}
const GRID = [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5];
const [AT, BACK] = [new Vector3(), new Quaternion()];
/** How far the face of `over` is in front of the face of `under`, at the worst place where one covers the other. In card widths. */
function clear(under: Card3D, over: Card3D): number {
  let least = Infinity;
  for (const [a, b, sign] of [[under, over, 1], [over, under, -1]] as const) {
    BACK.copy(a.q).invert();
    for (const u of GRID) {
      for (const v of GRID) {
        AT.set(u * CARD_W, v * CARD_H, THICK / 2).multiplyScalar(b.s).applyQuaternion(b.q).add(b.p).sub(a.p).applyQuaternion(BACK).divideScalar(a.s);
        if (Math.abs(AT.x) <= CARD_W / 2 && Math.abs(AT.y) <= CARD_H / 2) least = Math.min(least, (AT.z - THICK / 2) * sign);
      }
    }
  }
  return least;
}
/** Which cards cover this point of the screen, the one in front last. */
const covers = (h: ReturnType<typeof holding>, x: number, y: number): number[] =>
  h.cards.flatMap((c, i) => {
    const [o, r, t] = [h.spot(c, 0, 0), h.spot(c, 0.5, 0), h.spot(c, 0, 0.5)];
    const [ax, ay, bx, by] = [r.x - o.x, r.y - o.y, t.x - o.x, t.y - o.y];
    const det = ax * by - ay * bx;
    const [u, v] = [((x - o.x) * by - (y - o.y) * bx) / det, (ax * (y - o.y) - ay * (x - o.x)) / det];
    return Math.abs(u) < 1 && Math.abs(v) < 1 ? [i] : [];
  });

describe.each(SCREENS)('looking through the own hand on a %s', (_, W, H) => {
  it.each(COUNTS)('never lets one of %i cards pass through another, however fast the pointer goes over them', (n) => {
    const h = holding(W, H, n);
    const way = [...Array.from({ length: n }, (_, i) => i), -1, ...Array.from({ length: n }, (_, i) => n - 1 - i), 0, n - 1, -1];
    let worst = Infinity;
    for (const [k, f] of way.entries()) {
      h.a.setFocus(f);
      for (let t = 0; t < [3, 1, 14][k % 3]!; t++) {
        h.step();
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) worst = Math.min(worst, clear(h.cards[i]!, h.cards[j]!));
      }
    }
    expect(worst).toBeGreaterThan(0);
  });

  it.each(COUNTS)('pulls one of %i cards out so far that it can be read', (n) => {
    for (const f of new Set([0, 1, n >> 1, n - 2, n - 1])) {
      const h = holding(W, H, n);
      const was = h.spot(h.cards[f]!, 0, 0.5).y;
      const wide = h.cards[f]!.s;
      h.a.setFocus(f);
      h.settle();
      const c = h.cards[f]!;
      expect(c.s / wide).toBeGreaterThan(1.1);
      expect(h.spot(c, 0, 0.5).y).toBeLessThan(was - 3);
      let seen = 0;
      let all = 0;
      for (let u = -0.45; u <= 0.46; u += 0.09) {
        for (let v = -0.45; v <= 0.46; v += 0.09) {
          const p = h.spot(c, u, v);
          all++;
          if (covers(h, p.x, p.y).at(-1) === f) seen++;
          // The index in the corner and the big figure in the middle, whatever else is hidden.
          if ((u < -0.25 && v > 0.3) || Math.hypot(u, v) < 0.14) expect(covers(h, p.x, p.y).at(-1), `card ${f} at ${u.toFixed(2)}, ${v.toFixed(2)}`).toBe(f);
        }
      }
      expect(seen / all, `card ${f}`).toBeGreaterThan(h.a.handPlan.rows > 1 ? 0.6 : 0.85);
      // It does not leave the screen.
      for (const [u, v] of [[-0.5, 0.5], [0.5, 0.5]] as const) {
        expect(h.spot(c, u, v).x).toBeGreaterThan(-1);
        expect(h.spot(c, u, v).x).toBeLessThan(W + 1);
      }
      // And everybody else can still be found, except in a row behind it.
      const { slots } = h.a.handPlan;
      h.cards.forEach((other, i) => {
        if (i === f || slots[i]!.row < slots[f]!.row) return;
        let own = 0;
        for (let u = -0.48; u <= 0.49; u += 0.04) for (let v = -0.4; v <= 0.49; v += 0.1) if (covers(h, h.spot(other, u, v).x, h.spot(other, u, v).y).at(-1) === i) own++;
        expect(own, `card ${i} beside ${f}`).toBeGreaterThan(3);
      });
    }
  });

  it.each(COUNTS)('stays with the card a pointer has come upon (%i cards)', (n) => {
    const h = holding(W, H, n);
    const { hand } = h.layout;
    const y0 = hand.bottom - hand.budget;
    for (let f = -1; f < n; f++) {
      for (let x = hand.x0; x <= hand.x1; x += 9) {
        for (const y of [y0 + hand.budget * 0.3, y0 + hand.budget * 0.6, y0 + hand.budget * 0.85]) {
          h.a.setFocus(f);
          const at = h.a.pick(x, y);
          if (at < 0) continue;
          h.a.setFocus(at);
          expect(h.a.pick(x, y), `${f} to ${at} at ${x}, ${y}`).toBe(at);
        }
      }
    }
  });
});

it('does not change its mind when the pointer trembles on the border of two cards', () => {
  const h = holding(1600, 900, 7);
  const [a, b] = [h.a.handPlan.slots[3]!, h.a.handPlan.slots[4]!];
  const seen = new Set<number>();
  let edge = a.x;
  while (h.a.pick(edge, b.y) === 3) edge++;
  h.a.setFocus(3);
  for (let i = 0; i < 20; i++) {
    h.a.setFocus(h.a.pick(edge + (i % 2 ? 1.5 : -1.5), b.y));
    seen.add(h.a.focus);
  }
  expect([...seen]).toEqual([3]);
  // But it does go on.
  expect(h.a.pick(edge + 9, b.y)).toBe(4);
});

describe.each(SCREENS)('a finger on the own hand on a %s', (_, W, H) => {
  it.each(COUNTS)('takes the card it is put on, also while others have made room (%i cards)', (n) => {
    const h = holding(W, H, n);
    let [right, all] = [0, 0];
    for (let f = -1; f < n; f += 3) {
      h.a.setFocus(f);
      h.settle();
      for (let x = h.layout.hand.x0; x <= h.layout.hand.x1; x += 7) {
        for (let y = h.layout.hand.bottom - 8; y > h.layout.hand.bottom - h.layout.hand.budget * 0.9; y -= 11) {
          const there = covers(h, x, y).at(-1);
          if (there === undefined) continue;
          all++;
          if (h.a.pick(x, y, true) === there) right++;
        }
      }
    }
    // A pixel at a slanted edge may count for the neighbour.
    expect(right / all).toBeGreaterThan(0.93);
  });
});

describe('the way a card is pulled out', () => {
  it('starts gently, does not jump, does not swing over, and is there in a third of a second', () => {
    const h = holding(1600, 900, 7);
    const c = h.cards[3]!;
    const from = c.p.clone();
    h.a.setFocus(3);
    const whole = from.distanceTo(c.tp);
    let [last, speed] = [0, 0];
    for (let k = 1; k <= 20; k++) {
      h.step();
      const gone = from.distanceTo(c.p) / whole;
      const now = gone - last;
      if (k === 1) expect(gone).toBeLessThan(0.08);
      expect(now).toBeGreaterThanOrEqual(-1e-6);
      // No jerk: its speed changes only little by little.
      expect(Math.abs(now - speed)).toBeLessThan(0.07);
      expect(gone).toBeLessThan(1.005);
      [last, speed] = [gone, now];
    }
    expect(last).toBeGreaterThan(0.97);
  });

  it('looks the same at 30 and at 144 frames a second', () => {
    const [slow, fast] = [holding(1600, 900, 7), holding(1600, 900, 7)];
    for (const [h, rate] of [[slow, 30], [fast, 144]] as const) {
      h.a.setFocus(2);
      for (let k = 0; k < rate / 10; k++) h.step(1 / rate);
    }
    const way = slow.cards[2]!.tp.distanceTo(holding(1600, 900, 7).cards[2]!.p);
    expect(slow.cards[2]!.p.distanceTo(fast.cards[2]!.p)).toBeLessThan(way * 0.04);
  });

  it('goes on smoothly when the pointer changes its mind halfway', () => {
    const h = holding(1600, 900, 7);
    const c = h.cards[3]!;
    h.a.setFocus(3);
    for (let k = 0; k < 5; k++) h.step();
    const [a, whole] = [c.p.clone(), c.p.distanceTo(c.tp) * 2];
    h.step();
    const before = c.p.clone().sub(a);
    const b = c.p.clone();
    h.a.setFocus(-1);
    h.step();
    // It slows down before it turns round.
    expect(c.p.clone().sub(b).sub(before).length() / whole).toBeLessThan(0.12);
  });
});
