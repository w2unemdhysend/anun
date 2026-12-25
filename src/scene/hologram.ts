import { BackSide, BufferGeometry, Color, CustomBlending, CylinderGeometry, DoubleSide, Float32BufferAttribute, LatheGeometry, MeshBasicMaterial, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, TorusGeometry, Vector2, ZeroFactor, type InstancedMesh } from 'three';
import { GRID } from './brush';
import type { Built, Yard } from './diorama';
import { finish, lit } from './furniture';
import { glow, halo, many } from './lamps';
import { light } from './light';
import { painted } from './signs';
import { Blocks } from './voxels';
import { place } from './yard';

/**
 * What the arcade shows its guests: a projector on the floor, a cone of light above it, and in the light a thing out of
 * little cubes. Its faces are thin and its edges bright, scan lines run through it, and a second outline hangs around it a
 * little apart, so it has depth when it sways. Few of them, each a different one.
 */

/** What a cube belongs to: the body, a part in the second colour, a part that shines, or a leg that walks. */
const [BODY, SECOND, CORE, LEG] = ['0', '1', '2', '3'];

/** A playing card with a cut gem on it. */
function card(): Blocks {
  const b = new Blocks();
  for (let x = -6; x <= 6; x++) for (let y = 0; y < 18; y++) {
    if (Math.abs(x) === 6 && (y === 0 || y === 17)) continue;
    for (const z of [-1, 0]) b.set(x, y, z, BODY!);
    const [u, v] = [Math.abs(x), Math.abs(y - 8.5)];
    const wide = Math.min(4, Math.floor(6.6 - v));
    if (v > 5.6 || u > wide) continue;
    b.set(x, y, 1, u === wide || v > 4.6 ? SECOND! : CORE!);
    if (u < 2 && v < 2.6) b.set(x, y, 2, CORE!);
  }
  for (const [x, y] of [[-4, 15], [-4, 14], [4, 2], [4, 3]] as const) b.set(x, y, 1, SECOND!);
  return b;
}

/** A stick with a ball on a box with two buttons. It leans, as if somebody had just let go of it. */
function joystick(): Blocks {
  const b = new Blocks();
  for (let y = 0; y < 5; y++) for (let x = -8; x <= 8; x++) for (let z = -5; z <= 5; z++) {
    const cut = y === 4 ? 1 : 0;
    if (Math.abs(x) + cut <= 8 && Math.abs(z) + cut <= 5 && Math.abs(x) + Math.abs(z) + cut < 13) b.set(x, y, z, BODY!);
  }
  const lean = (y: number): number => -2 + Math.round((y - 5) * 0.22);
  b.disc(-2, 5, 0, 2.3, SECOND!);
  for (let y = 6; y < 12; y++) b.disc(lean(y), y, 0, 1, CORE!);
  for (let y = -3; y <= 3; y++) b.disc(lean(14), 14 + y, 0, Math.sqrt(12.5 - y * y) - 0.2, SECOND!);
  for (const [x, z] of [[4, 2], [6, -1]] as const) b.plate(x, 5, z, 1, CORE!);
  return b;
}

/** Somebody from a planet of our own: one eye, two feelers, and four feet that take turns. */
const VISITOR = [
  '...1.......1...',
  '...0.......0...',
  '...00.....00...',
  '...000000000...',
  '..00000000000..',
  '.0000222220000.',
  '.0002211122000.',
  '000022111220000',
  '0.00221112200.0',
  '0.00022222000.0',
  '...000000000...',
  '...33.3.3.33...',
  '..33..3.3..33..',
];
function visitor(): Blocks {
  const b = new Blocks();
  VISITOR.forEach((row, r) => [...row].forEach((c, x) => {
    if (c === '.') return;
    const y = VISITOR.length - 1 - r;
    // Round towards the middle, so it is not cut from a sheet.
    const deep = r > 2 && r < 11 ? (Math.abs(x - 7) < 5 && r > 3 && r < 10 ? 2 : 1) : 0;
    for (let z = -deep; z <= deep; z++) b.set(x - 7, y, z, c === LEG || (c === SECOND && r < 3) ? c : BODY!);
    if (c === CORE || (c === SECOND && r > 3)) b.set(x - 7, y, deep, c);
    // The eye looks out a little.
    if (c === SECOND && r > 3) b.set(x - 7, y, deep + 1, c);
  }));
  return b;
}

