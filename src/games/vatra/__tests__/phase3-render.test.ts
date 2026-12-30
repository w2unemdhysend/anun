import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { BoxGeometry, InstancedMesh, Matrix4, Mesh, OrthographicCamera, PerspectiveCamera, ShaderMaterial, Texture, type WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Eye, ISO } from '../camera/eye';
import { Spring, TURN } from '../camera/spring';
import { dig } from '../world/dig';
import { BIOMES, type Place } from '../world/plan';
import { CameraMask, viewOf, voidOf } from '../rendering/cameraMask';
import { LIGHT } from '../rendering/light';
import { Sieve } from '../rendering/sieve';
import { features, GRADES } from '../rendering/tiers';
import { shared } from '../rendering/shared';
import { COLOURED, kindsOf, Store } from '../rendering/store';
import { LAY } from '../rendering/surface';
import * as POST from '../rendering/post';
import { LOOKS } from '../stage/looks';
import { Masses, type Mass } from '../stage/relief/mass';
import { Skies } from '../stage/skies';
import { TIERS } from '../../../perf/tiers';

const lum = (c: readonly number[]): number => c[0]! * 0.3 + c[1]! * 0.56 + c[2]! * 0.14;

describe('what every tier gets', () => {
  it('ultra has everything', () => {
    expect(features('ultra')).toEqual({ depthful: true, occlusion: 'full', shadows: 4096, fires: true, surroundings: true, bounce: 3, mirrors: true, shafts: true, bloom: true, contact: true, post: true, liquids: 'full', decals: 'full' });
  });
  it('high: smaller shadows, light occlusion, no shafts and no depth in joints', () => {
    expect(features('high')).toMatchObject({ depthful: false, occlusion: 'light', shadows: 2048, fires: false, surroundings: true, shafts: false, bloom: true, contact: true });
  });
  it('balanced: honest surfaces and mirrored surroundings, contact shadows, nothing done to the finished picture', () => {
    expect(features('balanced')).toMatchObject({ occlusion: 'none', shadows: 0, surroundings: true, shafts: false, bloom: false, contact: true, post: false });
  });
  it('low and lite have none of what is dear', () => {
    for (const t of ['low', 'lite'] as const) expect(features(t)).toMatchObject({ depthful: false, occlusion: 'none', shadows: 0, fires: false, surroundings: false, shafts: false, bloom: false, contact: false, post: false });
  });
  it('no tier has less than the one below it', () => {
    const order = TIERS.map((t) => GRADES[t]).sort((a, b) => a.far - b.far);
    for (let i = 1; i < order.length; i++) for (const k of ['detail', 'tex', 'lamps', 'shadow', 'ao', 'pool', 'air', 'waves', 'much'] as const) expect(order[i]![k], k).toBeGreaterThanOrEqual(order[i - 1]![k]);
  });
});

