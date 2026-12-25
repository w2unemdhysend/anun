import { Matrix4, Mesh, PerspectiveCamera, ShaderMaterial, Vector3, type Quaternion } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { cardId } from '../games/anun/engine';
import { Arena } from './arena';
import { CardLayer, cardMaterial, type Card3D } from './cardMesh';
import { ponder } from './gesture';
import { solveLayout } from './layout';
import { placePiles, type SpreadId } from './piles';

/** The table without a picture: the real cards and their real movements, but nothing is drawn. */
function table(seats: number) {
  const a = Object.create(Arena.prototype) as Arena;
  Object.assign(a, {
    layout: solveLayout(new PerspectiveCamera(), 1024, 768, seats - 1),
    seats,
    backs: Array.from({ length: seats }, () => 54),
    wears: [],
    look: { skin: 'prism' },
    guests: { face: (face: number, skin: string) => (skin === 'tarot' ? 100 : 200) + face, loosen() {} },
    hands: Array.from({ length: seats }, () => []),
    pile: [],
    discard: [],
    loose: new Set(),
    grips: [],
    recycled: [],
    tweens: [],
    plan: null,
    calm: false,
    moves: 0,
    thinker: -1,
    trails: { follow() {} },
    emblem: { clear() {} },
    arrangeLocal() {},
    stunned: new Map(),
    marked: { playable: new Set(), dimRest: false },
    surface: { recolor() {} },
    vfx: { wave: true },
    site: { scenery: { cheer() {} } },
    relight() {},
    time: 0,
  });
  return a;
}
/** Lets the clock of the table run: waits end, and what hangs on them happens. */
const pass = async (a: Arena, seconds: number): Promise<void> => {
  for (let t = 0; t < seconds; t += 0.05) {
    const { tweens } = a as unknown as { tweens: { t: number; dur: number; fn(u: number): void; done(): void }[] };
    for (const tw of [...tweens]) {
      tw.t += 0.05;
      tw.fn(Math.min(1, tw.t / tw.dur));
      if (tw.t < tw.dur) continue;
      tweens.splice(tweens.indexOf(tw), 1);
      tw.done();
    }
    await Promise.resolve();
    await Promise.resolve();
  }
};
type Inside = { stepCard(c: Card3D, dt: number): void; loose: Set<Card3D>; recycled: Card3D[]; closed: boolean };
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

describe('the shadow of a hand', () => {
  /** What lies on the cloth as shadows right now: how strong each is, and whether it is under a pile. */
  const shades = (a: Arena): number[] => {
    const all: number[] = [];
    Object.assign(a, { contact: { begin() {}, end() {}, add: (...[, , , , , soft]: number[]) => soft !== undefined && soft > 0 && all.push(soft) } });
    (a as unknown as { ground(): void }).ground();
    return all;
  };
  const deal = (a: Arena): void => {
    a.setPile(40);
    for (let i = 0; i < 14; i++) void a.drawTo(1 + (i % 2), -1, { delay: 0.1 + i * 0.07 });
    a.arrange(1);
    a.arrange(2);
  };

  it('is not there before a single card is', () => {
    const a = table(3);
    deal(a);
    step(a, [...a.hands[1]!, ...a.hands[2]!]);
    expect(shades(a)).toEqual([]);
  });

  it('grows with the cards that come down and is whole when all are there', () => {
    const a = table(3);
    deal(a);
    const cards = [...a.hands[1]!, ...a.hands[2]!];
    const sum = (): number => shades(a).reduce((s, v) => s + v, 0);
    let last = 0;
    for (let i = 0; i < 180; i++) {
      step(a, cards);
      const now = sum();
      expect(now).toBeGreaterThanOrEqual(last - 1e-6);
      expect(now - last).toBeLessThan(0.45);
      last = now;
    }
    expect(cards.every((c) => !c.flight)).toBe(true);
    expect(last).toBeGreaterThan(2);
  });

  it('comes under the own hand only with its cards', () => {
    const a = table(3);
    const g = new Mesh(undefined, new ShaderMaterial({ uniforms: { uPower: { value: 1 } } }));
    const cam = new PerspectiveCamera();
    solveLayout(cam, 1024, 768, 2);
    Object.assign(a, { arrangeLocal: Arena.prototype['arrangeLocal' as never], baseCam: cam, handGround: g, focus: -1, closed: false, screen: { k: 1 } });
    a.setPile(40);
    for (let i = 0; i < 7; i++) void a.drawTo(0, i, { delay: 0.1 + i * 0.07 });
    a.arrange(0);
    const settle = (): void => (a as unknown as { settle(): void }).settle();
    step(a, a.hands[0]!);
    settle();
    expect(g.visible).toBe(false);
    let [power, wide] = [0, 0];
    for (let i = 0; i < 150; i++) {
      step(a, a.hands[0]!);
      settle();
      const now = g.visible ? (g.material.uniforms.uPower!.value as number) : 0;
      expect(now - power).toBeLessThan(0.2);
      expect(g.visible ? g.scale.x : 0).toBeGreaterThanOrEqual(wide - 1e-6);
      [power, wide] = [now, g.visible ? g.scale.x : 0];
    }
    expect(power).toBeCloseTo(1, 5);
  });
});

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
    // Rivals' cards are a little smaller, and it is on its way there.
    expect(drawn(two).thick).toBeCloseTo(1, 1);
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

