import { Float32BufferAttribute, BufferGeometry, DoubleSide, ShaderMaterial, type Mesh } from 'three';
import { onRail, type Oval } from './furniture';
import { FOOT, OPEN, strewn, type Shared } from './meadow';

/**
 * The fringe on both short ends of the carpet: knots, then threads. The carpet flies to the right, so on the left they stream
 * out behind it in long waves, and on the right the wind presses them down and back under the edge.
 */
export function fringe(oval: Oval, off: number, open: Shared, each: number): Mesh {
  const at: number[] = [];
  const reach: number[] = [];
  for (const side of [0, Math.PI]) {
    for (let i = 0; i < each; i++) {
      // Even steps along the edge, not along the angle.
      const z = ((i + 0.5) / each - 0.5) * 2 * oval.z * 0.93;
      let [lo, hi] = [-1.4, 1.4];
      for (let k = 0; k < 22; k++) {
        const mid = (lo + hi) / 2;
        if (onRail(oval, side ? Math.PI - mid : mid, off)[1] < z) lo = mid;
        else hi = mid;
      }
      const [x, zz] = onRail(oval, side ? Math.PI - lo : lo, off);
      at.push(x, zz, side ? -1 : 1, (Math.sin(i * 12.9898 + side) * 43758.5453) % 1);
      reach.push(i);
    }
  }
  const pos: number[] = [];
  const idx: number[] = [];
  const n = 7;
  for (let i = 0; i <= n; i++) {
    pos.push(-1, i / n, 0, 1, i / n, 0);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return strewn(
    g,
    Float32Array.from(at),
    new ShaderMaterial({
      side: DoubleSide,
      uniforms: { ...open },
      vertexShader: `attribute vec4 iAt; varying vec2 q; varying float vS; varying vec3 vP; ${OPEN}
        void main() {
          float t = position.y, s = abs(iAt.w); q = position.xy; vS = s;
          float back = step(iAt.z, 0.0), still = 1.0 - 0.6 * uCalm, gust = noise(vec2(iAt.y * 0.55, uT * 1.3)) - 0.35;
          // Waves run along the threads from the knot to the tip, and along the edge.
          float wave1 = sin(uT * 4.2 - t * 4.6 + iAt.y * 1.1 + s * 1.6), sway = sin(uT * 2.3 + iAt.y * 2.1 + s * 9.0);
          float wide = 0.05 * (t < 0.2 ? 1.0 - 0.45 * smoothstep(0.08, 0.2, t) : 0.55 + 0.75 * smoothstep(0.2, 1.0, t));
          vec2 trail = vec2(-t * (0.95 + 0.12 * gust), (0.1 * wave1 + 0.14 * gust) * t * still - 0.1 * t * t), press = vec2(t * (0.52 - 0.4 * t) + 0.05 * wave1 * t * still, -0.42 * t * t + 0.06 * sway * t * still), o = mix(press, trail, back);
          vec3 p = vec3(iAt.x + o.x, 0.02 + o.y, iAt.y + position.x * wide + t * t * (0.05 * sway + 0.12 * gust) * still);
          vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying vec2 q; varying float vS; varying vec3 vP; ${OPEN}
        void main() {
          float strand = 0.6 + 0.4 * sin(q.x * 9.0 + vS * 30.0), knot = smoothstep(0.02, 0.06, q.y) * smoothstep(0.2, 0.15, q.y);
          vec3 tone = mix(vec3(1.0, 0.8, 0.48) * strand, vec3(1.0, 0.6, 0.18), knot) * (1.0 - 0.35 * q.x * q.x);
          vec3 c = tone * lightAt(vP, normalize(vec3(0.0, 1.0, 0.3)), normalize(cameraPosition - vP), 0.3) * 0.95;
          ${FOOT}
        }`,
    }),
  );
}
