import { DataTexture, DoubleSide, NearestFilter, PlaneGeometry, RGBAFormat, ShaderMaterial, SRGBColorSpace, type Mesh } from 'three';
import { GRID } from './brush';
import { puffMap } from './flight';
import type { Oval } from './furniture';
import { dice, OPEN, strewn, type Shared } from './meadow';

/**
 * What the carpet leaves behind: lanterns that rise from the city and shreds of cloud. They come in on the right, go by on the
 * left and begin again far outside the picture. Whatever crosses the carpet does so well below it, never over the cards.
 */

/** How often the track of a lantern and of a shred of cloud fits into a unit. Both run full rounds in one LOOP, see flight.ts. */
export const TRACKS = { lantern: 3 / 128, wisp: 1 / 32 } as const;
/** How much faster than the clouds far below the shreds next to the carpet go by. */
export const RUSH = 3.5;
/** Lanterns are not all equally fast; `k` is their own chance. */
export const paceOf = (k: number): number => 1 + 0.25 * Math.floor(k * 3.99);
/** Everything between these depths passes under the carpet. */
const under = (oval: Oval): number => oval.z + 1.5;

/** Place on the track, depth, height and chance of its own, for every lantern: they keep apart, and most fly behind the table. */
export function lanes(count: number, oval: Oval, seed = 47): Float32Array {
  const rnd = dice(seed);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    // Two of three behind the carpet, the third passes below it and is seen left and right of it.
    const low = i % 3 === 2;
    const z = low ? (rnd() * 1.5 - 0.62) * oval.z : -under(oval) - 0.4 - rnd() * 4.2;
    out.push((i + 0.3 + 0.4 * rnd()) / count, z, low ? -2.9 - rnd() * 1.1 : -1 + rnd() * 1.1, rnd());
  }
  return Float32Array.from(out);
}

/** Where a lantern is after the carpet has flown `way`. The same as `LANE` below. */
export function laneAt([x, z, y, k]: readonly [number, number, number, number], way: number, oval: Oval): [x: number, y: number, z: number] {
  const at = x - way * TRACKS.lantern * paceOf(k);
  const go = at - Math.floor(at);
  return [((go - 0.5) / TRACKS.lantern) * reach(oval), y + (0.5 - go) * (y < -2 ? 0.8 : 1.9), z];
}
/** A longer table is seen from farther away, and so is more of the track. */
const reach = (oval: Oval): number => Math.max(1, oval.x / 6);
export const LANE = (oval: Oval): string => `uniform float uWay; vec3 floatAt(vec4 s) {
  float go = fract(s.x - uWay * ${TRACKS.lantern.toFixed(8)} * (1.0 + 0.25 * floor(s.w * 3.99)));
  return vec3((go - 0.5) * ${(reach(oval) / TRACKS.lantern).toFixed(4)}, s.z + (0.5 - go) * (s.z < -2.0 ? 0.8 : 1.9) + 0.1 * sin(uT * 0.6 + s.w * 40.0), s.y + 0.2 * sin(uT * 0.21 + s.w * 30.0));
}`;

