import { describe, expect, it } from 'vitest';
import { cuesOf } from '../audio/cues';
import { haven } from '../hideout/haven';
import { Realm } from '../realm/realm';
import type { News } from '../realm/types';

const realm = (): Realm => new Realm({ place: haven(), mode: 'haven', seed: 1, heroes: [{ id: 0, cls: 'ranger', name: 'A', local: true }, { id: 1, cls: 'warrior', name: 'B', local: false }] });
const ids = (list: News[], me = 0): string[] => cuesOf(realm(), list, me).map((c) => c.id);

describe('what one hears of the news', () => {
  it('gives every weapon its sound when the blow falls, not when the arm is raised', () => {
    const act = (by: number): News => ({ e: 'act', by, slot: 'primary', yaw: 0, long: 0.4 });
    expect(ids([act(0)])).toEqual([]);
    expect(ids([{ e: 'swing', by: 1, x: 0, y: 0, z: 0, yaw: 0, reach: 2, half: 1, heavy: false, swing: 0 }])).toEqual(['maul']);
    const s = { by: 0, x: 0, y: 1, z: 0, look: 'arrow' } as Extract<News, { e: 'shot' }>['s'];
    expect(ids([{ e: 'shot', s }])).toEqual(['bow']);
    // Seven arrows of one shot are one sound.
    expect(ids(Array.from({ length: 7 }, (): News => ({ e: 'shot', s: { ...s } })))).toEqual(['bow']);
  });

  it('says a splat louder than a blow, and lets the own wounds through whatever else is on', () => {
    const [splat] = cuesOf(realm(), [{ e: 'splat', x: 1, y: 0, z: 1, nx: 1, nz: 0, speed: 14 }], 0);
    expect(splat).toMatchObject({ id: 'slam', must: true });
    expect(ids([{ e: 'hurt', id: 1, n: 10, x: 0, z: 0 }])).toEqual([]);
    expect(cuesOf(realm(), [{ e: 'hurt', id: 0, n: 10, x: 0, z: 0 }], 0)[0]).toMatchObject({ id: 'hurt', must: true });
  });

  it('is silent about what does nothing, and tells the end apart', () => {
    expect(ids([{ e: 'wind', id: 3 }])).toEqual([]);
    expect(ids([{ e: 'end', won: true }])).toEqual(['dawn']);
    expect(ids([{ e: 'end', won: false }])).toEqual(['dusk']);
    expect(ids([{ e: 'boss', phase: 1 }])).toEqual(['roar']);
  });

  it('has a voice for what elements, traps and curses do', () => {
    const at = { x: 1, y: 0, z: 2 };
    expect(ids([{ e: 'react', what: 'slick', ...at, r: 2, by: 0 }, { e: 'react', what: 'cascade', ...at, r: 2, by: 0 }])).toEqual(['freeze', 'arcs']);
    expect(ids([{ e: 'burst', ...at, r: 3, ails: ['oiled'], by: 0 }])).toEqual(['burstChain']);
    expect(ids([{ e: 'break', id: 1, ...at }])).toEqual(['breakdown']);
    expect(ids([{ e: 'cross', ...at }, { e: 'boom', ...at, r: 5.4, how: 'arcane', by: 0 }])).toEqual(['vortex', 'collapse']);
    expect(ids([{ e: 'shrine', s: 'on' }])).toEqual(['shrine']);
    expect(ids([{ e: 'got', id: 1, kind: 'chest', n: 1, ...at, by: 1 }])).toEqual(['chest']);
    expect(ids([{ e: 'path', by: 0, path: 'deadeye' }])).toEqual(['path']);
  });

  it('warns of somebody big, and of a rain of circles only once', () => {
    const r = realm();
    const { x, z } = r.place.start;
    const f = r.spawn('knight', x, 0, z)!;
    expect(cuesOf(r, [{ e: 'wind', id: f.id }], 0)[0]).toMatchObject({ id: 'windup', x, z });
    const small = r.spawn('bones', x, 0, z)!;
    expect(cuesOf(r, [{ e: 'wind', id: small.id }], 0)).toEqual([]);
    const o = { id: 1, shape: 'disc', hue: 'fire', r: 2.6, t: 0, long: 1, fast: 0, dmg: 1, push: 0, up: 0, yaw: 0, half: 0, leaves: null, by: -1, tied: false, met: [], x: 2, y: 0, z: 2 } as Extract<News, { e: 'omen' }>['o'];
    expect(ids([1, 2, 3, 4].map((id) => ({ e: 'omen', o: { ...o, id } })))).toEqual(['windup']);
  });

  it('keeps many hits at once to a few', () => {
    const hit = (i: number): News => ({ e: 'hit', x: i, y: 1, z: 0, n: 5, by: 0, how: 'hit', id: i });
    const cues = cuesOf(realm(), Array.from({ length: 30 }, (_, i) => hit(i)), 0);
    expect(cues.length).toBeLessThanOrEqual(4);
    // Those nearest to the own hero.
    const h = realm().hero(0)!;
    expect(Math.max(...cues.map((c) => Math.abs(c.x! - h.x)))).toBeLessThan(12);
  });
});
