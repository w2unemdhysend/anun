import { describe, expect, it } from 'vitest';
import { project, type Point } from './camera';
import { flight, furnish, holding, poseOf, pushed, reach, type Plan } from './roomPlan';

const WINDOWS = [
  [1440, 810, 92, 44],
  [1920, 1080, 92, 44],
  [2560, 1080, 92, 44],
  [1024, 768, 92, 44],
  [820, 1180, 128, 14],
  [390, 844, 122, 14],
  [360, 640, 122, 14],
  [320, 568, 122, 14],
  [1366, 768, 120, 44],
  [768, 1024, 128, 14],
  [844, 390, 60, 10],
  [667, 375, 60, 10],
] as const;
const rooms = WINDOWS.map(([w, h, top, low]) => ({ name: `${w}×${h}`, w, h, top, low, plan: furnish(w, h, top, low, 4) }));

type Rect = { l: number; r: number; t: number; b: number };
const seen = (plan: Plan, pose = poseOf(plan, plan.shots.rest), points: Point[]): Rect => {
  const at = points.map((p) => project(plan.lens, pose, p));
  const [x, y] = [at.map((p) => p[0]), at.map((p) => p[1])];
  return { l: Math.min(...x), r: Math.max(...x), t: Math.min(...y), b: Math.max(...y) };
};
/** The corners of a box that stands on y with its middle at x and z. */
const box = (x: number, y: number, z: number, w: number, h: number, d: number): Point[] => [-1, 1].flatMap((i) => [0, 1].flatMap((j) => [-1, 1].map((k): Point => [x + (i * w) / 2, y - j * h, z + (k * d) / 2])));
const lying = (plan: Plan, i: number): Point[] => {
  const { x, z, yaw, lift } = plan.spots[i]!;
  const { cart } = holding(plan, i);
  const a = (yaw * Math.PI) / 180;
  return [-1, 1].flatMap((u) => [-1, 1].map((v): Point => {
    const [p, q] = [(u * cart.w) / 2, (v * cart.h) / 2];
    return [x + p * Math.cos(a) + q * Math.sin(a), -cart.d - lift, z - p * Math.sin(a) + q * Math.cos(a)];
  }));
};
/** How wide the hole in the neck of the console is. src/room.css draws it that wide. */
const deckSlot = (plan: Plan): number => plan.deck.neck * 0.86;
const apart = (a: Rect, b: Rect): boolean => a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t;

