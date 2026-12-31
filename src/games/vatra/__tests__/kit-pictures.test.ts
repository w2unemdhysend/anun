import { BoxGeometry, Mesh, Object3D, type Texture } from 'three';
import { expect, it, vi } from 'vitest';
import '../art/dress';
import { fetchScans, scanReady } from '../art/scans';
import { LOADERS, SHAPES } from '../rendering/builders';
import type { Store } from '../rendering/store';
import { GRADES } from '../rendering/tiers';


vi.mock('../art/models', () => ({
  Models: class { load = async () => {}; lods = () => null; },
  rawModel: async () => {
    const m = new Mesh(new BoxGeometry());
    m.name = 'lod0';
    return new Object3D().add(m);
  },
}));

/** A stage may still load the next land when another one, with other pictures, has already taken over. */
it('gives every stage its own pictures of the carved pieces, whoever has loaded last', async () => {
  const store = (name: string, ms: number): Store => ({ picture: async (url: string) => (await new Promise((go) => setTimeout(go, ms)), { name, url } as unknown as Texture) }) as unknown as Store;
  const [old, now] = [store('old', 30), store('now', 1)];
  const load = (s: Store) => Promise.all(LOADERS.map((job) => job({ lands: ['crypts'], place: undefined, grade: GRADES.high, store: s, beside: async () => undefined as never })));
  await Promise.all([load(old), load(now)]);
  for (const [s, name] of [[old, 'old'], [now, 'now']] as const) expect(SHAPES.maps('k-column', s), name).toMatchObject({ n: { name }, o: { name } });
  expect(SHAPES.maps('k-column', store('new', 1))).toBeNull();
});

it('lays a scan only where its pictures lie on the card of that very stage', async () => {
  const store = (): Store => ({ picture: async () => ({}) as Texture, once: (_: string, job: () => Promise<unknown>) => job() }) as unknown as Store;
  const [old, now] = [store(), store()];
  const id = 'cliff-blocks';
  await fetchScans([id], old, 2);
  expect([scanReady(id, old), scanReady(id, now)]).toEqual([true, false]);
  await fetchScans([id], now, 2);
  expect([scanReady(id, old), scanReady(id, now)]).toEqual([true, true]);
});
