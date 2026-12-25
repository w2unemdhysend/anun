import { BackSide, Color, ShaderMaterial, type BufferGeometry } from 'three';
import type { Kit } from './furniture';
import { OPEN, type Shared } from './meadow';

/** What things made of blocks are painted with, see voxels.ts: they take their light in steps, from the table and from a fire. */

/** A colour as shaders write it. */
export const rgb = (hex: string): string => `vec3(${new Color(hex).toArray().map((v) => v.toFixed(4)).join(', ')})`;

const moulds = new Map<string, BufferGeometry[]>();
/** Putting a thing together from thousands of blocks takes a while, so it is done once: every place gets copies and may throw them away. */
export function cast(name: string, make: () => BufferGeometry[]): BufferGeometry[] {
  let shapes = moulds.get(name);
  if (!shapes) moulds.set(name, (shapes = make()));
  return shapes.map((g) => g.clone());
}

/** Copies stand where their matrix says; with `float` it is the shader's `floatAt` that says it, see `FLOAT` in lake.ts. */
const placed = (float?: string): string => float ? `attribute vec4 iAt; ${OPEN} ${float} vec4 at1(vec3 p) { return vec4(p + floatAt(iAt), 1.0); } vec3 way1(vec3 n) { return n; }` : 'vec4 at1(vec3 p) { return modelMatrix * instanceMatrix * vec4(p, 1.0); } vec3 way1(vec3 n) { return mat3(instanceMatrix) * n; }';

export const blocky = (open: Shared, kit: Kit, float?: string): ShaderMaterial =>
  new ShaderMaterial({
    uniforms: { ...open, uTone: kit.uniforms.bLine! },
    vertexShader: `attribute vec3 aHue; attribute float aLamp; varying vec3 vHue, vN, vW; varying float vLamp; ${placed(float)}
      void main() { vHue = aHue; vLamp = aLamp; vec4 w = at1(position); vN = way1(normal); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vHue, vN, vW; varying float vLamp; uniform vec3 uTone; uniform float uHdr; ${OPEN}
      void main() {
        vec3 n = normalize(vN), far = uFire.xyz - vW;
        float table = floor(max(dot(n, normalize(vec3(0.0, 0.6, 0.0) - vW)), 0.0) * 4.0 + 0.5) / 4.0;
        float fire = step(0.01, uFire.w) * floor(max(dot(n, normalize(far)), 0.0) * 4.0 / (1.0 + dot(far, far) * 0.012) + 0.5) / 4.0;
        vec3 c = vHue * (0.8 + uTone * table * 0.4 * uGlowK + vec3(1.0, 0.5, 0.2) * fire * 0.7);
        c = mix(c, vHue * (0.6 + 0.4 * uGlowK) * (1.0 + (uHdr - 1.0) * 0.5 * uGlowK), vLamp);
        gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), 0.18 * uCalm) * (1.0 - 0.2 * uCalm), 1.0);
        #include <colorspace_fragment>
      }`,
  });

/** The dark line around them: the same thing one block larger, seen from the inside. */
export const inky = (open: Shared, float?: string): ShaderMaterial =>
  new ShaderMaterial({
    side: BackSide,
    uniforms: { ...open },
    vertexShader: `${placed(float)} void main() { gl_Position = projectionMatrix * viewMatrix * at1(position); }`,
    fragmentShader: `void main() { gl_FragColor = vec4(${rgb('#140a18')}, 1.0);
      #include <colorspace_fragment>
    }`,
  });