describe('from one camera to the other', () => {
  const run = (s: Spring, to: number, seconds: number, step = 1 / 120): void => {
    for (let t = 0; t < seconds; t += step) s.step(to, step);
  };
  it('takes about 0.42 seconds and ends exactly there', () => {
    const s = new Spring(1);
    run(s, 0, TURN);
    expect(s.x).toBeLessThan(0.03);
    run(s, 0, 0.25);
    expect(s.x).toBe(0);
    expect(TURN).toBeCloseTo(0.42);
  });
  it('never goes too far, however slow the frames are', () => {
    for (const step of [1 / 240, 1 / 60, 1 / 20, 0.1]) {
      const s = new Spring(0);
      for (let t = 0; t < 1.5; t += step) {
        s.step(1, step);
        expect(s.x).toBeLessThanOrEqual(1 + 1e-9);
      }
      expect(s.x).toBe(1);
    }
  });
  it('is at the same place after the same time, with few frames or many', () => {
    const [a, b] = [new Spring(0), new Spring(0)];
    for (let i = 0; i < 4; i++) a.step(1, 0.05);
    for (let i = 0; i < 20; i++) b.step(1, 0.01);
    expect(a.x).toBeCloseTo(b.x, 6);
  });
  it('turns round in the middle without a jump of place or speed', () => {
    const s = new Spring(1);
    run(s, 0, 0.15);
    const [x, v] = [s.x, s.v];
    s.step(1, 0.001);
    expect(Math.abs(s.x - x)).toBeLessThan(0.01);
    expect(Math.abs(s.v - v)).toBeLessThan(0.3);
    run(s, 1, 0.8);
    expect(s.x).toBe(1);
  });
  it('the eye itself never jumps, even when one presses again and again', () => {
    const p = dig({ biome: 'crypts', tier: 1, seed: 5 });
    const eye = new Eye();
    const h = { ...p.start, yaw: 1, vx: 0, vz: 0, fast: false };
    const aim = { x: h.x + 3, y: h.y, z: h.z };
    for (let i = 0; i < 60; i++) eye.update(p, h, aim, 1 / 60, { calm: true, wide: 1.78 });
    let was = { ...eye.at, ...{ dx: eye.way.x, dy: eye.way.y, dz: eye.way.z, fov: eye.fov } };
    const DT = 1 / 240;
    for (let i = 0; i < 480; i++) {
      if (i % 37 === 5 && i < 300) eye.toggle(i * 0.7);
      eye.update(p, h, aim, DT, { calm: true, wide: 1.78 });
      const now = { ...eye.at, ...{ dx: eye.way.x, dy: eye.way.y, dz: eye.way.z, fov: eye.fov } };
      expect(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z)).toBeLessThan(1.1);
      expect(Math.hypot(now.dx - was.dx, now.dy - was.dy, now.dz - was.dz)).toBeLessThan(0.16);
      expect(Math.abs(now.fov - was.fov)).toBeLessThan(1.2);
      was = now;
    }
  });
  it('shows about 28 metres from above', () => {
    const across = 2 * ISO.far * Math.tan((ISO.fov * Math.PI) / 360) * (16 / 9);
    expect(across).toBeGreaterThan(26.5);
    expect(across).toBeLessThan(30);
  });
  it('moves with the world when the world moves', () => {
    const eye = new Eye();
    const at = { ...eye.at };
    eye.move({ x: 100, y: -4, z: 8 });
    expect([eye.at.x - at.x, eye.at.y - at.y, eye.at.z - at.z]).toEqual([100, -4, 8]);
  });
});

describe('what goes along with the camera', () => {
  const steps = Array.from({ length: 101 }, (_, i) => i / 100);
  it('behind the shoulder nothing is hidden, from above everything beyond the walls is', () => {
    expect(viewOf(0, 60)).toMatchObject({ mask: 0, cutaway: 1, ring: 0, reticle: 1 });
    expect(viewOf(1, 60)).toMatchObject({ mask: 1, cutaway: 0, ring: 1, reticle: 0 });
  });
  it('goes one way only, and without a jump', () => {
    for (const [k, way, most] of [['mask', 1, 0.04], ['cutaway', -1, 0.05], ['ring', 1, 0.06], ['reticle', -1, 0.06], ['near', 1, 0.2], ['far', 1, 1.5], ['span', 1, 0.2]] as const) {
      let was = viewOf(0, 60)[k];
      for (const a of steps.slice(1)) {
        const now = viewOf(a, 60)[k];
        expect((now - was) * way, `${k} at ${a}`).toBeGreaterThanOrEqual(-1e-9);
        expect(Math.abs(now - was), `${k} at ${a}`).toBeLessThan(most);
        was = now;
      }
    }
  });
  it('one of ring and reticle is always to be seen', () => {
    for (const a of steps) expect(viewOf(a, 60).ring + viewOf(a, 60).reticle).toBeGreaterThan(0.6);
  });
  it('vaults have given way before the eye comes to them', () => {
    expect(viewOf(0.7, 60).cutaway).toBeLessThan(0.05);
  });
  it('writes all of it into the shared numbers at once', () => {
    const u = shared(GRADES.low);
    const m = new CameraMask(u, 40);
    m.follow(0.5);
    const v = viewOf(0.5, 40);
    expect(u.uIso!.value).toBe(0.5);
    expect(u.uIsoMaskWeight!.value).toBe(v.mask);
    expect(u.uCutawayAlpha!.value).toBe(v.cutaway);
  });
  it('the dark beyond is #050507 in every land, never quite black', () => {
    for (const b of BIOMES) {
      const c = voidOf(LOOKS[b].gain, LIGHT[b].expose, [0, 0, 0]);
      const seen = filmed(c.map((x, i) => x * 1.85 * LOOKS[b].gain[i]! * LIGHT[b].expose));
      expect(seen[0]).toBeCloseTo(5, 0);
      expect(seen[1]).toBeCloseTo(5, 0);
      expect(seen[2]).toBeCloseTo(7, 0);
    }
  });
});

