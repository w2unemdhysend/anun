import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  CurvePath,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  FrontSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LineCurve3,
  Matrix4,
  Mesh,
  Path,
  PlaneGeometry,
  QuadraticBezierCurve3,
  Quaternion,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { beam, LAMP, light, UNFILM } from './light';
import { SUITS } from './palette';
import { board, chip, CHIPS, cloth, CLOTH, LAST, letter, LETTERS, LOOKS, nextLook, puff, PUFFS, raised, REST, sign, SLOTS, star, STONE, TILES, tile, tube, WIDE, type LookId, type Pose } from './shouts';
import { MIRROR_LAYER } from './surface';

/** The colours of the word: red, yellow, green, blue, as in the wordmark. */
const ORDER = [0, 3, 2, 1] as const;
const PAPER = { base: '#fff6e4', light: '#ffffff', dark: '#d9c4a4' };
const INK = { base: '#34161c', light: '#5a2a33', dark: '#17080b' };
type Tone = { base: string; light: string; dark: string };
const toneOf = (i: number): Tone => (i < 4 ? SUITS[ORDER[i]!]! : PAPER);
const sideOf = (i: number): Tone => (i < 4 ? { base: SUITS[ORDER[i]!]!.dark, light: SUITS[ORDER[i]!]!.base, dark: SUITS[ORDER[i]!]!.deep } : INK);

/* ---------------------------------------------------------------- shapes */

/** Letter outlines in a unit box; the SVG wordmark in the UI is built from the same numbers. */
function glyphs(): Shape[][] {
  const path = (pts: number[][]): Shape => {
    const s = new Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x! - 0.5, y! - 0.5) : s.moveTo(x! - 0.5, y! - 0.5)));
    s.closePath();
    return s;
  };
  const A = path([[0, 0], [0.29, 0], [0.35, 0.18], [0.65, 0.18], [0.71, 0], [1, 0], [0.67, 1], [0.33, 1]]);
  const hole = new Path();
  hole.moveTo(-0.08, -0.1);
  hole.lineTo(0, 0.2);
  hole.lineTo(0.08, -0.1);
  hole.closePath();
  A.holes.push(hole);
  const N = path([[0, 0], [0.28, 0], [0.28, 0.52], [0.7, 0], [1, 0], [1, 1], [0.72, 1], [0.72, 0.48], [0.3, 1], [0, 1]]);
  const U = new Shape();
  U.moveTo(-0.5, 0.5);
  U.lineTo(-0.5, -0.08);
  U.bezierCurveTo(-0.5, -0.38, -0.3, -0.5, 0, -0.5);
  U.bezierCurveTo(0.3, -0.5, 0.5, -0.38, 0.5, -0.08);
  U.lineTo(0.5, 0.5);
  U.lineTo(0.21, 0.5);
  U.lineTo(0.21, -0.05);
  U.bezierCurveTo(0.21, -0.2, 0.14, -0.26, 0, -0.26);
  U.bezierCurveTo(-0.14, -0.26, -0.21, -0.2, -0.21, -0.05);
  U.lineTo(-0.21, 0.5);
  U.closePath();
  const bar = path([[0.33, 1.04], [0.67, 1.04], [0.6, 0.33], [0.4, 0.33]]);
  const dot = path([[0.36, -0.01], [0.64, -0.01], [0.64, 0.23], [0.36, 0.23]]);
  return [[A], [N], [U], [N], [bar, dot]];
}
const thick = (shape: Shape | Shape[], depth: number, size: number, bevel = 0.045): ExtrudeGeometry =>
  new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: size, bevelSegments: 3, curveSegments: 10 });

function plate(w: number, h: number, r: number): Shape {
  const s = new Shape();
  const [x, y] = [w / 2, h / 2];
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}

/* ---------------------------------------------------------------- paint */

