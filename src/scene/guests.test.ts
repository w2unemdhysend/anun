import type { Texture, WebGLRenderer } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ATLAS_COLS, ATLAS_ROWS, backCell, isLateBack } from './cardArt';
import { CardLayer, Card3D, cardMaterial, cardUniforms, guestCode } from './cardMesh';
import { GuestSheet, Shelf } from './guests';
import { BACKS } from './palette';

describe('the places on the sheet for other players’ cards', () => {
  it('gives the same print the same place, and says when it still has to be painted', () => {
    const shelf = new Shelf(3);
    const first = shelf.take('tarot 7');
    expect(first.fresh).toBe(true);
    expect(shelf.take('tarot 8').cell).not.toBe(first.cell);
    expect(shelf.take('tarot 7')).toEqual({ cell: first.cell, fresh: false });
  });

  it('gives away the place that has not been used for the longest time', () => {
    const shelf = new Shelf(3);
    const cells = ['a', 'b', 'c'].map((n) => shelf.take(n).cell);
    expect([...cells].sort()).toEqual([0, 1, 2]);
    shelf.take('a');
    expect(shelf.take('d')).toEqual({ cell: cells[1], fresh: true });
    expect(shelf.names().map(([n]) => n)).toEqual(['c', 'a', 'd']);
  });

  it('never takes the back off a hand that is on the table', () => {
    const shelf = new Shelf(2);
    const back = shelf.take('back', true).cell;
    for (const n of ['a', 'b', 'c']) expect(shelf.take(n).cell).not.toBe(back);
    expect(shelf.take('back', true)).toEqual({ cell: back, fresh: false });
  });
});

it('takes in every back the big sheet has no room for, and only those', () => {
  for (const back of BACKS) expect(isLateBack(back)).toBe(backCell(back) >= ATLAS_COLS * ATLAS_ROWS);
  expect(BACKS.filter(isLateBack)).toEqual(['vatra']);
  // The shader adds a code for the colour of a wild card above 100.
  expect(Math.max(...BACKS.map(backCell))).toBeLessThan(100);
});

describe('the sheet itself', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    cardUniforms.uGuests.value = null;
  });

  // It is made in the middle of a match, when the first of these cards is thrown: megabytes of nothing must not be sent then.
  it('is only given room by the graphics card, and no empty picture is sent there', () => {
    const pen = new Proxy({}, { get: (_, key) => (key === 'canvas' ? undefined : () => undefined) });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) });
    const made: Texture[] = [];
    const renderer = { capabilities: { getMaxAnisotropy: () => 4 }, initTexture: (t: Texture) => made.push(t), copyTextureToTexture: vi.fn() } as unknown as WebGLRenderer;
    new GuestSheet(renderer).cover('a back', {} as HTMLImageElement);
    expect(made).toHaveLength(1);
    expect(made[0]!.source.dataReady).toBe(false);
    expect((made[0]!.image as { width: number }).width).toBeGreaterThan(1000);
    expect(renderer.copyTextureToTexture).toHaveBeenCalledTimes(1);
  });
});

describe('a card in its owner’s design', () => {
  it('tells the shader where its print is and still says which card it is', () => {
    const layer = new CardLayer(cardMaterial(false), 1);
    const c = new Card3D();
    c.face = 24;
    c.dye = 2;
    c.print = 41;
    c.back = guestCode(6) + 54;
    layer.begin();
    layer.push(c);
    const art = layer.mesh.geometry.getAttribute('iArt');
    // Numbers this size pass through a 32 bit float unharmed.
    const read = (v: number): number[] => [Math.floor((v + 0.5) / 1000), Math.floor((v % 1000) / 100), v % 100];
    expect(read(art.getX(0))).toEqual([42, 3, 24]);
    expect(read(art.getY(0))).toEqual([7, 0, 54]);
  });
});
