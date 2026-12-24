import { Color, PlaneGeometry, ShaderMaterial, Vector3, type InstancedMesh } from 'three';
import type { Board } from './boards';
import type { Kit, Oval } from './furniture';
import { many } from './lamps';
import { light } from './light';
import { OUTLINE } from './outline';

/**
 * Smoke that lies on the floor around the table, thickest where the table ends. A few sheets above each other, so that it
 * has a depth when one looks down on it, and it drifts around the table in the order of play. It has no edge anywhere.
 */

/** How thick it is, `d` table units away from the rail. */
export const THICK = 'exp(-pow(max(d, 0.0) / 2.6, 1.5)) * smoothstep(7.0, 3.0, d)';

export function smoke(board: Board, oval: Oval, kit: Kit, clock: { value: number }): InstancedMesh | null {
  const { floor, smoke: hue, rail } = board;
  if (!hue || !floor) return null;
  const sheets = [1, 2, 4][kit.plan.detail] ?? 4;
  const [w, d] = [oval.x + rail.wide + 8, oval.z + rail.wide + 8];
  const g = new PlaneGeometry(w * 2, d * 2);
  g.rotateX(-Math.PI / 2);
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    defines: { SHEETS: sheets.toFixed(1) },
    uniforms: { uDark: { value: new Color(hue.dark) }, uLight: { value: new Color(hue.light) }, uThick: { value: hue.thick }, uBody: { value: [oval.x + rail.wide, oval.z + rail.wide] }, bLine: kit.uniforms.bLine!, uT: clock, ...light },
    vertexShader: `varying vec2 vAt; varying float vK; void main() { vAt = position.xz; vK = float(gl_InstanceID) / max(SHEETS - 1.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vAt; varying float vK; uniform vec3 uDark, uLight, bLine; uniform vec2 uBody; uniform float uThick, uT, uTurn, uGlowK, uCalm;
      ${OUTLINE}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() {
        float d = (rimOf(vAt / uBody) - 1.0) * min(uBody.x, uBody.y);
        if (d < -0.8 || d > 7.0) discard;
        // Every sheet drifts at its own pace.
        float a = -uTurn * (0.05 + 0.03 * vK), s = sin(a), c = cos(a), t = uT * 0.05 * (1.0 - 0.6 * uCalm);
        vec2 p = mat2(c, s, -s, c) * vAt * 0.42 + vK * 5.3;
        vec2 bend = vec2(soft(p * 0.9 + t), soft(p * 0.9 + 4.7 - t)) - 0.5;
        float n = soft(p + bend * 1.9 + vec2(t, 0.0)) * 0.54 + soft(p * 2.1 - bend * 1.6 - vec2(0.0, t * 1.6)) * 0.3 + soft(p * 4.7 + bend * 3.4 + vec2(-t, t) * 2.2) * 0.16;
        float thick = ${THICK};
        // Low down it is a closed blanket, higher up only its crests are left.
        float body = mix(0.55 + 0.45 * n, smoothstep(0.42, 0.86, n), 0.25 + 0.75 * vK);
        float all = clamp(thick * body * uThick * mix(1.0, 0.55, vK), 0.0, 1.0);
        // As many sheets as there are, together they are as thick as one.
        all = 1.0 - pow(1.0 - min(all, 0.98), ${sheets > 1 ? '1.7 / SHEETS' : '1.0'});
        vec3 hue = mix(uDark, uLight, smoothstep(0.3, 0.8, n) * (0.45 + 0.55 * vK)) + bLine * 0.015 * uGlowK * n;
        // Fine grain, or so soft a run would show its steps.
        all += (hash(gl_FragCoord.xy) - 0.5) / 128.0 * step(0.004, all);
        gl_FragColor = vec4(hue * (1.0 - 0.2 * uCalm), all);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = many(g, m, Array.from({ length: sheets }, (_, i) => ({ p: new Vector3(0, 0.06 + (i / Math.max(sheets - 1, 1)) * 0.5 - floor.drop, 0) })));
  mesh.renderOrder = 3;
  return mesh;
}
