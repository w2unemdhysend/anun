import { BufferGeometry, Color, Float32BufferAttribute, type Vector3 } from 'three';
import type { Oval, Shader } from './furniture';
import { wallOf } from './scenery';
import { smooth } from './weave';

/**
 * Where the floor meets the painted place of the pixel world. A picture begins in the dark at its lower edge; here the
 * ground rises in front of it to a low bank of sand or snow, so that what is painted grows out of what lies on the floor.
 */

/** How far the nearest picture hangs in front of the farthest, see `GAPS` in scenery.ts. */
const NEAREST = 1.7;
/** Half axes of the line on which it hangs, and what stands in front of it and needs flat ground. */
export interface Shore {
  x: number;
  z: number;
  feet: readonly Pick<Vector3, 'x' | 'z'>[];
}
export const shoreOf = (oval: Oval, feet: Shore['feet']): Shore => {
  const wall = wallOf(oval);
  return { x: wall.x - NEAREST, z: wall.z - NEAREST, feet };
};

/** The bank begins this far out, 1 is the line of the picture. */
const FROM = 0.91;

/** How far up the bank a place lies, 0 to 1. */
export function rise(shore: Shore, x: number, z: number): number {
  const [u, v] = [x / shore.x, z / shore.z];
  const far = Math.hypot(u, v);
  if (far <= FROM) return 0;
  // The pictures end a little past both sides of the table, and the bank with them. Around a crystal it leaves a bay.
  const bay = shore.feet.reduce((k, p) => Math.min(k, smooth(0.9, 1.9, Math.hypot(x - p.x, z - p.z))), 1);
  // Behind the last picture it is over: what shows between the hills there is the dark, as everywhere.
  return smooth(FROM, 0.998, far) * (1 - smooth(1.32, 1.6, far)) * (1 - smooth(1.5, 1.9, Math.atan2(Math.abs(u), -v))) * bay;
}

const RINGS = [0, 0.3, 0.55, 0.72, 0.84, FROM, 0.922, 0.934, 0.946, 0.958, 0.97, 0.982, 0.998, 1.03, 1.1, 1.32, 1.39, 1.46, 1.53, 1.6, 2.2, 4, 7] as const;

/** The whole floor with that bank, `high` table units at its top. */
export function bank(shore: Shore, high: number): BufferGeometry {
  const around = 192;
  const [pos, nor, up, idx]: [number[], number[], number[], number[]] = [[], [], [], []];
  RINGS.forEach((r, j) => {
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * r * shore.x, Math.sin(a) * r * shore.z];
      const k = rise(shore, x, z);
      pos.push(x, k * high, z);
      up.push(k);
      const [dx, dz] = [k - rise(shore, x + 0.05, z), k - rise(shore, x, z + 0.05)].map((d) => (d * high) / 0.05) as [number, number];
      const l = Math.hypot(dx, 1, dz);
      nor.push(dx / l, 1 / l, dz / l);
      if (!j || i === around) continue;
      const n = j * (around + 1) + i;
      idx.push(n - around - 1, n + 1, n, n - around - 1, n - around, n + 1);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setAttribute('aRise', new Float32BufferAttribute(up, 1));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/**
 * The bank is painted like the place behind it: the same pixels, five colours from dark to light and nothing between them.
 * It begins in loose dots on the real floor. `grain` is GLSL for how light the ground is at `p`, about 0 to 1.
 */
export function painted(s: Shader, tones: readonly string[], grain: string): void {
  s.uniforms.uTones = { value: tones.map((t) => new Color(t)) };
  s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float aRise; varying float vRise;\nvoid main() { vRise = aRise;');
  s.fragmentShader = s.fragmentShader
    .replace(
      'void main() {',
      /* glsl */ `varying float vRise; uniform vec3 uTones[5];
      float two(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
      float four(vec2 a) { return two(a * 0.5) * 0.25 + two(a); }
      void main() {`,
    )
    .replace(
      '#include <opaque_fragment>',
      /* glsl */ `if (vRise > 0.0) {
        vec2 cell = floor(vAt * 24.0), p = (cell + 0.5) / 24.0;
        float dot4 = four(cell), light = clamp((${grain}) * 5.0 + (dot4 - 0.45) * 0.55, 0.0, 4.99);
        vec3 tone = light < 1.0 ? uTones[0] : light < 2.0 ? uTones[1] : light < 3.0 ? uTones[2] : light < 4.0 ? uTones[3] : uTones[4];
        outgoingLight = mix(outgoingLight, tone, step(dot4 + 0.02, smoothstep(0.0, 0.42, vRise)));
      }
      #include <opaque_fragment>`,
    );
}