/** A cup with two handles and a cut stone on its front. */
function trophy(): Blocks {
  const b = new Blocks();
  const wall = (y: number, r: number): void => {
    for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) if (Math.hypot(x, z) <= r + 0.05 && Math.hypot(x, z) > r - 1.4) b.set(x, y, z, BODY!);
  };
  for (const [y, r] of [[0, 5], [1, 5], [2, 3.6], [3, 1.4], [4, 1.4], [5, 2.2], [6, 3.4], [7, 4.5], [8, 5.2]] as const) b.disc(0, y, 0, r, y < 2 ? SECOND! : BODY!);
  for (let y = 9; y < 16; y++) wall(y, y < 11 ? 5.6 : 6);
  b.disc(0, 8, 0, 3.8, CORE!);
  for (const m of [-1, 1]) for (const [x, y] of [[7, 14], [8, 14], [8, 13], [9, 13], [9, 12], [9, 11], [9, 10], [8, 10], [8, 9], [7, 9], [6, 9]] as const) for (const z of [0, 1]) b.set(m * x, y, z - 1, SECOND!);
  for (let y = -3; y <= 3; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) + Math.abs(y) < 4) b.set(x, 11 + y, 6, Math.abs(x) + Math.abs(y) < 2 ? CORE! : SECOND!);
  return b;
}

export const SHAPES = { card, joystick, visitor, trophy } as const;
export type ShapeId = keyof typeof SHAPES;
/** In the order in which places are filled. */
const ORDER: readonly ShapeId[] = ['card', 'visitor', 'joystick', 'trophy'];

/** For every way a side can look: the two directions along it, turned so that the side faces outwards. */
const SIDES = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
] as const;

/** The surface of a thing, cube by cube. `aRim` says on which of its four sides a face ends at a real edge. */
export function hollowed(b: Blocks, s: number): BufferGeometry {
  const [pos, nor, uv, rim, part, index]: number[][] = [[], [], [], [], [], []];
  for (const { x, y, z, hue } of b.list()) for (const [d, u, w] of SIDES) {
    if (b.has(x + d[0], y + d[1], z + d[2])) continue;
    const ends = (k: 1 | -1, e: readonly [number, number, number]): number => {
      const [i, j, l] = [x + k * e[0], y + k * e[1], z + k * e[2]];
      return b.has(i, j, l) && !b.has(i + d[0], j + d[1], l + d[2]) ? 0 : 1;
    };
    const base = pos!.length / 3;
    for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      pos!.push((x + (d[0] + p * u[0] + q * w[0]) / 2) * s, (y + (d[1] + p * u[1] + q * w[1]) / 2) * s, (z + (d[2] + p * u[2] + q * w[2]) / 2) * s);
      nor!.push(...d);
      uv!.push((p + 1) / 2, (q + 1) / 2);
      rim!.push(ends(-1, u), ends(1, u), ends(-1, w), ends(1, w));
      part!.push(Number(hue));
    }
    index!.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos!, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor!, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv!, 2));
  g.setAttribute('aRim', new Float32BufferAttribute(rim!, 4));
  g.setAttribute('aPart', new Float32BufferAttribute(part!, 1));
  g.setIndex(index!);
  g.computeBoundingBox();
  const box = g.boundingBox!;
  // It leans back, towards those who look down at it.
  g.translate(-(box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2, 0).rotateX(-0.42);
  return g;
}

/** Side of a cube. A thing is up to 18 of them high. */
const CUBE = 0.082;
/** The middle of what is shown, above the table. */
const HIGH = 0.72;

