import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bite, NO_INSET, planHand, relax, solveLayout, type Rect, type TableLayout } from './layout';

const SCREENS: [string, number, number][] = [
  ['small phone', 320, 568],
  ['short phone', 360, 640],
  ['phone 360', 360, 780],
  ['phone 375', 375, 812],
  ['phone 390', 390, 844],
  ['phone on its side', 844, 390],
  ['small phone on its side', 667, 375],
  ['old phone on its side', 568, 320],
  ['tablet', 768, 1024],
  ['tablet on its side', 1024, 768],
  ['square window', 800, 800],
  ['laptop', 1280, 720],
  ['laptop 1366', 1366, 768],
  ['desktop', 1920, 1080],
  ['ultrawide', 2560, 1080],
  ['wide ultrawide', 3440, 1440],
];
const RIVALS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const solve = (W: number, H: number, n: number): TableLayout => solveLayout(new PerspectiveCamera(), W, H, n);
const mid = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const inside = (r: Rect, W: number, H: number, pad = 0): boolean => r.x >= pad && r.y >= pad && r.x + r.w <= W - pad && r.y + r.h <= H - pad;

describe.each(SCREENS)('table on a %s (%i x %i)', (_, W, H) => {
  it.each(RIVALS)('keeps %i rivals on the rim, behind their own cards', (n) => {
    const l = solve(W, H, n);
    expect(l.seats).toHaveLength(n);
    const core = mid(l.zone);
    l.seats.forEach((s, i) => {
      const at = `rival ${i + 1} of ${n}`;
      expect(inside(s.badge, W, H, 2), `${at}: badge on screen`).toBe(true);
      expect(bite(s.badge, l.zone), `${at}: badge in the centre`).toBe(0);
      const b = mid(s.badge);
      const h = mid(s.hand);
      // Going from the centre through the cards and on, the badge comes after the cards.
      expect((b.x - h.x) * (h.x - core.x) + (b.y - h.y) * (h.y - core.y), `${at}: badge behind the cards`).toBeGreaterThan(0);
      for (const block of [...l.bars, ...l.docks, l.strip]) {
        expect(bite(s.badge, block), `${at}: badge under a control`).toBe(0);
        expect(bite(s.fan, block), `${at}: cards under a control`).toBeLessThanOrEqual(1);
      }
      expect(bite(s.fan, l.ring), `${at}: cards on the ring`).toBeLessThanOrEqual(1);
      l.seats.forEach((o, j) => {
        expect(bite(s.badge, o.fan), `${at}: badge over the cards of ${j + 1}`).toBeLessThanOrEqual(1);
        if (j <= i) return;
        expect(bite(s.badge, o.badge), `${at}: badge over badge ${j + 1}`).toBe(0);
        expect(bite(s.fan, o.fan), `${at}: cards over cards of ${j + 1}`).toBeLessThanOrEqual(1);
      });
    });
  });

  it('keeps faces and cards large enough to read', () => {
    const l = solve(W, H, 11);
    expect(l.avatar).toBeGreaterThanOrEqual(H < 340 ? 20 : W < 360 || H < 380 ? 24 : 27);
    for (const s of l.seats) expect(s.hand.h).toBeGreaterThanOrEqual(W < 360 || H < 380 ? (H < 340 ? 17 : 24) : 30);
  });

  it('separates the piles, the prompt, the controls and the hand', () => {
    for (const n of [1, 5, 11]) {
      const l = solve(W, H, n);
      const hand = { x: l.hand.x0, y: l.hand.bottom - l.hand.budget - l.hand.lift, w: l.hand.x1 - l.hand.x0, h: l.hand.budget + l.hand.lift };
      expect(bite(l.piles, l.strip)).toBe(0);
      for (const zone of [l.piles, l.strip, ...l.docks, ...l.bars]) expect(bite(hand, zone)).toBe(0);
      for (const dock of l.docks) expect(bite(dock, l.strip)).toBe(0);
      expect(l.strip.h).toBeGreaterThanOrEqual(40);
    }
  });

  it('fits up to 40 cards in the hand box', () => {
    const { hand } = solve(W, H, 11);
    for (const count of [1, 7, 12, 25, 30, 35, 40]) {
      const plan = planHand(hand, count, W);
      expect(plan.top).toBeGreaterThanOrEqual(hand.bottom - hand.budget - 0.5);
      for (const s of plan.slots) {
        expect(s.x - s.w / 2).toBeGreaterThanOrEqual(hand.x0 - 1);
        expect(s.x + s.w / 2).toBeLessThanOrEqual(hand.x1 + 1);
        expect(s.strip).toBeGreaterThanOrEqual(W < 600 && count > 30 ? 14 : 16);
      }
    }
  });

  it('keeps a stage around the piles for wheels and call-outs, off every badge and off the hand', () => {
    for (const n of [1, 3, 7, 11]) {
      const l = solve(W, H, n);
      const hand = { x: l.hand.x0, y: l.hand.bottom - l.hand.budget - l.hand.lift, w: l.hand.x1 - l.hand.x0, h: l.hand.budget + l.hand.lift };
      for (const other of [...l.seats.map((s) => s.badge), ...l.bars, ...l.docks, hand]) expect(bite(l.stage, other)).toBe(0);
      expect(l.stage.x).toBeLessThanOrEqual(l.zone.x);
      expect(l.stage.y).toBeLessThanOrEqual(l.zone.y);
      expect(l.stage.x + l.stage.w).toBeGreaterThanOrEqual(l.zone.x + l.zone.w);
      expect(l.stage.y + l.stage.h).toBeGreaterThanOrEqual(l.zone.y + l.zone.h);
      expect(l.stage.x + l.stage.w / 2).toBeCloseTo(W / 2, 1);
    }
  });

  it('finds the sticker drawer a place off every badge and off the hand', () => {
    for (const n of [1, 5, 11]) {
      const l = solve(W, H, n);
      expect(l.drawer.w).toBeGreaterThanOrEqual(180);
      expect(l.drawer.h).toBeGreaterThanOrEqual(90);
      expect(inside(l.drawer, W, H)).toBe(true);
      expect(l.drawer.y + l.drawer.h).toBeLessThanOrEqual(l.strip.y);
      for (const s of l.seats) expect(bite(l.drawer, s.badge)).toBe(0);
      for (const bar of l.bars) expect(bite(l.drawer, bar)).toBe(0);
    }
  });
});

