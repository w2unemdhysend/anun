import { BufferGeometry, Color, Float32BufferAttribute, ShaderMaterial, Vector3 } from 'three';
import { light } from './light';

/**
 * Candles that have burnt for a while: thick and thin ones, in several kinds of wax, with a bowl of molten wax under the
 * flame and runs down the sides. Light passes through them, most of it just below the flame, and every candle is lit by
 * the ones beside it.
 */

export interface Candle {
  x: number;
  z: number;
  r: number;
  h: number;
  hue: string;
  /** It stands in the neck of a bottle this high. */
  on?: number;
}

/** How far out the brass plate is flat. */
export const PLATE = 0.5;
const [IVORY, HONEY, WINE, TALLOW] = ['#f0dfbe', '#d99a3e', '#9a2a26', '#cbb48c'];

export const SETS: readonly (readonly Candle[])[] = [
  [
    { x: -0.06, z: -0.16, r: 0.15, h: 0.82, hue: IVORY! },
    { x: 0.25, z: -0.1, r: 0.075, h: 1, hue: HONEY! },
    { x: -0.29, z: 0.1, r: 0.125, h: 0.36, hue: WINE! },
    { x: 0.06, z: 0.2, r: 0.105, h: 0.54, hue: TALLOW! },
    { x: 0.32, z: 0.17, r: 0.085, h: 0.22, hue: IVORY! },
  ],
  [
    { x: -0.17, z: -0.12, r: 0.07, h: 0.36, hue: IVORY!, on: 0.62 },
    { x: 0.17, z: -0.18, r: 0.13, h: 0.66, hue: HONEY! },
    { x: 0.2, z: 0.2, r: 0.16, h: 0.4, hue: TALLOW! },
    { x: -0.13, z: 0.28, r: 0.09, h: 0.24, hue: WINE! },
  ],
  [
    { x: 0.05, z: -0.17, r: 0.17, h: 0.94, hue: TALLOW! },
    { x: -0.27, z: -0.02, r: 0.115, h: 0.6, hue: WINE! },
    { x: 0.31, z: 0.02, r: 0.09, h: 0.72, hue: IVORY! },
    { x: 0.1, z: 0.25, r: 0.14, h: 0.3, hue: HONEY! },
    { x: -0.2, z: 0.26, r: 0.075, h: 0.46, hue: IVORY! },
  ],
];

