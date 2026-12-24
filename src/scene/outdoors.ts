import { BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, InstancedMesh, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { PropKind } from './boards';
import type { Built, Yard } from './diorama';
import type { Oval } from './furniture';
import { cloudSea, fringe } from './heights';
import { carp, FLOAT, lake, lanterns, pads } from './lake';
import { glow, halo, many } from './lamps';
import { BARK, basket, blades, dice, FOOT, meadow, flowers, NATURE, OPEN, openAir, solid, strewn, toadstools, trunk, wings, type Shared } from './meadow';
import { rimOf } from './outline';
import { rock } from './shapes';
import { place } from './yard';

/** The places without a room around them: what is under the players, and what stands there. */

const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);

/** Where the fire burns. It is the same on every screen, because its light falls on every blade of grass. */
/** Where the tent stands. */
const pitchOf = ({ x, z }: Oval, drop: number): Vector3 => V(x * 1.02 + 2, -drop, -z * 0.7 - 2);
export const hearth = ({ x, z }: Oval, drop: number): Vector3 => V(-x * 1.03 - 1.5, 0.35 - drop, -z * 0.62 - 1.9);

const AIR: Partial<Record<PropKind, keyof typeof NATURE>> = { grove: 'glade', campfire: 'camp', afloat: 'raft', clouds: 'carpet' };

/** The open air of a place: one set of numbers for everything in it. */
export function airOf(y: Pick<Yard, 'board' | 'oval' | 'kit' | 'clock'>): Shared | null {
  const id = AIR[y.board.props];
  return id ? openAir(NATURE[id], y.board, y.kit, y.clock, id === 'camp' ? hearth(y.oval, y.board.floor!.drop) : null) : null;
}

/** What is under the players. Every preset has it. */
export function groundOf({ board, oval, kit }: Yard, open: Shared): Mesh[] {
  const { plan } = kit;
  if (board.props === 'grove') return meadow('glade', oval, board, kit, open);
  if (board.props === 'campfire') {
    const [fire, tent] = [hearth(oval, 0), pitchOf(oval, 0)];
    // Nobody pitches a tent over tall grass, and none grows around a fire.
    return meadow('camp', oval, board, kit, open, [[fire.x, fire.z, 1.75], [tent.x, tent.z, 1.95]]);
  }
  if (board.props === 'afloat') return [lake(open, plan.detail < 2 ? 0 : plan.props > 1 ? 2 : 1)];
  if (board.props === 'clouds') return [cloudSea(open, { lite: 0, low: 6, balanced: 12, high: 24, ultra: 34 }[plan.tier])];
  return [];
}

/** Stones that have lain there for a long time. */
const stones = (at: readonly { p: Vector3; s: number; turn: number }[], open: Shared, moss: number): InstancedMesh => {
  const g = rock();
  g.scale(1, 0.72, 1);
  return many(
    g,
    solid(
      open,
      `float a = noise(vAt.xz * 3.0 + vAt.y * 4.0), b = noise(vAt.xz * 11.0 + vAt.y * 13.0);
      tone = mix(vec3(0.13, 0.12, 0.11), vec3(0.36, 0.34, 0.31), a * 0.7 + b * 0.3); h = a * 0.05 + b * 0.025;
      float moss = smoothstep(0.35, 0.75, n.y * 0.7 + noise(vAt.xz * 1.6 + 5.0) * 0.6 - ${(1 - moss).toFixed(2)});
      tone = mix(tone, mix(vec3(0.06, 0.13, 0.02), vec3(0.2, 0.31, 0.05), noise(vAt.xz * 15.0 + vAt.y * 8.0)), moss); h += moss * noise(vAt.xz * 19.0) * 0.04;
      dark = 0.42 + 0.58 * smoothstep(0.0, 0.35, vAt.y + uDrop);`,
    ),
    at,
  );
};