/** The curve of TONE (stage/glsl.ts), for a colour that has been exposed. */
function filmed(c: number[]): number[] {
  const mul = (m: number[][], v: number[]): number[] => m.map((r) => r.reduce((s, x, i) => s + x * v[i]!, 0));
  const k = 1 + 0.34 * Math.exp(-14 * lum(c));
  const a = mul([[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]], c.map((x) => x * k));
  const b = mul([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]], a.map((x) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081)));
  return b.map((x) => 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055));
}

describe('pictures', () => {
  it('only colours are colours', () => {
    expect([...COLOURED].sort()).toEqual(['albedo', 'emissive']);
  });
  it('small tiers fetch colours only, the others everything a set has', () => {
    expect(Object.keys(kindsOf('moss-rock', 0))).toEqual(['albedo']);
    expect(Object.keys(kindsOf('moss-rock', 2)).sort()).toEqual(['albedo', 'ao', 'height', 'normal', 'roughness']);
    expect(Object.keys(kindsOf('old-gold', 2))).toContain('metallic');
    expect(Object.keys(kindsOf('lava', 1))).toContain('emissive');
    expect(Object.keys(kindsOf('slate-wall', 2))).not.toContain('height');
  });
  it('every ready set a land names lies in public/', () => {
    const have = readdirSync(join(process.cwd(), 'public/textures/vatra'));
    for (const b of BIOMES) for (const s of Object.values(LOOKS[b].skins)) if (typeof s.set === 'string' && s.set) expect(have.includes(s.set), `${b}: ${s.set}`).toBe(true);
  });
});

describe('which way is up', () => {
  /** The sides a picture is laid on, read from the shader itself: for a way in the world, how far one goes in the picture. */
  const sides = [...LAY.matchAll(/return Face\(vec2\(([^)]*)\), .*?vec3\(([^)]*)\), vec3\(([^)]*)\), 1\.0\);/g)].map((m) => {
    const run = (text: string, p: readonly number[], s: number): number[] => (new Function('p', 's', `return [${text}]`) as (p: object, s: number) => number[])({ x: p[0], y: p[1], z: p[2] }, s);
    return { uv: (p: readonly number[], s: number) => run(m[1]!, p, s), T: (s: number) => run(m[2]!, [0, 0, 0], s), B: (s: number) => run(m[3]!, [0, 0, 0], s) };
  });
  it('to the right in the picture is along T, up is along B, on every side', () => {
    expect(sides).toHaveLength(3);
    for (const side of sides) for (const s of [1, -1]) {
      expect(side.uv(side.T(s), s).map((v) => v + 0)).toEqual([1, 0]);
      expect(side.uv(side.B(s), s).map((v) => v + 0)).toEqual([0, 1]);
    }
    // On walls up is up.
    expect([sides[1]!.B(1), sides[2]!.B(1)]).toEqual([[0, 1, 0], [0, 1, 0]]);
  });
  it('pictures of surfaces come in with their lower edge at v = 0, because green is up in all of them', async () => {
    const asked: { url: string; o: ImageBitmapOptions }[] = [];
    vi.stubGlobal('fetch', async (url: string) => ({ ok: true, blob: async () => url }));
    vi.stubGlobal('createImageBitmap', async (url: unknown, o: ImageBitmapOptions) => (asked.push({ url: String(url), o }), { width: 4, height: 4, close: () => undefined }));
    const renderer = { initTexture: () => undefined, capabilities: { getMaxAnisotropy: () => 1 } } as unknown as WebGLRenderer;
    try {
      const store = new Store(renderer, GRADES.low, new BoxGeometry(), {});
      await store.set('slate-wall');
      await store.set('decals');
    } finally {
      vi.unstubAllGlobals();
    }
    const flip = (name: string): unknown => asked.find((q) => q.url.includes(name))?.o.imageOrientation;
    expect(flip('slate-wall/albedo')).toBe('flipY');
    // Those have places of their own.
    expect(flip('decals/')).not.toBe('flipY');
  });
});