/** Shreds of cloud that rush by at the height of the fringe. `pixels` draws them on the grid of the pixel world. */
export function wisps(count: number, oval: Oval, open: Shared, pixels: boolean): Mesh {
  const rnd = dice(83);
  const at = Float32Array.from(Array.from({ length: count }, (_, i) => [(i + rnd() * 0.5) / count, (((i * 0.618) % 1) * 2.7 - 1.6) * oval.z, -0.75 - rnd() * 0.9, rnd()]).flat());
  const map = puffMap();
  const paint = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { ...open, uPuff: { value: map } },
    vertexShader: `attribute vec4 iAt; varying vec2 q; varying float vS, vOn; uniform float uWay; ${OPEN}
      void main() {
        float run = iAt.x - uWay * ${(TRACKS.wisp * RUSH).toFixed(8)}, go = fract(run); q = position.xy * 2.0; vS = iAt.w;
        // Only some of them are there; which ones changes from round to round.
        vOn = smoothstep(0.42, 0.62, hash(vec2(mod(floor(run), 448.0), iAt.w * 17.0)));
        vec3 p = vec3((go - 0.5) * ${(reach(oval) / TRACKS.wisp).toFixed(3)}, iAt.z + 0.12 * sin(uT * 0.4 + iAt.w * 20.0), iAt.y);
        p += vec3(1.0, 0.0, 0.0) * position.x * (6.5 + 4.0 * iAt.w) + vec3(0.0, 0.42, -0.9) * position.y * (1.5 + 0.9 * iAt.w);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `varying vec2 q; varying float vS, vOn; uniform sampler2D uPuff; uniform float uGlowK, uCalm, uT;
      void main() {
        if (vOn < 0.01) discard;
        vec2 p = q; ${pixels ? 'p = (floor(q * vec2(96.0, 24.0)) + 0.5) / vec2(96.0, 24.0);' : ''}
        // It is torn at its trailing end.
        float a = texture2D(uPuff, p * vec2(0.17, 0.05) + vec2(vS * 7.0 + uT * 0.006, vS)).b * 0.75 + texture2D(uPuff, p * vec2(0.42, 0.11) + vec2(vS * 3.0, vS * 5.0)).r * 0.5;
        float edge = 1.0 - dot(p, p), high = smoothstep(0.5, 1.0, a + p.y * 0.12); a = smoothstep(0.42, 1.05, a + edge * 0.4 - 0.32) * smoothstep(0.0, 0.55, edge) * vOn;
        vec3 c = mix(vec3(0.075, 0.075, 0.24), vec3(0.3, 0.32, 0.62), high);
        ${pixels ? 'vec2 g = mod(floor(q * vec2(96.0, 24.0)), 2.0); float torn = texture2D(uPuff, p * vec2(0.3, 0.09) + vec2(vS * 9.0, vS * 4.0)).r + 0.6 * texture2D(uPuff, p * vec2(0.8, 0.22) + vS * 5.0).r; a = step(0.86 + 0.1 * mod(g.x + g.y, 2.0), torn * (0.45 + 0.9 * edge)) * step(0.02, edge) * step(0.3, vOn) * 0.9; high = torn * 0.7 + p.y * 0.6 + 0.06 * mod(g.x + g.y, 2.0); c = mix(mix(vec3(0.056, 0.036, 0.216), vec3(0.127, 0.082, 0.342), step(0.56, high)), vec3(0.262, 0.195, 0.515), step(1.02, high));' : 'a *= 0.5;'}
        if (a < 0.004) discard;
        gl_FragColor = vec4(c * (0.84 + 0.16 * uGlowK) * (1.0 - 0.2 * uCalm), a * (1.0 - 0.3 * uCalm));
        #include <colorspace_fragment>
      }`,
  });
  paint.addEventListener('dispose', () => map.dispose());
  const m = strewn(new PlaneGeometry(1, 1), at, paint);
  m.renderOrder = 3;
  return m;
}

/* ------------------------------------------------------------ the same guests in the pixel world */

/** Every sign is a pixel, every picture a frame. A dot is empty. */
export interface Cutout {
  tones: Record<string, string>;
  frames: readonly (readonly string[])[];
}
export const LANTERN: Cutout = {
  tones: { o: '#4a1e44', a: '#f0a050', b: '#d85c40', c: '#ff9a48', d: '#ffc864', e: '#fff0b0', f: '#8a3444' },
  frames: [
    ['..ooooo..', '.oaaaaao.', 'obbcccbbo', 'obcccccbo', 'obcccccbo', 'obccdccbo', 'obcdddcbo', 'obcdedcbo', '.obdedbo.', '.obdddbo.', '..offfo..', '...ooo...'],
    ['..ooooo..', '.oaaaaao.', 'obbcccbbo', 'obcccccbo', 'obccdccbo', 'obcdddcbo', 'obcdedcbo', 'obcdedcbo', '.obdedbo.', '.obdddbo.', '..offfo..', '...ooo...'],
  ],
};
export const CRANE: Cutout = {
  tones: { k: '#2c2164', s: '#a79cd8', w: '#f4eeff', r: '#e0485c', y: '#e8a84c' },
  frames: [
    ['......kk...............', '......kkw..............', '.......www.............', '.......wwww............', '........wwww...........', '........swwww..........', '.........swwww.........', 'k........sswwww....rr..', 'kkw.....wwwwwwwwwwwwwyy', '.wwwwwwwwwwwwwwwww.....', '...sswwwwwwwwwss.......', 'kkkk...sssss...........', '.......................', '.......................', '.......................'],
    ['.......................', '.......................', '.......................', '.kkk...................', '.kkwwww................', '....wwwwww.............', '......swwwwww..........', 'k.......sswwwww....rr..', 'kkw.....wwwwwwwwwwwwwyy', '.wwwwwwwwwwwwwwwww.....', '...sswwwwwwwwwss.......', 'kkkk...sssss...........', '.......................', '.......................', '.......................'],
    ['.......................', '.......................', '.......................', '.......................', '.......................', '.......................', '.......................', 'k..................rr..', 'kkw.....wwwwwwwwwwwwwyy', '.wwwwwwwwwwwwwwwww.....', '...ssswwwwwwwss........', 'kkkk...swwwww..........', '.......swwww...........', '......kwww.............', '......kk...............'],
  ],
};

/** A slow track of its own: the cranes fly the same way and fall behind only little by little. */
export const FLOCK = (oval: Oval): string => `uniform float uWay; vec3 floatAt(vec4 s) {
  return vec3((fract(s.x - uWay * ${(1 / 256).toFixed(8)}) - 0.5) * ${(reach(oval) * 40).toFixed(2)}, s.z + 0.5 * sin(uT * 0.33 + s.w * 40.0), s.y + 0.3 * sin(uT * 0.21 + s.w * 30.0));
}`;

/** Little pictures that always face the player, on the same grid as the people. */
export function cutouts({ tones, frames }: Cutout, at: Float32Array, open: Shared, track: string, rate: number): Mesh {
  const [n, h, w] = [frames.length, frames[0]!.length, frames[0]![0]!.length];
  const px = new Uint8Array(n * w * h * 4);
  frames.forEach((rows, f) =>
    rows.forEach((row, y) =>
      [...row].forEach((c, x) => {
        const hex = tones[c];
        if (hex) px.set([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(255), ((h - 1 - y) * n * w + f * w + x) * 4);
      }),
    ),
  );
  const map = new DataTexture(px, n * w, h, RGBAFormat);
  map.colorSpace = SRGBColorSpace;
  map.magFilter = map.minFilter = NearestFilter;
  map.needsUpdate = true;
  const paint = new ShaderMaterial({
    uniforms: { ...open, uMap: { value: map } },
    vertexShader: `attribute vec4 iAt; varying vec2 vU; ${OPEN} ${track}
      void main() {
        // There and back through the frames, with a rest now and then.
        float t = uT * ${rate.toFixed(2)} * (0.85 + 0.3 * iAt.w) + iAt.w * 50.0, k = mod(floor(t), ${(2 * n - 2).toFixed(1)}), f = min(k, ${(2 * n - 2).toFixed(1)} - k);
        ${n > 2 ? 'if (sin(t * 0.13) > 0.35) f = 1.0;' : ''}
        vU = vec2((f + position.x + 0.5) / ${n.toFixed(1)}, position.y + 0.5);
        vec4 mv = viewMatrix * vec4(floatAt(iAt), 1.0); mv.xy += position.xy * vec2(${(w / GRID).toFixed(4)}, ${(h / GRID).toFixed(4)});
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec2 vU; uniform sampler2D uMap; uniform float uGlowK;
      void main() { vec4 c = texture2D(uMap, vU); if (c.a < 0.5) discard; gl_FragColor = vec4(c.rgb * (0.82 + 0.18 * uGlowK), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  paint.addEventListener('dispose', () => map.dispose());
  return strewn(new PlaneGeometry(1, 1), at, paint);
}
