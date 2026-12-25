import { DoubleSide, Float32BufferAttribute, Mesh, PlaneGeometry, ShaderMaterial, BufferGeometry, Color } from 'three';
import { dice, FOOT, OPEN, strewn, type Shared } from './meadow';

/** A still lake in the evening: the sky lies on it, the sun breaks in the ripples, and carp circle underneath. */

/** What a ray that leaves the water sees. */
const HEAVEN = /* glsl */ `
vec3 heaven(vec3 r) {
  float up = clamp(r.y, 0.0, 1.0), sun = max(dot(r, uSunTo), 0.0);
  vec3 c = mix(vec3(1.0, 0.42, 0.2), vec3(0.62, 0.26, 0.4), smoothstep(0.0, 0.4, up));
  c = mix(c, vec3(0.13, 0.13, 0.36), smoothstep(0.3, 0.95, up));
  // Long clouds, lit from below.
  vec2 q = r.xz / max(r.y + 0.12, 0.12);
  float puff = smoothstep(0.42, 0.8, noise(vec2(q.x * 0.5 + uT * 0.02, q.y * 1.5)) * 0.65 + noise(vec2(q.x * 1.6, q.y * 4.0) + 3.0) * 0.35);
  c = mix(c, vec3(1.0, 0.5, 0.34), puff * 0.55 * (1.0 - 0.5 * up));
  return c + uSunHue * (pow(sun, 7.0) * 0.16);
}`;

