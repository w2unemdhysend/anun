import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  Path,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type DataTexture,
  type Object3D,
  type PerspectiveCamera,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { bend, bulbPaint, gasOf, glowPaint, inset, marquee, outline, ring, shine, TAG, tubeOf, tubePaint, type Dot, type Gas } from './glass';
import { light, UNFILM } from './light';
import { SUITS } from './palette';
import { board, bulbs, chip, CHIPS, cloth, CLOTH, DROPS, HUNG, LAST, letter, LETTERS, lit, LOOKS, nextLook, puff, PUFFS, raised, REST, sign, star, STONE, TILES, tile, tube, WIDE, type LookId, type Pose } from './shouts';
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
  const D = new Shape();
  D.moveTo(-0.5, -0.5);
  D.lineTo(0, -0.5);
  D.bezierCurveTo(0.31, -0.5, 0.5, -0.31, 0.5, 0);
  D.bezierCurveTo(0.5, 0.31, 0.31, 0.5, 0, 0.5);
  D.lineTo(-0.5, 0.5);
  D.closePath();
  const eye = new Path();
  eye.moveTo(-0.21, -0.26);
  eye.lineTo(-0.21, 0.26);
  eye.lineTo(-0.01, 0.26);
  eye.bezierCurveTo(0.14, 0.26, 0.21, 0.17, 0.21, 0);
  eye.bezierCurveTo(0.21, -0.17, 0.14, -0.26, -0.01, -0.26);
  eye.closePath();
  D.holes.push(eye);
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
  return [[A], [D], [U], [N], [bar, dot]];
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

