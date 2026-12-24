import { BufferGeometry, Color, CustomBlending, Float32BufferAttribute, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3, type InstancedMesh } from 'three';
import { glow, many } from './lamps';
import { light } from './light';

/**
 * What belongs to crystals that have grown out of the ground: the pieces of one cluster, the crust of ice they rise from, the
 * frost that creeps over the stone around them, and the glints that wander over their edges.
 */

export interface Piece {
  p: Vector3;
  s: Vector3;
  turn: number;
  tilt: number;
}

/** A tall one in the middle, others that lean away from it, and small ones around its foot. */
export function cluster(at: Vector3, i: number, high: number): Piece[] {
  return Array.from({ length: 11 }, (_, k) => {
    const a = k * 2.4 + i;
    const small = k > 5;
    const own = Math.abs(Math.sin(i * 3 + k * 5));
    const tall = (k ? (small ? 0.14 + 0.14 * own : 0.42 + 0.34 * own) : 1) * high;
    const wide = k ? (small ? 0.6 : 1 + 0.4 * own) : 1.6;
    return { p: at.clone().add(new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(k ? (small ? 0.95 : 0.42) : 0)), s: new Vector3(wide, tall, wide), turn: -a, tilt: k ? -(small ? 0.5 : 0.2 + 0.12 * own) : 0 };
  });
}

/** The crust: broken slabs that rise from below the stone to the foot of the crystals. */
export function crust(): BufferGeometry {
  const sides = 13;
  const roll = (n: number): number => Math.abs(Math.sin(n * 91.7 + 1.3) * 43.75) % 1;
  const rings = ([[1.34, -0.1], [1.04, 0.05], [0.72, 0.24], [0.3, 0.5]] as const).map(([r, y], k) => Array.from({ length: sides }, (_, i) => {
    const a = ((i + (k % 2) * 0.5 + (roll(i + k * 17) - 0.5) * 0.5) / sides) * Math.PI * 2;
    const far = r * (0.86 + 0.3 * roll(i * 3 + k * 7));
    return [Math.cos(a) * far, y * (0.7 + 0.7 * roll(i * 5 + k * 11)), Math.sin(a) * far] as const;
  }));
  const pos: number[] = [];
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < sides; i++) {
    const [a, b, c, d] = [rings[k]![i]!, rings[k]![(i + 1) % sides]!, rings[k + 1]![(i + 1) % sides]!, rings[k + 1]![i]!];
    pos.push(...a, ...d, ...b, ...b, ...d, ...c);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** How much of the stone frost covers: `d` runs from the foot of a crystal to where it ends, `n` is noise from 0 to 1. */
export const CRUST = 'smoothstep(1.0, 0.55, d) * (1.0 - smoothstep(0.1, 0.75, d + (n - 0.5) * 0.5 * smoothstep(0.0, 0.3, d)) * 0.8)';

/** Frost and shade on the ground under each cluster. */
export function frostings(at: readonly Vector3[], ice: string, tone: { value: Color }, size: number): InstancedMesh {
  const g = new PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // Frost covers what is below it, light only adds to it.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: { uIce: { value: new Color(ice) }, uTone: tone, ...light },
    vertexShader: 'varying vec2 q, vAt; void main() { q = uv * 2.0 - 1.0; vec4 w = instanceMatrix * vec4(position, 1.0); vAt = w.xz; gl_Position = projectionMatrix * modelViewMatrix * w; }',
    fragmentShader: `varying vec2 q, vAt; uniform vec3 uIce, uTone; uniform float uGlowK, uCalm;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() {
        float d = length(q), a = atan(q.y, q.x);
        // Frost grows outwards in feathers: fine across, long along.
        float feather = soft(vec2(a * 9.0, d * 3.0)) * 0.5 + soft(vec2(a * 26.0 + 7.0, d * 7.0)) * 0.3 + soft(vAt * 5.0) * 0.2;
        float n = clamp(feather * 1.3 - 0.15, 0.0, 1.0);
        float ice = ${CRUST};
        float grain = soft(vAt * 34.0);
        vec3 c = uIce * (0.24 + 0.2 * grain + 0.22 * feather);
        // Right at the foot it is deep and shaded, as under anything that stands on the ground.
        c *= mix(0.6, 1.0, smoothstep(0.1, 0.62, d));
        // The light inside the crystals seeps into the ground.
        vec3 seep = uTone * exp(-d * d * 7.0) * 0.12 * uGlowK + uIce * step(0.985, hash(floor(vAt * 60.0))) * ice * 0.35 * uGlowK;
        float all = ice * 0.92;
        gl_FragColor = vec4((c * all + seep * smoothstep(1.0, 0.6, d)) * (1.0 - 0.25 * uCalm), all);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = many(g, m, at.map((p, i) => ({ p, s: size * (0.92 + 0.16 * Math.abs(Math.sin(i * 1.7))), turn: i * 1.3 })));
  mesh.renderOrder = 3;
  return mesh;
}

/** The life of one glint, `t` from 0 to 1: it swells, flares and fades. */
export const GLINT = 'smoothstep(0.0, 0.07, t) * smoothstep(0.24, 0.08, t)';

/** Small stars of light that come and go on edges and tips, never all at once. */
export function glints(at: readonly Vector3[], ice: string, clock: { value: number }): InstancedMesh {
  const m = new ShaderMaterial({
    ...glow,
    uniforms: { uIce: { value: new Color(ice) }, uT: clock, ...light },
    vertexShader: `varying vec2 q; varying float vK; uniform float uT, uCalm;
      void main() {
        q = position.xy * 2.0; float i = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
        float t = fract(uT * (0.12 + 0.07 * i) * (1.0 - 0.5 * uCalm) + i * 7.0);
        vK = (${GLINT}) * (0.45 + 0.55 * fract(i * 17.0));
        // It turns a little while it is there.
        float a = (t - 0.1) * 2.2 + i, s = sin(a), c = cos(a);
        vec4 mv = viewMatrix * modelMatrix * vec4(instanceMatrix[3].xyz, 1.0);
        mv.xyz += normalize(-mv.xyz) * 0.12;
        mv.xy += mat2(c, s, -s, c) * position.xy * (0.35 + 0.65 * vK) * length(instanceMatrix[0].xyz);
        gl_Position = vK > 0.004 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `varying vec2 q; varying float vK; uniform vec3 uIce; uniform float uGlowK, uHdr, uCalm;
      void main() {
        vec2 p = abs(q); float r = length(q), far = max(1.0 - r, 0.0);
        // A round heart, four long rays, four short ones between them.
        vec2 d = vec2(p.x + p.y, abs(p.x - p.y)) * 0.7071;
        float star = exp(-r * r * 60.0) * 1.4 + (exp(-p.x * 46.0) + exp(-p.y * 46.0)) * far * far * far * 0.75 + (exp(-d.x * 60.0) + exp(-d.y * 60.0)) * pow(far, 7.0) * 0.35 + exp(-r * 7.0) * far * 0.12;
        gl_FragColor = vec4(mix(uIce, vec3(1.0), 0.55) * star * vK * uGlowK * mix(0.7, 1.5, step(1.01, uHdr)) * (1.0 - 0.6 * uCalm), 0.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = many(new PlaneGeometry(1, 1), m, at.map((p, i) => ({ p, s: 0.55 + 0.5 * Math.abs(Math.sin(i * 2.3)) })));
  mesh.renderOrder = 5;
  return mesh;
}
