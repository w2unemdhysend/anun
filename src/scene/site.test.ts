import { Color, Mesh, Object3D, Scene, ShaderMaterial, Vector2, type DataTexture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FRESH, pick, planOf } from '../perf/tiers';
import { BOARD } from './boards';
import { Diorama } from './diorama';
import { Scenery } from './scenery';
import { scrap, sweep } from './scrap';
import { Sites } from './site';
import { Shelf } from './textures';

const site = (key: string) => ({ key, dispose: vi.fn() });

describe('arenas that are kept', () => {
  it('lets go of the one seen longest ago, never of the one on stage', () => {
    const sites = new Sites<ReturnType<typeof site>>();
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(site) as [ReturnType<typeof site>, ReturnType<typeof site>, ReturnType<typeof site>, ReturnType<typeof site>];
    for (const s of [a, b, c, d]) sites.add(s);
    expect(sites.get('b')).toBe(b);
    sites.trim(2, [a]);
    expect([a, b, c, d].map((s) => s.dispose.mock.calls.length)).toEqual([0, 0, 1, 1]);
    expect(sites.all).toEqual([a, b]);
    sites.trim(1, [a, b]);
    expect(sites.all).toEqual([a, b]);
  });
});

describe('an arena somebody only pointed at', () => {
  it('goes before the one they came from', () => {
    const sites = new Sites<ReturnType<typeof site> & { seen?: boolean }>();
    const [came, stage, one, two] = [{ ...site('came'), seen: true }, { ...site('stage'), seen: true }, site('one'), site('two')];
    for (const s of [came, stage, one, two]) sites.add(s);
    sites.trim(3, [stage, two]);
    expect(sites.all).toEqual([came, stage, two]);
  });
});

describe('what has been replaced', () => {
  it('stays until the sweep and goes only once', () => {
    const drop = vi.fn();
    scrap(drop);
    expect(drop).not.toHaveBeenCalled();
    sweep();
    sweep();
    expect(drop).toHaveBeenCalledTimes(1);
  });
});

const meshes = (root: Object3D): Mesh[] => {
  const all: Mesh[] = [];
  root.traverse((o) => o instanceof Mesh && all.push(o));
  return all;
};

describe('a table that changes its size', () => {
  it('keeps the painted walls and only bends them anew', async () => {
    const root = new Scene();
    const scenery = new Scenery(root);
    const build = (x: number, z: number) => void scenery.build('tavern', { x, z }, 2, true, '#070302', '#42230f');
    build(6, 4);
    await vi.waitFor(() => expect(meshes(root).length).toBeGreaterThan(2), 8000);
    const before = meshes(root).map((m) => ({ material: m.material, geometry: m.geometry, map: (m.material as ShaderMaterial).uniforms.uMap!.value as DataTexture }));
    build(7, 4.5);
    const after = meshes(root);
    expect(after).toHaveLength(before.length);
    after.forEach((m, i) => {
      expect(m.material).toBe(before[i]!.material);
      expect((m.material as ShaderMaterial).uniforms.uMap!.value).toBe(before[i]!.map);
      expect(m.geometry).not.toBe(before[i]!.geometry);
    });
  }, 10000);

  it('keeps the shaders of its rail and floor until the new ones have been prepared', () => {
    const root = new Scene();
    const diorama = new Diorama(root);
    const plan = planOf(pick(FRESH, 'low'), 'high');
    const kit = { plan, shelf: new Shelf({ load: () => new Promise(() => {}), paint: (() => ({})) as never }), room: null, uniforms: { uExtent: { value: new Vector2(6, 4) }, bLine: { value: new Color() } } };
    diorama.build(BOARD.tavern, 'tavern', { x: 6, z: 4 }, kit, []);
    const gone = vi.fn();
    const old = meshes(root);
    for (const m of old) (m.material as ShaderMaterial).addEventListener('dispose', gone);
    diorama.build(BOARD.tavern, 'tavern', { x: 7, z: 4.5 }, kit, []);
    expect(meshes(root).length).toBe(old.length);
    expect(meshes(root)).not.toContain(old[0]);
    expect(gone).not.toHaveBeenCalled();
    sweep();
    expect(gone).toHaveBeenCalled();
  });
});