/** A log with its bark on and its rings showing, lying along x. */
function log(open: Shared, at: readonly { p: Vector3; s: Vector3; turn: number; tilt?: number }[], charred = false): InstancedMesh[] {
  const g = new CylinderGeometry(1, 1, 1, 28, 6, true);
  g.rotateZ(Math.PI / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getY(i));
    const k = 1 + 0.05 * Math.sin(a * 7 + p.getX(i) * 5) + 0.03 * Math.sin(a * 13);
    p.setXYZ(i, p.getX(i), p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  const ends = new CylinderGeometry(0.97, 0.97, 1.004, 28, 1, false);
  ends.rotateZ(Math.PI / 2);
  // Only the two lids are wanted.
  const lids = ends.toNonIndexed();
  const groups = ends.groups[1]!.start;
  const keep = (name: string, size: number): Float32BufferAttribute => new Float32BufferAttribute(Array.from(lids.getAttribute(name).array).slice(groups * size), size);
  const cut = new BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) cut.setAttribute(name, keep(name, size));
  const bark = `float u = vU.x * 22.0, ridge = 1.0 - abs(noise(vec2(u + noise(vec2(u * 0.5, vU.y * 5.0)) * 1.4, vU.y * 3.0 + vOwn.x)) * 2.0 - 1.0);
    h = ridge * ridge * 0.07; tone = mix(vec3(0.05, 0.03, 0.02), vec3(0.27, 0.17, 0.1), ridge * 0.8 + 0.2 * noise(vU * vec2(60.0, 9.0)));
    ${charred ? 'float coal = smoothstep(0.35, 0.75, vU.y + noise(vU * 9.0) * 0.3); tone *= 1.0 - 0.9 * coal; self = vec3(1.0, 0.22, 0.03) * coal * smoothstep(0.55, 0.8, noise(vAt.xz * 9.0 + vAt.y * 7.0 + uT * 0.25)) * 1.6 * (0.5 + 0.5 * uGlowK);' : 'float moss = smoothstep(0.6, 0.85, n.y * 0.55 + noise(vAt.xz * 2.0) * 0.6); tone = mix(tone, vec3(0.13, 0.21, 0.04), moss);'}
    dark = 0.45 + 0.55 * smoothstep(0.0, 0.3, vAt.y + uDrop);`;
  const rings = 'vec2 q = vU - 0.5; float r = length(q) * 2.0; tone = mix(vec3(0.62, 0.42, 0.24), vec3(0.4, 0.23, 0.11), smoothstep(0.3, 0.9, fract(r * 9.0 + noise(q * 6.0) * 0.8))) * (1.0 - 0.4 * smoothstep(0.75, 1.0, r));';
  return [many(g, solid(open, bark), at), many(cut, solid(open, rings), at)];
}

