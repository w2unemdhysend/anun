import { Float32BufferAttribute, BufferGeometry, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { onRail, type Oval } from './furniture';
import { FOOT, OPEN, strewn, type Shared } from './meadow';

/** High up at night: a sea of clouds in the moonlight, a city in the gaps far below, and the fringe of the carpet in the wind. */

const [TOP, BOTTOM] = [-2.1, -7.4];

/** The clouds are hills the eye travels along, `steps` at a time: near ones hide far ones as they pass. */
export function cloudSea(open: Shared, steps: number): Mesh {
  const g = new PlaneGeometry(90, 70);
  g.rotateX(-Math.PI / 2);
  const m = new Mesh(
    g,
    new ShaderMaterial({
      uniforms: { ...open },
      defines: { STEPS: steps },
      vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vAt; ${OPEN}
        // The carpet flies straight on.
        vec2 ride() { return vec2(uT * 0.1, -uT * 0.42) * (1.0 - 0.45 * uCalm); }
        float heap(vec2 p) {
          p += ride();
          float big = noise(p * 0.13), mid1 = noise(p * 0.34 + 3.0), small = noise(p * 0.9 + 7.0);
          float v = big * 0.52 + mid1 * 0.3 + small * 0.13;
          #if STEPS > 12
          v += noise(p * 2.3 + vec2(uT * 0.05, 1.0)) * 0.05;
          #endif
          return smoothstep(0.32, 0.86, v);
        }
        void main() {
          vec3 to = normalize(vAt - cameraPosition), at = vAt, cloud = vec3(0.0); float hit = 0.0, h = 0.0;
          #if STEPS > 0
          float dy = (${(TOP - BOTTOM).toFixed(1)}) / float(STEPS); vec3 go = to * (dy / max(-to.y, 0.08));
          // Every pixel starts a little deeper or higher than its neighbour, so no steps are seen.
          at += go * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          vec3 first = at; float seen = 0.0;
          for (int i = 0; i < STEPS; i++) {
            h = heap(at.xz);
            float inside = clamp((mix(${BOTTOM.toFixed(1)}, ${TOP.toFixed(1)}, h) - at.y) * ${steps > 20 ? '0.8' : '1.1'}, 0.0, 1.0) * smoothstep(0.0, 0.22, h);
            if (inside > 0.0) {
              // How much cloud lies between here and the moon.
              float block = heap(at.xz + uSunTo.xz * 1.5) - h, sun1 = clamp(0.62 - block * 2.1, 0.0, 1.0), high = clamp((at.y - ${BOTTOM.toFixed(1)}) / ${(TOP - BOTTOM).toFixed(1)}, 0.0, 1.0);
              vec3 own = mix(vec3(0.034, 0.042, 0.15), vec3(0.15, 0.17, 0.4), high) + uSunHue * vec3(0.42, 0.44, 0.52) * sun1 * sun1 * high * high;
              float a = min(inside * ${(14 / Math.max(steps, 1)).toFixed(3)}, 1.0) * (1.0 - hit);
              cloud += own * a; hit += a;
              if (seen < 0.5) { first = at; seen = 1.0; }
              if (hit > 0.97) break;
            }
            at += go;
          }
          cloud /= max(hit, 0.001); if (seen > 0.5) first = mix(at, first, 0.6);
          #else
          h = heap(at.xz); hit = smoothstep(0.1, 0.5, h);
          cloud = mix(vec3(0.05, 0.06, 0.18), vec3(0.3, 0.33, 0.56), smoothstep(-0.12, 0.16, h - heap(at.xz + uSunTo.xz * 1.5)) * h);
          vec3 first = at;
          #endif
          // Streets and windows, seen through the holes.
          // They lie on the ground: the eye's way through the clouds starts a little differently in every pixel and would scatter them.
          vec2 land = cameraPosition.xz + to.xz * ((${BOTTOM.toFixed(1)} - cameraPosition.y) / min(to.y, -0.08));
          vec2 q = (land + ride()) * 2.4, i = floor(q), f = fract(q) - 0.5; float own = hash(i), town = smoothstep(0.42, 0.7, noise(i * 0.12 + 9.0));
          float spark = smoothstep(0.17, 0.0, length(f - (vec2(hash(i + 3.0), hash(i + 5.0)) - 0.5) * 0.6)) * step(0.45, own) * town;
          float road = smoothstep(0.1, 0.0, min(abs(fract(q.x * 0.143) - 0.5), abs(fract(q.y * 0.11) - 0.5)) * 7.0) * town * (0.6 + 0.4 * noise(q * 3.0));
          vec3 below = vec3(0.012, 0.016, 0.05) + mix(vec3(1.0, 0.62, 0.24), vec3(0.7, 0.85, 1.0), step(0.86, own)) * (spark * 1.5 + road * 0.34) * (0.35 + 0.65 * uGlowK) * (0.85 + 0.15 * sin(uT * 2.0 + own * 40.0));
          vec3 c = mix(below, cloud, hit); at = first;
          // The shadow of the carpet travels along on the clouds.
          float under = rimOf((at.xz + uSunTo.xz * 1.2) / (uExtent * 1.05));
          c *= 1.0 - 0.5 * (1.0 - smoothstep(0.8, 1.35, under));
          // A veil just below the carpet.
          float veil = smoothstep(0.55, 0.95, noise((vAt.xz + ride() * 1.8) * vec2(0.22, 0.4)) * 0.7 + noise((vAt.xz + ride() * 1.8) * 1.1) * 0.3);
          c = mix(c, vec3(0.2, 0.23, 0.48), veil * 0.26);
          float far = distance(cameraPosition, at) / length(cameraPosition);
          c = mix(c, uFarHue * 1.2, smoothstep(1.35, 2.6, far) * 0.7) * (0.8 + 0.2 * uGlowK) * (1.0 - 0.2 * uCalm);
          ${FOOT}
        }`,
    }),
  );
  m.position.y = TOP;
  m.renderOrder = 2;
  return m;
}

/** The fringe on both short ends of the carpet: knots, then threads that stream in the wind. */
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
          float gust = noise(vec2(iAt.y * 0.7, uT * 1.7)) - 0.35, sway = sin(uT * 3.1 + iAt.y * 2.1 + s * 3.0) * 0.5 + sin(uT * 5.3 + s * 20.0) * 0.2;
          float wide = 0.05 * (t < 0.2 ? 1.0 - 0.45 * smoothstep(0.08, 0.2, t) : 0.55 + 0.75 * smoothstep(0.2, 1.0, t));
          vec3 p = vec3(iAt.x + iAt.z * t * (0.66 - 0.1 * t), 0.02 - t * t * (0.24 - 0.2 * gust) + sway * t * t * 0.07 * (1.0 - 0.7 * uCalm), iAt.y + position.x * wide + t * t * (0.24 + 0.16 * gust + 0.06 * sway) * (1.0 - 0.5 * uCalm));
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
