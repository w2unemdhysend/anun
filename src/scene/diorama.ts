import {
  BackSide,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  type Object3D,
} from 'three';
import type { Board, PropKind } from './boards';
import { clear, finish, furniture, lit, metal, sconces, type Kit, type Oval } from './furniture';
import { cluster, crust, frostings, glints } from './ice';
import { flames, glow, halo, many, pools } from './lamps';
import { light } from './light';
import type { Shared } from './meadow';
import { airOf, groundOf, OUTDOORS } from './outdoors';
import { crystal } from './shapes';
import type { Show } from './show';
import { smoke } from './smoke';
import { lampPosts } from './streetLamp';
import { MIRROR_LAYER } from './surface';
import { SETS, wax, waxMaterial } from './wax';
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

/** See-through things with light on their edges: ice, crystal, holograms. */
function gem(a: string | { value: Color }, b: string, clock: { value: number }, holo: boolean, grown = false, ground = -99): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    ...(holo && glow),
    uniforms: { uA: typeof a === 'string' ? { value: new Color(a) } : a, uB: { value: new Color(b) }, uT: clock, uGround: { value: ground }, ...light },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; uniform float uT, uTurn;
      void main() {
        vec4 w = vec4(position, 1.0);
        ${holo ? 'float i = instanceMatrix[3].x; float s = sin(uTurn * 0.7 + i), c = cos(uTurn * 0.7 + i); w.xz = mat2(c, s, -s, c) * w.xz;' : ''}
        vec3 n = normal; ${holo ? 'n.xz = mat2(c, s, -s, c) * n.xz;' : ''}
        w = instanceMatrix * w;
        ${holo ? 'w.y += sin(uT * 0.6 + i * 3.0) * 0.14;' : ''}
        vec4 mv = modelViewMatrix * w; vN = normalMatrix * mat3(instanceMatrix) * n; vV = -mv.xyz; vW = w.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; uniform vec3 uA, uB; uniform float uT, uGlowK, uHdr, uCalm, uGround;
      float grit(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = vec4(0.0, 157.0, 113.0, 270.0) + dot(i, vec3(1.0, 157.0, 113.0));
        vec4 a = fract(sin(h) * 43758.5453), b = fract(sin(h + 1.0) * 43758.5453); vec4 m = mix(a, b, f.x); return mix(mix(m.x, m.y, f.y), mix(m.z, m.w, f.y), f.z); }
      // Where it leaves the ground it is overgrown with the same frost that lies on the stone, and stands in its own shade.
      vec3 rooted(vec3 c, vec3 n) {
        float high = vW.y - uGround, g = grit(vW * 5.0), fine = grit(vW * 31.0);
        vec3 rime = uB * (0.26 + 0.22 * fine + 0.3 * max(dot(n, normalize(vec3(-0.45, 0.75, 0.5))), 0.0));
        return mix(c, rime, smoothstep(1.15, 0.1, high + (g - 0.5) * 0.9) * 0.9) * mix(0.84, 1.0, smoothstep(0.0, 0.5, high));
      }
      void main() {
        vec3 n = normalize(cross(dFdx(vV), dFdy(vV)));
        float f = abs(dot(n, normalize(vV))), rim = pow(1.0 - f, 2.0);
        ${
          holo
            ? `float scan = 0.72 + 0.28 * sin(vW.y * 46.0 - uT * 4.0 * (1.0 - uCalm));
        vec3 rainbow = 0.5 + 0.5 * cos(6.2832 * (f * 1.3 + vec3(0.0, 0.33, 0.67)) + uT * 0.4);
        gl_FragColor = vec4((mix(uA, rainbow, 0.45) * (0.1 + rim * 0.9) + uB * 0.06) * scan * (0.3 + 0.55 * uGlowK * mix(1.0, 1.7, step(1.01, uHdr))) * (1.0 - 0.3 * uCalm), 0.0);`
            : grown
              ? `// Grown stone keeps its own colour: every facet has its own light, the foot is deep, the tip is clear, and veins run up inside.
        float up = clamp(vW.y / 2.2 + 0.1, 0.0, 1.0);
        float facet = fract(sin(dot(floor(n * 5.0 + 0.5), vec3(12.99, 78.23, 37.72))) * 43758.5);
        float vein = smoothstep(0.72, 1.0, sin(vW.x * 9.0 + vW.z * 7.0 + vW.y * 3.4 + facet * 6.0)) * (1.0 - f) * 0.6;
        float key = max(dot(n, normalize(vec3(-0.45, 0.75, 0.5))), 0.0);
        vec3 body = mix(uB * uB * 0.5, uB * 1.05, up) * (0.34 + 0.62 * facet * 0.5 + 0.75 * key);
        vec3 c = body + (uB * 0.5 + 0.5) * (vein * up * 0.5 + pow(key, 18.0) * 0.8) + uA * rim * (0.12 + 0.42 * uGlowK) + uA * 0.1 * (1.0 - up);
        // A light wanders around the cluster. Every facet swells and fades as it passes, one after the other: none is switched on.
        float go = uT * 0.3 * (1.0 - 0.6 * uCalm); vec3 v = normalize(vV);
        vec3 from = normalize(vec3(sin(go + facet * 2.6), 0.5 + 0.3 * sin(go * 0.6 + facet * 5.0), 0.35 + 0.65 * cos(go * 0.8 + facet * 1.7)));
        float flash = pow(max(dot(reflect(-from, n), v), 0.0), 22.0);
        c += (uB * 0.35 + 0.65) * flash * up * (0.2 + 0.75 * uGlowK) * mix(1.0, 1.35, step(1.01, uHdr));
        // And now and then a soft gleam climbs through the stone itself.
        float gleam = (fract((vW.y - uGround + (vW.x + vW.z) * 0.5) * 0.085 - uT * 0.032 * (1.0 - 0.6 * uCalm)) - 0.5) * 11.0;
        c += uB * exp(-gleam * gleam) * (0.25 + 0.75 * f) * (0.12 + 0.3 * uGlowK);
        c = rooted(c, n);
        gl_FragColor = vec4(c * (1.0 - 0.25 * uCalm), 1.0);`
              : `vec3 c = uB * (0.1 + 0.5 * max(n.y, 0.0) + 0.3 * f) + uA * rim * (0.35 + 0.9 * uGlowK) + uA * pow(f, 14.0) * 0.6;
        c = rooted(c, n);
        gl_FragColor = vec4(c * (1.0 - 0.25 * uCalm), 1.0);`
        }
        #include <colorspace_fragment>
      }`,
  });
}

export interface Built {
  parts: (Mesh | InstancedMesh)[];
  lamps: Lamp[];
}
export interface Yard {
  board: Board;
  oval: Oval;
  kit: Kit;
  clock: { value: number };
  /** The places that are furnished, see yard.ts. */
  spots: readonly number[];
  /** Sun and wind, where there is no room around the table. */
  open: Shared | null;
}

const line = (kit: Kit): { value: Color } => kit.uniforms.bLine as { value: Color };

const PROPS: Record<PropKind, (y: Yard) => Built> = {
  ...OUTDOORS,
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
    // Good computers get a post somebody built: a foot, a body that narrows, bands around it, a cap and a housing for the light.
    const band = (y: number, w: number, h: number, d: number) => many(new BoxGeometry(w, h, d), finish({ set: 'brass', tile: 1, tint: board.trim.color }, kit), at.map(({ p, turn }) => ({ p: p.clone().setY(y - drop), turn })));
    const body = new CylinderGeometry(0.25, 0.34, high - 0.1, 4, 1);
    body.rotateY(Math.PI / 4);
    body.scale(1, 1, 0.78);
    const built = kit.plan.scenery
      ? [
          many(body, finish({ ...board.rail, coat: 0 }, kit), at.map(({ p, turn }) => ({ p: p.clone().setY(mid), turn }))),
          many(new BoxGeometry(0.62, 0.1, 0.5), finish({ ...board.rail, coat: 0 }, kit), at.map(({ p, turn }) => ({ p: p.clone().setY(0.05 - drop), turn }))),
          band(0.13, 0.52, 0.04, 0.42),
          band(high * 0.34, 0.47, 0.035, 0.37),
          band(high * 0.72, 0.42, 0.035, 0.33),
          band(high - 0.02, 0.44, 0.07, 0.36),
        ]
      : null;
    return {
      parts: [
        ...(built ?? [many(new BoxGeometry(0.42, high, 0.3), finish({ ...board.rail, coat: 0 }, kit), at.map(({ p, turn }) => ({ p: p.clone().setY(mid), turn })))]),
        many(new BoxGeometry(0.09, high * (built ? 0.8 : 0.92), 0.05), lit(line(kit), 1), slit),
        halo(slit.map(({ p }) => p.clone()), line(kit), 2.2, 0.3, clock, 0),
      ],
      lamps: slit.map(({ p }) => ({ at: p.clone().setY(-0.6), color: '', power: 9, flicker: 0 })),
    };
  },
  crystals({ board, oval, kit, clock, spots }) {
    const drop = board.floor?.drop ?? 2.6;
    const grown = kit.plan.scenery > 0;
    const g = grown ? crystal() : new ConeGeometry(0.34, 1, 6, 1).translate(0, 0.5, 0);
    const pieces: { p: Vector3; s: Vector3; turn: number; tilt?: number }[] = [];
    const tops: Vector3[] = [];
    for (const i of spots) {
      const c = place(oval, i, -drop);
      // A cluster that leans apart, with small ones around its foot.
      if (grown) pieces.push(...cluster(c, i, drop + 0.9));
      else for (let k = 0; k < 5; k++) {
        const a = k * 1.32 + i;
        const tall = (k ? 0.5 + 0.35 * Math.abs(Math.sin(i * 3 + k * 5)) : 1) * (drop + 0.9);
        pieces.push({ p: c.clone().add(new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(k ? 0.62 : 0)), s: new Vector3(1.5, tall, 1.5), turn: a });
      }
      tops.push(c.clone().setY(0));
    }
    const hue = board.art === 'ice' ? '#b8d8f4' : '#0c6a70';
    const stone = gem(line(kit), hue, clock, false, grown, -drop);
    const parts = [many(g, stone, pieces), halo(tops, line(kit), 3.2, 0.22, clock, 0)];
    if (kit.plan.detail) {
      const feet = tops.map((p) => p.clone().setY(-drop));
      const tips = grown ? pieces.flatMap(({ p, s, turn, tilt = 0 }, k) => (k % 11 > 5 ? [] : [new Vector3(0.07, 1, 0.02), new Vector3(0.26, 0.68, 0.1)].map((v) => v.multiply(s).applyEuler(new Euler(0, turn, tilt)).add(p)))) : [];
      parts.push(many(crust(), stone, feet.map((p, i) => ({ p, turn: i * 2.1 }))), frostings(feet.map((p) => p.clone().setY(0.012 - drop)), hue, line(kit), 6));
      if (tips.length) parts.push(glints(tips, hue, clock));
    }
    return { parts, lamps: tops.map((at) => ({ at: at.clone().setY(0.6), color: '', power: 8, flicker: 0 })) };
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
  /** Candles of all kinds on stone posts, see wax.ts. */
  candles({ board, oval, kit, clock, spots }) {
    const drop = board.floor?.drop ?? 2.6;
    const top = -0.35;
    const posts = spots.map((i) => place(oval, i, 0));
    // Three plates, each turned its own way on every post.
    const plates = posts.map((p, i) => ({ p: p.clone().setY(top), turn: i * 1.9 + 0.4 }));
    const [sides, rings] = ([[10, 6], [18, 10], [30, 18]] as const)[kit.plan.detail] ?? [30, 18];
    const tallow = waxMaterial(clock);
    const out = (p: Vector3, turn: number, v: Vector3): Vector3 => v.clone().applyAxisAngle(new Vector3(0, 1, 0), turn).add(p);
    const wicks: Vector3[] = [];
    const sizes: number[] = [];
    const bottles: { p: Vector3 }[] = [];
    const bodies = SETS.map((set, k) => {
      const mine = plates.filter((_, i) => i % SETS.length === k);
      const body = wax(set, sides, rings);
      for (const { p, turn } of mine) body.wicks.forEach((w, i) => {
        wicks.push(out(p, turn, w));
        sizes.push(0.72 + 2.4 * set[i]!.r);
        if (set[i]!.on) bottles.push({ p: out(p, turn, new Vector3(w.x, 0, w.z)) });
      });
      return many(body.geometry, tallow, mine);
    }).filter((m) => m.count);
    const h = drop + top - 0.06;
    // A turned pillar with a foot, rings and a head, or a plain one.
    const post = kit.plan.scenery
      ? new LatheGeometry([[0, -h / 2], [0.7, -h / 2], [0.7, 0.14 - h / 2], [0.6, 0.18 - h / 2], [0.6, 0.27 - h / 2], [0.47, 0.36 - h / 2], [0.42, 0], [0.4, h / 2 - 0.38], [0.48, h / 2 - 0.33], [0.48, h / 2 - 0.26], [0.42, h / 2 - 0.2], [0.58, h / 2 - 0.08], [0.58, h / 2], [0, h / 2]].map(([x, y]) => new Vector2(x, y)), 20)
      : new CylinderGeometry(0.42, 0.56, h, 9);
    const plate = new LatheGeometry([[0, 0], [0.5, 0], [0.56, 0.05], [0.52, 0.06], [0.46, 0.025], [0, 0.025]].map(([x, y]) => new Vector2(x, y)), 24);
    return {
      parts: [
        many(post, finish({ set: board.floor?.set ?? 'flagstone', tile: 1, tint: '#a89078', bump: 1.2 }, kit), posts.map((p) => ({ p: p.clone().setY((top - 0.06 - drop) / 2) }))),
        many(plate, finish({ set: 'brass', tile: 1, tint: board.trim.color }, kit), posts.map((p) => ({ p: p.clone().setY(top - 0.05) }))),
        ...bodies,
        many(new CylinderGeometry(0.007, 0.01, 0.09, 6), new MeshBasicMaterial({ color: '#1c0f08' }), wicks.map((p) => ({ p }))),
        ...(bottles.length ? [many(new LatheGeometry([[0, 0], [0.13, 0], [0.145, 0.03], [0.145, 0.34], [0.12, 0.42], [0.06, 0.5], [0.052, 0.6], [0.062, 0.605], [0.062, 0.64], [0, 0.64]].map(([x, y]) => new Vector2(x, y)), 24), new MeshStandardMaterial({ color: '#1d3a1e', roughness: 0.12, metalness: 0.1, envMap: kit.room, envMapIntensity: 1.4, emissive: '#0c1c08' }), bottles)] : []),
        flames(wicks, 0.4, clock, sizes),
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
        fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform float uT, uTurn, uGlowK, uCalm;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          void main() {
            vec3 c = texture2D(uMap, vec2(vUv.x + uTurn / 6.28318531 * 0.01, vUv.y)).rgb * (1.3 + 0.9 * uGlowK);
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
        fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vW; uniform sampler2D uMap; uniform float uTurn, uGlowK, uCalm;
          void main() {
            vec3 n = normalize(vN), v = normalize(cameraPosition - vW), sun = normalize(vec3(-0.62, 0.52, 0.12));
            vec3 map = texture2D(uMap, vec2(vUv.x + uTurn / 6.28318531 * 0.04, vUv.y)).rgb;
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
        fragmentShader: `varying vec2 vP; uniform vec3 uTone; uniform float uTurn, uGlowK, uCalm;
          void main() { float r = length(vP), a = atan(vP.y, vP.x); float w = fwidth(r);
            float l = 1.0 - smoothstep(0.001, 0.001 + w, abs(r - 1.21)); l += (1.0 - smoothstep(0.0006, 0.0006 + w, abs(r - 1.345))) * 0.6;
            float dash = step(0.42, fract((a - uTurn * 0.04) * 15.9154943)) * step(abs(r - 1.28), 0.012); float tick = step(0.86, fract((a - uTurn * 0.09) * 38.1971863)) * step(abs(r - 1.32), 0.012);
            gl_FragColor = vec4(uTone * (l * 0.5 + dash * 0.22 + tick * 0.5) * (0.12 + 0.6 * uGlowK) * (1.0 - 0.4 * uCalm), 0.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    holo.position.y = -0.5;
    holo.renderOrder = 4;
    return { parts: [sky, world, air, holo], lamps: [{ at: new Vector3(oval.x * 1.2, -1.5, -oval.z), color: '#4aa8ff', power: 26, flicker: 0 }, { at: new Vector3(-oval.x * 1.2, 2, -oval.z), color: '#cfe4ff', power: 12, flicker: 0 }] };
  },
  /** Two street lamps at the far corners, and storm lanterns out on the wet stones. */
  lamp({ board, oval, kit, clock, spots }) {
    const drop = board.floor?.drop ?? 1.5;
    const posts = lampPosts([[-1.02, 0.35], [1.02, Math.PI - 0.35]].map(([x, turn]) => ({ p: new Vector3(x! * oval.x, -drop, -oval.z * 1.24), turn: turn! })), drop + 2.05, kit);
    // Out in the open, where the whole lantern and its reflection can be seen past the edge of the table.
    const storm = ([[-1.36, 0.42], [1.36, 0.3]] as const).slice(0, spots.length > 1 ? 2 : 1).map(([x, z]) => new Vector3(x * oval.x, -drop, z * oval.z));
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
        ...posts.parts,
        halo(posts.heads, '#ffb36a', 3.4, 0.5, clock, 0),
      ],
      lamps: [...posts.heads.map((p, i) => ({ at: p.clone().add(new Vector3(-Math.sign(p.x) * 0.5, -0.5, 0.5)), color: '#ffb873', power: i ? 15 : 24, flicker: 0 })), ...wicks.map((p) => ({ at: p.clone().setY(p.y + 0.3), color: '#ffa04a', power: 9, flicker: 1 }))],
    };
  },
};

