import { Data3DTexture, DataTexture, FloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, RedFormat, RepeatWrapping, Vector2, Vector3, Vector4, type BufferGeometry, type IUniform, type Material } from 'three';
import { FAR, RAYS } from '../world/sight';
import type { Grade } from './tiers';

export type Uniforms = Record<string, IUniform>;

/** Round pools the water knows at once. */
export const POOLS = 8;
/** Gates between two lands the sky knows. */
export const GATES = 4;
/** Holes in vaults that are near enough to be lit and rained through. */
export const WELLS = 4;

/** Numbers and pictures that every shader reads. There is one set of them: a place that is put on the screen writes its own into it. */
export function shared(g: Grade): Uniforms {
  const v3 = () => ({ value: new Vector3() });
  const four = (n: number) => ({ value: Array.from({ length: n }, () => new Vector4()) });
  const two = () => ({ value: [new Vector3(), new Vector3()] });
  // The sky and the air before it are painted with the same five numbers. The air has them under one name, for shaders that know nothing of a sky.
  const [uHorizon, uZenith, uNadir, uSunAt, uSunC] = [v3(), v3(), v3(), { value: new Vector3(0, 1, 0) }, v3()];
  return {
    uAirs: { value: [uHorizon.value, uZenith.value, uNadir.value, uSunAt.value, uSunC.value] }, uSkied: { value: new Vector4(0, 0, 60, 0.012) }, uCast: v3(), uReal: { value: 0 }, uCalm: { value: 0 }, uOuter: { value: 0 },
    uFalls: { value: new Vector4() }, uRoofless: { value: new Vector2(1, 1) }, uFlash: { value: 0 }, uWells: four(WELLS), uWellTops: { value: new Vector4() }, uWellDay: v3(), uWellSun: v3(), uWellWay: { value: new Vector3(0, 1, 0) }, uBeams: { value: new Vector3(1, 1, 1) },
    uTime: { value: 0 }, uWorld: { value: 0 }, uIso: { value: 1 }, uIsoMaskWeight: { value: 1 }, uCutawayAlpha: { value: 0 }, uVoid: v3(), uLook: { value: looks() }, uLookAt: { value: new Vector2() }, uHatch: { value: 0.2 }, uEye: v3(), uHero: v3(), uRight: v3(), uUp: v3(),
    uSky: two(), uEarth: two(), uSide: two(), uSunWay: two(), uSunHue: two(), uDark: four(2), uMix: { value: 0 }, uAir: { value: new Vector4(4, 1.6, 0, 0) }, uMist: { value: new Vector4() }, uMistAt: { value: new Vector2(0, 1) }, uGlare: v3(), uGlareWay: { value: new Vector3(0, 1, 0) },
    uLight: { value: null }, uWays: { value: null }, uPlace: { value: null }, uField: { value: new Vector4() }, uLampAt: four(g.lamps), uLampC: four(g.lamps), uShade: { value: null }, uShadeM: { value: new Matrix4() }, uShadeK: { value: new Vector2(1, 0) }, uShadeS: { value: new Vector2(0.002, 0.0009) }, uShadeR: { value: 1 }, uFireAt: { value: new Vector4() }, uFireK: { value: new Vector4() },
    uEnv: { value: null }, uEnvK: { value: new Vector4(0, 0, 1, 1) }, uWet: { value: new Vector4() }, uPolish: { value: new Vector2() }, uFine: { value: g.detail > 1 ? fine() : null }, uExpose: { value: 1 }, uSeen: { value: 0.6 }, uCrisp: { value: 0.05 },
    uRelief: { value: null }, uReliefK: { value: new Vector4(1, 1, 0.5, 0) },
    uDepth: { value: null }, uDepthK: { value: new Vector4(0.1, 90, 1, 1) }, uBehind: { value: null },
    uGrain: { value: grain() }, uLifted: v3(), uGain: { value: new Vector3(1, 1, 1) }, uColour: { value: 1 },
    uZenith, uHorizon, uNadir, uClouds: { value: new Vector4() }, uHeaven: { value: new Vector4() }, uSunAt, uSunC, uWind: { value: new Vector4() }, uKind: { value: 0 }, uAirHue: { value: new Vector4() }, uPool: four(POOLS), uGates: four(GATES), uWidth: { value: new Vector4() }, uShut: { value: new Vector4(0, 0, 0, -1) }, uSafe: { value: new Vector4(0, 0, 9, 0) },
  };
}

