import { BackSide, Color, CylinderGeometry, DoubleSide, LatheGeometry, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, SphereGeometry, Vector2, Vector3, type BufferGeometry, type InstancedMesh } from 'three';
import { lit, metal, type Kit } from './furniture';
import { many } from './lamps';
import { light } from './light';
import { GRID } from './brush';
import { Blocks } from './voxels';

/**
 * An old street lamp with a basket of flowers. In the pixel world it is built from blocks as large as the pixels of the
 * street behind it, without that world it is a smooth one of the same shape.
 */

/** From the ground up: height, and how far it reaches to the side. What comes after the last one is the head. */
const POST = [[0, 8], [3, 6.5], [6, 5], [8, 4], [17, 3.4], [18, 5], [20, 3], [22, 2.2]] as const;
const HEAD = { r0: 4, r1: 8, high: 19 };
const IRON = '#3b3a66';

const hash = (x: number, y: number, z: number): number => {
  const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return v - Math.floor(v);
};
const reach = (y: number): number => {
  let r: number = POST[0][1];
  for (const [from, to] of POST) if (y >= from) r = to;
  return r;
};

/** `high` is where the glass begins, in blocks. */
export function streetLamp(high: number): Blocks {
  const b = new Blocks();
  for (let y = 0; y < high; y++) b.disc(0, y, 0, reach(y), IRON);
  for (const y of [Math.round(high * 0.55), high - 13]) for (const k of [0, 1]) b.disc(0, y + k, 0, 3.2, IRON);
  // The arm the baskets hang on.
  const arm = high - 9;
  for (let x = -15; x <= 15; x++) for (const k of [0, 1]) b.set(x, arm + k, 0, IRON);
  for (const d of [-1, 1]) {
    b.disc(d * 16, arm, 0, 1.2, '#c89a4c');
    b.disc(d * 16, arm + 1, 0, 1.2, '#c89a4c');
    // A curl under the arm.
    for (const [u, v] of [[3, 1], [4, 2], [5, 2], [6, 3], [7, 3], [8, 2], [8, 1]] as const) b.set(d * u, arm - v, 0, IRON);
  }
  basket(b, 13, arm - 1);
  // The head: a plate, four panes that lean outwards between iron edges, and a roof with a ball.
  for (const [k, r] of [[-3, 3], [-2, 4], [-1, 5]] as const) b.plate(0, high + k, 0, r, IRON);
  for (let y = 0; y < HEAD.high; y++) {
    const r = Math.round(HEAD.r0 + ((HEAD.r1 - HEAD.r0) * y) / (HEAD.high - 1));
    for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
      const [u, v] = [Math.abs(x), Math.abs(z)];
      if (Math.max(u, v) < r - 1) continue;
      const edge = Math.min(u, v) >= r - 1 || (Math.min(u, v) === 0 && y > 0);
      if (edge || y === 0 || y === HEAD.high - 1) b.set(x, high + y, z, IRON);
      else {
        // The flame is brightest a little below the middle.
        const near = Math.hypot(Math.min(u, v) / r, (y - 7) / 9);
        b.set(x, high + y, z, near < 0.42 ? '#fffbe8' : near < 0.78 ? '#ffe9ac' : near < 1.05 ? '#ffcf78' : '#f5a650', true);
      }
    }
  }
  const top = high + HEAD.high;
  b.plate(0, top, 0, HEAD.r1 + 2, IRON);
  for (let k = 1; k < 8; k++) b.plate(0, top + k, 0, HEAD.r1 + 1 - k, IRON);
  for (const [k, r] of [[8, 1.5], [9, 1], [10, 2.2], [11, 2.2], [12, 1]] as const) b.disc(0, top + k, 0, r, '#c89a4c');
  return b;
}

