import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { heldCard, hold, PITCH, sliceOf, type FanSpot } from './fan';
import { bite, planHand, pickHand, solveLayout, type HandSlot, type Pt, type SeatSpot, type TableLayout } from './layout';

const COUNTS = [1, 2, 3, 5, 7, 8, 9, 12, 16, 20, 30];
const deg = (r: number): number => (r * 180) / Math.PI;
const cardsOf = (n: number) => Array.from({ length: n }, (_, f) => heldCard(f, n));
const CORNERS = [[-0.5, -0.75], [0.5, -0.75], [0.5, 0.75], [-0.5, 0.75]] as const;

describe('the fan a rival holds', () => {
  it.each(COUNTS)('arches %i cards like a real hand: the middle is the highest, never a bowl', (n) => {
    const cards = cardsOf(n);
    const top = Math.max(...cards.map((c) => c.y));
    const mid = [cards[Math.floor((n - 1) / 2)]!, cards[Math.ceil((n - 1) / 2)]!];
    expect(Math.max(...mid.map((c) => c.y))).toBe(top);
    for (let i = 1; i < n; i++) {
      // Down from the middle to either end, one card after another.
      const inner = i <= (n - 1) / 2 ? [cards[i]!, cards[i - 1]!] : i - 1 >= (n - 1) / 2 ? [cards[i - 1]!, cards[i]!] : null;
      if (inner) expect(inner[0]!.y).toBeGreaterThan(inner[1]!.y);
    }
  });

  it.each(COUNTS)('curls %i cards back around the portrait, none of them edge-on', (n) => {
    const cards = cardsOf(n);
    const front = Math.max(...cards.map((c) => c.z));
    cards.forEach((c, i) => {
      expect(Math.abs(deg(c.phi))).toBeLessThanOrEqual(26);
      // The side a card turns to is the side it is on.
      if (n > 2 && Math.abs(c.x) > 0.6) expect(Math.sign(c.phi)).toBe(Math.sign(c.x));
      if (n > 2 && (i === 0 || i === n - 1)) expect(c.z).toBeLessThan(cards[(n - 1) >> 1]!.z);
    });
    if (n > 2) expect(front - Math.max(cards[0]!.z, cards[n - 1]!.z)).toBeGreaterThan(0.005);
    if (n >= 5) expect(Math.max(...cards.map((c) => deg(Math.abs(c.phi))))).toBeGreaterThan(13);
  });

  it.each([2, 5, 8, 12, 20])('leaves a slice of every one of %i cards in sight', (n) => {
    const least = n <= 8 ? 0.32 : n <= 16 ? 0.18 : 0.12;
    const cards = cardsOf(n);
    for (let i = 1; i < n; i++) {
      const [a, b] = [cards[i - 1]!, cards[i]!];
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(least);
      // And as seen from the front.
      expect(b.x - a.x).toBeGreaterThan(least);
    }
    expect(sliceOf(n)).toBeLessThanOrEqual(0.45);
  });

  it('never gets wider than three cards and a half before they splay, and closes up smoothly', () => {
    for (let n = 2; n <= 40; n++) {
      expect(sliceOf(n) * (n - 1)).toBeLessThanOrEqual(3.05);
      if (n > 2) expect(sliceOf(n)).toBeLessThanOrEqual(sliceOf(n - 1));
    }
  });

  it.each(COUNTS)('splays %i cards as far as a human hand does: tops outwards, bottoms together', (n) => {
    const cards = cardsOf(n);
    const splay = deg(cards[0]!.roll - cards[n - 1]!.roll);
    expect(splay).toBeLessThanOrEqual(42);
    if (n >= 5 && n <= 8) {
      expect(splay).toBeGreaterThan(15);
      expect(splay).toBeLessThan(31);
    }
    // Counter-clockwise on the left, clockwise on the right.
    if (n > 1) expect(cards[0]!.roll).toBeGreaterThan(cards[n - 1]!.roll);
    expect(deg(PITCH)).toBeGreaterThanOrEqual(8);
    expect(deg(PITCH)).toBeLessThanOrEqual(14);
  });

  it.each(COUNTS)('lets no card of %i cut through its neighbour', (n) => {
    for (const side of [1, -1]) {
      const spot: FanSpot = { pos: new Vector3(), yaw: 0, scale: 1, side };
      const cards = Array.from({ length: n }, (_, f) => {
        const [at, q] = [new Vector3(), new Quaternion()];
        hold(spot, f, n, at, q);
        return { at, q };
      });
      for (let i = 1; i < n; i++) {
        const [under, over] = [cards[i - 1]!, cards[i]!];
        const back = under.q.clone().invert();
        for (const x of [-0.5, -0.2, 0.1, 0.4, 0.5]) {
          for (const y of [-0.75, -0.3, 0.2, 0.75]) {
            const p = new Vector3(x, y, 0).applyQuaternion(over.q).add(over.at).sub(under.at).applyQuaternion(back);
            if (Math.abs(p.x) <= 0.5 && Math.abs(p.y) <= 0.75) expect(p.z, `${n} cards, card ${i}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});

/* ------------------------------------------------------------ the player's own hand */

const SCREENS: [string, number, number][] = [
  ['desktop', 1920, 1080],
  ['laptop', 1280, 720],
  ['ultrawide', 3440, 1440],
  ['phone', 375, 812],
  ['phone on its side', 844, 390],
  ['small phone', 320, 568],
];
const solve = (W: number, H: number): TableLayout => solveLayout(new PerspectiveCamera(), W, H, 5);
/** A point of a card, given in shares of its size from the middle, on the screen. */
const spotOn = (s: HandSlot, h: number, u: number, v: number) => {
  const [x, y] = [u * s.w, v * h];
  return { x: s.x + x * Math.cos(s.angle) + y * Math.sin(s.angle), y: s.y - x * Math.sin(s.angle) + y * Math.cos(s.angle) };
};

describe.each(SCREENS)('the own hand on a %s (%i x %i)', (_, W, H) => {
  const { hand } = solve(W, H);
  it.each([1, 7, 15, 30, 35])('holds %i cards on an arc', (count) => {
    const plan = planHand(hand, count, W);
    for (let row = 0; row < plan.rows; row++) {
      const cards = plan.slots.filter((s) => s.row === row);
      const n = cards.length;
      const mid = cards[Math.floor((n - 1) / 2)]!;
      cards.forEach((s, i) => {
        if (i) {
          expect(s.x).toBeGreaterThan(cards[i - 1]!.x);
          expect(s.angle).toBeLessThan(cards[i - 1]!.angle);
        }
        expect(s.y).toBeGreaterThanOrEqual(mid.y - 1e-6);
      });
      expect(cards[0]!.angle).toBeCloseTo(-cards[n - 1]!.angle, 6);
      if (n < 5) continue;
      // A real arc, and still easy to read.
      expect(deg(cards[0]!.angle)).toBeGreaterThan(5);
      expect(deg(cards[0]!.angle)).toBeLessThan(20);
      expect(cards[0]!.y - mid.y).toBeGreaterThan(plan.cardH * 0.03);
      expect(cards[0]!.y - mid.y).toBeLessThan(plan.cardH * 0.32);
      // Every card stands on the same circle: its axis meets the others in one point under the screen.
      const pivot = (s: HandSlot): number => s.y + (s.x - mid.x) / Math.tan(-s.angle);
      if (n % 2) for (const s of cards.filter((c) => Math.abs(c.angle) > 0.02)) expect(pivot(s) / pivot(cards[0]!)).toBeCloseTo(1, 2);
    }
  });

  it.each([1, 7, 15, 30, 35])('shows the corner of every one of %i cards, inside its own box', (count) => {
    const plan = planHand(hand, count, W);
    plan.slots.forEach((s, i) => {
      for (const u of [-0.5, 0.5]) for (const v of [-0.5, 0.5]) {
        const p = spotOn(s, plan.cardH, u, v);
        expect(p.x).toBeGreaterThanOrEqual(hand.x0 - 1);
        expect(p.x).toBeLessThanOrEqual(hand.x1 + 1);
      }
      const index = spotOn(s, plan.cardH, -0.43, -0.4);
      expect(index.y).toBeLessThan(H - 6);
      expect(index.y).toBeGreaterThan(hand.bottom - hand.budget);
      // Whoever points at the corner gets this card and not the one over it.
      expect(pickHand(plan, index.x, index.y)).toBe(i);
    });
  });
});

describe('the density of the own hand', () => {
  it('tightens smoothly as cards come in', () => {
    const { hand } = solve(1920, 1080);
    let before = planHand(hand, 5, 1920);
    for (let n = 6; n <= 36; n++) {
      const now = planHand(hand, n, 1920);
      if (now.rows === before.rows) expect(now.slots[0]!.strip).toBeLessThanOrEqual(before.slots[0]!.strip + 0.01);
      before = now;
    }
  });
});

/* ------------------------------------------------------------ rivals at a real table */

describe.each(SCREENS)('rivals on a %s (%i x %i)', (name, W, H) => {
  /** Corners of every card in the world and on the screen. */
  const cards = (cam: PerspectiveCamera, spot: SeatSpot, n: number): { world: Vector3[]; seen: Pt[] }[] =>
    Array.from({ length: n }, (_, f) => {
      const [at, q] = [new Vector3(), new Quaternion()];
      hold(spot, f, n, at, q);
      const world = CORNERS.map(([x, y]) => new Vector3(x, y, 0).multiplyScalar(spot.scale).applyQuaternion(q).add(at));
      return { world, seen: world.map((v) => onScreen(cam, v)) };
    });
  const onScreen = (cam: PerspectiveCamera, v: Vector3): Pt => {
    const p = v.clone().project(cam);
    return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
  };

  const RIVALS = [1, 2, 3, 5, 8, 11];
  const COUNT = [1, 2, 7, 12, 25];
  const inward = (s: SeatSpot): number => Math.atan2(-s.pos.x, -s.pos.z);

  it.each(RIVALS)('stand on the table inside its rail, %i of them', (rivals) => {
    const cam = new PerspectiveCamera();
    const l = solveLayout(cam, W, H, rivals);
    for (const spot of l.seats) {
      for (const n of COUNT) {
        const all = cards(cam, spot, n).flatMap((c) => c.world);
        const low = Math.min(...all.map((v) => v.y));
        // Just over the cloth: never in it, never up in the air.
        expect(low, `${n} cards`).toBeGreaterThan(0.01);
        expect(low, `${n} cards`).toBeLessThan(0.06);
        for (const v of all) expect(Math.hypot(v.x / l.table.x, v.z / l.table.z), `${n} cards over the rail`).toBeLessThan(1);
      }
    }
  });

  it.each(RIVALS)('face the middle of the table, never flat to the viewer, %i of them', (rivals) => {
    const cam = new PerspectiveCamera();
    const { seats } = solveLayout(cam, W, H, rivals);
    for (const s of seats) {
      const [is, wish] = [deg(s.yaw), deg(inward(s))];
      if (Math.abs(wish) > 2) expect(Math.sign(is)).toBe(Math.sign(wish));
      // Straight at the middle. Only far out at the side they stop a little short of it, or nobody could count the cards.
      if (Math.abs(wish) <= 45) expect(is).toBeCloseTo(wish, 1);
      else expect(Math.abs(is)).toBeGreaterThanOrEqual(45);
      expect(Math.abs(is)).toBeLessThanOrEqual(73);
    }
    if (rivals % 2) expect(Math.abs(deg(seats[(rivals - 1) / 2]!.yaw))).toBeLessThan(3);
    // Three or four at the table: one hand at the left, one at the right.
    if (rivals === 2 || rivals === 3) {
      expect(deg(seats[0]!.yaw)).toBeGreaterThanOrEqual(40);
      expect(deg(seats[rivals - 1]!.yaw)).toBeLessThanOrEqual(-40);
    }
  });

  it.each(RIVALS)('turn no card edge-on, and have the front card nearest to the viewer, %i of them', (rivals) => {
    const cam = new PerspectiveCamera();
    for (const spot of solveLayout(cam, W, H, rivals).seats) {
      for (const n of [7, 12, 20]) {
        const far: number[] = [];
        for (let f = 0; f < n; f++) {
          const [at, q] = [new Vector3(), new Quaternion()];
          hold(spot, f, n, at, q);
          const out = new Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize();
          expect(deg(Math.acos(out.dot(cam.position.clone().sub(at).setY(0).normalize())))).toBeLessThan(71);
          far.push(at.distanceTo(cam.position));
        }
        if (Math.abs(spot.yaw) > 0.5) expect(far[n - 1]).toBeLessThan(far[0]!);
      }
    }
  });

  it.each(RIVALS)('hold them upright, leaning back a little, %i of them', (rivals) => {
    const cam = new PerspectiveCamera();
    for (const spot of solveLayout(cam, W, H, rivals).seats) {
      const [low, , , high] = cards(cam, spot, 1)[0]!.world;
      expect((high!.y - low!.y) / high!.distanceTo(low!)).toBeCloseTo(Math.cos(PITCH), 2);
      // The tops lean away from the middle of the table; next to the viewer, out over its side.
      const side = Math.abs(deg(inward(spot))) > 90 ? 0 : 1;
      expect((high!.x - low!.x) * spot.pos.x + side * (high!.z - low!.z) * spot.pos.z).toBeGreaterThan(0);
    }
  });

  it.each([1, 3, 5, 11])('show an arch on the screen across the table, %i of them', (rivals) => {
    const cam = new PerspectiveCamera();
    const { seats } = solveLayout(cam, W, H, rivals);
    const spot = seats[(rivals - 1) / 2]!;
    for (const n of [5, 7, 12, 20]) {
      const seen = cards(cam, spot, n).map((c) => c.seen);
      const middle = (c: Pt[]): number => (c[2]!.y + c[3]!.y) / 2;
      expect(middle(seen[n >> 1]!)).toBeLessThan(middle(seen[0]!));
      expect(middle(seen[n >> 1]!)).toBeLessThan(middle(seen[n - 1]!));
    }
  });

  it.each(RIVALS)('sit behind their cards, outside the rail, and hide nothing, %i of them', (rivals) => {
    const l = solveLayout(new PerspectiveCamera(), W, H, rivals);
    for (const s of l.seats) {
      expect(bite(s.badge, l.felt), 'portrait on the cloth').toBe(0);
      if (!l.compact) expect(bite(s.badge, l.rail), 'portrait on the rail').toBe(0);
      for (const o of l.seats) expect(bite(s.badge, o.fan), 'cards over a portrait').toBe(0);
      // Whose cards these are has to be obvious: nobody else's portrait is nearer.
      const gap = (b: SeatSpot): number => Math.hypot(b.badge.x + b.badge.w / 2 - s.hand.x - s.hand.w / 2, b.badge.y + b.badge.h / 2 - s.hand.y - s.hand.h / 2);
      for (const o of l.seats) if (o !== s) expect(gap(s)).toBeLessThan(gap(o));
    }
  });

  it.each(RIVALS)('stay inside the outline the table keeps free for them, %i of them', (rivals) => {
    const cam = new PerspectiveCamera();
    for (const spot of solveLayout(cam, W, H, rivals).seats) {
      for (const n of [...COUNT, 5, 20]) {
        for (const { seen } of cards(cam, spot, n)) {
          for (const p of seen) {
            const { x, y, w, h } = spot.hand;
            expect(Math.max(x - p.x, p.x - x - w, y - p.y, p.y - y - h)).toBeLessThan(2);
            expect(p.x).toBeGreaterThan(-1);
            expect(p.x).toBeLessThan(W + 1);
          }
        }
      }
    }
  });

  it.each(RIVALS)('leave a slice of every card in sight on the screen, %i of them', (rivals) => {
    const cam = new PerspectiveCamera();
    for (const spot of solveLayout(cam, W, H, rivals).seats) {
      // At the sides the cards are seen aslant, so a little less of each is left than when looked at from the front.
      for (const [n, least] of [[2, 0.32], [5, 0.32], [8, 0.26], [12, 0.145], [20, 0.085]] as const) {
        const seen = cards(cam, spot, n).map((c) => c.seen);
        for (let i = 1; i < n; i++) {
          // How far the edge of this card is from the same edge of the one before, across the card, half-way up.
          const [a, b] = [seen[i - 1]!, seen[i]!];
          const at = (c: Pt[], k: 0 | 1): Pt => ({ x: (c[k]!.x + c[3 - k]!.x) / 2, y: (c[k]!.y + c[3 - k]!.y) / 2 });
          const wide = Math.hypot(at(a, 1).x - at(a, 0).x, at(a, 1).y - at(a, 0).y);
          expect(Math.hypot(at(b, 0).x - at(a, 0).x, at(b, 0).y - at(a, 0).y) / wide, `${n} cards`).toBeGreaterThan(least);
        }
      }
    }
  });

  it('can be counted at a glance: seven cards each show a clear edge', () => {
    for (const rivals of [1, 3, 5, 8, 11]) {
      const cam = new PerspectiveCamera();
      const l = solveLayout(cam, W, H, rivals);
      for (const spot of l.seats) {
        const seven = cards(cam, spot, 7).map(({ seen }) => ({ x: (seen[2]!.x + seen[3]!.x) / 2, y: (seen[2]!.y + seen[3]!.y) / 2 }));
        for (let i = 1; i < 7; i++) {
          const apart = Math.hypot(seven[i]!.x - seven[i - 1]!.x, seven[i]!.y - seven[i - 1]!.y);
          expect(apart, `${name}, ${rivals} rivals`).toBeGreaterThan(!l.compact ? (rivals <= 3 ? 14 : rivals <= 5 ? 10 : 5) : rivals <= 3 ? 5 : rivals <= 5 ? 3.5 : 2.4);
        }
      }
    }
  });
});
