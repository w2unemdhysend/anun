import {
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CustomBlending,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  OneFactor,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  ZeroFactor,
  type Material,
  type Scene,
} from 'three';
import type { Board, PropKind } from './boards';
import { clear, finish, furniture, lit, metal, sconces, type Kit, type Oval } from './furniture';
import { light } from './light';
import type { Show } from './show';
import { MIRROR_LAYER } from './surface';
import { place, SPOTS } from './yard';

/** Everything around the playing surface: the table's own body and the things that stand in the dark behind it. */

/** A lamp some prop would like to have. The arena gives real lights to the first of them, as many as the preset allows. */
export interface Lamp {
  at: Vector3;
  color: string;
  power: number;
  /** 0 burns steadily, 1 is a candle in a draught. */
  flicker: number;
}

const Q = new Quaternion();
const E = new Euler();

/** Copies of one shape. */
function many(g: BufferGeometry, m: Material, at: readonly { p: Vector3; s?: Vector3 | number; turn?: number }[]): InstancedMesh {
  const mesh = new InstancedMesh(g, m, at.length);
  const [t, one] = [new Matrix4(), new Vector3()];
  at.forEach(({ p, s = 1, turn = 0 }, i) => mesh.setMatrixAt(i, t.compose(p, Q.setFromEuler(E.set(0, turn, 0)), typeof s === 'number' ? one.setScalar(s) : s)));
  mesh.frustumCulled = false;
  return mesh;
}

const glow = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const;