export class Diorama {
  private body = new Group();
  private props = new Group();
  lamps: Lamp[] = [];
  private key = '';
  /** The key of what is being built. */
  private wanted = '';
  private free = '';
  private gloss = 1;
  private readonly clock = { value: 0 };

  constructor(private readonly scene: Object3D) {}

  /** Rebuilds what the new board, size or preset needs. */
  build(...what: Parameters<Diorama['raise']>): void {
    for (const _ of this.raise(...what));
  }

  /** The same in pieces, for somebody who cannot wait for all of it at once. Nothing is seen of it before the last one. */
  *raise(board: Board, id: string, oval: Oval, kit: Kit, free: readonly number[]): Generator<void> {
    const { plan } = kit;
    const spots = free.slice(0, plan.props > 1 ? 8 : 4);
    const key = [id, spots.join('.'), oval.x.toFixed(2), oval.z.toFixed(2), plan.detail, plan.tex, plan.coat, plan.props, plan.scenery > 0, plan.shadow > 0, plan.waves > 0, plan.tier, kit.room?.uuid].join();
    this.wanted = key;
    if (key === this.key) return void (this.free = free.join('.'));
    const body = furniture(board, oval, kit);
    const props = new Group();
    let lamps: Lamp[] = [];
    // Another size may have been asked for in the meantime: then this one is for nobody.
    const late = (): boolean => {
      if (this.wanted === key) return false;
      clear(body);
      clear(props);
      return true;
    };
    yield;
    const open = airOf({ board, oval, kit, clock: this.clock });
    const yard: Yard = { board, oval, kit, clock: this.clock, spots, open };
    if (open) body.add(...groundOf(yard, open));
    const mist = smoke(board, oval, kit, this.clock);
    if (mist) body.add(mist);
    yield;
    if (late()) return;
    if (plan.props) {
      const set = PROPS[board.props](yard);
      lamps = set.lamps;
      for (const m of set.parts) {
        m.frustumCulled = false;
        if (plan.mirror === 'full' && m instanceof InstancedMesh) m.layers.enable(MIRROR_LAYER);
        props.add(m);
      }
      yield;
      if (late()) return;
    }
    this.dispose();
    this.wanted = this.key = key;
    this.free = free.join('.');
    [this.body, this.props, this.lamps] = [body, props, lamps];
    this.scene.add(body, props);
    this.stretch(1, 1);
    if (this.gloss < 1) this.polish();
  }

  /** Whether what stands around the table still has these places to itself. */
  fits(free: readonly number[]): boolean {
    return this.free === free.join('.');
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
    this.key = this.wanted = '';
  }
}