const PAINT_VERT = /* glsl */ `
varying vec3 vN, vAt; varying vec2 vP; varying float vFront;
#ifdef DYED
varying vec3 vDye;
#endif
#ifdef CLOTH
uniform float uTime, uWave, uFrom, uTo;
/** Cloth that is wound up on a roll: how far along it a point is, and where that puts it. */
void wind(float over, float way, inout vec3 p, inout vec3 n) {
  float r = 0.2, a = over / r;
  r = max(0.2 - a * 0.012, 0.05);
  p.x = p.x + way * (over - sin(a) * r);
  p.z += 0.2 - cos(a) * r;
  n = vec3(-way * sin(a), 0.0, cos(a));
}
#endif
void main() {
  vec3 p = position, n = normal;
  vP = position.xy;
  vFront = normal.z;
  #ifdef USE_INSTANCING
  p = (instanceMatrix * vec4(p, 1.0)).xyz;
  n = mat3(instanceMatrix) * n;
  #endif
  #ifdef DYED
  vDye = instanceColor;
  #endif
  #ifdef CLOTH
  // The same wave as in shouts.ts: the letters ride on it.
  float x = clamp(p.x, uFrom, max(uTo, uFrom)), a = x * 1.35 - uTime * 4.2, slope = cos(a) * 1.35 * 0.17 * uWave;
  n = normalize(vec3(-slope, 0.0, 1.0));
  if (p.x > uTo) wind(p.x - uTo, -1.0, p, n);
  else if (p.x < uFrom) wind(uFrom - p.x, 1.0, p, n);
  p.z += sin(a) * 0.17 * uWave;
  p.y += sin(x * 0.9 - uTime * 2.6) * 0.07 * uWave;
  #endif
  vec4 at = modelViewMatrix * vec4(p, 1.0);
  vAt = at.xyz;
  vN = normalMatrix * n;
  gl_Position = projectionMatrix * at;
}`;
/**
 * Enamel under a lamp of its own. The word has the same colours in every arena, never glows by itself, and stays sharp under
 * any bloom: it leaves no alpha behind (see film.ts). `uShine` is a streak of light that crosses the whole word once.
 */
const PAINT_FRAG = /* glsl */ `
varying vec3 vN, vAt; varying vec2 vP; varying float vFront;
uniform vec3 uBase, uTop, uLow; uniform float uFilm, uShine, uSpan, uGlint; ${UNFILM}
#ifdef DYED
varying vec3 vDye;
#endif
#ifdef CLOTH
uniform vec3 uDyes[4];
#endif
void main() {
  vec3 n = normalize(vN);
  vec3 base = uBase, top = uTop, low = uLow;
  #ifdef DYED
  base = vDye; top = mix(vDye, vec3(1.0), 0.45); low = vDye * vDye * 0.55;
  #endif
  #ifdef CLOTH
  if (!gl_FrontFacing) n = -n;
  // Swallow tails at both ends.
  if (abs(vP.x) > ${(CLOTH.long - 0.42).toFixed(3)} + abs(vP.y) * 0.56) discard;
  float at = (vP.x + vP.y * 0.22) / ${(CLOTH.long / 2).toFixed(3)} + 2.0;
  base = at < 1.0 ? uDyes[0] : at < 2.0 ? uDyes[1] : at < 3.0 ? uDyes[2] : uDyes[3];
  float seam = smoothstep(0.03, 0.018, abs(abs(vP.y) - ${(CLOTH.high - 0.1).toFixed(3)}));
  base = mix(base, vec3(1.0, 0.93, 0.8), seam * 0.85);
  if (!gl_FrontFacing) base *= 0.42;
  top = mix(base, vec3(1.0), 0.4); low = base * 0.4;
  #endif
  float front = smoothstep(0.7, 0.98, vFront);
  float day = dot(n, normalize(vec3(-0.35, 0.78, 0.62)));
  vec3 c = mix(low, base, smoothstep(-0.45, 0.4, day));
  c = mix(c, top, 0.75 * smoothstep(0.68, 1.0, day));
  #ifndef CLOTH
  // Lighter towards the top, as if the lamp hung over it.
  c = mix(c, top, 0.42 * front * smoothstep(-0.1, 0.5, vP.y));
  c = mix(c, low, 0.22 * front * smoothstep(0.05, -0.5, vP.y));
  #endif
  vec3 look = normalize(-vAt);
  c += 0.4 * uGlint * pow(max(dot(n, normalize(look + vec3(-0.35, 0.78, 0.62))), 0.0), 50.0);
  float streak = (vAt.x + vAt.y * 0.45) / uSpan - uShine;
  c += (0.5 * exp(-streak * streak * 130.0) + 0.22 * exp(-pow(streak + 0.17, 2.0) * 900.0)) * uGlint * max(front, 0.15);
  c = min(c, 1.0);
  if (uFilm > 0.5) c = unfilm(c);
  gl_FragColor = vec4(c, 0.0);
  #include <colorspace_fragment>
}`;