/** Water all around the raft. `rich` adds the small waves that only a good graphics card should have to work out. */
export function lake(open: Shared, rich: 0 | 1 | 2): Mesh {
  const g = new PlaneGeometry(80, 64);
  g.rotateX(-Math.PI / 2);
  const m = new Mesh(
    g,
    new ShaderMaterial({
      uniforms: { ...open, uTurn: open.uTurn! },
      defines: { RICH: rich },
      vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vAt; ${OPEN} ${HEAVEN}
        float swell(vec2 p) {
          float t = uT * (1.0 - 0.5 * uCalm);
          float h = noise(p * 0.55 + vec2(t * 0.22, t * 0.1)) * 0.5 + noise(p * 1.35 - vec2(t * 0.26, -t * 0.2)) * 0.24;
          #if RICH > 0
          h += noise(p * 3.1 + vec2(-t * 0.4, t * 0.45)) * 0.085 + noise(p * 6.7 + vec2(t * 0.6, t * 0.34)) * 0.03;
          #endif
          float rim = rimOf(p / (uExtent + uWide)), out1 = max(rim - 1.0, 0.0);
          // The raft rocks, and rings go out from it.
          h += sin(out1 * 46.0 - t * 2.6) * 0.055 * exp(-out1 * 7.0) * (0.6 + 0.4 * noise(p * 0.8));
          // A card hits the table and the lake feels it too.
          float d = length(p - uOrigin) - uWave;
          h += sin(d * 4.0) * exp(-d * d * 0.5) * uPower * 0.34 * (1.0 - smoothstep(9.0, 18.0, uWave)) * (1.0 - uCalm);
          // Where the pointer touches the water.
          float f = length(p - uTouch.xy);
          h += sin(f * 9.0 - t * 7.0) * exp(-f * 1.3) * uTouch.z * 0.06;
          return h;
        }
        void main() {
          vec2 p = vAt.xz; vec3 to = vAt - cameraPosition; float far = length(to); to /= far;
          float e = 0.045; float h = swell(p);
          // Far away the waves lie closer together than the pixels do: there they are smoother.
          float flat1 = ${rich ? '2.2' : '2.6'} + 2.6 * smoothstep(14.0, 26.0, far);
          vec3 n = normalize(vec3((h - swell(p + vec2(e, 0.0))) / e, flat1, (h - swell(p + vec2(0.0, e))) / e));
          vec3 r = reflect(to, n); r.y = abs(r.y);
          float face = max(dot(-to, n), 0.0), mirror = 0.05 + 0.95 * pow(1.0 - face, 3.4);
          // Under the surface: green where the light goes in, black further down, weeds waving at the bottom.
          float rim = rimOf(p / (uExtent + uWide)), weed = noise(p * 0.8 + n.xz * 1.4 + vec2(sin(uT * 0.3) * 0.1, 0.0));
          vec3 deep1 = mix(vec3(0.008, 0.035, 0.05), vec3(0.03, 0.12, 0.1), weed * weed * 1.3);
          deep1 += vec3(0.05, 0.075, 0.04) * pow(max(h - 0.3, 0.0), 1.5);
          #if RICH > 1
          // Light the waves gather, dancing below.
          float net = 1.0 - abs(noise(p * 1.9 + n.xz * 2.0 + uT * 0.16) - noise(p * 2.1 - n.zx * 2.0 - uT * 0.13)) * 5.0;
          deep1 += vec3(0.22, 0.15, 0.06) * pow(max(net, 0.0), 4.0) * 0.3 * exp(-max(rim - 1.0, 0.0) * 1.2);
          #endif
          vec3 c = mix(deep1, heaven(r) * 0.72, mirror);
          // The raft lies on it: dark right under its edge, a wet line of foam where they meet.
          float gap = rim - 1.0;
          c *= mix(0.22, 1.0, smoothstep(-0.02, 0.1, gap));
          c += vec3(0.9, 0.62, 0.5) * smoothstep(0.02, 0.0, abs(gap - 0.012 - 0.012 * noise(p * 3.0 + uT * 0.4))) * smoothstep(0.35, 0.75, noise(p * 5.0 - uT * 0.3)) * 0.4;
          // The path of the sun, in a thousand pieces.
          float glint = pow(max(dot(r, uSunTo), 0.0), 260.0) * 3.4 + pow(max(dot(r, uSunTo), 0.0), 22.0) * 0.16;
          c += uSunHue * glint * 0.3;
          c *= (0.76 + 0.24 * uGlowK) * (1.0 - 0.2 * uCalm);
          c = airOver(c, vAt);
          ${FOOT}
        }`,
    }),
  );
  m.position.y = -(open.uDrop!.value as number);
  m.renderOrder = 2;
  return m;
}

/** A leaf that floats: round, with a cut to the middle, turned up a little at its edge. */
function pad(): BufferGeometry {
  const [pos, idx]: [number[], number[]] = [[0, 0, 0], []];
  const n = 40;
  for (const [r, up] of [[0.6, 0.004], [0.93, 0.01], [1, 0.07]] as const) {
    for (let i = 0; i <= n; i++) {
      const a = 0.16 + (i / n) * (Math.PI * 2 - 0.32);
      const k = r * (1 + 0.02 * Math.sin(a * 7));
      pos.push(Math.cos(a) * k, up + 0.012 * Math.sin(a * 5) * r, Math.sin(a) * k);
    }
  }
  const row = n + 1;
  for (let i = 0; i < n; i++) {
    idx.push(0, 1 + i, 2 + i);
    for (const s of [1, 1 + row]) idx.push(s + i, s + row + i, s + i + 1, s + i + 1, s + row + i, s + row + i + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Lily pads. `at` holds x, z, which way they are turned and their radius, see lilies.ts. */
export const pads = (at: Float32Array, open: Shared): Mesh =>
  strewn(
    pad(),
    at,
    new ShaderMaterial({
      side: DoubleSide,
      uniforms: { ...open },
      vertexShader: `attribute vec4 iAt; varying vec3 vN, vP; varying vec2 q; varying float vS; ${OPEN}
        void main() {
          float s = iAt.w * 0.98, a = iAt.z + sin(uT * 0.2 + iAt.w * 40.0) * 0.08; vec2 c = vec2(cos(a), sin(a)); q = position.xz; vS = iAt.w;
          float d = length(iAt.xy - uOrigin) - uWave, lift = exp(-d * d * 0.7) * uPower * 0.16 * (1.0 - uCalm) * (1.0 - smoothstep(9.0, 18.0, uWave));
          vec3 p = vec3(position.x * c.x - position.z * c.y, position.y, position.x * c.y + position.z * c.x) * s;
          vN = normalize(vec3(normal.x * c.x - normal.z * c.y, abs(normal.y), normal.x * c.y + normal.z * c.x));
          vP = p + vec3(iAt.x, 0.02 - uDrop + 0.012 * sin(uT * 0.9 + iAt.w * 30.0 + p.x) + lift, iAt.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragmentShader: `varying vec3 vN, vP; varying vec2 q; varying float vS; ${OPEN}
        void main() {
          float r = length(q), a = atan(q.y, q.x), vein = 1.0 - smoothstep(0.0, 0.09, abs(fract(a * 2.86) - 0.5) * r);
          vec3 tone = mix(vec3(0.07, 0.2, 0.05), vec3(0.18, 0.34, 0.08), noise(q * 3.0 + vS * 20.0));
          tone = mix(tone, vec3(0.3, 0.44, 0.14), vein * 0.5 * smoothstep(0.05, 0.3, r));
          tone = mix(tone, vec3(0.42, 0.13, 0.1), smoothstep(0.86, 1.0, r) * 0.7);
          vec3 eye = normalize(cameraPosition - vP), n = normalize(vN + vec3(0.0, 0.4, 0.0));
          vec3 c = tone * lightAt(vP, n, eye, 0.3) + uSunHue * pow(max(dot(n, normalize(uSunTo + eye)), 0.0), 40.0) * 0.07;
          c = airOver(c, vP);
          ${FOOT}
        }`,
    }),
  );

/** Carp under the water. They swim round the raft the way the game goes, and turn when it does. */
export function carp(count: number, open: Shared): Mesh {
  const g = new PlaneGeometry(1, 2, 2, 12);
  g.rotateX(-Math.PI / 2);
  const at = Float32Array.from({ length: count * 4 }, dice(23));
  for (let i = 0; i < count; i++) at[i * 4] = (i + 0.6 * at[i * 4]!) / count;
  const m = strewn(
    g,
    at,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: { ...open },
      vertexShader: `attribute vec4 iAt; varying vec2 q; varying float vS, vFar; uniform float uTurn, uHeading; ${OPEN}
        void main() {
          vec4 s = iAt; float t = uT; q = vec2(position.x * 2.0, position.z); vS = s.w;
          float a = s.x * 6.2832 + uTurn * (0.1 + 0.08 * s.y) + sin(t * 0.13 + s.y * 20.0) * 0.2, r = 1.16 + 0.4 * s.z + 0.05 * sin(t * 0.4 + s.w * 30.0);
          vec2 dir = vec2(cos(a), sin(a)), nose = normalize(vec2(-dir.y, dir.x) * uHeading + dir * (0.3 * sin(t * 0.5 + s.z * 9.0) + 1.0 - abs(uHeading)));
          // The body bends from the head to the tail.
          float back = max(-position.z + 0.3, 0.0), bend = sin(t * 3.4 * (0.6 + 0.4 * s.w) + position.z * 2.2 + s.x * 30.0) * back * back * 0.14;
          vec2 w = (position.x + bend) * vec2(-nose.y, nose.x) + position.z * nose;
          vec3 p = vec3(dir.x * uExtent.x * r + w.x * 0.62, -uDrop - 0.02, dir.y * uExtent.y * r + w.y * 0.62);
          vFar = distance(p, cameraPosition) / length(cameraPosition);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying vec2 q; varying float vS, vFar; ${OPEN}
        void main() {
          float z = q.y, x = abs(q.x);
          float body = x - 0.42 * sqrt(max(1.0 - pow((z - 0.18) / 0.82, 2.0), 0.0)) * smoothstep(-0.75, 0.2, z), tail = max(x - 0.5 * smoothstep(-0.52, -1.0, z) - 0.06, max(z + 0.5, -1.0 - z + 0.22 * (0.5 - x)));
          float fin = max(length(vec2(x - 0.44, (z - 0.24 + (x - 0.4) * 0.9) * 1.9)) - 0.24, -z - 0.1);
          float d = min(min(body, tail), fin); if (d > 0.03) discard;
          vec3 skin = mix(vec3(0.95, 0.85, 0.72), vec3(1.0, 0.24, 0.04), smoothstep(0.42, 0.55, noise(vec2(q.x * 1.6, z * 2.3) + vS * 37.0) + (vS > 0.6 ? 0.25 : 0.0)));
          skin = mix(skin, skin * vec3(0.7, 0.75, 0.8), step(body, 0.0) * 0.0 + step(0.0, body) * 0.6);
          skin *= 1.0 - 0.5 * smoothstep(0.0, 0.4, x) * step(body, 0.0);
          // Seen through water: soft at the edge, greener and dimmer.
          float seen = smoothstep(0.03, -0.05, d) * mix(0.5, 0.78, step(body, 0.0)) * (0.8 + 0.2 * noise(q * 3.0 + uT));
          vec3 c = skin * vec3(0.5, 0.62, 0.5) * (0.78 + 0.22 * uGlowK) * (1.0 - 0.2 * uCalm);
          gl_FragColor = vec4(c, seen * (1.0 - smoothstep(1.2, 1.7, vFar)));
          #include <colorspace_fragment>
        }`,
    }),
  );
  m.renderOrder = 3;
  return m;
}

/** Paper lanterns that drift, or rise: a box of light with a shadow of its frame. `up` lets them float in the air, or is a `floatAt` of their own. */
export function lanterns(at: Float32Array, open: Shared, tones: readonly [string, string], size: number, up: Up): Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  // Eight sides that open a little to the top, and a lid of paper.
  const n = 8;
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    const ring = (t: number, y: number, r: number): [number, number, number] => [Math.cos(t) * r, y, Math.sin(t) * r];
    const rows = [[0, 0.32], [0.5, 0.42], [1, 0.4], [1.16, 0.26]] as const;
    for (let k = 0; k + 1 < rows.length; k++) {
      const [[y0, r0], [y1, r1]] = [rows[k]!, rows[k + 1]!];
      const quad = [ring(a, y0, r0), ring(b, y0, r0), ring(b, y1, r1), ring(a, y0, r0), ring(b, y1, r1), ring(a, y1, r1)];
      const edge = [[0, y0], [1, y0], [1, y1], [0, y0], [1, y1], [0, y1]];
      quad.forEach((p, j) => {
        pos.push(...p);
        uv.push(...edge[j]!);
        nor.push(Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2));
      });
    }
    for (const p of [ring(a, 1.16, 0.26), ring(b, 1.16, 0.26), [0, 1.2, 0]]) (pos.push(...(p as [number, number, number])), uv.push(0.5, 1.16), nor.push(0, 1, 0));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  return strewn(
    g,
    at,
    new ShaderMaterial({
      side: DoubleSide,
      uniforms: { ...open, uA: { value: new Color(tones[0]) }, uB: { value: new Color(tones[1]) } },
      vertexShader: `attribute vec4 iAt; varying vec2 vU; varying vec3 vN, vP; varying float vS; ${OPEN}
        ${FLOAT(up)}
        void main() {
          vU = uv; vS = iAt.w; float a = iAt.z + uT * 0.1; mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a));
          vec3 p = position * ${size.toFixed(2)} * (0.8 + 0.4 * iAt.w); p.xz = m * p.xz; p.xy += vec2(-p.y, p.x) * sin(uT * 0.8 + iAt.w * 40.0) * 0.07;
          vN = normal; vN.xz = m * vN.xz; vP = p + floatAt(iAt); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragmentShader: `varying vec2 vU; varying vec3 vN, vP; varying float vS; uniform vec3 uA, uB; uniform float uHdr; ${OPEN}
        void main() {
          vec3 eye = normalize(cameraPosition - vP); float face = abs(dot(normalize(vN), eye));
          float flame = exp(-pow((vU.y - 0.22) * 1.9, 2.0)) * (0.55 + 0.45 * face), wire = max(smoothstep(0.93, 0.98, abs(vU.x - 0.5) * 2.0), max(smoothstep(0.04, 0.015, vU.y), smoothstep(0.035, 0.02, abs(vU.y - 1.0))));
          float shiver = 1.0 + 0.09 * sin(uT * 8.0 + vS * 50.0) * sin(uT * 5.1 + vS * 20.0) * (1.0 - uCalm);
          vec3 tone = fract(vS * 13.0) < 0.6 ? uA : uB, c = tone * (0.24 + 0.95 * flame) * shiver * (0.92 + 0.16 * noise(vU * vec2(9.0, 14.0) + vS * 9.0));
          c += vec3(1.0, 0.86, 0.5) * pow(flame, 5.0) * 0.5; c *= mix(0.7, mix(1.0, 1.5, step(1.01, uHdr)), uGlowK) * (1.0 - 0.3 * uCalm); c *= 1.0 - 0.75 * wire;
          ${FOOT}
        }`,
    }),
  );
}

/** Where a lantern is right now. Its light uses the same sum, so both always go together. */
export type Up = readonly [number, number] | string | null;
export const FLOAT = (up: Up): string => typeof up === 'string' ? up : `vec3 floatAt(vec4 s) {
  float t = uT; vec3 p = vec3(s.x, -uDrop - 0.04, s.y); p.xz += vec2(sin(t * 0.11 + s.w * 30.0), cos(t * 0.09 + s.w * 50.0)) * 0.3;
  ${up ? `p.y = mix(${up[0].toFixed(2)}, ${up[1].toFixed(2)}, 0.5 + 0.5 * sin(t * 0.13 + s.w * 40.0));` : `float d = length(s.xy - uOrigin) - uWave; p.y += 0.02 * sin(t * 1.1 + s.w * 20.0) + exp(-d * d * 0.7) * uPower * 0.2 * (1.0 - uCalm) * (1.0 - smoothstep(9.0, 18.0, uWave));`}
  return p;
}`;
