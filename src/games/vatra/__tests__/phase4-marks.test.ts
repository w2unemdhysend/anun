import { describe, expect, it } from 'vitest';
import { FOES, KINDS } from '../realm/kinds';
import type { Look, News, Omen, ZoneKind } from '../realm/types';
import { announce, blocked, carried, laid } from '../stage/habits';
import { MARK } from '../stage/glsl-fx';
import { shotHue } from '../stage/flying';
import { omen, warn } from '../stage/omens';
import type { Scene } from '../stage/scene';
import { zone } from '../stage/surfaces';
import { make } from './act';

interface Seen { what: string; args: unknown[] }
/** A picture that only writes down what it is asked to draw. */
function paper(rich = true, calm = false) {
  const seen: Seen[] = [];
  const pen = (path: string): unknown =>
    new Proxy(() => 0, {
      get: (_t, k) => (k === 'few' ? (v: number) => v : k === 'caps' ? { puffs: 4, flames: 6 } : k === Symbol.toPrimitive ? () => 0 : pen(path ? `${path}.${String(k)}` : String(k))),
      apply: (_t, _s, args: unknown[]) => void seen.push({ what: path, args }),
    });
  const r = make('warrior');
  const n = { fx: pen(''), stage: { lamp: () => 0, put: () => true, need: () => Promise.resolve() }, r, clock: 3, time: 3, dt: 0.016, alpha: 1, tick: true, calm, rich, above: 0, me: 0, top: -1, eye: { x: 0, y: 2, z: 0 }, under: () => 0, near: () => true, flash: () => 0, quake: () => 0 } as unknown as Scene;
  return { n, r, seen, flat: () => seen.filter((s) => s.what === 'mark').map((s) => s.args[0] as number) };
}
const finite = (seen: readonly Seen[]): boolean => seen.every((s) => s.args.every((a) => typeof a !== 'number' || Number.isFinite(a)));

describe('what a blow looks like before it comes', () => {
  it('every blow of every kind shows something while it is drawn back', () => {
    for (const kind of KINDS)
      FOES[kind].blows.forEach((b, mode) => {
        // To step aside harms nobody. A crawler has always shown it with its body alone.
        if (b.does === 'step' || kind === 'crawler') return;
        const { n, r, seen } = paper();
        const f = r.spawn(kind, r.heroes[0]!.x + 4, 0, r.heroes[0]!.z)!;
        Object.assign(f, { act: 'wind', mode, t: b.wind * 0.6, long: b.wind, yaw: Math.PI });
        warn(n, f, f.x, f.y, f.z);
        expect(seen.length, `${kind} ${mode} ${b.does}`).toBeGreaterThan(0);
        expect(finite(seen), `${kind} ${mode}`).toBe(true);
      });
  });
  it('what helps the dead is never red', () => {
    const { n, r, seen } = paper();
    const f = r.spawn('censer', r.heroes[0]!.x + 6, 0, r.heroes[0]!.z)!;
    const mode = FOES.censer.blows.findIndex((b) => b.does === 'mend');
    Object.assign(f, { act: 'wind', mode, t: 0.5, long: 1 });
    expect(announce(n, f, FOES.censer.blows[mode]!, f.x, f.y, f.z, 0.5)).toBe(true);
    for (const s of seen.filter((q) => q.what === 'mark')) expect((s.args[5] as number[])[1]).toBeGreaterThan(0.6);
  });
  it('the line of the roots ends at whoever stands on it', () => {
    const { n, r, seen } = paper();
    const h = r.heroes[0]!;
    const f = r.spawn('thorn', h.x + 8, 0, h.z)!;
    Object.assign(f, { act: 'wind', mode: 1, t: 0.5, long: 0.9, yaw: Math.PI });
    warn(n, f, f.x, f.y, f.z);
    const lane = seen.find((s) => s.what === 'mark' && s.args[0] === MARK.lane)!;
    expect((lane.args[4] as number) * 2).toBeCloseTo(8, 0);
  });
});