/** Shared by everything painted. */
const stage = { uFilm: light.uFilm, uShine: { value: -9 }, uSpan: { value: 1 } };
const rgb = (hex: string): Color => new Color(hex);
/** With the kind DYED every instance brings its own colour, and CLOTH is the ribbon. */
const paint = (tone: Tone, glint = 1, kind?: 'DYED' | 'CLOTH'): ShaderMaterial =>
  new ShaderMaterial({ defines: kind ? { [kind]: '' } : {}, vertexShader: PAINT_VERT, fragmentShader: PAINT_FRAG, uniforms: { ...stage, uBase: { value: rgb(tone.base) }, uTop: { value: rgb(tone.light) }, uLow: { value: rgb(tone.dark) }, uGlint: { value: glint } } });

/* ---------------------------------------------------------------- neon */

const TUBE_VERT = /* glsl */ `varying vec3 vN, vAt; varying vec2 vUv;
void main() { vUv = uv; vec4 at = modelViewMatrix * vec4(position, 1.0); vAt = at.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * at; }`;
/** Gas in a glass tube. Out: grey glass with a highlight. On: the colour with a white heart, brighter than white on film. */
const TUBE_FRAG = /* glsl */ `varying vec3 vN, vAt; varying vec2 vUv; uniform vec3 uTint; uniform float uDrawn, uPower, uHdr, uGlowK, uFilm;
void main() {
  float f = max(dot(normalize(vN), normalize(-vAt)), 0.0);
  float on = smoothstep(0.0, 0.04, uDrawn * 1.04 - vUv.x) * uPower;
  vec3 glass = mix(vec3(0.2, 0.17, 0.2), vec3(0.05, 0.035, 0.05), f) + pow(max(dot(normalize(vN), normalize(vec3(-0.3, 0.8, 0.6))), 0.0), 24.0) * 0.5;
  vec3 gas = mix(uTint, vec3(1.0, 0.98, 0.94), smoothstep(0.72, 1.0, f) * 0.68) * mix(1.0, uHdr, uGlowK * uFilm * 0.75);
  gl_FragColor = vec4(mix(glass, gas, on), on);
  #include <colorspace_fragment>
}`;
/** The light around it: strongest over the middle of a wider tube, nothing at its rim. */
const HALO_FRAG = /* glsl */ `varying vec3 vN, vAt; varying vec2 vUv; uniform vec3 uTint; uniform float uDrawn, uPower, uHdr, uGlowK, uCalm; ${LAMP}
void main() {
  float f = max(dot(normalize(vN), normalize(-vAt)), 0.0);
  gl_FragColor = lamp(uTint, pow(f, 2.6) * 0.3 * smoothstep(0.0, 0.08, uDrawn * 1.08 - vUv.x) * uPower);
  #include <colorspace_fragment>
}`;
/** What falls on the board behind each letter. */
const POOL_FRAG = /* glsl */ `varying vec3 vN, vAt; varying vec2 vUv; uniform vec3 uTint; uniform float uDrawn, uPower, uHdr, uGlowK, uCalm; ${LAMP}
void main() {
  float r = length(vUv - 0.5) * 2.0;
  gl_FragColor = lamp(uTint, pow(max(1.0 - r, 0.0), 1.8) * 0.42 * uDrawn * uPower);
  #include <colorspace_fragment>
}`;

