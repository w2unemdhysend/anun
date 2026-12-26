import { Matrix4, Scene, Vector3, type InstancedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import type { Arena } from '../../../scene/arena';
import { Smithy } from './smithy';

/** Just enough of an arena: a table that is looked at from above, and whatever stands on it rises on the screen. */
const fake = () => ({
  solid: true,
  calm: false,
  roomMap: null,
  scene: new Scene(),
  railing: { wide: 0.5, high: 0.2, form: 'oval' },
  layout: { mesa: true, ppu: 100, table: { x: 5, z: 3 }, discardPos: new Vector3(0, 0, 0.9), drawPos: new Vector3(-3, 0, 1) },
  particles: { emit: () => {} },
  groundAt: (x: number, y: number) => new Vector3(x / 100, 0, y / 100),
  toScreen: (v: Vector3) => ({ x: v.x * 100, y: v.z * 100 - v.y * 100 }),
  impact: () => {},
  strike: () => {},
});
const make = (paint = () => null) => {
  const arena = fake();
  return { arena, s: new Smithy(arena as unknown as Arena, paint) };
};
const run = (s: Smithy, seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 30) s.update(1 / 30, t, 0);
};

describe('the things on the table', () => {
  it('lets a sheet fly from a player to the pile', () => {
    const { s } = make();
    s.send({ x: 400, y: 200 });
    expect(s.lying).toBe(0);
    run(s, 1.5);
    expect(s.lying).toBe(1);
    expect(s.pile()!.x).toBeCloseTo(-300, -1);
  });
  it('has as many sheets as are still to be shown, whatever was seen of it', () => {
    const { s } = make();
    s.stack(5);
    expect(s.lying).toBe(5);
    s.stack(4);
    expect(s.lying).toBe(4);
    s.stack(0);
    expect(s.lying).toBe(0);
  });
  it('raises the steps of the podium one after another, as large as the page has asked', () => {
    const { s } = make();
    const rise: number[] = [];
    s.raised = (i) => rise.push(i);
    const up = [0, 0];
    s.lifts = (i, k) => (up[i] = k);
    s.podium([
      { x: 0, y: 100, w: 100, h: 60, top: 50, tone: '#fff', wait: 0.6 },
      { x: 110, y: 120, w: 100, h: 40, top: 50, tone: '#aaa', wait: 0 },
    ]);
    const first = s.blocks[0];
    expect(first!.high).toBeCloseTo(0.6);
    expect(first!.deep).toBeCloseTo(0.5, 1);
    expect(first!.up).toBe(0);
    run(s, 0.5);
    expect(s.blocks[0]!.up).toBe(0);
    expect(s.blocks[1]!.up).toBeGreaterThan(0.5);
    run(s, 1.2);
    expect(s.blocks[0]!.up).toBe(1);
    expect(rise).toEqual([1, 0]);
    expect(up).toEqual([1, 1]);
    // Another size of the window is no reason to begin anew.
    s.podium([
      { x: 0, y: 100, w: 90, h: 60, top: 50, tone: '#fff', wait: 0.6 },
      { x: 100, y: 120, w: 90, h: 40, top: 50, tone: '#aaa', wait: 0 },
    ]);
    expect(s.blocks.map((b) => b.up)).toEqual([1, 1]);
    s.podium([]);
    expect(s.blocks).toEqual([]);
  });
  it('throws sheets into the air for the winner, and none of them stays', () => {
    const { s } = make();
    const before = s.group.children.length;
    s.cheer();
    expect(s.group.children.length).toBeGreaterThan(before + 8);
    run(s, 5);
    expect(s.group.children.length).toBe(before);
  });
  it('keeps what has been shown on the other side of the table', () => {
    const { s } = make();
    s.stack(2, 3);
    expect(s.lying).toBe(2);
    expect(s.pile('seen')!.x).toBeCloseTo(300, -1);
    s.stack(1, 4);
    expect(s.seenCount).toBe(4);
  });
  it('drops one token for every vote and takes them all away again', () => {
    const { s } = make();
    s.vote(2);
    s.vote(3);
    run(s, 1);
    expect(s.tokens).toBe(3);
    s.open([5, 1, 3]);
    run(s, 1);
    expect(s.marks).toEqual([1, 3, 5]);
    s.vote(0);
    run(s, 1);
    expect(s.tokens).toBe(0);
  });
  it('lets the token of this player fly from where they pressed', () => {
    const { s } = make();
    const at = (i: number): Vector3 => {
      const coins = s.group.getObjectsByProperty('isInstancedMesh', true).find((m) => (m as InstancedMesh).count > 0) as InstancedMesh;
      const m = new Matrix4();
      coins.getMatrixAt(i, m);
      return new Vector3().setFromMatrixPosition(m);
    };
    s.vote(1);
    run(s, 1);
    s.vote(2, { x: 700, y: 500 });
    s.update(1 / 60, 0, 0);
    expect(at(1).x).toBeGreaterThan(6);
    run(s, 1.2);
    expect(at(1).x).toBeLessThan(1);
    expect(at(1).y).toBeCloseTo(at(0).y, 2);
  });
  it('sets the stand under a picture of that width', () => {
    const { s } = make();
    s.stand(600);
    run(s, 1.5);
    expect(s.width).toBeCloseTo(6, 1);
    s.stand(null);
    run(s, 1.5);
    expect(s.width).toBe(0);
  });
});