/** A round basket on a chain, with more flowers than it can hold. */
function basket(b: Blocks, x: number, top: number): void {
  const low = top - 19;
  for (let y = top; y > low + 6; y--) b.set(x, y, 0, IRON);
  for (let k = 0; k < 6; k++) b.disc(x, low + k, 0, 2 + k * 0.75, (u, w) => ((u + w + k) % 3 ? '#8a5a48' : '#6e4440'));
  for (let y = -6; y <= 6; y++) for (let u = -8; u <= 8; u++) for (let w = -8; w <= 8; w++) {
    const far = Math.hypot(u, y * 1.35, w);
    const n = hash(u, y, w);
    if (far > 7 + (n - 0.5) * 1.8 || (y < 0 && Math.hypot(u, w) < 5)) continue;
    const bloom = hash(Math.floor(u / 2), Math.floor(y / 2) + 9, Math.floor(w / 2));
    b.set(x + u, low + 8 + y, w, far > 5.6 && bloom > 0.7 ? ['#f08aa4', '#ffd48a', '#e8dcff', '#f08aa4'][Math.floor(bloom * 40) % 4]! : n > 0.5 ? '#3f7858' : '#2f5c4c');
  }
  // Tendrils that found their way over the edge. They hang on leaves, not in the air.
  for (const [u, w, long] of [[-6, 2, 5], [5, 4, 7], [2, -6, 6], [-3, 6, 8], [6, -3, 4]] as const) for (let k = 0; k < long; k++) b.set(x + u, low + 4 - k, w, k % 3 ? '#3f7858' : '#5a9468');
  // Leaves that came loose fall off.
  b.keep(0, 0, 0);
}

const SIDE = 1 / GRID;

/** The last lamp that was put together, and its dark outline. It only depends on how high it is. */
let cast: { high: number; body: BufferGeometry; line: BufferGeometry } | null = null;
function castOf(high: number): { body: BufferGeometry; line: BufferGeometry } {
  if (cast?.high !== high) {
    const b = streetLamp(high);
    cast = { high, body: b.build(SIDE, { light: { x: 0, y: high + 8, z: 0, reach: 46, hue: '#ffc47c' } }), line: b.around().build(SIDE, { shade: false }) };
  }
  // Whoever lets go of a lamp takes its shape along, so everybody gets one of their own.
  return { body: cast.body.clone(), line: cast.line.clone() };
}

