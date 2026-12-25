import {
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  type Material,
  type Texture,
} from 'three';
import type { Plan } from '../perf/tiers';
import { pave } from './alley';
import type { Board, Finish } from './boards';
import { scroll } from './inkwash';
import { light } from './light';
import { OUTLINE, reach, type Form } from './outline';
import { cordage, laid, wound } from './rope';
import { scrap } from './scrap';
import { toneOf } from './synth';
import type { Shelf } from './textures';
import { soak } from './wet';

/** The table itself: rail, trims, brackets, studs, the strip of light, the body underneath and the floor it stands on. */

export interface Oval {
  x: number;
  z: number;
  /** Which shape stands around that oval. Without one it is the oval itself. */
  form?: Form;
}

/** A point of the edge, which way is straight out of it there, and how much farther out a corner has to go to stay as far away as its sides. */
function edgeAt({ x, z, form = 'oval' }: Oval, a: number): [x: number, z: number, nx: number, nz: number, k: number] {
  const at = (t: number): [number, number] => {
    const k = reach(form, t);
    return [Math.cos(t) * k * x, Math.sin(t) * k * z];
  };
  const [p, q, r] = [at(a - 0.004), at(a), at(a + 0.004)];
  const side = (u: readonly number[], v: readonly number[]): [number, number] => {
    const l = Math.hypot(v[0]! - u[0]!, v[1]! - u[1]!);
    return [(v[1]! - u[1]!) / l, -(v[0]! - u[0]!) / l];
  };
  const [m, n] = [side(p, q), side(q, r)];
  const l = Math.hypot(m[0] + n[0], m[1] + n[1]);
  const [nx, nz] = [(m[0] + n[0]) / l, (m[1] + n[1]) / l];
  return [q[0], q[1], nx, nz, 1 / Math.max(0.8, nx * m[0] + nz * m[1])];
}

/** A cross-section: how far outside the edge of the table, how high. */
type Profile = readonly (readonly [off: number, high: number])[];

/**
 * Runs a cross-section around the table, or along a few short arcs of its edge. Neighbouring faces that nearly line up are
 * smoothed. `gnarl` moves points in and out, for what has grown and was not made.
 */