/** The big ADUN! that a call puts in front of everybody, in six ways. */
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
    const cut = shapes.map((s) => ({ foot: thick(s, 0.26, 0.105), rim: thick(s, 0.12, 0.085), face: thick(s, 0.1, 0.012, 0.05) }));
    const [paper, ink] = [paint(PAPER, 0.4), paint(INK, 0.3)];
    const faces = LETTERS.map((_, i) => paint(toneOf(i)));
    const sides = LETTERS.map((_, i) => paint(sideOf(i), 0.2));
    /** On coloured cloth the letters are plain, or they would melt into it. */
    const word = (group: Group, plain = false): Group[] =>
      LETTERS.map((_, i) => {
        const g = new Group();
        const { foot: f, rim, face } = cut[i]!;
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
        const { foot, rim, face } = cut[i]!;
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
      const [hang, back] = [new Group(), new Group()];
      hang.add(back);
      group.add(hang);
      const { x, y, rz } = DROPS[2];
      const card = plate(0.98, 1.44, 0.17);
      /** One long board that leans with the first letter, and a card that overlaps its other end. */
      const { rim, board, bulbs: places, grips, size } = marquee();
      const layer = (long: readonly Dot[], over: Shape, depth: number, z: number, paintOf: ShaderMaterial): void => {
        const m = new Mesh(mergeGeometries([thick(outline(long), depth, 0, 0.02), thick(over, depth, 0, 0.02).rotateZ(rz).translate(x, y, 0.05)]), paintOf);
        m.position.z = z;
        back.add(m);
      };
      layer(rim, plate(TAG.w, TAG.h, TAG.r), 0.1, -0.42, paint({ base: '#6b2a3a', light: '#c4697a', dark: '#2a0c14' }, 0.25));
      layer(board, plate(1.28, 1.74, 0.29), 0.05, -0.33, paint({ base: '#1d0c15', light: '#321826', dark: '#0d0509' }, 0));

      // Bulbs in the middle of the steel, half sunk into it.
      const lamps = { uLead: { value: 0 }, uPower: { value: 0 }, uRun: { value: 0 }, uSteady: { value: 0 } };
      const bulb = new SphereGeometry(size, 14, 10);
      bulb.setAttribute('aWay', new InstancedBufferAttribute(new Float32Array(places.flatMap(([px]) => [(px + 3.1) / 4.6, px / 0.25])), 2));
      const row = new InstancedMesh(bulb, bulbPaint(lamps), places.length);
      places.forEach(([px, py], k) => row.setMatrixAt(k, M.makeTranslation(px, py, -0.3)));
      back.add(row);

      const steel = paint({ base: '#a98c86', light: '#fff0dc', dark: '#43282a' }, 0.4);
      const rope = new CylinderGeometry(0.022, 0.022, 6, 8);
      for (const g of grips) {
        const [line, grip] = [new Mesh(rope, steel), new Mesh(new RoundedBoxGeometry(g.w, g.h, 0.16, 2, 0.04), steel)];
        line.position.set(g.x, g.y + 3, -0.36);
        grip.position.set(g.x, g.y, -0.36);
        back.add(line, grip);
      }

      const dots = (s: Shape): Dot[] => s.getPoints(8).map((p) => [p.x, p.y] as const);
      /** Where each tube goes in and out of the board, as a share of the way round the letter. */
      const inlet = [0.2, 0.93, 0.28, 0.93];
      const stand = (px: number, a: number, b: number): Vector3[] => [new Vector3(px, a, -0.1), new Vector3(px, a, 0), new Vector3(px, b, 0), new Vector3(px, b, -0.1)];
      const glass = [0, 1, 2, 3].map((i) => {
        const path = ring(inset(dots(shapes[i]![0]!), 0.082), inlet[i]!);
        return { tube: tubeOf(path, 0.043), map: shine([path], 2.2) };
      });
      const mark = [bend(stand(0, 0.46, -0.1), 0.09), bend(stand(0, -0.31, -0.42), 0.07)];
      glass.push({ tube: mergeGeometries(mark.map((path) => tubeOf(path, 0.095, 40))), map: shine(mark, 2.2) });
      const round = ring(inset(card.getPoints(6).map((p) => [p.x, p.y] as const), 0.06), 0.06, 0.075, 0.04);
      const frame = { tube: tubeOf(round, 0.036), map: shine([round], 2.6) };

      /** One tube with the light around it, and the letter painted under it. */
      const piece = (cutting: { tube: BufferGeometry; map: DataTexture }, tint: string, size: number, full: number): { g: Group; gas: Gas } => {
        const gas = gasOf(rgb(tint));
        const g = new Group();
        const wall = new Mesh(new PlaneGeometry(size, size), glowPaint(gas, cutting.map, full));
        wall.position.z = -0.12;
        g.add(wall, new Mesh(cutting.tube, tubePaint(gas)));
        g.children.forEach((m) => (m.renderOrder = 40));
        back.add(g);
        return { g, gas };
      };
      const all = LETTERS.map((_, i) => {
        const own = piece(glass[i]!, ['#ff2438', '#ffb400', '#1fdc4c', '#2f7dff', '#ff2438'][i]!, 2.2, 1);
        own.g.position.set(HUNG[i]!, 0, 0);
        if (i === 4) return (own.g.rotation.z = rz), own;
        const { deep, dark } = SUITS[ORDER[i]!]!;
        const shade = paint({ base: deep, light: dark, dark: '#12060a' }, 0);
        for (const u of ['uBase', 'uTop'] as const) (shade.uniforms[u]!.value as Color).multiplyScalar(0.4);
        const face = new Mesh(cut[i]!.face, shade);
        face.scale.z = 0.3;
        face.position.z = -0.2;
        own.g.add(face);
        return own;
      });
      const cards = DROPS.map((d) => {
        const own = piece(frame, '#ffb45e', 2.6, 0.32);
        own.g.position.set(d.x, d.y, 0);
        own.g.rotation.z = d.rz;
        own.gas.uDrawn.value = 1;
        return own;
      });
      return {
        group,
        move: (t, calm) => {
          const s = sign(t, calm);
          // It hangs from far above, and turns about its own middle.
          hang.position.y = s.y + 3.4 * s.size;
          hang.rotation.set(s.pitch, 0, s.swing);
          hang.scale.setScalar(Math.max(s.size, 0.0001));
          back.position.y = -3.4;
          back.rotation.y = s.yaw;
          all.forEach(({ gas }, i) => {
            const { drawn, power } = tube(i, t, calm);
            gas.uDrawn.value = drawn;
            gas.uPower.value = power;
          });
          const { lead, power, run } = bulbs(t, calm);
          [lamps.uLead.value, lamps.uPower.value, lamps.uRun.value, lamps.uSteady.value] = [lead, power, run, Number(calm)];
          cards.forEach(({ g, gas }, k) => {
            gas.uPower.value = lit(k, t, calm);
            g.visible = k === 2 || gas.uPower.value > 0.01;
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