describe('a table laid in another way', () => {
  /** The same table with the piles where the player wants them. */
  const laid = (id: SpreadId): Arena => {
    const a = table(4);
    const cam = new PerspectiveCamera();
    a.layout = placePiles(solveLayout(cam, 1280, 720, 3), id, cam);
    return a;
  };
  const seen = (cards: Iterable<Card3D>): Card3D[] => [...cards].filter((c) => !c.spare || c.flight);

  it('takes cards from where the deck is and plays them to where the heap is', () => {
    for (const id of ['left', 'farRight', 'mirror'] as const) {
      const a = laid(id);
      a.sync([0, 7, 7, 7], [], 40, [cardId(1, 4)]);
      a.relayout(true);
      void a.drawTo(1, -1);
      const from = a.hands[1]!.find((c) => c.flight)!.flight!.p0;
      expect(Math.hypot(from.x - a.layout.drawPos.x, from.z - a.layout.drawPos.z)).toBeLessThan(0.05);
      void a.throwCard(2, 5);
      const to = a.discard.at(-1)!.tp;
      expect(Math.hypot(to.x - a.layout.discardPos.x, to.z - a.layout.discardPos.z)).toBeLessThan(0.25);
    }
  });

  it('finds the same place for the deck when only a part of the window shows the table', () => {
    const a = laid('left');
    const cam = new PerspectiveCamera();
    const plain = solveLayout(cam, 1280, 720, 3);
    const plainCam = new PerspectiveCamera().copy(cam);
    // The studio: the table is in the right half, and the camera looks past its middle.
    cam.setViewOffset(1280, 720, -500, 0, 1800, 720);
    Object.assign(a, { baseCam: cam, plainCam, plainLayout: plain, look: { piles: 'left' }, onLayout() {} });
    const want = a.layout.drawPos.clone();
    (a as unknown as { movePiles(): void }).movePiles();
    expect(a.layout.drawPos.distanceTo(want)).toBeLessThan(0.01);
  });

  it('a card that crosses the table swings through its middle, not over the player behind the deck', () => {
    for (const [id, seat] of [['farRight', 1], ['farLeft', 3]] as const) {
      const a = laid(id);
      a.sync([0, 7, 7, 7], [], 40, [cardId(1, 4)]);
      a.relayout(true);
      void a.drawTo(seat, -1);
      const c = a.hands[seat]!.find((x) => x.flight)!;
      // Towards the viewer: the third rival sits at the far edge.
      expect(c.flight!.side!.z, id).toBeGreaterThan(0);
    }
  });

  it('without a deck there is one for the deal, and none as soon as the first card lies open', async () => {
    const a = laid('bare');
    a.setPile(60);
    step(a, a.pile);
    expect(seen(a.pile)).toHaveLength(60);
    void a.openCard(5);
    expect(seen(a.pile).length).toBeGreaterThan(0);
    await pass(a, 1);
    expect(seen(a.pile)).toHaveLength(0);
    // The cards are still counted, and a second look at the table does not bring them back.
    a.relayout();
    expect(a.pile).toHaveLength(59);
    expect(seen(a.pile)).toHaveLength(0);
  });

  it('without a deck a new card grows out of the middle, over the cards that lie there', () => {
    const a = laid('bare');
    a.sync([0, 7, 7, 7], [], 40, [cardId(1, 4), cardId(1, 5), cardId(1, 6)]);
    a.relayout(true);
    expect(seen(a.pile)).toHaveLength(0);
    void a.drawTo(1, -1, { delay: 0.2 });
    const c = a.hands[1]!.find((x) => x.flight)!;
    expect(c.s).toBeLessThan(0.05);
    expect(Math.hypot(c.p.x - a.layout.discardPos.x, c.p.z - a.layout.discardPos.z)).toBeLessThan(0.1);
    expect(c.p.y).toBeGreaterThan(Math.max(...a.discard.map((d) => d.tp.y)));
    for (let i = 0; i < 80; i++) step(a, [c]);
    expect(c.s).toBeCloseTo(a.layout.seats[0]!.scale, 1);
  });

  it('without a deck the played cards slip under the last one when they are shuffled', async () => {
    const a = laid('bare');
    a.sync([0, 7, 7, 7], [], 1, [cardId(1, 4), cardId(1, 5), cardId(1, 6)]);
    a.relayout(true);
    void a.reshuffle(30);
    await pass(a, 1);
    expect(a.discard).toHaveLength(1);
    expect(a.pile).toHaveLength(30);
    expect(seen(a.pile)).toHaveLength(0);
  });
});