/** Soft light in the air around a lamp: faces the camera, adds nothing without glow. */
function halo(at: readonly Vector3[], color: string | { value: Color }, size: number, power: number, clock: { value: number }, flicker: number): InstancedMesh {
  const m = new ShaderMaterial({
    ...glow,
    uniforms: { uTone: typeof color === 'string' ? { value: new Color(color) } : color, uPow: { value: power }, uT: clock, ...light },
    vertexShader: `varying vec2 q; varying float vI; void main() { q = position.xy * 2.0; vI = instanceMatrix[3].x * 7.3 + instanceMatrix[3].z * 3.1;
      vec4 mv = viewMatrix * vec4(instanceMatrix[3].xyz, 1.0); mv.xy += position.xy * ${size.toFixed(2)}; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 q; varying float vI; uniform vec3 uTone; uniform float uPow, uT, uGlowK, uCalm, uHdr;
      void main() { float d = max(1.0 - length(q), 0.0);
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
function pools(at: readonly Vector3[], color: string, size: number, power: number): InstancedMesh {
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

/** A tongue of fire that leans and shivers. */
function flames(at: readonly Vector3[], size: number, clock: { value: number }): InstancedMesh {
  const m = new ShaderMaterial({
    ...glow,
    uniforms: { uT: clock, ...light },
    vertexShader: `varying vec2 q; varying float vI; uniform float uT, uCalm;
      void main() { q = position.xy * 2.0; vI = instanceMatrix[3].x * 7.3 + instanceMatrix[3].z * 3.1;
        vec4 mv = viewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
        float lean = (sin(uT * 6.1 + vI) * 0.5 + sin(uT * 10.7 + vI * 1.7) * 0.3) * (position.y + 0.5) * 0.16 * (1.0 - 0.7 * uCalm);
        mv.xy += (vec2(position.x * 0.55, position.y + 0.42) + vec2(lean, 0.0)) * ${size.toFixed(3)};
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
  const mesh = many(new PlaneGeometry(1, 1), m, at.map((p) => ({ p })));
  mesh.renderOrder = 5;
  return mesh;
}

/** See-through things with light on their edges: ice, crystal, holograms. */
function gem(a: string | { value: Color }, b: string, clock: { value: number }, holo: boolean): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    ...(holo && glow),
    uniforms: { uA: typeof a === 'string' ? { value: new Color(a) } : a, uB: { value: new Color(b) }, uT: clock, ...light },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; uniform float uT;
      void main() {
        vec4 w = vec4(position, 1.0);
        ${holo ? 'float i = instanceMatrix[3].x; float s = sin(uT * 0.35 + i), c = cos(uT * 0.35 + i); w.xz = mat2(c, s, -s, c) * w.xz;' : ''}
        vec3 n = normal; ${holo ? 'n.xz = mat2(c, s, -s, c) * n.xz;' : ''}
        w = instanceMatrix * w;
        ${holo ? 'w.y += sin(uT * 0.6 + i * 3.0) * 0.14;' : ''}
        vec4 mv = modelViewMatrix * w; vN = normalMatrix * mat3(instanceMatrix) * n; vV = -mv.xyz; vW = w.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; uniform vec3 uA, uB; uniform float uT, uGlowK, uHdr, uCalm;
      void main() {
        vec3 n = normalize(cross(dFdx(vV), dFdy(vV)));
        float f = abs(dot(n, normalize(vV))), rim = pow(1.0 - f, 2.0);
        ${
          holo
            ? `float scan = 0.72 + 0.28 * sin(vW.y * 46.0 - uT * 4.0 * (1.0 - uCalm));
        vec3 rainbow = 0.5 + 0.5 * cos(6.2832 * (f * 1.3 + vec3(0.0, 0.33, 0.67)) + uT * 0.4);
        gl_FragColor = vec4((mix(uA, rainbow, 0.45) * (0.1 + rim * 0.9) + uB * 0.06) * scan * (0.3 + 0.55 * uGlowK * mix(1.0, 1.7, step(1.01, uHdr))) * (1.0 - 0.3 * uCalm), 0.0);`
            : `vec3 c = uB * (0.1 + 0.5 * max(n.y, 0.0) + 0.3 * f) + uA * rim * (0.35 + 0.9 * uGlowK) + uA * pow(f, 14.0) * 0.6;
        gl_FragColor = vec4(c * (1.0 - 0.25 * uCalm), 1.0);`
        }
        #include <colorspace_fragment>
      }`,
  });
}

interface Built {
  parts: (Mesh | InstancedMesh)[];
  lamps: Lamp[];
}
interface Yard {
  board: Board;
  oval: Oval;
  kit: Kit;
  clock: { value: number };
  /** The places that are furnished, see yard.ts. */
  spots: readonly number[];
}

const line = (kit: Kit): { value: Color } => kit.uniforms.bLine as { value: Color };

const PROPS: Record<PropKind, (y: Yard) => Built> = {
  /** Lights let into the rail. They wash over the floor around the table. */
  sconces({ board, oval, kit, clock }) {
    const drop = board.floor?.drop ?? 2.6;
    const { parts, at } = sconces(board, oval, kit, board.brackets || 10);
    const out = (p: Vector3, by: number, y: number): Vector3 => {
      const n = new Vector3(p.x / oval.x ** 2, 0, p.z / oval.z ** 2).normalize();
      return p.clone().addScaledVector(n, by).setY(y);
    };
    // Every other light also shines on things: from below the rail, so it never reaches a card.
    const lamps = [...at].sort((a, b) => a.z - b.z).filter((_, i) => i % 2 === 0);
    return {
      parts: [...parts, pools(at.map((p) => out(p, 2.7, 0.03 - drop)), '#ff9d4a', 6.4, 0.34), halo(at.map((p) => out(p, 0.12, p.y)), '#ffb060', 0.8, 0.1, clock, 0)],
      lamps: lamps.map((p) => ({ at: out(p, 1.9, -1.5), color: '#ffb468', power: 9, flicker: 0 })),
    };
  },
  /** Low bollards on the floor with a slit of light that follows the colour in play. They end well below the table. */
  pylons({ board, oval, kit, clock, spots }) {
    const drop = board.floor?.drop ?? 2.6;
    const at = spots.map((i) => ({ p: place(oval, i, 0), turn: -SPOTS[i]![0] + Math.PI / 2 }));
    const high = drop * 0.45;
    const mid = high / 2 - drop;
    const slit = at.map(({ p, turn }) => ({ p: p.clone().setY(mid).add(new Vector3(Math.sin(turn), 0, Math.cos(turn)).multiplyScalar(-0.17)), turn }));
    return {
      parts: [
        many(new BoxGeometry(0.42, high, 0.3), finish({ ...board.rail, coat: 0 }, kit), at.map(({ p, turn }) => ({ p: p.clone().setY(mid), turn }))),
        many(new BoxGeometry(0.09, high * 0.92, 0.05), lit(line(kit), 1), slit),
        halo(slit.map(({ p }) => p.clone()), line(kit), 2.2, 0.3, clock, 0),
      ],
      lamps: slit.map(({ p }) => ({ at: p.clone().setY(-0.6), color: '', power: 9, flicker: 0 })),
    };
  },
  crystals({ board, oval, kit, clock, spots }) {
    const drop = board.floor?.drop ?? 2.6;
    const g = new ConeGeometry(0.34, 1, 6, 1);
    g.translate(0, 0.5, 0);
    const pieces: { p: Vector3; s: Vector3; turn: number }[] = [];
    const tops: Vector3[] = [];
    for (const i of spots) {
      const c = place(oval, i, -drop);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.32 + i;
        const tall = (k ? 0.5 + 0.35 * Math.abs(Math.sin(i * 3 + k * 5)) : 1) * (drop + 0.9);
        pieces.push({ p: c.clone().add(new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(k ? 0.62 : 0)), s: new Vector3(1.5, tall, 1.5), turn: a });
      }
      tops.push(c.clone().setY(0));
    }
    return { parts: [many(g, gem(line(kit), board.art === 'ice' ? '#b8d8f4' : '#0c6a70', clock, false), pieces), halo(tops, line(kit), 3.2, 0.22, clock, 0)], lamps: tops.map((at) => ({ at: at.clone().setY(0.6), color: '', power: 8, flicker: 0 })) };
  },
  /** Paper lanterns on cords. They sway, so they are one shader and not a stack of meshes. */
  lanterns({ oval, clock, spots }) {
    const at = spots.map((i) => place(oval, i, 0.75 + 0.5 * Math.abs(Math.sin(i * 2.1))));
    const profile = [[0.001, -0.5], [0.2, -0.5], [0.22, -0.43], [0.36, -0.36], [0.46, -0.2], [0.49, 0], [0.46, 0.2], [0.36, 0.36], [0.22, 0.43], [0.2, 0.5], [0.012, 0.5], [0.012, 7]].map(([x, y]) => new Vector2(x, y));
    const m = new ShaderMaterial({
      uniforms: { uT: clock, ...light },
      vertexShader: `varying vec3 q; varying vec3 vN; varying vec3 vV; uniform float uT;
        void main() { q = position; vec4 w = instanceMatrix * vec4(position, 1.0); float i = instanceMatrix[3].x;
          float a = sin(uT * 0.7 + i) * 0.055; w.x += (position.y - 7.0) * -a; w.z += (position.y - 7.0) * sin(uT * 0.53 + i * 2.0) * 0.03;
          vec4 mv = modelViewMatrix * w; vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 q; varying vec3 vN; varying vec3 vV; uniform float uGlowK, uHdr, uCalm;
        void main() {
          float face = abs(dot(normalize(vN), normalize(vV)));
          float cap = step(0.42, abs(q.y));
          float ribs = 0.8 + 0.2 * smoothstep(0.04, 0.2, abs(fract(q.y * 11.0) - 0.5));
          // The candle inside shows through: brightest low in the middle.
          float core = exp(-pow((q.y + 0.12) * 2.6, 2.0)) * (0.35 + 0.65 * face * face);
          vec3 paper = mix(vec3(0.46, 0.07, 0.05), vec3(1.0, 0.4, 0.12), core) * ribs;
          vec3 c = paper * (0.5 + (0.4 + (uHdr - 1.0) * 0.5 * core) * uGlowK * 1.25);
          c = mix(c, vec3(0.05, 0.02, 0.025), cap);
          gl_FragColor = vec4(c * (1.0 - 0.25 * uCalm), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    return { parts: [many(new LatheGeometry(profile, 22), m, at.map((p, i) => ({ p, s: 1.05 + 0.25 * Math.abs(Math.sin(i * 1.3)) }))), halo(at, '#ff8a4a', 3.6, 0.42, clock, 0.4)], lamps: at.map((p) => ({ at: p, color: '#ff9a5c', power: 13, flicker: 0.25 })) };
  },
  /** Clusters of candles on stone posts. */
  candles({ board, oval, kit, clock, spots }) {
    const drop = board.floor?.drop ?? 2.6;
    const top = -0.35;
    const posts = spots.map((i) => place(oval, i, 0));
    const wax: { p: Vector3; s: Vector3 }[] = [];
    const wicks: Vector3[] = [];
    posts.forEach((c, i) => {
      for (let k = 0; k < 4; k++) {
        const a = k * 1.57 + i * 1.1;
        const tall = [0.95, 0.62, 0.74, 0.42][k]!;
        const p = c.clone().add(new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.21)).setY(top);
        wax.push({ p: p.clone().setY(top + tall / 2), s: new Vector3(1, tall, 1) });
        wicks.push(p.clone().setY(top + tall + 0.03));
      }
    });
    const tallow = new ShaderMaterial({
      uniforms: { ...light },
      vertexShader: 'varying float vY; varying vec3 vN; void main() { vY = position.y + 0.5; vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying float vY; varying vec3 vN; uniform float uGlowK, uCalm;
        void main() {
          float side = 0.55 + 0.45 * normalize(vN).z;
          // Wax glows from the flame above it.
          vec3 c = vec3(0.72, 0.6, 0.42) * side * 0.22 + vec3(1.0, 0.46, 0.14) * pow(vY, 5.0) * (0.25 + 0.95 * uGlowK) * side;
          gl_FragColor = vec4(c * (1.0 - 0.3 * uCalm), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const post = new CylinderGeometry(0.42, 0.56, drop + top - 0.06, 9);
    const plate = new LatheGeometry([[0, 0], [0.5, 0], [0.56, 0.05], [0.52, 0.06], [0.46, 0.025], [0, 0.025]].map(([x, y]) => new Vector2(x, y)), 24);
    return {
      parts: [
        many(post, finish({ set: board.floor?.set ?? 'flagstone', tile: 1, tint: '#a89078', bump: 1.2 }, kit), posts.map((p) => ({ p: p.clone().setY((top - 0.06 - drop) / 2) }))),
        many(plate, finish({ set: 'brass', tile: 1, tint: board.trim.color }, kit), posts.map((p) => ({ p: p.clone().setY(top - 0.05) }))),
        many(new CylinderGeometry(0.085, 0.095, 1, 12), tallow, wax),
        flames(wicks, 0.42, clock),
        halo(posts.map((p) => p.clone().setY(top + 0.95)), '#ff9a40', 4, 0.5, clock, 1),
      ],
      lamps: posts.map((p) => ({ at: p.clone().setY(top + 1.15), color: '#ffa04a', power: 22, flicker: 1 })),
    };
  },
  /** Low-poly solids of light above their projectors. */
  prisms({ board, oval, kit, clock, spots }) {
    const drop = board.floor?.drop ?? 2.6;
    const at = spots.map((i) => place(oval, i, 0.55 + 0.4 * Math.abs(Math.sin(i * 1.7))));
    const half = at.filter((_, i) => i % 2 === 0);
    const rest = at.filter((_, i) => i % 2);
    const base = at.map((p) => p.clone().setY(-drop + 0.16));
    const tall = new CylinderGeometry(0.42, 0.42, 1.1, 3);
    const beam = new CylinderGeometry(0.5, 0.2, drop + 0.4, 20, 1, true);
    const ray = new ShaderMaterial({
      ...glow,
      side: DoubleSide,
      uniforms: { uTone: line(kit), uT: clock, ...light },
      vertexShader: 'varying float vY; void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vY; uniform vec3 uTone; uniform float uT, uGlowK, uCalm; void main() { gl_FragColor = vec4(uTone * (1.0 - vY) * 0.16 * (0.8 + 0.2 * sin(vY * 40.0 - uT * 5.0 * (1.0 - uCalm))) * uGlowK, 0.0);\n#include <colorspace_fragment>\n}',
    });
    const parts: Built['parts'] = [
      many(new OctahedronGeometry(0.62), gem(line(kit), '#5b2fd0', clock, true), half.map((p) => ({ p, s: new Vector3(1, 1.35, 1) }))),
      many(new CylinderGeometry(0.46, 0.6, 0.3, 6), finish({ ...board.rail, coat: 0 }, kit), base.map((p) => ({ p }))),
      many(beam, ray, base.map((p) => ({ p: p.clone().setY(p.y + (drop + 0.4) / 2) }))),
      halo(at, line(kit), 2.6, 0.2, clock, 0),
    ];
    if (rest.length) parts.push(many(tall, gem('#ff5ad0', '#2fd0ff', clock, true), rest.map((p) => ({ p }))));
    return { parts, lamps: at.map((p) => ({ at: p, color: '#b06cff', power: 8, flicker: 0 })) };
  },
  /** The table hangs over a world that turns slowly below it, with the nebula all around. */
  planet({ kit, clock, oval }) {
    const sky = new Mesh(
      new SphereGeometry(70, 32, 20),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        uniforms: { uMap: { value: kit.shelf.art('nebula') }, uT: clock, ...light },
        // Pinned to the back of the view, so it cannot be cut off by the far plane, which moves with the size of the table.
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.999999; }',
        fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform float uT, uGlowK, uCalm;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          void main() {
            vec3 c = texture2D(uMap, vec2(vUv.x + uT * 0.0006, vUv.y)).rgb * (1.3 + 0.9 * uGlowK);
            // The picture is painted low-key; a few sharp stars of our own give it depth.
            vec2 g = vUv * vec2(260.0, 130.0), i = floor(g); float h = hash(i);
            vec2 o = (vec2(hash(i + 3.1), hash(i + 8.7)) - 0.5) * 0.7;
            float s = step(0.93, h) * smoothstep(0.16 * fract(h * 91.0) + 0.04, 0.0, length(fract(g) - 0.5 - o));
            c += vec3(0.8, 0.9, 1.0) * s * (0.5 + 0.9 * fract(h * 57.0)) * (1.0 - 0.25 * sin(uT * 2.0 + h * 90.0) * (1.0 - uCalm));
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    sky.rotation.set(0.5, 1.2, 0);
    sky.renderOrder = 3;
    const world = new Mesh(
      new SphereGeometry(1, 96, 64),
      new ShaderMaterial({
        uniforms: { uMap: { value: kit.shelf.art('planet') }, uT: clock, ...light },
        vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vW; uniform sampler2D uMap; uniform float uT, uGlowK, uCalm;
          void main() {
            vec3 n = normalize(vN), v = normalize(cameraPosition - vW), sun = normalize(vec3(-0.62, 0.52, 0.12));
            vec3 map = texture2D(uMap, vec2(vUv.x + uT * 0.0032, vUv.y)).rgb;
            float day = smoothstep(-0.12, 0.75, dot(n, sun)), f = pow(1.0 - max(dot(n, v), 0.0), 3.2);
            vec3 c = map * (day * 0.95 + 0.012);
            // Sun on the seas, night at the edge, and the air catching light along the limb.
            float sea = smoothstep(0.12, 0.0, map.r) * pow(max(dot(reflect(-sun, n), v), 0.0), 26.0);
            c += vec3(1.0, 0.86, 0.66) * sea * 0.5;
            c = mix(c, vec3(0.2, 0.72, 1.0) * (0.12 + 0.95 * day), f * (0.55 + 0.35 * uGlowK));
            gl_FragColor = vec4(c * (1.0 - 0.2 * uCalm), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    const R = 13;
    world.scale.setScalar(R);
    world.position.set(oval.x * 0.5, -R - 3.4, -6.4);
    world.rotation.set(0.35, 0, -0.28);
    world.renderOrder = 2;
    const air = new Mesh(
      new SphereGeometry(1, 64, 48),
      new ShaderMaterial({
        ...glow,
        side: BackSide,
        uniforms: { ...light },
        vertexShader: 'varying vec3 vN; varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vN; varying vec3 vW; uniform float uGlowK, uCalm;
          void main() { float rim = max(-dot(normalize(vN), normalize(cameraPosition - vW)), 0.0); float day = smoothstep(-0.35, 0.7, dot(normalize(vN), normalize(vec3(-0.62, 0.52, 0.12))));
            gl_FragColor = vec4(vec3(0.16, 0.62, 1.0) * pow(rim * 2.6, 2.6) * day * (0.3 + 0.75 * uGlowK) * (1.0 - 0.3 * uCalm), 0.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    air.scale.setScalar(R * 1.07);
    air.position.copy(world.position);
    // Rings of light around the rim of the table.
    const ring = new RingGeometry(1.2, 1.36, 160, 1);
    ring.rotateX(-Math.PI / 2);
    const holo = new Mesh(
      ring,
      new ShaderMaterial({
        ...glow,
        side: DoubleSide,
        uniforms: { uTone: line(kit), uT: clock, uExtent: kit.uniforms.uExtent!, ...light },
        vertexShader: 'varying vec2 vP; uniform vec2 uExtent; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * uExtent.x, position.y, position.z * uExtent.y, 1.0); }',
        fragmentShader: `varying vec2 vP; uniform vec3 uTone; uniform float uT, uGlowK, uCalm;
          void main() { float r = length(vP), a = atan(vP.y, vP.x); float w = fwidth(r);
            float l = 1.0 - smoothstep(0.001, 0.001 + w, abs(r - 1.21)); l += (1.0 - smoothstep(0.0006, 0.0006 + w, abs(r - 1.345))) * 0.6;
            float dash = step(0.42, fract(a * 15.915 + uT * 0.12)) * step(abs(r - 1.28), 0.012); float tick = step(0.86, fract(a * 38.2 - uT * 0.2)) * step(abs(r - 1.32), 0.012);
            gl_FragColor = vec4(uTone * (l * 0.5 + dash * 0.22 + tick * 0.5) * (0.12 + 0.6 * uGlowK) * (1.0 - 0.4 * uCalm), 0.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    holo.position.y = -0.5;
    holo.renderOrder = 4;
    return { parts: [sky, world, air, holo], lamps: [{ at: new Vector3(oval.x * 1.2, -1.5, -oval.z), color: '#4aa8ff', power: 26, flicker: 0 }, { at: new Vector3(-oval.x * 1.2, 2, -oval.z), color: '#cfe4ff', power: 12, flicker: 0 }] };
  },
  /** One desk lamp in the far left corner with the cone of dust it lights, and storm lanterns out on the wet stones. */
  lamp({ board, oval, kit, clock, spots }) {
    const drop = board.floor?.drop ?? 1.5;
    const foot = new Vector3(-oval.x * 1.02, -drop, -oval.z * 1.3);
    const elbow = foot.clone().add(new Vector3(-0.7, drop + 1.5, -0.35));
    const head = new Vector3(-oval.x * 0.86, 2.35, -oval.z * 0.98);
    const aim = new Vector3(-oval.x * 0.3, 0, -oval.z * 0.2).sub(head).normalize();
    const steel = metal('#2f3a40', 0.38, kit);
    const rod = (a: Vector3, b: Vector3, r: number): Mesh => {
      const m = new Mesh(new CylinderGeometry(r, r, a.distanceTo(b), 12), steel);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize());
      return m;
    };
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), aim);
    const shade = new Mesh(new LatheGeometry([[0.1, 0.5], [0.15, 0.46], [0.2, 0.2], [0.5, -0.24], [0.52, -0.25], [0.5, -0.22], [0.19, 0.18]].map(([x, y]) => new Vector2(x, y)), 32), new MeshStandardMaterial({ color: '#2d5a50', roughness: 0.3, metalness: 0.4, side: DoubleSide, envMap: kit.room }));
    const bulb = new Mesh(new SphereGeometry(0.17, 20, 14), lit({ value: new Color('#ffc98a') }, 1.3, 0.8));
    const beam = new CylinderGeometry(0.42, 2.7, 3.6, 40, 1, true);
    beam.translate(0, -2.0, 0);
    const cone = new Mesh(
      beam,
      new ShaderMaterial({
        ...glow,
        side: DoubleSide,
        uniforms: { uT: clock, ...light },
        vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main() { vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'varying float vY; varying vec3 vN; varying vec3 vV; uniform float uGlowK, uCalm; void main() { float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(vec3(1.0, 0.68, 0.36) * f * pow(max(vY, 0.0), 1.8) * 0.13 * uGlowK * (1.0 - 0.4 * uCalm), 0.0);\n#include <colorspace_fragment>\n}',
      }),
    );
    for (const m of [shade, bulb, cone]) {
      m.position.copy(head);
      m.quaternion.copy(turn);
    }
    cone.renderOrder = 4;
    const joint = (p: Vector3): Mesh => {
      const m = new Mesh(new SphereGeometry(0.1, 14, 10), steel);
      m.position.copy(p);
      return m;
    };
    const base = new Mesh(new CylinderGeometry(0.55, 0.62, 0.14, 28), steel);
    base.position.copy(foot).setY(foot.y + 0.07);
    // Out in the open, where the whole lantern and its reflection can be seen past the edge of the table.
    const storm = ([[1.12, -1.42], [-1.36, 0.42], [1.36, 0.3]] as const).slice(0, spots.length > 4 ? 3 : 2).map(([x, z]) => new Vector3(x * oval.x, -drop, z * oval.z));
    const at = (y: number): { p: Vector3 }[] => storm.map((p) => ({ p: p.clone().setY(y - drop) }));
    const iron = metal('#3b3d40', 0.42, kit);
    const turned = (shape: readonly (readonly [number, number])[]): LatheGeometry => new LatheGeometry(shape.map(([x, y]) => new Vector2(x, y)), 20);
    // Glass with a candle in it: brightest around the flame, and at the edges where it is seen through lengthwise.
    const glass = new ShaderMaterial({
      ...glow,
      side: DoubleSide,
      uniforms: { ...light },
      vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main() { vY = position.y; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying float vY; varying vec3 vN; varying vec3 vV; uniform float uGlowK, uCalm;
        void main() {
          float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
          float near = exp(-pow((vY - 0.42) * 2.4, 2.0));
          gl_FragColor = vec4((vec3(1.0, 0.52, 0.2) * near * (0.1 + 0.3 * rim * rim) * (0.3 + 0.7 * uGlowK) + vec3(0.3, 0.42, 0.55) * pow(rim, 4.0) * 0.16) * (1.0 - 0.3 * uCalm), 0.0);
          #include <colorspace_fragment>
        }`,
    });
    const jar = many(turned([[0.2, 0.12], [0.27, 0.22], [0.29, 0.45], [0.26, 0.72], [0.19, 0.86]]), glass, at(0));
    jar.renderOrder = 4;
    const bars = many(new CylinderGeometry(0.016, 0.016, 0.84, 6), iron, storm.flatMap((p) => [0, 1, 2, 3].map((k) => ({ p: p.clone().add(new Vector3(Math.cos(k * 1.57 + 0.5) * 0.3, 0.52, Math.sin(k * 1.57 + 0.5) * 0.3)) }))));
    const wicks = storm.map((p) => p.clone().setY(0.36 - drop));
    return {
      parts: [
        many(turned([[0, 0], [0.38, 0], [0.38, 0.05], [0.33, 0.1], [0.2, 0.13], [0, 0.13]]), iron, at(0)),
        many(turned([[0.36, 0.86], [0.37, 0.9], [0.22, 1.04], [0.12, 1.1], [0.1, 1.2], [0, 1.22]]), iron, at(0)),
        many(new CylinderGeometry(0.1, 0.11, 0.22, 14), new MeshStandardMaterial({ color: '#d8c4a0', emissive: '#ff8a3c', emissiveIntensity: 0.35, roughness: 0.6 }), at(0.24)),
        bars,
        jar,
        flames(wicks, 0.36, clock),
        halo(wicks.map((p) => p.clone().setY(p.y + 0.16)), '#ff9a48', 3.4, 0.5, clock, 1),
        base, rod(foot, elbow, 0.045), rod(elbow, head.clone().addScaledVector(aim, -0.45), 0.045), joint(elbow), shade, bulb, cone, halo([head], '#ffb36a', 2.6, 0.5, clock, 0),
      ],
      lamps: [{ at: head.clone().addScaledVector(aim, 0.5), color: '#ffb873', power: 30, flicker: 0 }, ...wicks.map((p) => ({ at: p.clone().setY(p.y + 0.3), color: '#ffa04a', power: 9, flicker: 1 }))],
    };
  },
};

export class Diorama {
  private body = new Group();
  private props = new Group();
  lamps: Lamp[] = [];
  private key = '';
  private free = '';
  private gloss = 1;
  private readonly clock = { value: 0 };

  constructor(private readonly scene: Scene) {}

  /** Rebuilds what the new board, size or preset needs. */
  build(board: Board, id: string, oval: Oval, kit: Kit, free: readonly number[]): void {
    const { plan } = kit;
    const spots = free.slice(0, plan.props > 1 ? 8 : 4);
    const key = [id, spots.join('.'), oval.x.toFixed(2), oval.z.toFixed(2), plan.detail, plan.tex, plan.coat, plan.props, plan.shadow > 0, plan.waves > 0, kit.room?.uuid].join();
    this.free = free.join('.');
    if (key === this.key) return;
    this.dispose();
    this.key = key;
    this.body = furniture(board, oval, kit);
    this.scene.add(this.body);
    this.lamps = [];
    this.stretch(1, 1);
    if (this.gloss < 1) this.polish();
    if (!plan.props) return;
    const { parts, lamps } = PROPS[board.props]({ board, oval, kit, clock: this.clock, spots });
    this.lamps = lamps;
    for (const m of parts) {
      m.frustumCulled = false;
      if (plan.mirror === 'full' && m instanceof InstancedMesh) m.layers.enable(MIRROR_LAYER);
      this.props.add(m);
    }
    if (this.gloss < 1) this.polish();
    this.scene.add(this.props);
  }

  /** Whether what stands around the table still has these places to itself. */
  fits(free: readonly number[]): boolean {
    return this.free === free.join('.');
  }

  get empty(): boolean {
    return !this.key;
  }

  /** A quick fit for a table that is being resized; the next build does it properly. */
  stretch(x: number, z: number): void {
    this.body.scale.set(x, 1, z);
    this.props.scale.set(x, 1, z);
  }

  update(dt: number, show: Show): void {
    this.clock.value += dt * show.drift;
    if (Math.abs(show.gloss - this.gloss) < 0.01) return;
    this.gloss = show.gloss;
    this.polish();
  }

  /** Metal and lacquer shine less in Eye-Comfort. */
  private polish(): void {
    for (const g of [this.body, this.props]) {
      g.traverse((o) => {
        const m = (o as Mesh).material as MeshStandardMaterial | undefined;
        if (!m?.isMeshStandardMaterial) return;
        m.userData.env ??= m.envMapIntensity;
        m.envMapIntensity = (m.userData.env as number) * this.gloss;
      });
    }
  }

  dispose(): void {
    clear(this.body);
    clear(this.props);
    this.lamps = [];
    this.key = '';
  }
}
