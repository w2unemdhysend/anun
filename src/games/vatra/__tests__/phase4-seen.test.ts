import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { BEFORE, SMALL } from '../rendering/bodies';
import { behind, GHOST, hunts, standIn } from '../rendering/seen';
import { crew } from '../stage/crew';
import { dig } from '../world/dig';
import { floorAt, sees } from '../world/ground';
import { make, run } from './act';
import { keepersOf } from '../world/biomes/registry';
import { BIOMES, CELL } from '../world/plan';
import { hall } from './hall';
import { Row } from '../stage/figures';
import { BufferAttribute, BufferGeometry } from 'three';
import { KINDS } from '../realm/kinds';
import type { Foe } from '../realm/types';
import { Eye } from '../camera/eye';
import { Fx, rise, type Count } from '../stage/fx';

const one = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const row = (most: number) => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Int16Array(12), 4));
  g.setIndex([0, 1, 2]);
  return new Row(g, ['root'], most);
};

describe('Nobody is lost', () => {
  it('says of everybody how much of an outline is left behind a wall', () => {
    const r = row(2);
    r.add({ root: one }, 0, 0, 0, 0, 1, [0, 0, 0, 0], [1, 1, 1, 1], [6, 0, 0, 0]);
    r.behind(2);
    const told = r.bones.image.data as Float32Array;
    const x = told[(r.wide + 2) * 4]!;
    expect(x % GHOST).toBe(6);
    expect(Math.floor(x / GHOST)).toBe(2);
  });
  it('shows outlines of whoever hunts and is near: clearly from above, hardly from behind the shoulder, and never of whoever sleeps', () => {
    expect(behind(true, 8, 1)).toBe(3);
    expect(behind(true, 8, 0)).toBe(1);
    expect(behind(true, 14, 0)).toBe(0);
    expect(behind(true, 40, 1)).toBe(0);
    expect(behind(false, 4, 1)).toBe(0);
  });
  it('shows no outline of whoever is under the ground or has blinked away', () => {
    const f = (kind: 'serpent' | 'bones', act: string) => ({ kind, act, mode: 0, t: 0.2, long: 1, y: 0 }) as unknown as Foe;
    expect(hunts(f('bones', 'walk'))).toBe(true);
    expect(hunts(f('bones', 'sleep'))).toBe(false);
    expect(hunts(f('serpent', 'walk'))).toBe(true);
    expect(hunts(f('serpent', 'dive'))).toBe(false);
  });
  it('brings the bodies of whoever keeps the way in a land', () => {
    for (const biome of BIOMES) {
      const have = new Set(crew(dig({ biome, tier: 5, seed: 4 }), ['warrior']).map((e) => e.name));
      for (const k of keepersOf(biome)) expect(have, `${k} in ${biome}`).toContain(k);
    }
  });
  it('has a body and all its pictures for every kind, and small ones where they are asked for', () => {
    const at = (file: string): boolean => existsSync(`public/vatra/3d/${file}`);
    for (const k of KINDS) {
      for (const end of ['.bin', '-c.webp', '-m.webp', '-n.webp']) expect(at(k + end), k + end).toBe(true);
      expect(SMALL.has(k), `small ones of ${k}`).toBe(at(`${k}-c-s.webp`));
    }
    // Bodies of this phase have green up.
    for (const k of KINDS.slice(15)) expect(BEFORE.has(k), k).toBe(false);
    for (const k of ['colossus', 'grove', 'herald']) expect(BEFORE.has(k), k).toBe(false);
  });
  it('knows a stand-in for every kind whose body has not come', () => {
    for (const k of KINDS) {
      const all = standIn(k);
      expect(all.length).toBeGreaterThan(1);
      expect(all).not.toContain(k);
    }
    expect(standIn('hound')[0]).toBe('crawler');
  });
});