describe('everybody plays with their own deck', () => {
  const dealt = (): Arena => {
    const a = table(4);
    Object.assign(a, { wears: [{ back: 'ember', skin: 'prism' }, { back: 'tide', skin: 'tarot' }, { back: 'ember', skin: 'prism' }, { back: 'ember' }] });
    a.sync([2, 7, 7, 7], [cardId(0, 3), cardId(1, 6)], 40, []);
    a.relayout(true);
    return a;
  };

  it('a card on the pile looks like the deck of whoever played it', () => {
    const a = dealt();
    void a.throwCard(1, cardId(2, 5));
    expect(a.discard.at(-1)!.print).toBe(100 + 2 * 13 + 5);
  });

  it('needs no second print for the own cards, for the same deck, and for decks it does not know', () => {
    const a = dealt();
    void a.throwCard(0, cardId(0, 3));
    void a.throwCard(2, cardId(2, 5));
    void a.throwCard(3, cardId(2, 6));
    expect(a.discard.map((c) => c.print)).toEqual([-1, -1, -1]);
  });

  it('a card that comes back into play belongs to nobody again', async () => {
    const a = dealt();
    void a.throwCard(1, cardId(2, 5));
    void a.throwCard(1, cardId(2, 6));
    void a.reshuffle(30);
    await pass(a, 1);
    a.setPile(4);
    expect(a.pile.every((c) => c.print === -1)).toBe(true);
  });
});

