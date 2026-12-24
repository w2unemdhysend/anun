import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bite, solveLayout, type Pt, type TableLayout } from './layout';
import { deckShape, heapShape, placePiles, SPREADS, type SpreadId } from './piles';

const SCREENS: [string, number, number][] = [
  ['small phone', 320, 568],
  ['phone', 390, 844],
  ['phone on its side', 844, 390],
  ['old phone on its side', 568, 320],
  ['tablet', 768, 1024],
  ['square window', 800, 800],
  ['laptop', 1280, 720],
  ['desktop', 1920, 1080],
  ['ultrawide', 2560, 1080],
];
const set = (W: number, H: number, n: number, id: SpreadId): { l: TableLayout; cam: PerspectiveCamera } => {
  const cam = new PerspectiveCamera();
  return { l: placePiles(solveLayout(cam, W, H, n), id, cam), cam };
};
const on = (l: TableLayout, cam: PerspectiveCamera, v: Vector3): Pt => {
  const p = v.clone().project(cam);
  return { x: ((p.x + 1) / 2) * l.W, y: ((1 - p.y) / 2) * l.H };
};
const ASIDE = ['left', 'right', 'farLeft', 'farRight'] as const;

describe.each(SCREENS)('where the cards lie on a %s (%i x %i)', (_, W, H) => {
  it.each([1, 2, 3, 4, 6, 8, 11])('with %i rivals nothing lies on anybody or under a control', (n) => {
    const cam = new PerspectiveCamera();
    const plain = solveLayout(cam, W, H, n);
    for (const id of SPREADS) {
      const l = placePiles(plain, id, cam);
      const hand = { x: l.hand.x0, y: l.hand.bottom - l.hand.budget - l.hand.lift, w: l.hand.x1 - l.hand.x0, h: l.hand.budget + l.hand.lift };
      const at = `${id}, ${n} rivals`;
      // Side by side in the middle is how the layout itself puts them.
      const things = id === 'pair' || id === 'mirror' ? [] : [heapShape(l, cam), ...(l.deck ? [deckShape(l, cam)] : [])];
      for (const thing of things) {
        for (const s of l.seats) {
          expect(bite(thing, s.fan), `${at}: on a rival's cards`).toBeLessThanOrEqual(1);
          expect(bite(thing, s.badge), `${at}: on a portrait`).toBe(0);
        }
        for (const block of [...l.docks, ...l.bars, l.strip, hand]) expect(bite(thing, block), `${at}: under a control`).toBeLessThanOrEqual(1);
      }
      // The two are never mixed up, except where there is just one.
      if (l.deck) expect(Math.hypot(l.drawPos.x - l.discardPos.x, l.drawPos.z - l.discardPos.z), at).toBeGreaterThan(1.2);
      // On the cloth with every corner.
      expect((l.drawPos.x / l.table.x) ** 2 + (l.drawPos.z / l.table.z) ** 2, at).toBeLessThan(1);
    }
  });
});

describe('where the cards lie', () => {
  it('leaves the table as it always was unless the player picks something else', () => {
    const cam = new PerspectiveCamera();
    const plain = solveLayout(cam, 1280, 720, 3);
    const { l } = set(1280, 720, 3, 'pair');
    expect(l.drawPos).toEqual(plain.drawPos);
    expect(l.discardPos).toEqual(plain.discardPos);
    expect(l.deck).toBe(true);
  });

  it('puts the played cards in the very middle when the deck is somewhere else', () => {
    for (const id of [...ASIDE, 'bare'] as const) {
      const { l, cam } = set(1280, 720, 3, id);
      expect(Math.hypot(l.discardPos.x, l.discardPos.z)).toBeLessThan(0.1);
      // The colour mark and the counter hang on this point.
      const p = on(l, cam, l.discardPos);
      expect(p.x).toBeCloseTo(l.centre.x, 1);
      expect(p.y).toBeCloseTo(l.centre.y, 1);
    }
  });

  it('puts the deck on the side it is named after, outside the turn arrows where there is room', () => {
    for (const n of [1, 2, 3, 5]) {
      for (const id of ASIDE) {
        const { l, cam } = set(1280, 720, n, id);
        const at = `${id}, ${n} rivals`;
        expect(Math.sign(l.drawPos.x), at).toBe(id.endsWith('eft') ? -1 : 1);
        const far = id.startsWith('far');
        // With more rivals than that, somebody sits in the corners.
        if (far && n > 3) continue;
        if (far) expect(l.drawPos.z, at).toBeLessThan(-0.6);
        expect(bite(deckShape(l, cam), l.ring), at).toBeLessThanOrEqual(1);
      }
    }
  });

  it('a corner is a corner on a small table too: never the same place as the deck at the side', () => {
    for (const [W, H] of [[760, 700], [800, 800], [1024, 768], [1280, 720]] as const) {
      const [side, corner] = [set(W, H, 3, 'right').l, set(W, H, 3, 'farRight').l];
      expect(corner.drawPos.z, `${W}x${H}`).toBeLessThan(-0.6);
      expect(side.drawPos.z - corner.drawPos.z, `${W}x${H}`).toBeGreaterThan(0.8);
    }
  });

  it('left and right are mirror images', () => {
    const [a, b] = [set(1280, 720, 3, 'left').l, set(1280, 720, 3, 'right').l];
    expect(a.drawPos.x).toBeCloseTo(-b.drawPos.x, 1);
    expect(a.drawPos.z).toBeCloseTo(b.drawPos.z, 1);
    expect(a.drawTwist).toBeCloseTo(-b.drawTwist, 5);
    const [c, d] = [set(1280, 720, 3, 'pair').l, set(1280, 720, 3, 'mirror').l];
    expect(c.drawPos.x).toBeCloseTo(-d.drawPos.x, 5);
    expect(c.discardPos.x).toBeCloseTo(-d.discardPos.x, 5);
  });
});