/** The line a glass blower would bend for each letter. */
function lines(): BufferGeometry[][] {
  const v = (x: number, y: number): Vector3 => new Vector3(x, y, 0);
  const strokes = (pts: number[][]): CurvePath<Vector3> => {
    const path = new CurvePath<Vector3>();
    const r = 0.07;
    let from = v(pts[0]![0]!, pts[0]![1]!);
    for (let i = 1; i < pts.length; i++) {
      const to = v(pts[i]![0]!, pts[i]![1]!);
      const next = pts[i + 1];
      if (!next) path.add(new LineCurve3(from, to));
      else {
        // Glass has no corners.
        const out = v(next[0]!, next[1]!);
        const [a, b] = [to.clone().add(from.clone().sub(to).setLength(r)), to.clone().add(out.clone().sub(to).setLength(r))];
        path.add(new LineCurve3(from, a));
        path.add(new QuadraticBezierCurve3(a, to, b));
        from = b;
      }
    }
    return path;
  };
  const N = [[-0.36, -0.42], [-0.36, 0.42], [0.36, -0.42], [0.36, 0.42]];
  const arc = Array.from({ length: 9 }, (_, i) => [-0.36 * Math.cos((i / 8) * Math.PI), -0.08 - 0.34 * Math.sin((i / 8) * Math.PI)]);
  const letters = [[[[-0.4, -0.42], [0, 0.44], [0.4, -0.42]], [[0.2, -0.13], [-0.2, -0.13]]], [N], [[[-0.36, 0.42], ...arc, [0.36, 0.42]]], [N], [[[0, 0.46], [0, -0.14]], [[0, -0.36], [0, -0.42]]]];
  /** The rounded end of a tube. It lights up together with that end. */
  const end = (path: CurvePath<Vector3>, u: 0 | 1, r: number): BufferGeometry => {
    const g = new SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), path.getTangent(u).multiplyScalar(u ? 1 : -1)));
    g.translate(...path.getPoint(u).toArray());
    const uv = g.attributes.uv!;
    for (let i = 0; i < uv.count; i++) uv.setX(i, u);
    return g;
  };
  return letters.map((all) =>
    [0.06, 0.19].map((r) =>
      mergeGeometries(
        all.flatMap((pts) => {
          const path = strokes(pts);
          return [new TubeGeometry(path, 64, r, 12, false), end(path, 0, r), end(path, 1, r)];
        }),
      ),
    ),
  );
}

/* ---------------------------------------------------------------- the word */

interface Show {
  group: Group;
  /** Puts everything where it belongs at this moment. */
  move: (t: number, calm: boolean) => void;
}

const [M, Q, E, P, S] = [new Matrix4(), new Quaternion(), new Euler(), new Vector3(), new Vector3()];
function put(o: Object3D, p: Pose): void {
  o.position.set(p.x, p.y, p.z);
  o.rotation.set(p.rx, p.ry, p.rz);
  o.scale.set(Math.max(p.sx, 0.0001), Math.max(p.sy, 0.0001), Math.max(p.sz, 0.0001));
}
function seat(mesh: InstancedMesh, k: number, p: Pose, size = 1): void {
  M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.rx, p.ry, p.rz)), S.set(Math.max(p.sx * size, 0.0001), Math.max(p.sy * size, 0.0001), Math.max(p.sz * size, 0.0001)));
  mesh.setMatrixAt(k, M);
}

/** The big ANUN! that a call puts in front of everybody, in six ways. */
export class Callout {
  readonly group = new Group();
  /** The word has come up, or has gone. */
  onShow: (up: boolean) => void = () => {};
  private up = false;
  private readonly shows: Record<LookId, Show>;
  private look?: LookId;
  private calm = false;
  private t = 99;