function sweep(profile: Profile, oval: Oval, parts: number, tile: number, arcs?: readonly (readonly [number, number])[], gnarl?: (turn: number, off: number, high: number) => number): BufferGeometry {
  const faces = profile.slice(1).map(([o, h], i) => {
    const [p, q] = profile[i]!;
    const l = Math.hypot(o - p, h - q) || 1;
    return { n: [-(h - q) / l, (o - p) / l] as const, l };
  });
  const blend = (i: number, j: number): readonly [number, number] => {
    const [a, b] = [faces[i]!.n, faces[j]?.n];
    if (!b || a[0] * b[0] + a[1] * b[1] < 0.72) return a;
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  // Every face has its own two edges, so hard corners stay hard.
  const rows: { off: number; high: number; n: readonly [number, number]; v: number }[] = [];
  let v = 0;
  faces.forEach((f, i) => {
    const [p, q] = [profile[i]!, profile[i + 1]!];
    rows.push({ off: p[0], high: p[1], n: blend(i, i - 1), v }, { off: q[0], high: q[1], n: blend(i, i + 1), v: v + f.l });
    v += f.l;
  });
  const [pos, nor, uv, idx]: number[][] = [[], [], [], []];
  for (const [from, to] of arcs ?? [[0, Math.PI * 2]]) {
    const n = arcs ? 3 : parts;
    let run = 0;
    const steps = Array.from({ length: n + 1 }, (_, i) => edgeAt(oval, from + ((to - from) * i) / n));
    const dist = steps.map((s, i) => (run += i ? Math.hypot(s[0] - steps[i - 1]![0], s[1] - steps[i - 1]![1]) : 0));
    // A whole number of pictures around the table, so the last one meets the first.
    const k = arcs ? 1 / tile : Math.max(1, Math.round(run / tile)) / run;
    const base = pos!.length / 3;
    steps.forEach(([x, z, nx, nz, corner], i) => {
      for (const r of rows) {
        const out = (r.off + (gnarl ? gnarl(i / n, r.off, r.high) : 0)) * corner;
        pos!.push(x + nx * out, r.high, z + nz * out);
        nor!.push(nx * r.n[0], r.n[1], nz * r.n[0]);
        uv!.push(dist[i]! * k, r.v / tile);
      }
    });
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < rows.length; j += 2) {
        const a = base + i * rows.length + j;
        const b = a + rows.length;
        idx!.push(a, b + 1, a + 1, a, b, b + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos!, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor!, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv!, 2));
  g.setIndex(idx!);
  return g;
}

const TURN = Math.PI * 2;

const arch = (from: number, wide: number, base: number, high: number, n: number): Profile => Array.from({ length: n + 1 }, (_, i) => [from + (wide * (1 - Math.cos((i / n) * Math.PI))) / 2, base + high * Math.sin((i / n) * Math.PI) ** 0.85] as const);

function railProfile({ shape, wide: w, high: h }: Board['rail'], fine: boolean): Profile {
  // The hem of a cloth that lies on the ground, folded over once.
  if (shape === 'hem') return [[-0.02, -0.01], [0.015, h * 0.8], [0.06, h], [w - 0.08, h * 0.94], [w - 0.015, h * 0.5], [w, -0.02], [w, -0.18]];
  // Bark: a dark lip where the saw went through, then ridges down to the roots.
  if (shape === 'bark') return [[-0.03, -0.02], [0.02, h * 0.5], [w * 0.3, h], [w * 0.72, h * 0.72], [w, -0.05], [w + 0.03, -0.4]];
  if (shape === 'bolster') return [...arch(-0.03, w + 0.03, -0.01, h, fine ? 14 : 5), [w - 0.03, -0.3]];
  if (shape === 'slab') return [[-0.02, -0.02], [-0.02, h * 0.72], [0.012, h * 0.92], [0.05, h], [w - 0.06, h], [w - 0.015, h * 0.9], [w, h * 0.66], [w, -0.26]];
  return [[-0.02, -0.02], [-0.02, h * 0.34], [0.09, h * 0.9], [0.13, h], [w - 0.17, h], [w - 0.12, h * 0.95], [w, h * 0.4], [w, -0.34]];
}

/** The same outline, a little fatter: what clasps it. */
function around(profile: Profile, by: number): Profile {
  return profile.map(([o, h], i) => {
    const [a, b] = [profile[Math.max(0, i - 1)]!, profile[Math.min(profile.length - 1, i + 1)]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [o - ((b[1] - a[1]) / l) * by, h + ((b[0] - a[0]) / l) * by] as const;
  });
}

/** Where a point of the rail's top is, for things that sit on it. */
export function onRail(oval: Oval, a: number, off: number): [number, number] {
  const [x, z, nx, nz, corner] = edgeAt(oval, a);
  return [x + nx * off * corner, z + nz * off * corner];
}

export interface Kit {
  plan: Plan;
  shelf: Shelf;
  room: Texture | null;
  /** Shared with the table top: size of the oval, clocks, colours. */
  uniforms: Record<string, { value: any }>;
}

/** A board's finish as a material: all of it on the richer presets, its colour alone on the plain ones. */
export function finish(f: Finish, kit: Kit): Material {
  const { plan, shelf, room } = kit;
  const color = new Color(f.tint).multiplyScalar(f.gain ?? 1);
  if (!plan.tex) {
    const [r, g, b] = toneOf(f.set);
    const flat = new Color().setRGB(r / 255, g / 255, b / 255, 'srgb').multiply(color);
    return new MeshLambertMaterial({ color: flat, fog: false });
  }
  const s = shelf.set(f.set, plan.tex);
  const bump = (f.bump ?? 1) * 0.9;
  const maps = { map: s.albedo, normalMap: s.normal, normalScale: new Vector2(bump, bump), roughnessMap: s.arm, metalnessMap: s.arm, aoMap: s.arm, color, roughness: 1, metalness: 1, envMap: room, envMapIntensity: f.env ?? 1 };
  const m = plan.coat && f.coat ? new MeshPhysicalMaterial({ ...maps, clearcoat: f.coat, clearcoatRoughness: 0.18 }) : new MeshStandardMaterial(maps);
  const rough = f.rough ?? 0;
  if (rough) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRough = { value: rough };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRough;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + uRough, 0.05, 1.0);');
    };
    m.customProgramCacheKey = () => 'finish-rough';
  }
  return m;
}

/** Bare metal for trims. */
export function metal(color: string, rough: number, kit: Kit, env = 1.2): Material {
  return kit.plan.tex ? new MeshStandardMaterial({ color, roughness: rough, metalness: 1, envMap: kit.room, envMapIntensity: env }) : new MeshLambertMaterial({ color: new Color(color).multiplyScalar(0.8), fog: false });
}