describe('table layout', () => {
  it('stays clean at every width a window is dragged through', () => {
    for (let W = 340; W <= 2600; W += 113) {
      for (const H of [420, 600, 760, 940]) {
        for (const n of [3, 7, 11]) {
          const l = solve(W, H, n);
          const boxes = l.seats.map((s) => s.badge);
          boxes.forEach((b, i) => {
            expect(bite(b, l.zone), `${W}x${H}, ${n}`).toBe(0);
            expect(inside(b, W, H), `${W}x${H}, ${n}`).toBe(true);
            for (const o of boxes.slice(i + 1)) expect(bite(b, o), `${W}x${H}, ${n}`).toBe(0);
          });
        }
      }
    }
  });

  it('keeps out of the notch and the home bar', () => {
    const l = solveLayout(new PerspectiveCamera(), 844, 390, 11, { t: 0, r: 47, b: 21, l: 47 });
    for (const s of l.seats) {
      expect(s.badge.x).toBeGreaterThanOrEqual(47);
      expect(s.badge.x + s.badge.w).toBeLessThanOrEqual(844 - 47);
    }
    expect(l.hand.bottom).toBeLessThanOrEqual(390 - 21);
    expect(NO_INSET).toEqual({ t: 0, r: 0, b: 0, l: 0 });
  });

  it('aims the camera so that the maths and the picture agree', () => {
    const cam = new PerspectiveCamera();
    const l = solveLayout(cam, 1280, 720, 5);
    const p = l.discardPos.clone().project(cam);
    expect(((p.x + 1) / 2) * 1280).toBeCloseTo(l.centre.x, 1);
    expect(((1 - p.y) / 2) * 720).toBeCloseTo(l.centre.y, 1);
    const s = l.seats[0]!;
    const foot = new Vector3().copy(s.pos).project(cam);
    expect(((foot.x + 1) / 2) * 1280).toBeGreaterThanOrEqual(s.hand.x);
    expect(((foot.x + 1) / 2) * 1280).toBeLessThanOrEqual(s.hand.x + s.hand.w);
  });
});

describe('relax', () => {
  const field = { x: 0, y: 0, w: 400, h: 300 };
  it('parts badges that were dropped on one another', () => {
    const boxes = Array.from({ length: 5 }, (_, i) => ({ x: 6 + i, y: 100 + i * 4, w: 60, h: 40 }));
    const out = relax(boxes, [], field, 4);
    out.forEach((a, i) => out.slice(i + 1).forEach((b) => expect(bite(a, b)).toBe(0)));
    for (const r of out) expect(inside(r, 400, 300)).toBe(true);
  });
  it('pushes a badge out of a blocked area and is repeatable', () => {
    const block = { x: 0, y: 0, w: 100, h: 60 };
    const start = [{ x: 60, y: 30, w: 60, h: 40 }];
    const out = relax(start, [block], field, 4);
    expect(bite(out[0]!, block)).toBe(0);
    expect(relax(start, [block], field, 4)).toEqual(out);
  });
});