  constructor() {
    const shapes = glyphs();
    // Every letter is cut once and used by all looks: a dark foot, a paper outline, the colour on top.
    const cut = [0, 1, 2, 4].map((i) => ({ foot: thick(shapes[i]!, 0.26, 0.105), rim: thick(shapes[i]!, 0.12, 0.085), face: thick(shapes[i]!, 0.1, 0.012, 0.05) }));
    const cutOf = (i: number) => cut[i === 4 ? 3 : i === 3 ? 1 : i]!;
    const [paper, ink] = [paint(PAPER, 0.4), paint(INK, 0.3)];
    const faces = LETTERS.map((_, i) => paint(toneOf(i)));
    const sides = LETTERS.map((_, i) => paint(sideOf(i), 0.2));
    /** On coloured cloth the letters are plain, or they would melt into it. */
    const word = (group: Group, plain = false): Group[] =>
      LETTERS.map((_, i) => {
        const g = new Group();
        const { foot: f, rim, face } = cutOf(i);
        if (!plain) g.add(new Mesh(f, sides[i]!)).children[0]!.position.set(0.03, -0.055, -0.36);
        g.add(new Mesh(rim, plain || i === 4 ? ink : paper));
        const top = new Mesh(face, plain ? paper : faces[i]!);
        top.position.z = 0.12;
        g.add(top);
        group.add(g);
        return g;
      });
    const letters = (look: LookId, all: Group[], t: number, calm: boolean): void => all.forEach((g, i) => put(g, letter(look, i, t, calm)));

    const burst = (): Show => {
      const group = new Group();
      const all = word(group);
      const stars = ([[9, 0.98, 2.15, INK], [9, 0.94, 1.98, { base: '#ff8a1f', light: '#ffb347', dark: '#c2410c' }], [8, 0.86, 1.66, { base: '#ffd21f', light: '#fff0a0', dark: '#e69a00' }]] as const).map(([n, r0, r1, tone], k) => {
        const s = new Shape();
        for (let i = 0; i < n * 2; i++) {
          const a = ((i + k * 0.5) / (n * 2)) * Math.PI * 2;
          const r = i % 2 ? r0 : r1 * (0.82 + ((i * 7) % 5) * 0.07);
          s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 1.62, Math.sin(a) * r);
        }
        s.closePath();
        const m = new Mesh(new ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), paint(tone, 0.5));
        m.position.z = -0.95 + k * 0.13;
        group.add(m);
        return m;
      });
      const chips = new InstancedMesh(new BoxGeometry(1, 1, 0.3), paint(PAPER, 1, 'DYED'), CHIPS);
      for (let k = 0; k < CHIPS; k++) chips.setColorAt(k, rgb(SUITS[ORDER[k % 4]!]!.base));
      group.add(chips);
      return {
        group,
        move: (t, calm) => {
          letters('burst', all, t, calm);
          stars.forEach((m, k) => {
            const { size, turn } = star(k, t, calm);
            m.scale.set(Math.max(size, 0.0001), Math.max(size, 0.0001), 1);
            m.rotation.z = turn;
          });
          chips.visible = !calm;
          if (calm) return;
          for (let k = 0; k < CHIPS; k++) seat(chips, k, chip(k, t));
          chips.instanceMatrix.needsUpdate = true;
        },
      };
    };

    const deal = (): Show => {
      const group = new Group();
      const [sheet, field, badge] = [thick(plate(1.1, 1.62, 0.14), 0.03, 0.012, 0.012), new ExtrudeGeometry(plate(0.96, 1.48, 0.1), { depth: 0.012, bevelEnabled: false }), new ExtrudeGeometry(plate(0.5, 0.5, 0.06), { depth: 0.012, bevelEnabled: false })];
      const gold = paint({ base: '#ffcf33', light: '#fff0a0', dark: '#c98a00' });
      const all = LETTERS.map((_, i) => {
        const g = new Group();
        const { foot, rim, face } = cutOf(i);
        const own = new Group();
        if (i < 4) {
          const front = new Mesh(field, faces[i]!);
          front.position.z = 0.043;
          const rear = new Mesh(field, ink);
          rear.rotation.y = Math.PI;
          rear.position.z = -0.013;
          const mark = new Mesh(badge, gold);
          mark.rotation.set(0, Math.PI, Math.PI / 4);
          mark.position.z = -0.026;
          own.add(new Mesh(rim, sides[i]!), new Mesh(face, paper));
          own.children[1]!.position.z = 0.1;
          own.position.z = 0.09;
          g.add(new Mesh(sheet, paper), front, rear, mark, own);
        } else {
          own.add(new Mesh(foot, ink), new Mesh(rim, paper), new Mesh(face, faces[0]!));
          own.children[0]!.position.set(0.03, -0.055, -0.36);
          own.children[2]!.position.z = 0.12;
          own.scale.setScalar(1.35);
          g.add(own);
        }
        group.add(g);
        return { g, own };
      });
      return {
        group,
        move: (t, calm) =>
          all.forEach(({ g, own }, i) => {
            put(g, letter('deal', i, t, calm));
            if (i === 4) return;
            const up = Math.max(raised(i, t, calm), 0.0001);
            own.scale.set(0.76 * Math.min(1.25, 0.6 + up * 0.4), 0.95 * Math.min(1.25, 0.6 + up * 0.4), up);
            own.visible = up > 0.01;
          }),
      };
    };

    const stomp = (): Show => {
      const group = new Group();
      const all = word(group);
      const plank = new Group();
      const [bar, edge] = [new Mesh(new RoundedBoxGeometry(5.35, 0.2, 0.9, 2, 0.08), ink), new Mesh(new RoundedBoxGeometry(5.5, 0.09, 1.0, 2, 0.04), paper)];
      edge.position.y = 0.09;
      plank.add(bar, edge);
      group.add(plank);
      const dust = new InstancedMesh(new IcosahedronGeometry(1, 2), paint({ base: '#f3e2c4', light: '#ffffff', dark: '#b99f78' }, 0), PUFFS);
      group.add(dust);
      return {
        group,
        move: (t, calm) => {
          letters('stomp', all, t, calm);
          const { dip, tilt, size } = board(t, calm);
          plank.position.set(0.63 * Math.sin(tilt), -0.67 * Math.cos(tilt) + dip, 0);
          plank.rotation.z = tilt;
          plank.scale.setScalar(Math.max(size, 0.0001));
          dust.visible = !calm;
          if (calm) return;
          for (let k = 0; k < PUFFS; k++) seat(dust, k, puff(k, t));
          dust.instanceMatrix.needsUpdate = true;
        },
      };
    };

    const mosaic = (): Show => {
      const group = new Group();
      const n = TILES.length;
      const stones = new InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.16), paint(PAPER, 0.8, 'DYED'), n);
      const grout = new InstancedMesh(new BoxGeometry(1, 1, 1), ink, n);
      TILES.forEach((x, k) => {
        // No two stones are quite the same shade.
        const c = rgb(toneOf(x.letter).base);
        stones.setColorAt(k, c.multiplyScalar(0.9 + 0.2 * ((k * 7) % 5) * 0.25));
      });
      group.add(grout, stones);
      return {
        group,
        move: (t, calm) => {
          TILES.forEach((_, k) => {
            const p = tile(k, t, calm);
            seat(stones, k, p, STONE * 0.95);
            const wide = STONE * 1.75;
            p.x += 0.012;
            p.y -= 0.02;
            p.z -= STONE * 0.75;
            seat(grout, k, p, wide);
          });
          stones.instanceMatrix.needsUpdate = grout.instanceMatrix.needsUpdate = true;
        },
      };
    };

    const neon = (): Show => {
      const group = new Group();
      const back = new Group();
      const frame = new Mesh(thick(plate(5.5, 1.72, 0.3), 0.08, 0.05), paint({ base: '#6b2a3a', light: '#b0566a', dark: '#2a0c14' }, 0.3));
      frame.position.z = -0.42;
      const panel = new Mesh(new ExtrudeGeometry(plate(5.34, 1.56, 0.24), { depth: 0.05, bevelEnabled: false }), paint({ base: '#1a0b14', light: '#2c1522', dark: '#0c0409' }, 0.12));
      panel.position.z = -0.29;
      const rope = new CylinderGeometry(0.03, 0.03, 5, 8);
      const brass = paint({ base: '#b98a4a', light: '#ffe0a0', dark: '#5a3a16' }, 0.4);
      for (const x of [-2.1, 2.1]) {
        const m = new Mesh(rope, brass);
        m.position.set(x, 3.35, -0.36);
        back.add(m);
      }
      back.add(frame, panel);
      group.add(back);
      const pool = new PlaneGeometry(2.1, 2.1);
      const tubes = lines();
      const all = LETTERS.map((_, i) => {
        const tint = i < 4 ? rgb(['#ff3040', '#ffc21a', '#37e05a', '#3a8bff'][i]!) : rgb('#ffd9a0');
        const own = { uTint: { value: tint }, uDrawn: { value: 0 }, uPower: { value: 0 } };
        const glass = new ShaderMaterial({ vertexShader: TUBE_VERT, fragmentShader: TUBE_FRAG, uniforms: { ...light, ...own } });
        const [halo, spill] = [HALO_FRAG, POOL_FRAG].map((fragmentShader) => new ShaderMaterial({ ...beam, side: FrontSide, vertexShader: TUBE_VERT, fragmentShader, uniforms: { ...light, ...own } }));
        const g = new Group();
        tubes[i]!.forEach((geometry, k) => g.add(new Mesh(geometry, k % 2 ? halo! : glass)));
        // White light would wash out the whole corner of the board.
        if (i === 4) spill!.uniforms.uTint = { value: tint.clone().multiplyScalar(0.4) };
        const wall = new Mesh(pool, spill!);
        wall.position.z = -0.2;
        g.add(wall);
        g.children.forEach((m) => (m.renderOrder = 40));
        back.add(g);
        return { g, own };
      });
      return {
        group,
        move: (t, calm) => {
          const s = sign(t, calm);
          // It swings about the place its cables hang from.
          back.position.set(Math.sin(s.swing) * 3.2, s.y + 3.2 * (1 - Math.cos(s.swing)), 0);
          back.rotation.z = s.swing;
          back.scale.setScalar(Math.max(s.size, 0.0001));
          all.forEach(({ g, own }, i) => {
            g.position.set(SLOTS[i]!, 0, 0);
            const { drawn, power } = tube(i, t, calm);
            own.uDrawn.value = drawn;
            own.uPower.value = power;
          });
        },
      };
    };

    const ribbon = (): Show => {
      const group = new Group();
      const all = word(group, true);
      const own = { uTime: { value: 0 }, uWave: { value: 1 }, uFrom: { value: 0 }, uTo: { value: 0 }, uDyes: { value: ORDER.map((s) => rgb(SUITS[s]!.base)) } };
      const weave = paint(PAPER, 0.35, 'CLOTH');
      Object.assign(weave.uniforms, own);
      weave.side = DoubleSide;
      const sheet = new Mesh(new PlaneGeometry(CLOTH.long * 2, CLOTH.high * 2, 180, 4), weave);
      sheet.frustumCulled = false;
      group.add(sheet);
      return {
        group,
        move: (t, calm) => {
          letters('ribbon', all, t, calm);
          const { from, to, wave } = cloth(t, calm);
          own.uTime.value = t;
          own.uWave.value = wave;
          own.uFrom.value = from;
          own.uTo.value = to;
          // Before the first turn and after the last there is only the roll, and that is small.
          const size = Math.min(1, t * 9) * (1 - Math.max(0, (t - (LAST.ribbon - 0.16)) / 0.16));
          sheet.scale.setScalar(Math.max(size, 0.0001));
        },
      };
    };

    this.shows = { burst: burst(), deal: deal(), stomp: stomp(), mosaic: mosaic(), neon: neon(), ribbon: ribbon() };
    for (const look of LOOKS) {
      const { group } = this.shows[look];
      group.visible = false;
      this.group.add(group);
      group.traverse((o) => {
        o.layers.enable(MIRROR_LAYER);
        if (o instanceof InstancedMesh) o.frustumCulled = false;
      });
    }
    this.group.visible = false;
  }

  /** Starts over, whatever is still on the stage. `n` is any number that all screens share, for whoever left the look open. */
  play(wish: LookId | 'mix', n: number, calm: boolean): void {
    const look = (this.look = nextLook(wish, n, this.look));
    this.calm = calm;
    this.t = 0;
    for (const l of LOOKS) this.shows[l].group.visible = l === look;
    this.tell(true);
  }
  private tell(up: boolean): void {
    if (up === this.up) return;
    this.up = up;
    this.onShow(up);
  }


  /** Keeps the word floating in front of the camera at a readable size. */
  update(dt: number, cam: PerspectiveCamera, H: number, pxWidth: number, yFrac: number): void {
    const { look, calm } = this;
    this.t += dt;
    const { t } = this;
    if (!look || !(this.group.visible = t < LAST[look])) return this.tell(false);
    const depth = cam.near * 4.2;
    const perPx = (2 * depth * Math.tan((cam.fov * Math.PI) / 360)) / H;
    const wide = pxWidth * perPx;
    this.group.scale.setScalar(wide / WIDE[look]);
    this.group.position.set(0, (0.5 - yFrac) * H * perPx, -depth).applyMatrix4(cam.matrixWorld);
    this.group.quaternion.copy(cam.quaternion);
    this.shows[look].move(t, calm);
    stage.uSpan.value = wide / 2;
    const [from, to] = REST[look];
    stage.uShine.value = calm ? -9 : -1.6 + ((t - from) / (to - from)) * 3.2;
  }
}