describe('the room with the console', () => {
  for (const { name, w, h, top, low, plan } of rooms) {
    it(`${name}: every cartridge lies on the table in full view, and none on another`, () => {
      const rects = plan.spots.map((_, i) => seen(plan, undefined, lying(plan, i)));
      for (const [i, r] of rects.entries()) {
        expect(r.l).toBeGreaterThanOrEqual(4);
        expect(r.r).toBeLessThanOrEqual(w - 4);
        expect(r.t).toBeGreaterThan(top);
        expect(r.b).toBeLessThanOrEqual(h - low + 1);
        for (const other of rects.slice(i + 1)) expect(apart(r, other)).toBe(true);
        // The slowest finger still hits it. The smallest phone has three rows of them.
        expect(r.b - r.t).toBeGreaterThan(w < 340 ? 58 : 70);
      }
    });

    it(`${name}: the television and the console stand between the top bar and the cartridges`, () => {
      const { tv, deck } = plan;
      const set = seen(plan, undefined, box(tv.x, tv.y, tv.z, tv.w, tv.h, 0));
      const console = seen(plan, undefined, box(deck.x, 0, deck.z, deck.w, deck.h, deck.d));
      expect(Math.min(set.l, console.l)).toBeGreaterThanOrEqual(0);
      expect(Math.max(set.r, console.r)).toBeLessThanOrEqual(w);
      if (h >= 560) expect(set.t).toBeGreaterThanOrEqual(top);
      for (const i of plan.spots.keys()) expect(console.b).toBeLessThan(seen(plan, undefined, lying(plan, i)).b);
    });

    it(`${name}: the legendary cartridge lies on its own tray, and nothing else touches that`, () => {
      const { tray, spots } = plan;
      const last = spots.length - 1;
      expect(spots).toHaveLength(5);
      const slab = seen(plan, undefined, box(tray.x, 0, tray.z, tray.w, tray.h, tray.d));
      const own = seen(plan, undefined, lying(plan, last));
      expect([spots[last]!.lift, spots[last]!.yaw]).toEqual([tray.h, 0]);
      expect(tray.w).toBeGreaterThan(tray.cart.w);
      expect(tray.d).toBeGreaterThan(tray.cart.h);
      expect(Math.abs(spots[last]!.x - tray.x)).toBeLessThan((tray.w - tray.cart.w) / 2);
      expect(Math.abs(spots[last]!.z - tray.z)).toBeLessThan((tray.d - tray.cart.h) / 2);
      expect(slab.l).toBeGreaterThanOrEqual(4);
      expect(slab.r).toBeLessThanOrEqual(w - 4);
      expect(slab.b).toBeLessThanOrEqual(h - low + 1);
      // In the middle of the window, where the eye goes first.
      expect(Math.abs((own.l + own.r) / 2 - w / 2)).toBeLessThan(2);
      for (let i = 0; i < last; i++) expect(apart(slab, seen(plan, undefined, lying(plan, i)))).toBe(true);
      // The slot of the console takes it.
      expect(deckSlot(plan)).toBeGreaterThan(tray.cart.w);
      expect(deckSlot(plan)).toBeGreaterThan(plan.cart.w);
      expect(plan.deck.neck).toBeLessThan(plan.deck.w);
    });

    it.each([0, plan.spots.length - 1])(`${name}: cartridge %i in the console does not stand in front of the picture`, (which) => {
      const pose = poseOf(plan, plan.shots.look);
      const { deck, cart, glass } = holding(plan, which);
      const foot = pushed(holding(plan, which), 1);
      const stands = seen(plan, pose, box(deck.x, foot.y, deck.slot, cart.w, cart.h, cart.d));
      expect(apart(stands, seen(plan, pose, box(glass.x, glass.y + glass.h / 2, glass.z, glass.w, glass.h, 0)))).toBe(true);
      // It goes in, and not through the bottom.
      expect(foot.y).toBeLessThan(0);
      expect(foot.y).toBeGreaterThan(-deck.h);
      // All that happens is in the window.
      const above = pushed(holding(plan, which), 0);
      const all = seen(plan, pose, [...box(deck.x, above.y, deck.slot, cart.w, cart.h, cart.d), ...box(deck.x, 0, deck.z, deck.w, deck.h, deck.d), ...box(glass.x, glass.y + glass.h / 2, glass.z, glass.w, glass.h, 0)]);
      expect(all.l).toBeGreaterThanOrEqual(-1);
      expect(all.r).toBeLessThanOrEqual(w + 1);
      expect(all.t).toBeGreaterThanOrEqual(-1);
      expect(all.b).toBeLessThanOrEqual(h + 1);
    });

    it(`${name}: the camera ends in front of the glass, where the picture is the window`, () => {
      const { glass, lens } = plan;
      const pose = poseOf(plan, plan.shots.screen);
      const corner: Point = [glass.x - (w * glass.share) / 2, glass.y - (h * glass.share) / 2, glass.z];
      const [x, y, zoom] = project(lens, pose, corner);
      expect(x).toBeCloseTo(0, 4);
      expect(y).toBeCloseTo(0, 4);
      expect(zoom * glass.share).toBeCloseTo(1, 6);
      expect(w * glass.share).toBeLessThanOrEqual(glass.w + 1e-6);
      expect(h * glass.share).toBeLessThanOrEqual(glass.h + 1e-6);
    });
  }

  it('takes a cartridge from its place and brings it over the slot, clear of the television', () => {
    for (const { plan: whole } of rooms) {
      for (const i of whole.spots.keys()) {
        const plan = holding(whole, i);
        const [from, to] = [flight(plan, i, 0), flight(plan, i, 1)];
        const { x, z, yaw, lift } = plan.spots[i]!;
        const a = (yaw * Math.PI) / 180;
        expect(from.x).toBeCloseTo(x + (Math.sin(a) * plan.cart.h) / 2, 6);
        expect(from.z).toBeCloseTo(z + (Math.cos(a) * plan.cart.h) / 2, 6);
        expect([from.y, from.yaw, from.pitch]).toEqual([-plan.cart.d / 2 - lift, yaw, 90]);
        expect(to).toEqual(pushed(plan, 0));
        // The mouse had already raised it: it goes on from there.
        expect(flight(plan, i, 0, { ...from, pitch: 74 }).pitch).toBe(74);
        for (let t = 0; t <= 1; t += 0.05) {
          const at = flight(plan, i, t);
          expect(at.y).toBeLessThanOrEqual(-plan.cart.d / 2 - lift + 1e-6);
          // The upper edge leans back while it turns.
          const back = at.z - Math.sin((at.pitch * Math.PI) / 180) * plan.cart.h - plan.cart.d;
          const beside = Math.abs(at.x - plan.tv.x) > (plan.tv.w + plan.cart.w) / 2;
          if (!beside && at.y > plan.tv.y - plan.tv.h) expect(back, `cartridge ${i} at ${t.toFixed(2)}`).toBeGreaterThan(plan.tv.z);
        }
      }
    }
  });

  it('knows how far the wall and the table have to reach', () => {
    for (const { w, plan } of rooms) {
      const { wall, table } = reach(plan);
      for (const shot of [plan.shots.rest, plan.shots.look, plan.shots.screen]) {
        const pose = poseOf(plan, shot);
        const above = project(plan.lens, pose, [-wall.w / 2, -wall.h, table.back]);
        expect(above[0]).toBeLessThanOrEqual(0);
        expect(above[1]).toBeLessThanOrEqual(0);
        expect(project(plan.lens, pose, [wall.w / 2, 0, table.back])[0]).toBeGreaterThanOrEqual(w);
      }
    }
  });
});
