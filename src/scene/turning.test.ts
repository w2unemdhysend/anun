import { Scene, ShaderLib, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { seen, type Wheel, LIVES } from './alive';
import { BOARD } from './boards';
import { TurnRing } from './effects';
import { light, PACE } from './light';
import { THEMES } from './palette';
import { TableSurface } from './surface';
import { topMaterial } from './tabletop';
import { Shelf } from './textures';
import { World } from './worlds';


const run = (ring: TurnRing, sec: number): number[] => Array.from({ length: Math.round(sec * 60) }, () => (ring.update(1 / 60, 0), ring.turned));

describe('the direction of play', () => {
  it('turns the arrows clockwise, and back once it is reversed', () => {
    const ring = new TurnRing();
    const there = run(ring, 2);
    expect(there.at(-1)!).toBeCloseTo(2 * PACE, 1);
    expect(ring.way).toBe(1);
    ring.setDir(-1, false);
    expect(ring.way).toBe(-1);
    run(ring, 2);
    const back = run(ring, 2);
    expect(back.at(-1)! - back[0]!).toBeCloseTo(-2 * PACE, 1);
  });

  it('carries everything on past a full turn without a jump', () => {
    const all = run(new TurnRing(), 40);
    expect(all.at(-1)!).toBeGreaterThan(Math.PI * 2);
    for (let i = 1; i < all.length; i++) expect(Math.abs(all[i]! - all[i - 1]!)).toBeLessThan(0.05);
  });
});

const shelf = new Shelf({ load: () => new Promise(() => {}), paint: ((p: unknown) => p) as never });
const topOf = (id: (typeof THEMES)[number]): string => {
  const board = BOARD[id];
  const t = new Texture();
  const m = topMaterial({ board, set: shelf.set(board.top.set, 512), mat: null, inlay: t, room: null }, new TableSurface().uniforms, false, false);
  const s = { uniforms: {}, vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader };
  m.onBeforeCompile(s as never, null as never);
  return s.fragmentShader;
};
/** Whatever goes round an angle: it may follow the game, never the clock. */
const round = (src: string): string[] => src.split('\n').filter((l) => /\bang\b|turned\(|atan\(/.test(l) && /uTurn|uTime|uT\b/.test(l) && !/^\s*(uniform|vec2 turned)/.test(l));

describe('patterns that go round', () => {
  it.each(THEMES)('follow the arrows on the table: %s', (id) => {
    for (const line of round(topOf(id))) {
      expect(line).not.toMatch(/uTime|uT\b/);
      expect(line).toMatch(/-\s*uTurn/);
    }
  });

  it('share the number that the arrows set', () => {
    expect(new TableSurface().uniforms.uTurn).toBe(light.uTurn);
    expect(round(topOf('arcade')).length).toBeGreaterThan(1);
    expect(round(topOf('tavern')).length).toBeGreaterThan(1);
  });

  it('take the things in the air along', () => {
    for (const air of ['voxels', 'motes', 'embers', 'stars'] as const) {
      const w = new World(new Scene(), { value: null });
      w.set(air, 10, null);
      const m = (w.group.children[0] as unknown as { material: { vertexShader: string; uniforms: Record<string, unknown> } }).material;
      expect(m.vertexShader, air).toMatch(/a = s\.x \* 6\.2832 \+ uTurn/);
      expect(m.uniforms.uTurn).toBe(light.uTurn);
    }
  });

  it('turn the wheels on the wall as well', () => {
    // One bright pixel on a wheel, right of its middle.
    const [w, h] = [21, 21];
    const lives = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) lives.set([LIVES.indexOf('turn') << 4, 0, 0, 255], i * 4);
    const wheels: Wheel[] = [[10.5, 10.5, 9, 1]];
    const at = (turn: number): number => seen(lives, w, h, 10, 16, 0, wheels, turn)[0];
    expect(at(0)).toBe(16 * w + 10);
    // A quarter one way and a quarter the other show the two opposite sides of it.
    const [one, other] = [at((Math.PI / 2) * PACE), at((-Math.PI / 2) * PACE)];
    expect([one % w, other % w].sort((a, b) => a - b)).toEqual([4, 16]);
  });
});