/** `layer`: 0 only says where the thing is, 1 is the thing itself, 2 the outline that hangs around it. */
function thin(y: Yard, layer: 0 | 1 | 2): ShaderMaterial {
  const m = new ShaderMaterial({
    uniforms: { uA: y.kit.uniforms.bLine as { value: Color }, uT: y.clock, ...light },
    vertexShader: `attribute vec4 aRim; attribute float aPart; varying vec4 vRim; varying vec2 vUv; varying float vPart, vY, vFar, vWho; varying vec3 vN, vV; uniform float uT, uTurn, uCalm;
      float roll(float n) { return fract(sin(n * 91.7) * 43758.5453); }
      void main() {
        vRim = aRim; vUv = uv; vPart = aPart; vec3 p = position, n = normal; vec3 at = instanceMatrix[3].xyz; float i = floor(at.x * 3.1 + at.z * 1.7 + 40.0); vWho = step(0.0, at.x);
        // Its feet take turns, one step at a time.
        if (aPart > 2.5) p.y += 0.05 * step(0.5, fract(uT * 0.7 * (1.0 - 0.6 * uCalm) + step(0.0, p.x) * 0.5));
        ${layer === 2 ? 'p *= 1.09;' : ''}
        // It follows the way the game goes round, and never turns its back.
        float a = sin(uTurn * 0.6 + i${layer === 2 ? ' - 0.22' : ''}) * 0.62, s = sin(a), c = cos(a); p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz;
        // Once in a while the picture slips for the blink of an eye. In Eye-Comfort it never does.
        float t = fract(uT / 11.0 + roll(i)) * 11.0, slip = smoothstep(0.0, 0.05, t) * smoothstep(0.34, 0.2, t) * (1.0 - uCalm);
        float row = floor(p.y * 7.0) + floor(t * 13.0) * 3.0; p.x += (roll(row) - 0.5) * 0.3 * step(0.55, roll(row + 5.0)) * slip;
        p.y += sin(uT * 0.6 + i * 3.0) * 0.05; vY = p.y;
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0); vN = normalMatrix * mat3(instanceMatrix) * n; vV = -mv.xyz; vFar = -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: layer === 0 ? 'void main() { gl_FragColor = vec4(0.0); }' : `varying vec4 vRim; varying vec2 vUv; varying float vPart, vY, vFar, vWho; varying vec3 vN, vV; uniform vec3 uA; uniform float uT, uGlowK, uHdr, uCalm;
      void main() {
        vec2 px = fwidth(vUv); vec4 d = vec4(vUv.x, 1.0 - vUv.x, vUv.y, 1.0 - vUv.y), w = vec4(px.xx, px.yy);
        vec4 on = vRim * (1.0 - smoothstep(vec4(0.1), vec4(0.1) + w * 1.4, d)); float edge = max(max(on.x, on.y), max(on.z, on.w));
        vec3 second = mix(vec3(1.0, 0.3, 0.78), vec3(0.25, 0.82, 1.0), vWho);
        ${
          layer === 2
            ? `float show = edge * 0.5 * (0.3 + 0.7 * uGlowK) * (1.0 - 0.4 * uCalm);
        gl_FragColor = vec4(second * show, 0.0);`
            : `float face = abs(dot(normalize(vN), normalize(vV)));
        // Every cube has its own thin seam. Far away the seams would only flicker.
        float seam = (1.0 - smoothstep(0.02, 0.02 + max(px.x, px.y), min(min(d.x, d.y), min(d.z, d.w)))) * smoothstep(0.3, 0.1, max(px.x, px.y));
        float scan = 0.8 + 0.2 * sin(vY * 78.0 - uT * 2.4 * (1.0 - 0.7 * uCalm)) * smoothstep(0.045, 0.02, fwidth(vY));
        float beam = (fract(vY * 0.42 - uT * 0.1 * (1.0 - 0.5 * uCalm)) - 0.5) * 12.0; beam = exp(-beam * beam);
        float is2 = step(0.5, vPart) * step(vPart, 1.5), core = step(1.5, vPart) * step(vPart, 2.5);
        vec3 tone = mix(mix(uA, vec3(1.0), 0.06), second, is2); tone = mix(tone, mix(uA, vec3(1.0), 0.62), core);
        float body = 0.11 + 0.2 * pow(1.0 - face, 2.0) + 0.05 * seam + 0.2 * core + 0.07 * is2 + 0.16 * beam;
        // It gets thinner towards the light it comes from.
        float foot = smoothstep(-0.95, -0.35, vY);
        float power = (0.35 + 0.65 * uGlowK) * mix(1.0, 1.45, step(1.01, uHdr)) * (1.0 - 0.3 * uCalm);
        gl_FragColor = vec4(tone * (body * scan + edge * 0.85) * power * (0.35 + 0.65 * foot), 0.55 * foot);`
        }
        #include <colorspace_fragment>
      }`,
  });
  if (layer === 0) return Object.assign(m, { colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  // Only its far side: so it is seen around the thing and never in front of it.
  if (layer === 2) return Object.assign(m, glow, { side: BackSide });
  // What is behind it shines through, but less than the thing itself.
  return Object.assign(m, { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
}

/** The cone of light, brightest at the lens. Bands climb up in it. */
function cone(y: Yard, tall: number): ShaderMaterial {
  return new ShaderMaterial({
    ...glow,
    side: DoubleSide,
    uniforms: { uA: y.kit.uniforms.bLine as { value: Color }, uT: y.clock, uTall: { value: tall }, ...light },
    vertexShader: 'varying float vY, vA; varying vec3 vN, vV; void main() { vY = uv.y; vA = uv.x; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying float vY, vA; varying vec3 vN, vV; uniform vec3 uA; uniform float uT, uTall, uTurn, uGlowK, uCalm;
      void main() {
        // Seen edge-on there is less light in the way: the cone has no hard sides.
        float face = abs(dot(normalize(vN), normalize(vV)));
        float rays = 0.72 + 0.28 * sin(vA * 75.3982 + uTurn * 1.5) * sin(vA * 31.4159 - uTurn);
        float bands = 0.84 + 0.16 * sin(vY * uTall * 11.0 - uT * 2.0 * (1.0 - 0.7 * uCalm));
        gl_FragColor = vec4(uA * face * face * rays * bands * (0.13 + 0.34 * pow(clamp(1.0 - vY, 0.0, 1.0), 2.2)) * smoothstep(1.0, 0.75, vY) * uGlowK * (1.0 - 0.3 * uCalm), 0.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** The projector out of blocks, for the pixel world. */
export function projector(): Blocks {
  const b = new Blocks();
  const [dark, body, edge] = ['#2c2454', '#57489a', '#8f7fd8'];
  b.disc(0, 0, 0, 15, dark);
  for (const y of [1, 2, 3]) b.disc(0, y, 0, 14 - (y > 2 ? 1 : 0), y === 2 ? edge : body);
  b.disc(0, 4, 0, 11, body);
  for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) {
    const r = Math.hypot(x, z);
    if (r < 9.2) b.set(x, 4, z, r > 7 ? '#ffffff' : r > 5.4 ? dark : r > 3 ? edge : '#ffffff', r > 7 || r <= 3);
  }
  // Three feet that hold it down.
  for (const a of [0.5, 2.6, 4.7]) for (let k = 12; k < 18; k += 0.5) for (const w of [-1, 0, 1]) b.set(Math.round(Math.cos(a) * k - Math.sin(a) * w), 0, Math.round(Math.sin(a) * k + Math.cos(a) * w), edge);
  return b;
}

/** Few and clear: at most four, two far away and two close by where there is room for more. */
export const chosen = (spots: readonly number[]): number[] => (spots.length > 4 ? [...spots.slice(0, 2), ...spots.slice(-2)] : [...spots]);

export function holograms(y: Yard): Built {
  const { board, oval, kit, clock } = y;
  const drop = board.floor?.drop ?? 2.6;
  const line = kit.uniforms.bLine as { value: Color };
  const at = chosen(y.spots).map((i) => place(oval, i, 0));
  const floor = at.map((p) => p.clone().setY(-drop));
  const parts: InstancedMesh[] = [];
  const [where, body, shell] = [thin(y, 0), thin(y, 1), thin(y, 2)];
  ORDER.forEach((id, k) => {
    const mine = at.filter((_, i) => i % ORDER.length === k).map((p) => ({ p: p.clone().setY(HIGH) }));
    if (!mine.length) return;
    const g = hollowed(SHAPES[id](), CUBE);
    [where, body, shell].forEach((m, layer) => {
      const mesh = many(g.clone(), m, mine);
      mesh.renderOrder = 4 + layer * 0.1;
      parts.push(mesh);
    });
    g.dispose();
  });
  // The projector: a flat housing, a ring of light and a lens.
  if (kit.plan.scenery) {
    const b = projector();
    const turned = floor.map((p, i) => ({ p, turn: i * 1.3 }));
    parts.push(many(b.build(1 / GRID), painted(kit, clock), turned), many(b.around().build(1 / GRID, { shade: false }), new MeshBasicMaterial({ color: '#0b0918', side: BackSide, fog: false }), turned));
  } else {
    const housing = new LatheGeometry([[0, 0], [0.72, 0], [0.72, 0.05], [0.64, 0.15], [0.5, 0.2], [0.42, 0.2], [0.4, 0.13], [0.2, 0.13], [0.18, 0.17], [0, 0.17]].map(([x, h]) => new Vector2(x, h)), 8);
    parts.push(
      many(housing, finish({ ...board.rail, coat: 0 }, kit), floor.map((p) => ({ p, turn: Math.PI / 8 }))),
      many(new TorusGeometry(0.3, 0.022, 6, 28).rotateX(Math.PI / 2), lit(line, 1), floor.map((p) => ({ p: p.clone().setY(0.15 - drop) }))),
      many(new CylinderGeometry(0.13, 0.13, 0.03, 16), lit(line, 1.2), floor.map((p) => ({ p: p.clone().setY(0.17 - drop) }))),
    );
  }
  const from = 0.2 - drop;
  const tall = HIGH - 0.5 - from;
  const rays = many(new CylinderGeometry(0.72, 0.16, tall, 36, 1, true), cone(y, tall), at.map((p) => ({ p: p.clone().setY(from + tall / 2) })));
  rays.renderOrder = 3.9;
  parts.push(rays, halo(floor.map((p) => p.clone().setY(0.3 - drop)), line, 1.8, 0.45, clock, 0), halo(at.map((p) => p.clone().setY(HIGH)), line, 2.8, 0.12, clock, 0));
  return { parts, lamps: at.map((p) => ({ at: p.clone().setY(HIGH - 1), color: '', power: 8, flicker: 0 })) };
}
