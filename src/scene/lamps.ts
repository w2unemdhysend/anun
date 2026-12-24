import { Color, CustomBlending, Euler, InstancedMesh, Matrix4, OneFactor, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, ZeroFactor, type BufferGeometry, type Material } from 'three';
import { light } from './light';
import { OUTLINE } from './outline';

/** Building blocks for what stands around a table: many copies of one shape, the light around a lamp, its patch on the ground, and fire. */

const Q = new Quaternion();
const E = new Euler();

/** Copies of one shape. */
export function many(g: BufferGeometry, m: Material, at: readonly { p: Vector3; s?: Vector3 | number; turn?: number; tilt?: number }[]): InstancedMesh {
  const mesh = new InstancedMesh(g, m, at.length);
  const [t, one] = [new Matrix4(), new Vector3()];
  at.forEach(({ p, s = 1, turn = 0, tilt = 0 }, i) => mesh.setMatrixAt(i, t.compose(p, Q.setFromEuler(E.set(0, turn, tilt)), typeof s === 'number' ? one.setScalar(s) : s)));
  mesh.frustumCulled = false;
  return mesh;
}

export const glow = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const;

/** Soft light in the air around a lamp: faces the camera, adds nothing without glow. */
export function halo(at: readonly Vector3[], color: string | { value: Color }, size: number, power: number, clock: { value: number }, flicker: number): InstancedMesh {
  const m = new ShaderMaterial({
    ...glow,
    uniforms: { uTone: typeof color === 'string' ? { value: new Color(color) } : color, uPow: { value: power }, uT: clock, ...light },
    vertexShader: `varying vec2 q; varying float vI, vFar; varying vec3 vAt; void main() { q = position.xy * 2.0; vI = instanceMatrix[3].x * 7.3 + instanceMatrix[3].z * 3.1;
      vec4 mv = viewMatrix * vec4(instanceMatrix[3].xyz, 1.0); mv.xy += position.xy * ${size.toFixed(2)}; gl_Position = projectionMatrix * mv;
      vFar = -mv.z; vAt = (inverse(viewMatrix) * mv).xyz;
      // It is a ball of light, not a sheet: the ground behind it does not cut it in half.
      vec4 front = projectionMatrix * (mv + vec4(0.0, 0.0, ${(size / 2).toFixed(2)}, 0.0)); gl_Position.z = front.z / front.w * gl_Position.w; }`,
    fragmentShader: `varying vec2 q; varying float vI, vFar; varying vec3 vAt; uniform vec3 uTone, uRail; uniform float uPow, uT, uGlowK, uCalm, uHdr; ${OUTLINE}
      void main() { float d = max(1.0 - length(q), 0.0);
        // Where the table comes in between, less and less of the ball lies in front of it. The depth test alone would cut a line across the rail.
        vec3 way = vAt - cameraPosition;
        if (way.y < -0.0001) {
          float hit = (uRail.z - cameraPosition.y) / way.y; vec3 p = cameraPosition + way * hit;
          float left = clamp(1.0 - (1.0 - hit) * vFar / ${(size / 2).toFixed(2)}, 0.0, 1.0);
          d *= mix(1.0, left * left * (3.0 - 2.0 * left), 1.0 - smoothstep(1.0, 1.02, rimOf(p.xz / uRail.xy)));
        }
        float f = 1.0 - ${flicker.toFixed(2)} * (0.5 + 0.5 * sin(uT * 9.0 + vI) * sin(uT * 5.3 + vI * 2.0)) * 0.4 * (1.0 - uCalm);
        gl_FragColor = vec4(uTone * (d * d * d * 0.5 + d * d * 0.1) * uPow * f * uGlowK * (1.0 - 0.5 * uCalm) * mix(1.0, 1.5, step(1.01, uHdr)), 0.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = many(new PlaneGeometry(1, 1), m, at.map((p) => ({ p })));
  mesh.renderOrder = 4;
  return mesh;
}

/** Light that lies on the floor: a soft round patch, nothing without glow. */
export function pools(at: readonly Vector3[], color: string, size: number, power: number): InstancedMesh {
  const g = new PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  const m = new ShaderMaterial({
    ...glow,
    uniforms: { uTone: { value: new Color(color) }, uPow: { value: power }, ...light },
    vertexShader: 'varying vec2 q; void main() { q = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 q; uniform vec3 uTone; uniform float uPow, uGlowK, uCalm;
      void main() { float d = max(1.0 - dot(q, q), 0.0); gl_FragColor = vec4(uTone * d * d * uPow * (0.25 + 0.75 * uGlowK) * (1.0 - 0.3 * uCalm), 0.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = many(g, m, at.map((p) => ({ p, s: size })));
  mesh.renderOrder = 3;
  return mesh;
}

/** Tongues of fire that lean and shiver, each as large as `sizes` says. */
export function flames(at: readonly Vector3[], size: number, clock: { value: number }, sizes?: readonly number[]): InstancedMesh {
  const m = new ShaderMaterial({
    ...glow,
    uniforms: { uT: clock, ...light },
    vertexShader: `varying vec2 q; varying float vI; uniform float uT, uCalm;
      void main() { q = position.xy * 2.0; vI = instanceMatrix[3].x * 7.3 + instanceMatrix[3].z * 3.1;
        vec4 mv = viewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
        float lean = (sin(uT * 6.1 + vI) * 0.5 + sin(uT * 10.7 + vI * 1.7) * 0.3) * (position.y + 0.5) * 0.16 * (1.0 - 0.7 * uCalm);
        mv.xy += (vec2(position.x * 0.55, position.y + 0.42) + vec2(lean, 0.0)) * ${size.toFixed(3)} * length(instanceMatrix[0].xyz);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 q; varying float vI; uniform float uT, uGlowK, uHdr, uCalm;
      void main() {
        float y = q.y * 0.5 + 0.5;
        float wide = 0.72 * pow(max(y, 0.0), 0.42) * pow(max(1.0 - y, 0.0), 0.75) * (1.0 + 0.08 * sin(uT * 17.0 + vI + y * 9.0) * (1.0 - uCalm));
        float in1 = 1.0 - smoothstep(wide * 0.45, wide, abs(q.x));
        vec3 c = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.86, 0.5), in1 * smoothstep(1.0, 0.25, y));
        c = mix(c, vec3(0.2, 0.35, 1.0), 0.6 * smoothstep(0.2, 0.0, y));
        gl_FragColor = vec4(c * in1 * (0.75 + (uHdr - 0.4) * 0.9 * uGlowK) * (1.0 - 0.3 * uCalm), 0.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = many(new PlaneGeometry(1, 1), m, at.map((p, i) => ({ p, s: sizes?.[i] ?? 1 })));
  mesh.renderOrder = 5;
  return mesh;
}