/** Fronds of a fern: arched leaves with many small ones on both sides. */
function ferns(at: readonly { p: Vector3; s: number }[], open: Shared): Mesh {
  const [pos, idx]: [number[], number[]] = [[], []];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    pos.push(-1, i / n, 0, 0, i / n, 0, 1, i / n, 0);
    const k = i * 3;
    if (i < n) idx.push(k, k + 1, k + 4, k, k + 4, k + 3, k + 1, k + 2, k + 5, k + 1, k + 5, k + 4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const rnd = dice(41);
  // x, z, direction, and size with chance behind the comma.
  const each = 11;
  const seeds = Float32Array.from(at.flatMap(({ p, s }) => Array.from({ length: each }, (_, i) => [p.x, p.z, ((i + rnd() * 0.6) / each) * 6.2832, Math.round(s * 10) + rnd() * 0.98]).flat()));
  return strewn(
    g,
    seeds,
    new ShaderMaterial({
      side: DoubleSide,
      uniforms: { ...open },
      vertexShader: `attribute vec4 iAt; varying vec2 q; varying vec3 vN, vP; varying float vS; ${OPEN}
        void main() {
          float t = position.y, s = fract(iAt.w), big = floor(iAt.w) * 0.1 * (0.75 + 0.5 * s); vec2 dir = vec2(cos(iAt.z), sin(iAt.z)), side = vec2(-dir.y, dir.x);
          float sway = sin(uT * 1.3 + s * 40.0 + iAt.x) * 0.05 * uWind * (1.0 - 0.6 * uCalm), a = t * (1.5 + 0.5 * s) + sway * t;
          vec2 arc = vec2(1.0 - cos(a), sin(a)) / (1.5 + 0.5 * s);
          float wide = 0.3 * pow(sin(3.1416 * min(t * 0.86 + 0.13, 1.0)), 0.8);
          vec3 p = vec3(iAt.x, -uDrop, iAt.y) + vec3(dir.x * (arc.x * 1.25 + 0.05), arc.y * 0.95 - abs(position.x) * wide * 0.3, dir.y * (arc.x * 1.25 + 0.05)) * big + vec3(side.x, 0.0, side.y) * position.x * wide * big;
          q = position.xy; vS = s; vP = p; vN = normalize(vec3(-dir.x * cos(a) + side.x * position.x * 0.4, 0.4 + sin(a), -dir.y * cos(a) + side.y * position.x * 0.4));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying vec2 q; varying vec3 vN, vP; varying float vS; ${OPEN}
        void main() {
          // Small leaves point to the tip; between them there is air.
          float x = abs(q.x), row = fract(q.y * 17.0 - x * 1.7), leaf = abs(row - 0.5) * 2.0 - 0.86 * sqrt(max(1.0 - x * 1.02, 0.0));
          if (leaf > 0.0 && x > 0.05) discard;
          vec3 eye = normalize(cameraPosition - vP), n = normalize(vN); n *= dot(n, eye) < 0.0 ? -1.0 : 1.0;
          vec3 tone = mix(vec3(0.06, 0.2, 0.03), vec3(0.22, 0.42, 0.08), q.y * 0.6 + 0.4 * vS) * (0.75 + 0.35 * smoothstep(0.0, -0.5, leaf)); tone = mix(tone, vec3(0.28, 0.24, 0.08), step(x, 0.05) * 0.6);
          vec3 c = airOver(tone * lightAt(vP, n, eye, 0.7) * mix(0.35, 1.0, smoothstep(0.0, 0.5, q.y)), vP);
          ${FOOT}
        }`,
    }),
  );
}

/** Light that falls through the crowns in long bars, with dust in it. */
function shafts(at: readonly { p: Vector3; s: number; turn: number }[], open: Shared): InstancedMesh {
  const m = new ShaderMaterial({
    ...glow,
    side: DoubleSide,
    uniforms: { ...open },
    vertexShader: `varying vec2 q; varying vec3 vP; varying float vS; ${OPEN}
      void main() { q = position.xy * vec2(2.0, 1.0) + vec2(0.0, 0.5); vS = instanceMatrix[3].x; vec3 foot = instanceMatrix[3].xyz; float s = length(instanceMatrix[0].xyz);
        // It stands in the direction of the sun and shows its broad side.
        vec3 side = normalize(cross(uSunTo, cameraPosition - foot)); vP = foot + uSunTo * q.y * 9.0 + side * position.x * s * (1.0 - 0.3 * q.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: `varying vec2 q; varying vec3 vP; varying float vS; ${OPEN}
      void main() { float x = abs(q.x), bar = pow(max(1.0 - x * x, 0.0), 2.0) * smoothstep(0.0, 0.16, q.y) * smoothstep(1.0, 0.5, q.y);
        bar *= 0.55 + 0.45 * noise(vec2(q.x * 3.0 + vS * 5.0, uT * 0.12)); float dust = smoothstep(0.86, 1.0, noise(vP.xy * 9.0 + vec2(uT * 0.2, -uT * 0.13)));
        gl_FragColor = vec4(uSunHue * vec3(1.0, 0.94, 0.7) * bar * (0.04 + 0.1 * dust) * (0.3 + 0.7 * uGlowK) * (1.0 - 0.5 * uCalm), 0.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = many(new PlaneGeometry(1, 1), m, at);
  mesh.renderOrder = 6;
  return mesh;
}

/** A fire of logs: tongues that rise, tear off and vanish, from white at the heart to a dark red rim. */
function blaze(at: Vector3, open: Shared): Mesh {
  const m = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      ...glow,
      uniforms: { ...open, uFrom: { value: at } },
      vertexShader: `varying vec2 q; uniform vec3 uFrom; ${OPEN}
        void main() { q = vec2(position.x * 2.0, position.y + 0.5); vec4 mv = viewMatrix * vec4(uFrom + vec3(0.0, q.y * 1.75, 0.0), 1.0); mv.x += position.x * 1.9; gl_Position = projectionMatrix * mv;
          vec4 front = projectionMatrix * (mv + vec4(0.0, 0.0, 0.8, 0.0)); gl_Position.z = front.z / front.w * gl_Position.w; }`,
      fragmentShader: `varying vec2 q; uniform float uHdr; ${OPEN}
        void main() {
          float t = uT * (1.0 - 0.45 * uCalm), y = q.y, x = q.x;
          // Hot air pulls the noise upwards, faster the higher it is.
          vec2 p = vec2(x * 2.3 + sin(t * 1.7 + y * 3.0) * 0.14 * y, y * 2.3 - t * 2.1);
          float n = noise(p) * 0.55 + noise(p * 2.1 + 5.0) * 0.3 + noise(p * 4.3 + 9.0) * 0.15;
          float body = 1.0 - abs(x) / (0.62 * pow(max(1.0 - y, 0.0), 0.62) * smoothstep(-0.12, 0.16, y) + 0.001);
          float heat = body * 1.15 + (n - 0.5) * (1.1 + 1.6 * y) - y * 0.42;
          float in1 = smoothstep(0.0, 0.22, heat);
          vec3 c = mix(vec3(0.62, 0.07, 0.01), vec3(1.0, 0.34, 0.04), smoothstep(0.04, 0.34, heat));
          c = mix(c, vec3(1.0, 0.72, 0.24), smoothstep(0.3, 0.72, heat)); c = mix(c, vec3(1.0, 0.94, 0.7), smoothstep(0.72, 1.15, heat));
          gl_FragColor = vec4(c * in1 * smoothstep(1.0, 0.72, abs(x)) * smoothstep(1.0, 0.8, y) * mix(0.75, mix(1.0, 1.35, step(1.01, uHdr)), uGlowK) * (1.0 - 0.25 * uCalm), 0.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  m.renderOrder = 5;
  return m;
}

/** Sparks that the fire lets go. */
function sparks(at: Vector3, count: number, open: Shared): Mesh {
  const rnd = dice(61);
  const m = strewn(
    new PlaneGeometry(1, 1),
    Float32Array.from({ length: count * 4 }, rnd),
    new ShaderMaterial({
      ...glow,
      uniforms: { ...open, uFrom: { value: at } },
      vertexShader: `attribute vec4 iAt; varying vec2 q; varying float vL; uniform vec3 uFrom; ${OPEN}
        void main() { float life = fract(uT * (0.16 + 0.2 * iAt.w) + iAt.z); vL = life; q = position.xy * 2.0;
          vec3 p = uFrom + vec3((iAt.x - 0.5) * 0.6, life * (2.0 + 2.6 * iAt.y), (iAt.y - 0.5) * 0.6); p.xz += vec2(sin(life * 7.0 + iAt.x * 30.0), cos(life * 6.0 + iAt.w * 30.0)) * 0.42 * life + vec2(0.7, 0.2) * life * life;
          vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += position.xy * (0.045 + 0.05 * iAt.w) * (1.0 - life); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 q; varying float vL; uniform float uHdr; ${OPEN}
        void main() { float d = max(1.0 - length(q), 0.0); gl_FragColor = vec4(mix(vec3(1.0, 0.8, 0.4), vec3(1.0, 0.25, 0.05), vL) * d * 1.6 * mix(0.6, uHdr, uGlowK) * (1.0 - 0.6 * uCalm), 0.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  m.renderOrder = 6;
  return m;
}

/** A tent lit from inside. */
function tent(at: Vector3, turn: number, open: Shared): InstancedMesh {
  const [w, d, high] = [1.7, 1.5, 1.9];
  const pos: number[] = [];
  const uv: number[] = [];
  const n = 14;
  // Two sides of cloth that sag between the ridge and the pegs, and a front in two halves.
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const P = (u: number, v: number): [number, number, number] => [s * w * (1 - v) * (1 - 0.18 * Math.sin(v * Math.PI)), high * v - 0.1 * Math.sin(u * Math.PI) * v, (u * 2 - 1) * d * (1 + 0.1 * (1 - v))];
        const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]] as const;
        for (const [a, b] of c) (pos.push(...P(a / n, b / n)), uv.push(a / n, b / n));
      }
    }
    // The flap hangs open towards the front.
    for (const [a, b, c] of [[[s * w * 1.02, 0], [0, high], [s * w * 0.28, 0]]] as const) for (const [x, y] of [a, b, c]) (pos.push(x!, y!, d * 1.08), uv.push(2 + Math.abs(x!) / w, y! / high));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return many(
    g,
    solid(
      open,
      `float weave = noise(vU * vec2(90.0, 60.0)) * 0.08, seam = smoothstep(0.014, 0.006, abs(fract(vU.x * 3.0) - 0.5) * 0.33);
      tone = mix(vec3(0.62, 0.24, 0.09), vec3(0.72, 0.62, 0.42), step(0.8, vU.y) * step(vU.x, 1.5)) * (0.9 + weave); tone *= 1.0 - 0.4 * seam; h = seam * 0.02 + noise(vU * vec2(5.0, 3.0)) * 0.12;
      // A lantern hangs inside and shines through the cloth.
      self = vec3(1.0, 0.5, 0.17) * tone * (0.85 * exp(-pow((vU.y - 0.36) * 2.6, 2.0)) * (0.5 + 0.5 * uGlowK)) * (1.0 + 0.05 * sin(uT * 3.0));`,
      {},
      0.3,
    ),
    [{ p: at, turn, s: 1 }],
  );
}

/** Seeds for things that float: inside a ring around the table, apart from each other. */
export function afloat(count: number, oval: Oval, wide: number, ring: readonly [number, number], apart: number, seed: number, only: (x: number, z: number) => boolean = () => true): Float32Array {
  const rnd = dice(seed);
  const out: number[] = [];
  for (let tries = 0; out.length < count * 4 && tries < count * 80; tries++) {
    const [a, k] = [rnd() * 6.2832, ring[0] + (ring[1] - ring[0]) * rnd()];
    const [x, z] = [Math.cos(a) * (oval.x + wide) * k, Math.sin(a) * (oval.z + wide) * k];
    if (rimOf(oval.form ?? 'oval', x / (oval.x + wide), z / (oval.z + wide)) < ring[0] - 0.02 || !only(x, z)) continue;
    if (Array.from({ length: out.length / 4 }, (_, i) => Math.hypot(out[i * 4]! - x, out[i * 4 + 1]! - z)).some((d) => d < apart)) continue;
    out.push(x, z, rnd() * 6.2832, rnd());
  }
  return Float32Array.from(out);
}

/** The light a lantern throws on the water, long and broken, or into the air around it. */
function shine(at: Float32Array, open: Shared, size: number, up: readonly [number, number] | null): Mesh[] {
  const sheet = (flat: boolean): Mesh => {
    const m = strewn(
      new PlaneGeometry(1, 1),
      at,
      new ShaderMaterial({
        ...glow,
        uniforms: { ...open },
        vertexShader: `attribute vec4 iAt; varying vec2 q; varying vec3 vP; ${OPEN} ${FLOAT(up)}
          void main() { q = position.xy * 2.0; vec3 p = floatAt(iAt);
            ${flat ? `vP = p + vec3(position.x * ${(size * 3).toFixed(2)}, 0.05, position.y * ${(size * 4.6).toFixed(2)} + ${(size * 1.1).toFixed(2)}); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);` : `vP = p; vec4 mv = viewMatrix * vec4(p + vec3(0.0, ${(size * 0.5).toFixed(2)}, 0.0), 1.0); mv.xy += position.xy * ${(size * 5).toFixed(2)}; gl_Position = projectionMatrix * mv; vec4 front = projectionMatrix * (mv + vec4(0.0, 0.0, ${(size * 2.5).toFixed(2)}, 0.0)); gl_Position.z = front.z / front.w * gl_Position.w;`} }`,
        fragmentShader: `varying vec2 q; varying vec3 vP; ${OPEN}
          void main() { float d = max(1.0 - length(q), 0.0);
            ${flat ? 'd *= d * (0.35 + 1.1 * smoothstep(0.35, 0.75, noise(vec2(vP.x * 1.6, vP.z * 6.0 - uT * 0.7))));' : 'd = d * d * d * 0.55 + d * d * 0.08;'}
            gl_FragColor = vec4(vec3(1.0, 0.5, 0.16) * d * ${flat ? '0.7' : '0.8'} * uGlowK * (1.0 - 0.4 * uCalm), 0.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    m.renderOrder = flat ? 3 : 5;
    return m;
  };
  return up ? [sheet(false)] : [sheet(true), sheet(false)];
}

export const OUTDOORS: Record<'grove' | 'campfire' | 'afloat' | 'clouds', (y: Yard) => Built> = {
  /** Old trees around a clearing, and somebody has brought a picnic. */
  grove({ board, oval, kit, open: air, spots }) {
    const open = air!;
    const drop = board.floor!.drop;
    const rich = kit.plan.props > 1;
    const { x, z } = oval;
    const back = -(z * 1.25 + 3.5);
    const trees = [[-x * 1.5 - 0.5, back + 0.7, 0.85], [-x * 0.72, back - 0.7, 0.62], [x * 0.62, back - 0.5, 0.7], [x * 1.5 + 0.6, back + 0.9, 0.92], [-x * 2.1 - 1.4, -z * 0.35, 0.8], [x * 2.15 + 1.5, -z * 0.2, 0.75]] as const;
    const wood = many(trunk(7), solid(open, BARK), trees.map(([px, pz, s], i) => ({ p: V(px, -drop, pz), s: V(s, 1, s), turn: i * 1.9 })));
    const parts: (Mesh | InstancedMesh)[] = [wood];
    const at = spots.map((i) => place(oval, i, -drop));
    const near = (p: Vector3, a: number, far: number, y = 0): Vector3 => p.clone().add(V(Math.cos(a) * far, y, Math.sin(a) * far));
    const first = at[0] ?? V(-x - 2.6, -drop, -z * 0.9);
    const second = at[1] ?? V(x + 2.6, -drop, -z * 0.9);
    parts.push(...basket(first, 0.5, open));
    parts.push(stones([{ p: near(second, 0.5, 0.5, 0.12), s: 1.35, turn: 0.4 }, { p: near(second, 2.7, 1.15, 0.04), s: 0.7, turn: 2 }, { p: near(second, -1, 1.35, 0.02), s: 0.5, turn: 4 }, { p: V(-x - 2.3, -drop + 0.05, z * 0.25), s: 0.7, turn: 1 }], open, 0.75));
    parts.push(toadstools([{ p: near(second, 1.9, 1.25), s: 0.62, turn: 0, tilt: 0.08 }, { p: near(second, 1.55, 1.55), s: 0.42, turn: 2, tilt: -0.16 }, { p: near(second, 2.25, 1.6), s: 0.34, turn: 4, tilt: 0.14 }, { p: V(trees[1][0] + 1.25, -drop, trees[1][1] + 1.35), s: 0.7, turn: 1, tilt: 0.1 }, { p: V(trees[1][0] + 1.75, -drop, trees[1][1] + 1.1), s: 0.46, turn: 3, tilt: -0.1 }], open));
    if (rich) {
      parts.push(ferns([[-x * 1.55 + 0.6, back + 2.1, 1.5], [x * 1.5 - 0.2, back + 2.4, 1.6], [0.2, back + 0.2, 1.3], [-x * 2 + 0.2, -z * 0.35 + 1.4, 1.4], [x * 2 - 0.1, -z * 0.2 + 1.3, 1.4], [x * 0.9, back + 0.3, 1.2]].map(([px, pz, s]) => ({ p: V(px!, -drop, pz!), s: s! })), open));
      parts.push(...log(open, [{ p: V(x * 1.02, -drop + 0.24, back + 1.9), s: V(3.1, 0.34, 0.34), turn: 0.24 }]));
      parts.push(shafts([[-x * 0.95, back + 2.2, 2.4], [-x * 0.2, back + 0.9, 1.5], [x * 0.75, back + 1.7, 2.1], [-x * 1.7, -z * 0.4, 1.9]].map(([px, pz, s], i) => ({ p: V(px!, -drop, pz!), s: s!, turn: i })), open));
    }
    parts.push(wings(rich ? 9 : 5, open, ['#f0a028', '#5aa8f0', '#2a1a12'], 0.21, [0.35, 1.5], 1.02));
    return { parts, lamps: [] };
  },

  /** A fire in a ring of stones, a tent, logs to sit on. */
  campfire({ board, oval, kit, clock, open: air, spots }) {
    const open = air!;
    const drop = board.floor!.drop;
    const rich = kit.plan.props > 1;
    const { x, z } = oval;
    const fire = hearth(oval, drop);
    const low = V(fire.x, -drop, fire.z);
    const back = -(z * 1.25 + 4.4);
    const round = Array.from({ length: 9 }, (_, i) => ({ p: low.clone().add(V(Math.cos(i * 0.698) * 0.92, 0.12, Math.sin(i * 0.698) * 0.92)), s: 0.42 + 0.1 * Math.sin(i * 5), turn: i * 2.1 }));
    const parts: (Mesh | InstancedMesh)[] = [
      stones([...round, { p: V(x + 3, -drop + 0.1, z * 0.1), s: 1.1, turn: 1 }, { p: V(x + 2.1, -drop, z * 0.45), s: 0.6, turn: 3 }], open, 0.25),
      ...log(open, [0, 1, 2, 3].map((i) => ({ p: low.clone().add(V(Math.cos(i * 1.57 + 0.4) * 0.26, 0.27, Math.sin(i * 1.57 + 0.4) * 0.26)), s: V(0.95, 0.1, 0.1), turn: -i * 1.57 - 0.4, tilt: -0.5 })), true),
      ...log(open, [{ p: low.clone().add(V(0.5, 0.26, -2.1)), s: V(2.6, 0.3, 0.3), turn: 0.1 }, { p: low.clone().add(V(-2.1, 0.26, 0.4)), s: V(2.2, 0.28, 0.28), turn: 1.35 }]),
      many(trunk(7), solid(open, BARK), [[-x * 1.75 - 1.4, back + 0.6, 0.8], [-x * 0.12, back - 1.6, 0.74], [x * 0.75, back - 0.9, 0.86], [x * 2 + 1.9, back + 1.6, 0.9]].map(([px, pz, s], i) => ({ p: V(px!, -drop, pz!), s: V(s!, 1, s!), turn: i * 2.3 + 1 }))),
      blaze(low.clone().add(V(0, 0.12, 0)), open),
      halo([fire.clone().add(V(0, 0.35, 0))], '#ff8030', 5.4, 0.34, clock, 1),
      sparks(low.clone().add(V(0, 0.5, 0)), rich ? 70 : 30, open),
      tent(pitchOf(oval, drop), -0.62, open),
    ];
    // Somebody has left a lamp where it is free.
    const stand = spots.map((i) => place(oval, i, -drop)).find((p) => p.x > 0 && p.z > 0);
    if (stand && rich) parts.push(toadstools([{ p: stand, s: 0.7, turn: 0, tilt: 0.1 }, { p: stand.clone().add(V(0.5, 0, 0.3)), s: 0.45, turn: 2, tilt: -0.12 }], open));
    if (rich) parts.push(ferns([[-x * 1.75 + 0.5, back + 1.9, 1.3], [x * 0.2, back + 0.2, 1.4], [x * 2 + 0.2, back + 2.9, 1.4]].map(([px, pz, s]) => ({ p: V(px!, -drop, pz!), s: s! })), open));
    return { parts, lamps: [{ at: fire.clone().add(V(0, 0.9, 0)), color: '#ff8a3c', power: 34, flicker: 1 }, { at: V(x * 1.02 + 1.4, -0.3, -z * 0.7 - 1), color: '#ffa050', power: 9, flicker: 0.1 }] };
  },

  /** Lily pads, reeds, paper lanterns and carp. */
  afloat({ board, oval, kit, open: air }) {
    const open = air!;
    const rich = kit.plan.props > 1;
    const wide = board.rail.wide;
    const { x, z } = oval;
    const boats = afloat(rich ? 9 : 5, oval, wide, [1.24, 1.95], 2.6, 19, (_, pz) => pz < z * 0.7);
    // Leaves keep together in the corners, away from the lanterns.
    const cluster = (px: number, pz: number): boolean => Math.sin(px * 0.5 + 1.3) * Math.cos(pz * 0.55) > 0.12 && !Array.from({ length: boats.length / 4 }, (_, i) => Math.hypot(boats[i * 4]! - px, boats[i * 4 + 1]! - pz)).some((d) => d < 1.1);
    const leaves = afloat(rich ? 44 : 22, oval, wide, [1.13, 2.1], 0.78, 7, cluster);
    const blooms = Float32Array.from(Array.from({ length: Math.min(9, leaves.length / 4) }, (_, i) => [leaves[i * 20]! + 0.24, leaves[i * 20 + 1]! + 0.1, i * 1.3, leaves[i * 20 + 3]!]).flat().map((v) => (Number.isFinite(v) ? v : 99)));
    const rnd = dice(31);
    const reeds: number[] = [];
    for (const [px, pz, n] of [[-x * 1.55 - 1.8, -z * 1.25 - 1.9, 90], [x * 1.6 + 1.6, -z * 1.3 - 1.4, 80], [x * 0.35, -z * 1.4 - 4.4, 50]] as const) {
      for (let i = 0; i < n * (rich ? 1 : 0.5); i++) {
        const [a, far] = [rnd() * 6.2832, 1.7 * Math.sqrt(rnd())];
        reeds.push(px + Math.cos(a) * far * 1.3, pz + Math.sin(a) * far * 0.8, a, rnd());
      }
    }
    return {
      parts: [
        carp(rich ? 11 : 6, open),
        pads(leaves, open, 0.62),
        flowers('lotus', blooms, open, ['#ffd0e0', '#ff7aa8'], 0.34, 0.12),
        blades(Float32Array.from(reeds), NATURE.raft, open, 7, 1, false),
        lanterns(boats, open, ['#ff9a3c', '#ff6a4a'], 0.52, null),
        ...shine(boats, open, 0.52, null),
      ],
      lamps: Array.from({ length: Math.min(4, boats.length / 4) }, (_, i) => ({ at: V(boats[i * 4]!, 0.35, boats[i * 4 + 1]!), color: '#ff9a50', power: 7, flicker: 0.25 })),
    };
  },

  /** Lanterns that rise from the city, cranes that travel along, and a fringe in the wind. */
  clouds({ board, oval, kit, open: air }) {
    const open = air!;
    const rich = kit.plan.props > 1;
    const own: Oval = { ...oval, form: board.form };
    const far = afloat(rich ? 13 : 7, own, 0, [1.34, 2.15], 2.4, 47, (_, pz) => pz < oval.z * 0.9);
    return {
      parts: [fringe(own, board.rail.wide - 0.05, open, rich ? 46 : 32), wings(rich ? 9 : 5, open, ['#f4f2ff', '#23244a', '#e04a4a'], 0.62, [-1.7, -0.7], 1.45, true), lanterns(far, open, ['#ffa03c', '#ff6a58'], 0.62, [-1.5, 0.35]), ...shine(far, open, 0.62, [-1.5, 0.35])],
      lamps: Array.from({ length: Math.min(4, far.length / 4) }, (_, i) => ({ at: V(far[i * 4]!, -0.4, far[i * 4 + 1]!), color: '#ffa860', power: 6, flicker: 0.25 })),
    };
  },
};