describe('what comes with the habits', () => {
  it('a chain that is out, a shell that somebody else holds, and a hump over whoever is under the ground', () => {
    const { n, r, seen } = paper();
    const h = r.heroes[0]!;
    const d = r.spawn('drowned', h.x + 6, 0, h.z)!;
    Object.assign(d, { act: 'hit', mode: 1, t: 0.2, long: 0.45, yaw: Math.PI });
    // The model of the anchor, and splinters as long as it is not here.
    const put: unknown[][] = [];
    const stage = (here: boolean) => ({ ...n.stage, put: (...a: unknown[]) => put.push(a) > 0 && here });
    carried({ ...n, stage: stage(true) } as unknown as Scene, d, d.x, d.y, d.z);
    expect(put.map((q) => q[0])).toEqual(['flung']);
    for (const m of Object.values(put[0]![1] as Record<string, number[]>)) for (const v of m) expect(Number.isFinite(v)).toBe(true);
    expect(seen.some((s) => s.what === 'mark' && s.args[0] === MARK.lane)).toBe(true);
    expect(seen.filter((s) => s.what === 'shard').length).toBe(0);
    carried({ ...n, stage: stage(false) } as unknown as Scene, d, d.x, d.y, d.z);
    expect(seen.filter((s) => s.what === 'shard').length).toBeGreaterThan(10);
    seen.length = 0;
    const c = r.spawn('censer', h.x + 9, 0, h.z)!;
    const b = r.spawn('bones', h.x + 5, 0, h.z)!;
    c.act = 'walk';
    Object.assign(b, { act: 'walk', veil: 20, veiler: c.id });
    r.step(1 / 60, {});
    carried(n, b, b.x, b.y, b.z);
    expect(seen.some((s) => s.what === 'veils.dome')).toBe(true);
    expect(seen.some((s) => s.what === 'stretch')).toBe(true);
    seen.length = 0;
    const u = r.spawn('serpent', h.x + 7, 0, h.z)!;
    Object.assign(u, { act: 'dive', t: 0.4, long: 1.2 });
    carried(n, u, u.x, u.y, u.z);
    expect(seen.filter((s) => s.what === 'block').length).toBeGreaterThan(4);
    expect(finite(seen)).toBe(true);
  });
  it('omens of every shape can be drawn at every moment', () => {
    const { n, r, seen } = paper();
    const base: Omen = { id: 5, shape: 'disc', hue: 'arcane', x: 8, y: 0, z: 8, r: 3, t: 0, long: 0.6, fast: 13, dmg: 1, push: 0, up: 0, yaw: 0.4, half: 0.7, leaves: null, by: -1, tied: false, met: [] };
    for (const shape of ['disc', 'wave', 'line', 'spot'] as const)
      for (const leaves of [null, 'root', 'web', 'spore'] as const)
        for (const t of [0, 0.3, 0.6, 0.8]) {
          seen.length = 0;
          omen(n, { ...base, shape, leaves, t });
          if (t < 0.6) expect(seen.length, `${shape} ${t}`).toBeGreaterThan(0);
          expect(finite(seen)).toBe(true);
        }
    r.shots.length = 0;
  });
  it('webs and roots lie on the ground, and every shot of the dead has a colour', () => {
    const { n, seen, flat } = paper();
    for (const kind of ['web', 'root'] as ZoneKind[]) {
      seen.length = 0;
      const z = { id: 3, kind, x: 4, y: 0, z: 4, r: 1.6, t: 0.2, long: 4, dmg: 0, by: -1, more: 0, met: [] };
      zone(n, z as never);
      laid(n, z as never);
      expect(seen.length).toBeGreaterThan(1);
      if (kind === 'web') expect(flat()).toContain(MARK.web);
    }
    const fire = String(shotHue({ look: 'fireball' as Look, by: -1, brew: null }));
    for (const look of ['web', 'venom', 'glass', 'spear', 'rock'] as Look[]) expect(String(shotHue({ look, by: -1, brew: null })), look).not.toBe(fire);
  });
  it('a shield that holds throws sparks, and no light with calm', () => {
    const block: Extract<News, { e: 'block' }> = { e: 'block', id: 1, x: 1, y: 1, z: 1, dx: 1, dz: 0, down: false };
    const [a, b] = [paper(), paper(true, true)];
    blocked(a.n, block);
    blocked(b.n, block);
    expect(a.seen.some((s) => s.what === 'spray')).toBe(true);
    expect(a.seen.some((s) => s.what === 'mote')).toBe(true);
    expect(b.seen.some((s) => s.what === 'mote')).toBe(false);
  });
});
