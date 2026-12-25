import { describe, expect, it } from 'vitest';
import { CardLayer, Card3D, cardMaterial, guestCode } from './cardMesh';
import { Shelf } from './guests';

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