/** A lamp or a strip of light: brighter than white in film, and only a dull colour without glow. */
export function lit(color: { value: Color }, power: number, dull = 0.22): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTone: color, uPow: { value: power }, uDull: { value: dull }, ...light },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() {
        #ifdef USE_INSTANCING
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalMatrix * mat3(instanceMatrix) * normal;
        #else
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal;
        #endif
        vV = -mv.xyz; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; uniform vec3 uTone; uniform float uPow, uDull, uGlowK, uCalm, uHdr;
      void main() {
        float face = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
        vec3 core = mix(uTone, vec3(1.0), 0.35 * face * face);
        gl_FragColor = vec4(core * mix(uDull, uPow * uHdr * (0.55 + 0.45 * face), uGlowK) * (1.0 - 0.3 * uCalm), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export type Shader = Parameters<Material['onBeforeCompile']>[0];
/** What a floor that is more than one surface adds to the plain one: a shape of its own, and what is painted over the material. */
export interface Dress {
  shape?: BufferGeometry;
  paint: (s: Shader) => void;
  key: string;
}

/** The ground: material of the board, dark towards the edges of the picture and under the table. */
export function ground(board: Board, kit: Kit, dress?: Dress): Mesh | null {
  const f = board.floor;
  // Grass and water are files of their own, see meadow.ts and lake.ts.
  if (!f || f.art === 'grass' || f.art === 'lake') return null;
  // So are water and snow on stone. They come back here for the stone, see shallows.ts and snow.ts.
  if ((f.art === 'shallows' || f.art === 'snow') && !dress) return null;
  const g = dress?.shape ?? new CircleGeometry(34, 48);
  if (!dress?.shape) g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / f.tile, p.getZ(i) / f.tile);
  const m = finish(f, kit) as MeshStandardMaterial | MeshLambertMaterial;
  const laid = (): Mesh => {
    const mesh = new Mesh(g, m);
    mesh.position.y = -f.drop;
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    return mesh;
  };
  if (f.art === 'alley') {
    pave(m, board, kit);
    return laid();
  }
  if (f.art === 'scroll') {
    scroll(m, board, kit);
    return laid();
  }
  const wetGround = f.art === 'wet';
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, { uHaze: { value: new Color(board.haze) }, uExtent: kit.uniforms.uExtent, uFlow: kit.uniforms.uFlow, bLine: kit.uniforms.bLine }, { uGlowK: light.uGlowK, uHdr: light.uHdr, uForm: light.uForm });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vAt; uniform vec2 uExtent; uniform vec3 bLine, uHaze; uniform float uFlow, uGlowK, uHdr;\n${OUTLINE}`)
      .replace(
        '#include <opaque_fragment>',
        `float away = rimOf(vAt / (uExtent + vec2(0.7)));
        float pool = exp(-pow(max(away - 1.0, 0.0) * ${wetGround ? 0.62 : 1.05}, 1.5)) * (0.12 + 0.88 * smoothstep(0.72, ${wetGround ? 1.12 : 1.3}, away));
        // The floor itself goes on into the dark behind the table and never ends in plain black.
        outgoingLight *= max(pool, 0.1);
        // Where the lamps no longer reach, the air itself is faintly lit: thickest just behind the table, thinner far off.
        float air = max(away - 1.0, 0.0);
        outgoingLight += uHaze * smoothstep(0.0, 0.9, air) * (0.75 + 0.75 * exp(-air * air * 0.12));
        ${
          f.art === 'grid'
            ? `vec2 g = vec2(vAt.x, vAt.y - uFlow * 0.9) * 0.62;
        vec2 w = fwidth(g) * 1.2, d = abs(fract(g + 0.5) - 0.5);
        vec2 wire = 1.0 - smoothstep(vec2(0.014), vec2(0.014) + w, d);
        float beam = max(wire.x, wire.y), soft = exp(-min(d.x, d.y) * 13.0);
        vec3 neon = mix(vec3(1.0, 0.22, 0.72), bLine, 0.5 + 0.5 * sin(vAt.x * 0.22));
        outgoingLight += neon * (beam * 0.5 + soft * 0.1) * (0.12 + 0.88 * uGlowK) * uHdr * 0.5 * exp(-max(away - 1.05, 0.0) * 1.15) * smoothstep(0.7, 1.15, away);`
            : ''
        }
        #include <opaque_fragment>`,
      );
    if (wetGround) soak(s, !kit.plan.tex, kit.plan.waves > 0);
    dress?.paint(s);
  };
  m.customProgramCacheKey = () => `floor-${f.art ?? ''}-${f.rough ? 1 : 0}-${kit.plan.waves > 0}-${dress?.key ?? ''}`;
  return laid();
}