/** How far one sees to all sides (world/sight.ts), as one over metres. */
function looks(): DataTexture {
  const map = new DataTexture(new Float32Array(RAYS).fill(1 / FAR), RAYS, 1, RedFormat, FloatType);
  map.minFilter = map.magFilter = NearestFilter;
  map.needsUpdate = true;
  return map;
}

/** The grain of stone from close by, one tile of a few hands' width: slopes in red and green, holes in blue, how rough in alpha. */
function fine(): DataTexture {
  const n = 256;
  let q = 40961;
  const next = (): number => (q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const high = new Float32Array(n * n);
  // Clouds of four sizes, each from dice on a grid that begins again at the edge.
  for (const [cells, much] of [[16, 0.5], [40, 0.36], [90, 0.24], [128, 0.12]] as const) {
    const dice = Float32Array.from({ length: cells * cells }, next);
    const at = (i: number, k: number): number => dice[(k % cells) * cells + (i % cells)]!;
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
      const [x, y] = [(i * cells) / n, (k * cells) / n];
      const [a, b] = [Math.floor(x), Math.floor(y)];
      const [u, v] = [(x - a) ** 2 * (3 - 2 * (x - a)), (y - b) ** 2 * (3 - 2 * (y - b))];
      high[k * n + i]! += much * ((at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v);
    }
  }
  // Small holes.
  for (let h = 0; h < 260; h++) {
    const [x, y, r] = [next() * n, next() * n, 1.5 + next() * 3.5];
    for (let k = Math.floor(y - r); k <= y + r; k++) for (let i = Math.floor(x - r); i <= x + r; i++) {
      const d = Math.hypot(i - x, k - y) / r;
      if (d < 1) high[((k + n) % n) * n + ((i + n) % n)]! -= 0.55 * (1 - d * d);
    }
  }
  const data = new Uint8Array(n * n * 4);
  const h = (i: number, k: number): number => high[((k + n) % n) * n + ((i + n) % n)]!;
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const o = (k * n + i) * 4;
    data[o] = Math.max(0, Math.min(255, 127.5 - (h(i + 1, k) - h(i - 1, k)) * 300));
    data[o + 1] = Math.max(0, Math.min(255, 127.5 - (h(i, k + 1) - h(i, k - 1)) * 300));
    data[o + 2] = Math.max(0, Math.min(255, h(i, k) * 210));
    data[o + 3] = Math.max(0, Math.min(255, 235 - h(i, k) * 180));
  }
  const map = new DataTexture(data, n, n);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

/** Dice in a cube, which begins again at each of its sides. */
function grain(): Data3DTexture {
  const n = 32;
  // The same ones every time, so that everybody sees the same damp on the same wall.
  let q = 20261;
  const map = new Data3DTexture(new Uint8Array(n ** 3).map(() => (q = (Math.imul(q, 1664525) + 1013904223) >>> 0) >>> 24), n, n, n);
  map.format = RedFormat;
  map.minFilter = map.magFilter = LinearFilter;
  map.wrapS = map.wrapT = map.wrapR = RepeatWrapping;
  map.unpackAlignment = 1;
  map.needsUpdate = true;
  return map;
}

/** A mesh that stands where its corners say, and that nobody looks for beside the picture. */
export function plain(geometry: BufferGeometry, material: Material, order = 0): Mesh {
  const m = new Mesh(geometry, material);
  m.frustumCulled = false;
  m.matrixAutoUpdate = false;
  m.renderOrder = order;
  return m;
}