describe('light of the lands', () => {
  it('every land has its own', () => {
    for (const b of BIOMES) {
      const l = LIGHT[b];
      expect(Math.max(...l.bounce)).toBeLessThanOrEqual(1);
      expect(l.expose).toBeGreaterThan(0.5);
      expect(l.expose).toBeLessThan(2.5);
    }
  });
  it('comes back red from basalt, cold from slate, green in the jungle, teal among fungi, like bricks in the dunes', () => {
    const [r, g, b] = [0, 1, 2];
    const of = (land: keyof typeof LIGHT): readonly number[] => LIGHT[land].bounce;
    expect(of('catacombs')[r]! / of('catacombs')[b]!).toBeGreaterThan(2);
    expect(of('crypts')[b]!).toBeGreaterThan(of('crypts')[r]!);
    expect(of('jungle')[g]!).toBeGreaterThan(Math.max(of('jungle')[r]!, of('jungle')[b]!));
    expect(Math.min(of('fungal')[g]!, of('fungal')[b]!)).toBeGreaterThan(of('fungal')[r]! * 1.5);
    expect(of('dunes')[r]! / of('dunes')[b]!).toBeGreaterThan(2);
  });
});

describe('shaders', () => {
  /** Every uniform the text declares, without those that only the card knows. */
  const named = (text: string): string[] => [...text.matchAll(/^\s*uniform\s+(?:highp\s+|lowp\s+|mediump\s+)?\w+\s+([^;]+);/gm)].flatMap((m) => m[1]!.split(',').map((n) => n.trim().replace(/\[.*/, '')));
  it('everything all shaders share is there', async () => {
    const { WORLD } = await import('../stage/glsl');
    const u = shared(GRADES.ultra);
    const { MAGMA } = await import('../stage/glsl-liquid');
    const ofOthers = new Set(named(MAGMA));
    for (const n of named(WORLD)) if (!ofOthers.has(n)) expect(u, n).toHaveProperty(n);
  });
  it('nothing in the last passes is asked for that the pipeline does not give', () => {
    const text = readFileSync(join(__dirname, '../rendering/pipeline.ts'), 'utf8');
    for (const p of Object.values(POST)) {
      const code = typeof p.fragment === 'string' ? p.fragment : (p.fragment as (...a: string[]) => string)('', '');
      for (const n of named(code)) expect(text, n).toContain(n);
    }
  });
});

describe('patches of ground', () => {
  it('small ones are put together with their neighbours, and nothing gets lost', () => {
    const masses = new Masses();
    const patch = (x: number, z: number, many: number, zone: 0 | 1 = 0, high = false): void => {
      const m = masses.at(x, z, zone, high);
      for (let i = 0; i < many; i++) m.t(m.v(x, i, z, 0, 1, 0, 1), m.v(x + 1, i, z, 0, 1, 0, 1), m.v(x, i, z + 1, 0, 1, 0, 1));
    };
    patch(5, 5, 10);
    patch(25, 5, 700);
    patch(5, 25, 3);
    patch(5, 5, 20, 0, true);
    patch(5, 5, 20, 1);
    patch(25, 25, 5000);
    patch(45, 5, 8);
    const all = masses.joined();
    const told = all.map((m) => `${m.zone}${m.high ? 'h' : ''} ${m.m / 3}`).sort();
    // The large one stays by itself, other land and other height never mix, and the one 40 metres away is not a neighbour.
    expect(told).toEqual(['0 5000', '0 713', '0 8', '0h 20', '1 20']);
    const sum = (list: Iterable<Mass>, f: (m: Mass) => number): number => [...list].reduce((n, m) => n + f(m), 0);
    const place = (m: Mass): number => { let s = 0; for (let i = 0; i < m.m; i++) s += m.pos[m.idx[i]! * 3]! + 7 * m.pos[m.idx[i]! * 3 + 1]! + 31 * m.pos[m.idx[i]! * 3 + 2]!; return s; };
    expect(sum(all, (m) => m.n)).toBe(sum(masses.all.values(), (m) => m.n));
    expect(sum(all, place)).toBeCloseTo(sum(masses.all.values(), place), 3);
  });
});

describe('what no camera sees is not drawn', () => {
  const paint = (...names: string[]) => new ShaderMaterial({ defines: Object.fromEntries(names.map((n) => [n, 1])) });
  const pieces = (at: readonly (readonly [number, number, number])[], m = paint(), size = 1) => {
    const q = new InstancedMesh(new BoxGeometry(size, size, size), m, at.length);
    at.forEach(([x, y, z], n) => q.setMatrixAt(n, new Matrix4().makeTranslation(x, y, z)));
    return q;
  };
  /** Stands in the middle and looks along -z. */
  const eye = () => {
    const c = new PerspectiveCamera(60, 1, 0.1, 40);
    c.updateMatrixWorld();
    const s = new Sieve();
    s.aim(c);
    return s;
  };

  it('all pieces behind the eye, beside it or too far away: gone', () => {
    const s = eye();
    expect(s.keeps(pieces([[0, 0, 12], [3, 0, 30]]))).toBe(false);
    expect(s.keeps(pieces([[-40, 0, -10], [40, 0, -10]]))).toBe(false);
    expect(s.keeps(pieces([[0, 0, -60]]))).toBe(false);
  });
  it('one piece in sight is enough, and so is the corner of a large one', () => {
    const s = eye();
    expect(s.keeps(pieces([[0, 0, 12], [0, 0, -10]]))).toBe(true);
    expect(s.keeps(pieces([[0, 0, 5]], paint(), 12))).toBe(true);
  });
  it('only what is counted matters', () => {
    const q = pieces([[0, 0, 12], [0, 0, -10]]);
    q.count = 1;
    expect(eye().keeps(q)).toBe(false);
    q.count = 0;
    expect(eye().keeps(q)).toBe(false);
  });
  it('ground and its edges keep their heights elsewhere, tall pieces grow: these are never lost by their height', () => {
    const c = new PerspectiveCamera(40, 1, 0.1, 40);
    c.position.y = 20;
    c.updateMatrixWorld();
    const s = new Sieve();
    s.aim(c);
    expect(s.keeps(pieces([[0, 0, -12]]))).toBe(false);
    for (const name of ['BANK', 'SKIRT', 'TALL']) expect(s.keeps(pieces([[0, 0, -12]], paint(name)))).toBe(true);
    expect(s.keeps(pieces([[0, 0, 12]], paint('BANK')))).toBe(false);
  });
  it('things that are not made of pieces are left alone', () => {
    expect(eye().keeps(new Mesh(new BoxGeometry(1, 1, 1)).translateZ(30))).toBe(true);
  });
  it('works for the sun, too, whose eye has parallel sides', () => {
    const c = new OrthographicCamera(-10, 10, 10, -10, 1, 60);
    c.position.set(0, 40, 0);
    c.up.set(0, 0, 1);
    c.lookAt(0, 0, 0);
    c.updateMatrixWorld();
    const s = new Sieve();
    s.aim(c);
    expect(s.keeps(pieces([[4, 0, 4]]))).toBe(true);
    expect(s.keeps(pieces([[30, 0, 4]]))).toBe(false);
  });
});

describe('the clouds over a land', () => {
  const place = { w: 4, d: 4, kind: new Uint8Array(16), level: new Uint8Array(16) } as unknown as Place;
  it('are there from the first picture on when the loading screen has waited for them', async () => {
    const asked: string[] = [];
    const s = new Skies(true, (url) => (asked.push(url), Promise.resolve(new Texture())));
    await s.come(['canals', 'crypts']);
    s.enter(['canals', 'crypts'], 0, place, true);
    expect(s.uniforms.uVault.value).not.toBeNull();
    expect(s.uniforms.uVaultK.value.w).toBe(1);
    expect(asked).toHaveLength(1);
    s.dispose();
  });
  it('do not hold up a land when their picture is missing, nor on a tier without them', async () => {
    const gone = new Skies(true, () => Promise.reject(new Error('404')));
    await gone.come(['canals']);
    gone.enter(['canals', 'canals'], 0, place, true);
    expect(gone.uniforms.uVault.value).toBeNull();
    let asked = 0;
    await new Skies(false, () => (asked++, Promise.resolve(new Texture()))).come(['canals']);
    expect(asked).toBe(0);
  });
});