/** Lights let into the outer shoulder of the rail: a flat brass frame with warm glass in it. Nothing stands up from the table. */
export function sconces(board: Board, oval: Oval, kit: Kit, n: number): { parts: Mesh[]; at: Vector3[] } {
  const { rail, trim } = board;
  const outline = railProfile(rail, true);
  // From just past the top of the rail to where it turns down.
  const from = outline.findIndex(([o]) => o > rail.wide * 0.52);
  const shoulder = outline.slice(from, outline.length - 2);
  const spots = Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2);
  const arcs = (half: number, shift = 0): (readonly [number, number])[] =>
    spots.map((a) => {
      const unit = 1 / Math.hypot(Math.sin(a) * oval.x, Math.cos(a) * oval.z);
      return [a + (shift - half) * unit, a + (shift + half) * unit] as const;
    });
  const last = shoulder.length - 1;
  // A frame has a slope on both sides, so its edges catch the light.
  const raised = (part: Profile, by: number): Profile => [part[0]!, ...around(part, by).slice(1, -1), part[part.length - 1]!];
  // Dull and dark: a frame that caught the lamps would shine brighter than the light it holds.
  const gold = metal(`#${new Color(trim.color).multiplyScalar(0.42).getHexString()}`, Math.min(0.7, trim.rough + 0.24), kit, 0.7);
  const parts = [
    new Mesh(sweep(raised(shoulder.slice(0, 3), 0.018), oval, 0, 1, arcs(0.5)), gold),
    new Mesh(sweep(raised(shoulder.slice(last - 2), 0.018), oval, 0, 1, arcs(0.5)), gold),
    new Mesh(sweep(around(shoulder, 0.016), oval, 0, 1, [...arcs(0.05, -0.47), ...arcs(0.05, 0.47)]), gold),
    new Mesh(sweep(around(shoulder.slice(1, last), 0.006), oval, 0, 1, arcs(0.43)), lit({ value: new Color('#ff9a3c') }, 0.34, 0.3)),
  ];
  const mid = shoulder[last >> 1]!;
  return { parts, at: spots.map((a) => { const [x, z] = onRail(oval, a, mid[0]); return new Vector3(x, mid[1], z); }) };
}