/** Lamps at `at`, their feet on the ground, with the glass `up` above it. Gives the middle of their light as well. */
export function lampPosts(at: readonly { p: Vector3; turn: number }[], up: number, kit: Kit): { parts: InstancedMesh[]; heads: Vector3[] } {
  const high = Math.round(up / SIDE) - 9;
  const heads = at.map(({ p }) => p.clone().setY(p.y + up));
  if (kit.plan.scenery) {
    const { body, line } = castOf(high);
    const m = new ShaderMaterial({
      uniforms: { uTone: kit.uniforms.bLine as { value: Color }, ...light },
      vertexShader: `attribute vec3 aHue; attribute float aLamp; varying vec3 vHue, vN, vW; varying float vLamp;
        void main() { vHue = aHue; vLamp = aLamp; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vN = mat3(instanceMatrix) * normal; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vHue, vN, vW; varying float vLamp; uniform vec3 uTone; uniform float uGlowK, uHdr, uCalm;
        void main() {
          // The table throws a little of its light at whatever faces it, in steps.
          float near = floor(max(dot(normalize(vN), normalize(vec3(0.0, 0.6, 0.0) - vW)), 0.0) * 4.0 + 0.5) / 4.0;
          vec3 c = vHue * (1.0 + uTone * near * 0.5 * uGlowK);
          c = mix(c, vHue * (0.6 + 0.4 * uGlowK) * (1.0 + (uHdr - 1.0) * 0.5 * uGlowK), vLamp);
          gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), 0.18 * uCalm) * (1.0 - 0.2 * uCalm), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    return {
      parts: [many(body, m, at), many(line, new MeshBasicMaterial({ color: '#0b0918', side: BackSide, fog: false }), at)],
      heads,
    };
  }
  const iron = metal('#3a3d4c', 0.4, kit);
  const brass = metal('#b88a48', 0.32, kit);
  const turned = (shape: readonly (readonly [number, number])[]): LatheGeometry => new LatheGeometry(shape.map(([x, y]) => new Vector2(x, y)), 24);
  const steps = POST.flatMap(([y, r], i) => [[r * SIDE, y * SIDE], [r * SIDE * 0.98, (POST[i + 1]?.[0] ?? high) * SIDE]] as const);
  const square = (top: number, low: number, tall: number, open = false): CylinderGeometry => new CylinderGeometry(top * Math.SQRT2 * SIDE, low * Math.SQRT2 * SIDE, tall * SIDE, 4, 1, open).rotateY(Math.PI / 4) as CylinderGeometry;
  const over = (y: number): { p: Vector3; turn: number }[] => at.map(({ p, turn }) => ({ p: p.clone().setY(p.y + y * SIDE), turn }));
  const aside = (x: number, y: number): { p: Vector3; turn: number }[] => at.map(({ p, turn }) => ({ p: p.clone().add(new Vector3(Math.cos(turn) * x * SIDE, y * SIDE, -Math.sin(turn) * x * SIDE)), turn }));
  const mid = high + HEAD.high / 2;
  const edges = [0, 1, 2, 3].flatMap((k) => at.map(({ p, turn }) => {
    const [a, r] = [turn + Math.PI / 4 + (k * Math.PI) / 2, ((HEAD.r0 + HEAD.r1) / 2) * Math.SQRT2 * SIDE];
    return { p: p.clone().add(new Vector3(Math.cos(a) * r, mid * SIDE, Math.sin(a) * r)) };
  }));
  const bar = new CylinderGeometry(0.03, 0.03, 32 * SIDE, 8).rotateZ(Math.PI / 2);
  return {
    parts: [
      many(turned([...steps, [0, high * SIDE]]), iron, at),
      many(bar, iron, over(high - 8)),
      many(square(5, 3, 3), iron, over(high - 1.5)),
      many(square(HEAD.r1, HEAD.r0, HEAD.high, true), lit({ value: new Color('#ffc98a') }, 0.9, 0.6), over(mid)),
      many(new CylinderGeometry(0.022, 0.022, HEAD.high * SIDE, 6), iron, edges),
      many(square(HEAD.r1 + 2, HEAD.r1 + 2, 1), iron, over(high + HEAD.high)),
      many(square(1.4, HEAD.r1 + 1, 8), iron, over(high + HEAD.high + 4.5)),
      many(new SphereGeometry(0.1, 14, 10), brass, over(high + HEAD.high + 10)),
      many(new CylinderGeometry(0.008, 0.008, 12 * SIDE, 5), iron, aside(13, high - 15)),
      many(new SphereGeometry(5.6 * SIDE, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new MeshStandardMaterial({ color: '#7a5240', roughness: 0.9, side: DoubleSide }), aside(13, high - 21)),
      many(new SphereGeometry(6.6 * SIDE, 14, 10), new MeshStandardMaterial({ color: '#3f7050', roughness: 1, flatShading: true }), aside(13, high - 20)),
      many(new SphereGeometry(1.5 * SIDE, 8, 6), new MeshStandardMaterial({ color: '#e88aa0', roughness: 0.9 }), [0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap((k) => at.map(({ p, turn }) => {
        const [a, h] = [k * 2.4 + turn, 0.15 + 0.75 * hash(k, 1, 2)];
        const r = Math.sqrt(1 - h * h) * 6.6 * SIDE;
        return { p: p.clone().add(new Vector3(Math.cos(turn) * 13 * SIDE + Math.cos(a) * r, (high - 20) * SIDE + h * 6.6 * SIDE, -Math.sin(turn) * 13 * SIDE + Math.sin(a) * r)) };
      }))),
    ],
    heads,
  };
}