describe('The camera at a wall', () => {
  /** The hero stands in the middle of a hall, right beside something of stone, and looks along it. */
  const wall = hall(12, 12, 24);
  const [mx, mz] = [6.5 * CELL, 6.5 * CELL];
  const at = { x: mx, y: 0, z: mz };
  const ahead = { x: mx, y: 1, z: mz - 5 };
  it('looks over the other shoulder when the chosen one is in the stone', () => {
    const eye = new Eye();
    eye.free = (from, way, long) => {
      // Everything half a metre to its right is stone.
      if (way.x <= 0) return from.x > mx + 0.5 ? 0 : long;
      return Math.max(0, Math.min(long, (mx + 0.5 - from.x) / way.x));
    };
    eye.tps = true;
    eye.above = 0;
    eye.yaw = -Math.PI / 2;
    for (let i = 0; i < 120; i++) eye.update(wall, { ...at, yaw: eye.yaw, vx: 0, vz: 0, fast: false }, ahead, 1 / 60, { calm: true, wide: 1.6 });
    // Its right is +x, where the stone is: it has gone to the left, and far enough back to see the hero.
    expect(eye.at.x - mx).toBeLessThan(-0.6);
    expect(eye.back).toBeGreaterThan(3);
    expect(new Vector3(eye.at.x - mx, 0, eye.at.z - mz).length()).toBeGreaterThan(2);
    // And whoever chose the right shoulder gets it back.
    eye.free = (_f, _w, long) => long;
    for (let i = 0; i < 180; i++) eye.update(wall, { ...at, yaw: eye.yaw, vx: 0, vz: 0, fast: false }, ahead, 1 / 60, { calm: true, wide: 1.6 });
    expect(eye.at.x - mx).toBeGreaterThan(0.9);
  });
});

describe('Numbers over a body', () => {
  const list = (fx: Fx): Count[] => { const c = (fx as unknown as { counts: { list: Count[]; n: number } }).counts; return c.list.slice(0, c.n); };
  const at = { x: 0, y: 1.8, z: 0 };
  it('are one number for many blows on the same body, and it stays where it is', () => {
    const fx = new Fx(620);
    fx.wound(7, 12, false, at, 0.24, [1, 1, 1]);
    const [c] = list(fx);
    c!.age = 0.2;
    const high = c!.y + rise(0.2);
    fx.wound(7, 9, true, { x: 0.4, y: 3, z: 0 }, 0.34, [1.5, 0.9, 0.3]);
    expect(list(fx)).toHaveLength(1);
    expect(c!.text).toBe('21!');
    expect(c!.size).toBe(0.34);
    expect(c!.y + rise(c!.age)).toBeCloseTo(high, 5);
    // A plain blow does not take away what a hard one has made of it.
    fx.wound(7, 4, false, at, 0.24, [1, 1, 1]);
    expect(c!.text).toBe('25!');
    expect(c!.size).toBe(0.34);
  });
  it('are two for two bodies, and a new one when some time has passed', () => {
    const fx = new Fx(620);
    fx.wound(7, 12, false, at, 0.24, [1, 1, 1]);
    fx.wound(8, 12, false, { x: 3, y: 1.8, z: 0 }, 0.24, [1, 1, 1]);
    expect(list(fx)).toHaveLength(2);
    list(fx)[0]!.age = 0.6;
    fx.wound(7, 5, false, at, 0.24, [1, 1, 1]);
    expect(list(fx).map((c) => c.text)).toEqual(['12', '12', '5']);
  });
});

describe('A look to where there is no ground', () => {
  it('ends, and sees nothing', () => {
    const p = dig({ biome: 'crypts', tier: 1, seed: 4 });
    const { x, y, z } = p.start;
    expect(sees(p, x, y + 1, z, x + 1, Infinity, z)).toBe(false);
    expect(sees(p, x, NaN, z, x + 1, y, z)).toBe(false);
    expect(sees(p, x, y + 1, z, x + 0.2, y + 1, z)).toBe(true);
  });
});

describe('Whoever gets into the rock', () => {
  const place = dig({ biome: 'crypts', tier: 1, seed: 4 });
  const rock = { x: 1, z: 1 };

  it('comes back: a hero to where the ground was last safe, unhurt, and the picture with them', () => {
    expect(floorAt(place, rock.x, rock.z)).toBe(Infinity);
    const r = make('warrior', place);
    const h = r.hero(0)!;
    run(r, 0.3);
    const { safe, hp } = h;
    Object.assign(h, rock);
    run(r, 0.2);
    expect(Number.isFinite(h.y)).toBe(true);
    expect(Math.hypot(h.x - safe.x, h.z - safe.z)).toBeLessThan(1);
    expect(h.hp).toBe(hp);
  });

  it('comes back, too, when it is a foe', () => {
    const r = make('warrior', place);
    const { x, y, z } = place.start;
    const f = r.spawn('bones', x + 1, y, z)!;
    f.act = 'walk';
    run(r, 0.3);
    Object.assign(f, rock);
    run(r, 0.2);
    expect(Number.isFinite(f.y)).toBe(true);
    expect(floorAt(place, f.x, f.z)).toBeLessThan(100);
  });
});