/** Builds everything for one size of table. The caller disposes of the group with `clear`. */
export function furniture(board: Board, size: Oval, kit: Kit): Group {
  const { plan, uniforms } = kit;
  const oval: Oval = { ...size, form: board.form };
  const group = new Group();
  const fine = plan.detail > 0;
  // A multiple of 16, so that every corner of an octagon gets a point of its own.
  const round = plan.detail > 1 ? 144 : fine ? 80 : 48;
  const { rail, trim } = board;
  const [w, h] = [rail.wide, rail.high];
  const shadows = plan.shadow > 0;
  const add = (g: BufferGeometry, m: Material, casts = false): Mesh => {
    const mesh = new Mesh(g, m);
    mesh.castShadow = casts && shadows;
    mesh.receiveShadow = shadows;
    group.add(mesh);
    return mesh;
  };
  const outline = railProfile(rail, plan.detail > 1);
  const grown = rail.shape === 'bark';
  const ridges = (turn: number, off: number, high: number): number => (off < 0.1 ? 0 : 0.045 * Math.sin(turn * TURN * 23 + high) + 0.035 * Math.sin(turn * TURN * 41 + 1.7) + 0.02 * Math.sin(turn * TURN * 67 + off * 9));
  add(sweep(outline, oval, round, rail.tile, undefined, grown && fine ? ridges : undefined), finish(rail, kit), true);
  if (grown) {
    // The trunk goes on down and spreads into its roots.
    const drop = board.floor?.drop ?? 1.4;
    const foot = (turn: number, off: number, high: number): number => ridges(turn, off, high) + Math.max(0, off - w - 0.1) * 0.9 * Math.sin(turn * TURN * 7 + 0.6);
    add(sweep([[w, -0.04], [w + 0.04, -0.4], [w + 0.1, -drop * 0.6], [w + 0.32, -drop * 0.86], [w + 0.75, -drop - 0.05]], oval, round, rail.tile, undefined, fine ? foot : undefined), finish(rail, kit), true);
  }
  // What lies on the ground or has grown there has no metal on it, and nothing underneath.
  const made = rail.shape !== 'hem' && !grown;
  const gold = trim.set && plan.tex ? finish({ set: trim.set, tile: 1, tint: trim.color, gain: 1.2, rough: trim.rough - 0.3, env: 1.3 }, kit) : metal(trim.color, trim.rough, kit);
  const cord = trim.rope && plan.tex ? cordage(trim.color, kit.room) : null;
  // Two rings of metal: a bead where the cloth meets the rail, and a band under its outer edge.
  const bead = sweep(cord ? arch(-0.11, 0.12, -0.02, 0.085, 8) : arch(-0.085, 0.085, -0.004, 0.05, fine ? 6 : 3), oval, round, 1);
  if (made) add(cord ? laid(bead, 7) : bead, cord ?? gold);
  if (fine && made) {
    const out = board.rail.shape === 'bolster' ? w - 0.05 : w - 0.005;
    // Around a log it is another rope, half sunk into it.
    const belt: Profile = cord ? Array.from({ length: 8 }, (_, i) => [w - 0.03 + 0.09 * Math.sin((i / 7) * Math.PI), 0.02 + 0.07 * Math.cos((i / 7) * Math.PI)] as const) : [[out - 0.02, 0.02], [out + 0.05, 0.005], [out + 0.05, -0.07], [out - 0.02, -0.09]];
    const band = sweep(belt, oval, round, 1);
    add(cord ? laid(band, 6) : band, cord ?? gold);
    const body = finish({ ...rail, tint: '#5a5656', gain: 0.8, coat: 0 }, kit);
    add(sweep([[w - 0.02, -0.1], [w - 0.08, -0.42], [w * 0.2, -0.86], [-1.1, -1.12], [-Math.min(oval.x, oval.z) + 0.9, -1.2]], oval, Math.round(round / 2), 1.4), body);
    if (board.floor && board.floor.art !== 'lake') {
      const drop = board.floor.drop;
      const post = new CylinderGeometry(1.1, 1.7, Math.max(0.3, drop - 1.1), 20);
      add(post, body).position.y = -1.1 - (drop - 1.1) / 2;
    }
  }
  if (board.brackets && plan.detail > 1) {
    const len = 0.13;
    const arcs = Array.from({ length: board.brackets }, (_, i) => {
      const a = ((i + 0.5) / board.brackets) * Math.PI * 2;
      const half = len / Math.hypot(Math.sin(a) * oval.x, Math.cos(a) * oval.z);
      return [a - half, a + half] as const;
    });
    const bands = sweep(around(outline, cord ? 0.03 : 0.016), oval, 0, 1, arcs);
    add(cord ? wound(bands, len * 2, 4) : bands, cord ?? gold);
  }
  if (board.studs && plan.detail > 1) {
    const girth = Math.PI * (3 * (oval.x + oval.z) - Math.sqrt((3 * oval.x + oval.z) * (oval.x + 3 * oval.z)));
    const n = Math.round(girth / 0.34 / Math.max(1, board.brackets)) * Math.max(1, board.brackets);
    const nails = new InstancedMesh(new SphereGeometry(0.03, 10, 6), gold, n);
    const m = new Matrix4();
    const outer = rail.shape === 'bolster' ? w * 0.16 : w * 0.11;
    const up = rail.shape === 'bolster' ? h * 0.72 : h * 0.93;
    for (let i = 0; i < n; i++) {
      const [x, z] = onRail(oval, (i / n) * Math.PI * 2, outer);
      nails.setMatrixAt(i, m.makeTranslation(x, up, z));
    }
    nails.frustumCulled = false;
    group.add(nails);
  }
  if (board.neon) {
    const mid = w * 0.46;
    if (fine) add(sweep([[mid - 0.055, h + 0.001], [mid - 0.05, h + 0.012], [mid + 0.05, h + 0.012], [mid + 0.055, h + 0.001]], oval, round, 1), new MeshLambertMaterial({ color: '#050508', fog: false }));
    add(sweep(arch(mid - 0.026, 0.052, h + 0.006, 0.02, 4), oval, round, 1), lit(uniforms.bLine as { value: Color }, board.neon));
  }
  const floor = ground(board, kit);
  if (floor) group.add(floor);
  return group;
}

/** Takes a group apart and gives everything it owns back. Textures belong to the shelf. */
export function clear(group: Group): void {
  group.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    scrap(() => {
      o.geometry.dispose();
      for (const m of [o.material].flat() as Material[]) m.dispose();
      if (o instanceof InstancedMesh) o.dispose();
    });
  });
  group.removeFromParent();
  group.clear();
}