const roll = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/** All candles of one plate as one body, feet at y = 0, and where their flames sit. `sides` and `rings` say how fine it is. */
export function wax(set: readonly Candle[], sides: number, rings: number): { geometry: BufferGeometry; wicks: Vector3[] } {
  const [pos, hue, below, pool, index]: [number[], number[], number[], number[], number[]] = [[], [], [], [], []];
  const tone = new Color();
  const wicks = set.map((c) => new Vector3(c.x, (c.on ?? 0) + c.h + 0.02, c.z));
  set.forEach((c, k) => {
    const foot = c.on ?? 0;
    const first = pos.length / 3;
    tone.set(c.hue);
    // One side has slumped, that is where most of it ran over.
    const slump = roll(k, 1) * Math.PI * 2;
    const rim = (a: number): number => c.h - Math.min(0.035, c.h * 0.1) * (0.5 + 0.5 * Math.cos(a - slump)) - 0.008 * Math.sin(a * 3 + k);
    const n = 5 + Math.round(roll(k, 2) * 3);
    const runs = Array.from({ length: n }, (_, i) => ({
      a: (i < 2 ? slump + (i - 0.5) * 0.8 : slump + ((i + roll(k, 10 + i) * 0.6) / n) * Math.PI * 2) % (Math.PI * 2),
      wide: (0.02 + 0.016 * roll(k, 20 + i)) / c.r,
      far: c.h * (0.2 + 0.75 * roll(k, 30 + i)) * (i < 2 ? 1 : 0.8),
      out: 0.022 + 0.018 * roll(k, 40 + i),
    }));
    const point = (a: number, r: number, y: number, melt: number): void => {
      const [x, z] = [c.x + Math.cos(a) * r, c.z + Math.sin(a) * r];
      pos.push(x, foot + y, z);
      hue.push(tone.r, tone.g, tone.b);
      below.push(Math.hypot(Math.max(c.h + 0.05 - y, 0.03), r * 0.6));
      pool.push(melt);
    };
    for (let j = 0; j <= rings; j++) {
      // Rings lie closer together at the top and at the foot, where more happens.
      const v = j / rings;
      const u = v + Math.sin(v * Math.PI * 2) * -0.09;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const y = u * rim(a);
        let r = c.r * (1.03 - 0.05 * u + 0.018 * Math.sin(a * 2 + k + u * 4) + 0.012 * Math.sin(a * 5 - u * 7));
        // What ran all the way down has set around the foot.
        r += (foot ? 0.004 : 0.035 + 0.02 * Math.sin(a * 3 + k * 2)) * Math.exp(-y / 0.03);
        for (const run of runs) {
          let off = Math.abs(a - run.a);
          off = Math.min(off, Math.PI * 2 - off);
          const end = rim(a) - run.far;
          const thin = Math.exp(-((off / run.wide) ** 2));
          const bead = 1 + 0.7 * Math.exp(-(((y - end - 0.02) / 0.03) ** 2));
          r += run.out * thin * bead * smooth(end - 0.02, end + 0.015, y);
        }
        // The rim is round, not cut.
        r -= c.r * 0.07 * smooth(0.965, 1, u);
        point(a, r, y, 0);
      }
    }
    // Over the rim and down into the bowl.
    for (const [r, deep, melt] of [[0.84, 0.004, 0.2], [0.7, 0.03, 0.75], [0.4, 0.042, 1]] as const) for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      point(a, c.r * r, rim(a) * (1 - deep * 0.2) - deep * (1 - 0.3 * Math.cos(a - slump)), melt);
    }
    point(0, 0, c.h - 0.066, 1);
    const all = rings + 3;
    for (let j = 0; j < all; j++) for (let i = 0; i < sides; i++) {
      const [a, b] = [first + j * sides + i, first + j * sides + ((i + 1) % sides)];
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
    const last = first + all * sides;
    for (let i = 0; i < sides; i++) index.push(last + i, last + sides, last + ((i + 1) % sides));
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('aHue', new Float32BufferAttribute(hue, 3));
  g.setAttribute('aBelow', new Float32BufferAttribute(below, 1));
  g.setAttribute('aPool', new Float32BufferAttribute(pool, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  // The light of the other flames, worked out once.
  const n = g.getAttribute('normal');
  const per = pos.length / 3 / set.length;
  const [p, q, way] = [new Vector3(), new Vector3(), new Vector3()];
  const warm = Array.from({ length: n.count }, (_, i) => {
    p.fromArray(pos, i * 3);
    q.fromBufferAttribute(n, i);
    return wicks.reduce((sum, w, k) => {
      if (k === Math.floor(i / per)) return sum;
      way.copy(w).setY(w.y + 0.09).sub(p);
      const far = way.length();
      return sum + Math.max(way.dot(q) / far + 0.15, 0) / (0.6 + 14 * far * far);
    }, 0);
  });
  g.setAttribute('aWarm', new Float32BufferAttribute(warm, 1));
  return { geometry: g, wicks };
}

export function waxMaterial(clock: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uT: clock, ...light },
    vertexShader: `attribute vec3 aHue; attribute float aBelow, aPool, aWarm; varying vec3 vHue, vN, vV, vAt; varying float vBelow, vPool, vWarm, vBurn; uniform float uT, uCalm;
      void main() {
        vHue = aHue; vBelow = aBelow; vPool = aPool; vWarm = aWarm; vAt = position;
        float i = instanceMatrix[3].x * 7.3 + instanceMatrix[3].z * 3.1;
        vBurn = 1.0 - 0.16 * (0.5 + 0.5 * sin(uT * 9.0 + i + aHue.g * 20.0) * sin(uT * 5.3 + i * 2.0)) * (1.0 - uCalm);
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalMatrix * mat3(instanceMatrix) * normal; vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vHue, vN, vV, vAt; varying float vBelow, vPool, vWarm, vBurn; uniform float uGlowK, uCalm;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float soft(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      void main() {
        // Wax is cloudy inside and a little greasy outside: no two places are quite the same.
        float cloud = soft(vAt * vec3(13.0, 7.0, 13.0)) * 0.6 + soft(vAt * vec3(37.0, 16.0, 37.0)) * 0.4;
        vec3 n = normalize(vN + (vec3(soft(vAt * 46.0), soft(vAt * 46.0 + 9.0), soft(vAt * 46.0 + 17.0)) - 0.5) * 0.12), v = normalize(vV);
        float f = max(dot(n, v), 0.0);
        vec3 wax = vHue * (0.82 + 0.36 * cloud), deep = wax * wax * vec3(1.15, 0.7, 0.42);
        vec3 fire = vec3(1.0, 0.63, 0.3) * vBurn;
        // The further down, the redder and the less of the flame comes through; thick parts swallow more than edges.
        float through = exp(-vBelow * 4.6), far = exp(-vBelow * 1.9);
        vec3 c = wax * (0.045 + 0.1 * max(dot(n, normalize(vec3(-0.45, 0.75, 0.5))), 0.0));
        c += wax * fire * vWarm * (0.5 + 1.3 * uGlowK);
        c += (deep * far * 0.34 + mix(deep, wax, through) * vec3(1.0, 0.74, 0.44) * through * 1.02) * vBurn * (0.3 + 0.9 * uGlowK) * (0.72 + 0.28 * f);
        // Molten wax under the flame, and the sheen of what has set.
        c = mix(c, (wax * 0.5 + 0.5) * vec3(1.0, 0.7, 0.34) * (0.35 + 0.95 * uGlowK) * vBurn, vPool * 0.85);
        float sheen = pow(max(dot(n, normalize(v + vec3(0.0, 0.9, 0.0))), 0.0), 34.0);
        c += fire * sheen * (0.1 + 0.3 * far) * (0.4 + 0.6 * uGlowK) + wax * fire * pow(1.0 - f, 3.0) * 0.16 * far;
        gl_FragColor = vec4(c * smoothstep(-0.05, 0.12, vAt.y + 0.04) * (1.0 - 0.3 * uCalm), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
