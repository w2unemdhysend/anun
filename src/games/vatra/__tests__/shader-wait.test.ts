import { BufferGeometry, DoubleSide, FrontSide, Mesh, Object3D, Scene, ShaderMaterial, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import '../stage/stage';
import { bothSides, Materials } from '../rendering/pbrMaterials';
import { Scenery, type Tools } from '../rendering/scenery';
import { shared } from '../rendering/shared';
import { drain } from '../rendering/slices';
import { GRADES, type Grade } from '../rendering/tiers';
import { Translator } from '../rendering/translate';
import { AFAR } from '../stage/glsl-afar';
import { HEAVEN } from '../stage/glsl-air';
import { ABYSS, LAVA } from '../stage/glsl-lava';
import { LOOKS } from '../stage/looks';
import { swatches } from '../stage/swatches';
import { dig } from '../world/dig';
import { Works } from '../world/lodStreaming';
import { BIOMES, type BiomeId } from '../world/plan';

/**
 * Some browsers cannot translate shaders beside the page. The first one that is used there stops all of the browser until everything that was asked for is done:
 * on the page of cards that was twenty seconds at a time.
 */
describe('a browser that cannot translate beside the page', () => {
  /** A card that takes `each` milliseconds for a new shader, and says in which order it was asked and waited for. */
  const card = (has: boolean, each = 400) => {
    const said: string[] = [];
    let clock = 0;
    const of = new Map<object, { name: string; done: boolean }>();
    const renderer = {
      extensions: { has: (name: string) => has && name === 'KHR_parallel_shader_compile' },
      setRenderTarget: () => {},
      compileAsync: (q: Mesh) => {
        const m = q.material as ShaderMaterial;
        if (!of.has(m)) of.set(m, { name: m.name, done: false });
        said.push(`ask ${m.name}`);
        expect(q.children.length).toBe(0);
        return Promise.resolve();
      },
      properties: { get: (m: object) => ({ currentProgram: of.has(m) ? { getUniforms: () => { const p = of.get(m)!; if (!p.done) clock += each; p.done = true; said.push(`wait ${p.name}`); } } : undefined }) },
    };
    return { said, now: () => clock, t: new Translator(renderer as never, () => clock) };
  };
  const scene = (...names: string[]): Object3D => {
    const root = new Object3D();
    for (const name of names) root.add(new Mesh(new BufferGeometry(), Object.assign(new ShaderMaterial(), { name })));
    return root;
  };
  const eye = new Object3D() as never;

  it('is given one shader at a time, and gets a picture after each', () => {
    const { said, now, t } = card(false);
    const works = new Works(now);
    const share: number[] = [];
    void works.add(t.all([{ root: scene('a', 'b', 'c'), into: null, eye, scene: new Scene() }], { gone: () => false, told: (k) => share.push(k), long: () => works.enough() }));
    works.turn(10_000);
    expect(said).toEqual(['ask a', 'wait a']);
    works.turn(10_000);
    expect(said).toEqual(['ask a', 'wait a', 'ask b', 'wait b']);
    while (works.busy) works.turn(10_000);
    expect(said.length).toBe(6);
    expect(share).toEqual([1 / 3, 2 / 3, 1]);
  });
  it('is not kept waiting for those it has already', () => {
    const { said, now, t } = card(false, 0);
    const works = new Works(now);
    void works.add(t.all([{ root: scene('a', 'b', 'c'), into: null, eye, scene: new Scene() }], { gone: () => false, long: () => works.enough() }));
    works.turn(10_000);
    expect(said.length).toBe(6);
  });
  it('and all others are asked for everything at once', () => {
    const { said, now, t } = card(true);
    const works = new Works(now);
    void works.add(t.all([{ root: scene('a', 'b', 'c'), into: null, eye, scene: new Scene() }], { gone: () => false, long: () => works.enough() }));
    works.turn(10_000);
    expect(said).toEqual(['ask a', 'ask b', 'ask c']);
  });
});

describe('the sides of a thing', () => {
  const code = { vertex: 'void main() {}', fragment: 'void main() {}' };
  it('are no reason for another shader, and the card is told of them where it draws', () => {
    const paint = new Materials(GRADES.high, {});
    const [one, both] = [paint.lit(code), paint.lit(code, {}, [], { side: DoubleSide })];
    const said: string[] = [];
    const state = { setMaterial: () => void said.push('one side'), disable: (what: number) => void said.push(what === 0x0b44 ? 'both' : '?') };
    bothSides({ state } as never);
    const drawn = (m: ShaderMaterial): string => {
      said.length = 0;
      (state.setMaterial as (m: ShaderMaterial, turned: boolean) => void)(m, false);
      return said.join();
    };
    expect([one, both].map(drawn)).toEqual(['one side', 'one side,both']);
    expect([one, both].map((m) => m.side)).toEqual([FrontSide, FrontSide]);
    expect(paint.kindOf(one)).toBe(paint.kindOf(both));
  });
});

describe('what the lands are made of', () => {
  const picture = (): Texture => Object.assign(new Texture(), { userData: { size: 512 } });
  const maps = () => ({ uC: picture(), uN: picture(), uE: picture(), uO: picture() });
  const store = { hold: () => {}, ready: maps, stack: picture, skin: (land: BiomeId, slot: string) => ({ maps: maps(), skin: (LOOKS[land].skins as Record<string, object>)[slot] ?? Object.values(LOOKS[land].skins)[0] }) };
  const missing = (grade: Grade, lands: readonly BiomeId[]): string[] => {
    const uniforms = shared(grade);
    const paint = new Materials(grade, uniforms);
    const known = new Set(swatches(paint).map(({ m }) => paint.kindOf(m)));
    const out: string[] = [];
    for (const biome of lands) {
      const s = new Scenery(dig({ biome, tier: 3, seed: 7 }), 1, { renderer: null, grade, store, paint, uniforms, times: {}, surroundings: null, shown: () => [] } as unknown as Tools);
      drain(s.build());
      drain(s.finish());
      for (const m of s.materials) if (!known.has(paint.kindOf(m))) out.push(`${biome}: ${paint.kindOf(m)}`);
      s.dispose();
    }
    return [...new Set(out)];
  };
  it('is there from every side: nobody looks through a roof from below, or through a floor from under it', () => {
    // The far land is one skin over the world, and lava, fog and water lie at the bottom of something.
    const skins = [AFAR, LAVA, ABYSS, HEAVEN].map((q) => q.vertex);
    const thin: string[] = [];
    for (const biome of BIOMES) {
      const uniforms = shared(GRADES.high);
      const s = new Scenery(dig({ biome, tier: 3, seed: 7 }), 1, { renderer: null, grade: GRADES.high, store, paint: new Materials(GRADES.high, uniforms), uniforms, times: {}, surroundings: null, shown: () => [] } as unknown as Tools);
      drain(s.build());
      drain(s.finish());
      s.root.traverse((q) => {
        const m = (q as Mesh).material as ShaderMaterial | undefined;
        if (!m || m.transparent || m.depthWrite === false || m.userData.both || skins.some((v) => m.vertexShader.endsWith(v))) return;
        thin.push(`${biome}: ${q.name || Object.keys(m.defines).join(' ')}`);
      });
      s.dispose();
    }
    expect([...new Set(thin)]).toEqual([]);
  });
  it('is known before the first of them comes, for all fourteen', () => expect(missing(GRADES.high, BIOMES)).toEqual([]));
  it('is known on strong and on weak machines', () => {
    expect(missing(GRADES.ultra, ['astral', 'coast', 'crypts'])).toEqual([]);
    expect(missing(GRADES.balanced, ['astral', 'coast', 'crypts'])).toEqual([]);
    expect(missing(GRADES.lite, ['astral', 'coast', 'crypts'])).toEqual([]);
  });
});
