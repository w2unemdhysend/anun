import { Matrix4, PerspectiveCamera, Vector3, type Quaternion } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { Arena } from './arena';
import { CardLayer, cardMaterial, type Card3D } from './cardMesh';
import { solveLayout } from './layout';

/** The table without a picture: the real cards and their real movements, but nothing is drawn. */
function table(seats: number) {
  const a = Object.create(Arena.prototype) as Arena;
  Object.assign(a, {
    layout: solveLayout(new PerspectiveCamera(), 1024, 768, seats - 1),
    seats,
    backs: Array.from({ length: seats }, () => 54),
    hands: Array.from({ length: seats }, () => []),
    pile: [],
    discard: [],
    loose: new Set(),
    grips: [],
    recycled: [],
    tweens: [],
    plan: null,
    calm: false,
    trails: { follow() {} },
    arrangeLocal() {},
  });
  return a;
}
type Inside = { stepCard(c: Card3D, dt: number): void; loose: Set<Card3D> };
/** Which back a card is drawn with, and how thick. */
const drawn = (c: Card3D): { back: number; thick: number } => {
  const layer = new CardLayer(cardMaterial(false), 1);
  layer.begin();
  layer.push(c);
  const place = new Matrix4();
  layer.mesh.getMatrixAt(0, place);
  return { back: layer.mesh.geometry.getAttribute('iArt').getY(0), thick: new Vector3().setFromMatrixColumn(place, 2).length() };
};
const inside = (a: Arena): Inside => a as unknown as Inside;
const step = (a: Arena, cards: Iterable<Card3D>): void => {
  for (const c of cards) inside(a).stepCard(c, 0.016);
};
/** How upright a card is drawn: 0 lies flat on the table, 1 stands on its edge. */
const upright = (q: Quaternion): number => 1 - Math.abs(new Vector3(0, 0, 1).applyQuaternion(q).y);

describe('a card that waits for its turn to fly', () => {
  let a: Arena;
  beforeEach(() => {
    a = table(3);
  });

  it('is still seen lying on the pile while the others are dealt', () => {
    a.setPile(40);
    for (let i = 0; i < 21; i++) void a.drawTo(1 + (i % 2), -1, { delay: 0.1 + i * 0.07 });
    const waiting = [...a.hands[1]!, ...a.hands[2]!];
    step(a, waiting);
    const { drawPos } = a.layout;
    for (const c of waiting) {
      expect(Math.hypot(c.at.x - drawPos.x, c.at.z - drawPos.z)).toBeLessThan(0.05);
      expect(c.at.y).toBeGreaterThan(0);
      expect(upright(c.aq)).toBeLessThan(0.01);
    }
  });

  it('looks like the rest of the pile until it takes off, and only then like a card of its new owner', () => {
    Object.assign(a, { backs: [54, 55, 56] });
    a.setPile(40);
    const pile = drawn(a.pile[0]!);
    void a.drawTo(1, -1, { delay: 0.1 });
    void a.drawTo(2, -1, { delay: 0.1 });
    a.arrange(1);
    a.arrange(2);
    const [one, two] = [a.hands[1]![0]!, a.hands[2]![0]!];
    step(a, [one, two]);
    expect(drawn(one)).toEqual(pile);
    expect(drawn(two)).toEqual(pile);
    for (let i = 0; i < 10; i++) step(a, [one, two]);
    expect(drawn(one).back).toBe(55);
    expect(drawn(two).back).toBe(56);
    expect(drawn(two).thick).toBeCloseTo(1);
  });

  it('lies flat under the last card played until the winner fountain takes it', () => {
    a.celebrate();
    const cards = [...inside(a).loose].slice(1);
    expect(cards.length).toBeGreaterThan(20);
    step(a, cards);
    const { discardPos } = a.layout;
    for (const c of cards) {
      expect(Math.hypot(c.at.x - discardPos.x, c.at.z - discardPos.z)).toBeLessThan(0.05);
      // The lowest discard lies at 0.014: nothing may cover the card that won.
      expect(c.at.y).toBeLessThan(0.014);
      expect(upright(c.aq)).toBeLessThan(0.01);
    }
  });
});

describe('a card nobody has seen yet is thrown from the hand it belongs to, not from the middle of the table', () => {
  const fromItsHand = (a: Arena): void => {
    void a.throwCard(1, 5);
    const from = a.discard[0]!.flight!.p0;
    const seat = a.layout.seats[0]!.pos;
    expect(Math.hypot(from.x - seat.x, from.z - seat.z)).toBeLessThan(1);
  };

  it('when the hand was thought to be empty', () => fromItsHand(table(3)));

  it('when the table was laid out anew a moment ago and no frame was drawn since', () => {
    const a = table(3);
    a.sync([0, 7, 7], [], 40, []);
    a.relayout(true);
    fromItsHand(a);
  });
});