describe('cards are moved by hands', () => {
  /** Where a thrown card is, frame by frame, seen along its way: 0 is the hand, 1 the pile. */
  const throwing = (a: Arena, id: number): { along: number[]; card: Card3D } => {
    a.sync([0, 7, 7], [], 40, []);
    a.relayout(true);
    void a.throwCard(1, id);
    const card = a.discard.at(-1)!;
    const from = card.flight!.p0.clone();
    const way = card.tp.clone().sub(from);
    const along: number[] = [];
    for (let i = 0; i < 27; i++) {
      step(a, [card]);
      along.push(card.at.clone().sub(from).dot(way) / way.lengthSq());
    }
    return { along, card };
  };

  it('a throw swings back first and ends in a short slide to its exact place', () => {
    const a = table(3);
    const { along, card } = throwing(a, 5);
    expect(Math.min(...along)).toBeLessThan(-0.005);
    expect(card.flight).toBeNull();
    const short = card.at.distanceTo(card.tp);
    expect(short).toBeGreaterThan(0.03);
    expect(short).toBeLessThan(0.6);
    for (let i = 0; i < 60; i++) step(a, [card]);
    expect(card.at.distanceTo(card.tp)).toBeLessThan(0.005);
    expect(upright(card.aq)).toBeLessThan(0.001);
  });

  it('no two throws are the same', () => {
    const a = table(3);
    const one = throwing(a, 5).along;
    const two = throwing(a, 5).along;
    expect(one.some((v, i) => Math.abs(v - two[i]!) > 0.002)).toBe(true);
  });

  it('Eye-Comfort keeps the plain, level way', () => {
    const a = table(3);
    Object.assign(a, { calm: true });
    void a.throwCard(1, 5);
    expect(a.discard.at(-1)!.flight).toMatchObject({ hand: null, spin: 0 });
    const { card } = throwing(a, 5);
    expect(card.at.distanceTo(card.tp)).toBeLessThan(0.02);
  });

  it('a rival throws the card it was thinking about', () => {
    const a = table(3);
    a.sync([0, 7, 7], [], 40, []);
    Object.assign(a, { thinker: 2, time: 3.3 });
    const { card } = ponder(3.3, 2, 7);
    const picked = a.hands[2]![card];
    void a.throwCard(2, 9);
    expect(a.discard.at(-1)).toBe(picked);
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

describe('the hand of somebody who is skipped', () => {
  it('turns grey for a moment, and only that hand', async () => {
    const a = table(4);
    a.sync([0, 5, 6, 7], [], 40, []);
    a.numb(2, 1);
    expect(a.hands[2]!.every((c) => c.tDim === 2)).toBe(true);
    expect(a.hands[1]!.every((c) => c.tDim === 0)).toBe(true);
    // The table is laid out again and again in the meantime.
    a.arrange(2);
    expect(a.hands[2]!.every((c) => c.tDim === 2)).toBe(true);
    await pass(a, 1.1);
    expect(a.hands[2]!.every((c) => c.tDim === 0)).toBe(true);
  });

  it('the own hand gets back the marks that belong to it by then', async () => {
    const a = table(3);
    a.sync([2, 5, 5], [3, 40], 40, []);
    a.numb(0, 1);
    a.mark(new Set([3]), true);
    expect(a.hands[0]!.map((c) => c.tDim)).toEqual([2, 2]);
    await pass(a, 1.1);
    expect(a.hands[0]!.map((c) => c.tDim)).toEqual([0, 1]);
  });

  it('nobody is still grey when the next round is dealt', () => {
    const a = table(3);
    Object.assign(a, { reaction: { stop() {} }, stickers: { clear() {} }, resize() {} });
    a.numb(1, 5);
    a.reset(3, Array(3).fill({ back: 'ember' }));
    a.sync([0, 5, 5], [], 40, []);
    expect(a.hands[1]!.every((c) => c.tDim === 0)).toBe(true);
  });
});

describe('a wild card on the pile', () => {
  const print = (c: Card3D): number => {
    const layer = new CardLayer(cardMaterial(false), 1);
    layer.begin();
    layer.push(c);
    return layer.mesh.geometry.getAttribute('iArt').getX(0);
  };
  const [WILD, RED7] = [cardId(null, 13), cardId(0, 7)];

  it('takes on the colour that was named, and is itself again when the table has no colour', () => {
    const a = table(3);
    a.sync([0, 5, 5], [], 40, [RED7, WILD]);
    const top = a.discard[1]!;
    expect(print(top)).toBe(52);
    a.recolor(2, 1);
    expect(print(top)).toBe(52 + 300);
    a.recolor(-1, 0);
    expect(print(top)).toBe(52);
  });

  it('keeps its colour under the cards that follow, and a coloured card never changes', () => {
    const a = table(3);
    a.sync([0, 5, 5], [], 40, [RED7, WILD]);
    a.recolor(1, 1);
    void a.land(a.hands[1]!.pop()!, cardId(1, 4));
    a.recolor(3, 1);
    expect(a.discard.map(print)).toEqual([7, 52 + 200, 17]);
  });

  it('does not take the colour along into the next hand it gets to', () => {
    const a = table(3);
    a.sync([0, 5, 5], [], 40, [WILD]);
    a.recolor(0, 1);
    const card = a.discard[0]!;
    inside(a).recycled.push(card);
    a.discard = [];
    a.sync([1, 5, 5], [WILD], 40, []);
    expect(a.hands[0]![0]).toBe(card);
    expect(print(card)).toBe(52);
  });
});

describe('the opening hand', () => {
  it('closes, is put in order while nobody can look, and opens again', async () => {
    const a = table(3);
    a.sync([3, 5, 5], [], 40, []);
    a.syncLocal([40, 3, 20]);
    const seen: { ids: number[]; closed: boolean }[] = [];
    Object.assign(a, { arrangeLocal: (hand: Card3D[]) => seen.push({ ids: hand.map((c) => c.id), closed: inside(a).closed }) });
    void a.gather([3, 20, 40], 0.4);
    expect(seen).toEqual([{ ids: [40, 3, 20], closed: true }]);
    await pass(a, 0.6);
    expect(seen.find((s) => s.ids[0] === 3)!.closed).toBe(true);
    expect(seen[seen.length - 1]).toEqual({ ids: [3, 20, 40], closed: false });
  });

  it('is left alone when the table was cleared in the meantime', async () => {
    const a = table(3);
    Object.assign(a, { reaction: { stop() {} }, stickers: { clear() {} }, resize() {} });
    a.syncLocal([40, 3]);
    void a.gather([3, 40], 0.4);
    a.reset(3, Array(3).fill({ back: 'ember' }));
    a.syncLocal([7]);
    await pass(a, 0.6);
    expect(a.hands[0]!.map((c) => c.id)).toEqual([7]);
    expect(inside(a).closed).toBe(false);
  });
});

describe('the spark that hands over the turn', () => {
  it('starts and arrives once, and stays away with Eye-Comfort or when nobody hands over', async () => {
    const a = table(4);
    const seen: string[] = [];
    Object.assign(a, { comet: { start: () => seen.push('start'), at: (u: number) => u === 1 && seen.push('there') }, particles: { emit: () => seen.push('sparks') } });
    void a.pass(1, 2, 1, '#ffffff');
    await pass(a, 1);
    expect(seen.filter((x) => x !== 'sparks')).toEqual(['start', 'there']);
    expect(seen).toContain('sparks');
    void a.pass(2, 2, 1, '#ffffff');
    Object.assign(a, { calm: true });
    void a.pass(1, 2, 1, '#ffffff');
    expect(seen.filter((x) => x === 'start')).toHaveLength(1);
  });
});
