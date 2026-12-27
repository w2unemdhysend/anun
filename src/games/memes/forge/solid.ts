import type { Pen } from '../letters';

/**
 * Real bodies for the forge, painted like a drawing: every face is one flat tone, the edges are broken so that they catch the
 * light, and an ink line runs around the whole. x goes to the right, y down like on the page, z towards whoever is looking.
 * The table is the plane y = 0. Nothing here keeps anything between two frames.
 */
export type V = readonly [x: number, y: number, z: number];
type Flat = readonly [number, number];
export interface Face {
  /** Its corners by number, clockwise for whoever stands in front of it. */
  at: readonly number[];
  /** Which of the part's materials it is made of. */
  mat: number;
}
export interface Solid {
  points: readonly V[];
  faces: readonly Face[];
}

/** `k` times the second one is added. */
export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a: V): V => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** As long as twice the face is large, and at right angles to it. */
const normalOf = (at: readonly V[]): V => {
  let n: V = [0, 0, 0];
  for (let i = 1; i < at.length - 1; i++) {
    const c = cross(sub(at[i]!, at[0]!), sub(at[i + 1]!, at[0]!));
    n = [n[0] + c[0], n[1] + c[1], n[2] + c[2]];
  }
  return n;
};
export const middleOf = (at: readonly V[]): V => {
  let [x, y, z] = [0, 0, 0];
  for (const p of at) [x, y, z] = [x + p[0], y + p[1], z + p[2]];
  return [x / at.length, y / at.length, z / at.length];
};
const volume = ({ points, faces }: Solid): number => {
  let v = 0;
  for (const { at } of faces) for (let i = 1; i < at.length - 1; i++) v += dot(points[at[0]!]!, cross(points[at[i]!]!, points[at[i + 1]!]!));
  return v / 6;
};

/** What is wrong with a body, in words. The tests ask this for every one there is. */
export function flaws(s: Solid): string[] {
  const out: string[] = [];
  const edges = new Map<string, number>();
  s.faces.forEach(({ at }, k) => {
    if (Math.hypot(...normalOf(at.map((i) => s.points[i]!))) < 1e-6) out.push(`face ${k} is empty`);
    at.forEach((a, i) => {
      const b = at[(i + 1) % at.length]!;
      const key = `${a} ${b}`;
      if (edges.has(key)) out.push(`edge ${key} is there twice`);
      edges.set(key, k);
    });
  });
  for (const key of edges.keys()) if (!edges.has(key.split(' ').reverse().join(' '))) out.push(`edge ${key} is open`);
  if (!out.length && volume(s) <= 0) out.push('it is inside out');
  return out;
}

/* ------------------------------------------------------------ building */

/** Points that lie in the same place become one, faces that have shrunk to a line go, and all of them look outside. */
function weld(points: readonly V[], faces: readonly Face[]): Solid {
  const seen = new Map<string, number>();
  const kept: V[] = [];
  const to = points.map((p) => {
    const key = p.map((v) => Math.round(v * 1e4)).join();
    if (!seen.has(key)) seen.set(key, kept.push(p) - 1);
    return seen.get(key)!;
  });
  const solid: Solid = {
    points: kept,
    faces: faces
      .map((f) => ({ ...f, at: f.at.map((i) => to[i]!).filter((v, i, all) => v !== all[(i + 1) % all.length]) }))
      .filter((f) => f.at.length > 2 && Math.hypot(...normalOf(f.at.map((i) => kept[i]!))) > 1e-6),
  };
  return volume(solid) < 0 ? { ...solid, faces: solid.faces.map((f) => ({ ...f, at: [...f.at].reverse() })) } : solid;
}

/**
 * The skin between rings that have the same number of points, one after another. A ring of a single point is a tip. `mats` says what
 * the first end, the bands between the rings and the last end are made of; the last one of them goes for all that follow.
 */
export function loft(rings: readonly (readonly V[])[], { mats = [0], closed = false }: { mats?: readonly number[]; /** The last ring joins the first one again. */ closed?: boolean } = {}): Solid {
  const n = Math.max(...rings.map((r) => r.length));
  const points = rings.flatMap((r) => Array.from({ length: n }, (_, i) => r[r.length === 1 ? 0 : i]!));
  const mat = (i: number): number => mats[Math.min(i, mats.length - 1)]!;
  const faces: Face[] = [];
  const bands = closed ? rings.length : rings.length - 1;
  if (!closed) faces.push({ at: Array.from({ length: n }, (_, i) => n - 1 - i), mat: mat(0) });
  for (let k = 0; k < bands; k++)
    for (let i = 0; i < n; i++) {
      const [a, b, j] = [k * n, ((k + 1) % rings.length) * n, (i + 1) % n];
      faces.push({ at: [a + i, a + j, b + j, b + i], mat: mat(k + 1) });
    }
  if (!closed) faces.push({ at: Array.from({ length: n }, (_, i) => (rings.length - 1) * n + i), mat: mat(rings.length) });
  return weld(points, faces);
}

/** A block with broken edges. Its middle is zero. */
export function block(w: number, h: number, d: number, bevel = 0, mats?: readonly number[]): Solid {
  const ring = (y: number, inset: number): V[] => {
    const [x, z, c] = [w / 2 - inset, d / 2 - inset, bevel];
    return [[-x + c, y, -z], [x - c, y, -z], [x, y, -z + c], [x, y, z - c], [x - c, y, z], [-x + c, y, z], [-x, y, z - c], [-x, y, -z + c]];
  };
  const y = h / 2;
  return loft(bevel ? [ring(y, bevel), ring(y - bevel, 0), ring(bevel - y, 0), ring(-y, bevel)] : [ring(y, 0), ring(-y, 0)], mats && { mats });
}

/** The same outline, smaller by `by` on every side. */
const inset = (at: readonly Flat[], by: number): Flat[] => {
  const n = at.length;
  let area = 0;
  at.forEach(([x, y], i) => (area += x * at[(i + 1) % n]![1] - at[(i + 1) % n]![0] * y));
  const k = by * Math.sign(area);
  return at.map((p, i) => {
    const [a, b] = [at[(i + n - 1) % n]!, at[(i + 1) % n]!];
    const [u, v] = [[p[0] - a[0], p[1] - a[1]], [b[0] - p[0], b[1] - p[1]]] as const;
    const [lu, lv] = [Math.hypot(...u), Math.hypot(...v)];
    const [m, o] = [[-u[1] / lu, u[0] / lu], [-v[1] / lv, v[0] / lv]] as const;
    const s = k / Math.max(0.35, 1 + m[0] * o[0] + m[1] * o[1]);
    return [p[0] + (m[0] + o[0]) * s, p[1] + (m[1] + o[1]) * s];
  });
};
/** An outline seen from the front, `d` thick, with broken edges on both sides. mats: back, its edge, the side, the front edge, the front. */
export function prism(outline: readonly Flat[], d: number, bevel = 0, mats?: readonly number[]): Solid {
  const ring = (at: readonly Flat[], z: number): V[] => at.map(([x, y]) => [x, y, z]);
  const small = bevel ? inset(outline, bevel) : outline;
  return loft(bevel ? [ring(small, -d / 2), ring(outline, bevel - d / 2), ring(outline, d / 2 - bevel), ring(small, d / 2)] : [ring(outline, -d / 2), ring(outline, d / 2)], mats && { mats });
}

/** Turned around the y axis from [radius, y]. With `open` the profile is a loop of its own, like that of a ring. */
export function lathe(profile: readonly Flat[], sides = 12, { mats, open = false, phase = 0.5 }: { mats?: readonly number[]; open?: boolean; phase?: number } = {}): Solid {
  const rings = profile.map(([r, y]): V[] => (r < 1e-6 ? [[0, y, 0]] : Array.from({ length: sides }, (_, i) => [Math.cos(((i + phase) / sides) * Math.PI * 2) * r, y, Math.sin(((i + phase) / sides) * Math.PI * 2) * r])));
  return loft(rings, { ...(mats && { mats }), closed: open });
}

/** A wheel with teeth, flat like a coin and seen from the front. */
export function gear(teeth: number, r: number, d: number, { depth = r * 0.17, bevel = 0.4, mats }: { depth?: number; bevel?: number; mats?: readonly number[] } = {}): Solid {
  const at: Flat[] = [];
  for (let i = 0; i < teeth; i++)
    for (const [k, q] of [[-0.3, r - depth], [-0.17, r], [0.17, r], [0.3, r - depth]] as const) {
      const a = ((i + k) / teeth) * Math.PI * 2;
      at.push([Math.cos(a) * q, Math.sin(a) * q]);
    }
  return prism(at, d, Math.min(bevel, depth * 0.3), mats);
}

/** A pipe along a way. `r` may change along it. */
export function tube(path: readonly V[], r: number | ((k: number) => number), sides = 8, mats?: readonly number[]): Solid {
  const n = path.length;
  let side: V = [0, 0, 1];
  const rings = path.map((p, i): V[] => {
    const way = unit(sub(path[Math.min(n - 1, i + 1)]!, path[Math.max(0, i - 1)]!));
    // The same side stays up all along it, so it is never wrung.
    const across = unit(cross(way, Math.abs(dot(way, side)) > 0.95 ? (Math.abs(way[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]) : side));
    side = unit(cross(across, way));
    const q = typeof r === 'number' ? r : r(i / (n - 1));
    return Array.from({ length: sides }, (_, j) => {
      const [c, s] = [Math.cos((j / sides) * Math.PI * 2) * q, Math.sin((j / sides) * Math.PI * 2) * q];
      return [p[0] + across[0] * c + side[0] * s, p[1] + across[1] * c + side[1] * s, p[2] + across[2] * c + side[2] * s];
    });
  });
  return loft(rings, mats && { mats });
}

/* ------------------------------------------------------------ moving */

/** Three rows of [x, y, z, 1]. */
export type M = readonly number[];
export const place = (x: number, y: number, z = 0): M => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
export const size = (x: number, y = x, z = x): M => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
/** Turns around an axis. Around z it is clockwise on the page. Around x the upper end comes towards us. */
export const turn = (axis: 'x' | 'y' | 'z', a: number): M => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return axis === 'x' ? [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0] : axis === 'y' ? [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0] : [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
};
/** The last one is done first. */
export const mul = (...ms: readonly M[]): M =>
  ms.reduce((a, b) => {
    const out: number[] = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out.push(a[r * 4]! * b[c]! + a[r * 4 + 1]! * b[4 + c]! + a[r * 4 + 2]! * b[8 + c]! + (c === 3 ? a[r * 4 + 3]! : 0));
    return out;
  });
export const toWorld = (m: M, [x, y, z]: V): V => [m[0]! * x + m[1]! * y + m[2]! * z + m[3]!, m[4]! * x + m[5]! * y + m[6]! * z + m[7]!, m[8]! * x + m[9]! * y + m[10]! * z + m[11]!];
export const STILL: M = place(0, 0, 0);

/* ------------------------------------------------------------ seeing */

export interface Eye {
  /** Where the middle of the stand is on the page. */
  x: number;
  y: number;
  /** Pixels of the page for one unit there. */
  u: number;
  /** How far it looks down, in radians. The table is seen like that, too. */
  tilt: number;
  /** How far away it is, in units. */
  far: number;
}
export const eyeOn = ({ x, y, u, tilt = 0.5, far = 420 }: { x: number; y: number; u: number; tilt?: number; far?: number }): Eye => ({ x, y, u, tilt, far });

/** Where a point is seen: on the page, how near it is, and how large one unit is there. */
export function see(e: Eye, [x, y, z]: V): readonly [x: number, y: number, near: number, scale: number] {
  const [c, s] = [Math.cos(e.tilt), Math.sin(e.tilt)];
  const near = z * c - y * s;
  const k = (e.far / Math.max(1, e.far - near)) * e.u;
  return [e.x + x * k, e.y + (y * c + z * s) * k, near, k];
}

/** The same for a point of a part that is somewhere else. */
export const spot = (e: Eye, m: M, v: V): readonly [x: number, y: number, near: number, scale: number] => see(e, toWorld(m, v));

/* ------------------------------------------------------------ light and paint */

/** From where the light comes: over the left shoulder of whoever is looking. There is only this one, and what glows. */
export const LIGHT: V = unit([-0.5, -0.78, 0.5]);
/** Colour of a face by how much light falls on it (0..1), and by how much of that comes from hot metal. */
export type Matter = (shade: number, warm: number) => string;
export interface Glow {
  at: V;
  /** How far it reaches, in units. */
  reach: number;
  /** 0..1 */
  k: number;
}
export interface Part {
  body: Solid;
  m?: M;
  /** What its faces are made of, by the number in `mat`. */
  of: Matter | readonly Matter[];
  /** Without an ink line around it. */
  bare?: boolean;
  /** It shines by itself: added to the light on every face. */
  lit?: number;
}

export const INK = '#1b0d13';
/** Paints bodies, the farthest first as they are given, or by themselves with `sort`. */
export function paint(g: Pen, e: Eye, parts: readonly Part[], { glow, ink = 1.15, sort = false, alpha = 1 }: { glow?: Glow | undefined; /** Width of the line in units. */ ink?: number; sort?: boolean; alpha?: number } = {}): void {
  // Half way between the light and the eye: broken edges flash up there.
  const half = unit([LIGHT[0], LIGHT[1] - Math.sin(e.tilt), LIGHT[2] + Math.cos(e.tilt)]);
  const ready = parts.map((part) => {
    const m = part.m ?? STILL;
    const world = part.body.points.map((p) => toWorld(m, p));
    const seen = world.map((p) => see(e, p));
    let near = 0;
    for (const p of seen) near += p[2] / seen.length;
    const faces: { at: readonly number[]; near: number; paint: string }[] = [];
    for (const { at, mat } of part.body.faces) {
      // Which way it looks is asked on the page: that is right whatever the part has been stretched to.
      let area = 0;
      for (let i = 0; i < at.length; i++) {
        const [a, b] = [seen[at[i]!]!, seen[at[(i + 1) % at.length]!]!];
        area += a[0] * b[1] - b[0] * a[1];
      }
      if (area <= 0.01) continue;
      const at3 = at.map((i) => world[i]!);
      const n = unit(normalOf(at3));
      const l = dot(n, LIGHT);
      const flash = Math.max(0, dot(n, half)) ** 26 * 0.3;
      let warm = 0;
      if (glow) {
        const to = sub(glow.at, middleOf(at3));
        const d = Math.hypot(...to);
        warm = glow.k * Math.max(0, dot(n, unit(to)) * 0.85 + 0.15) * Math.max(0, 1 - d / glow.reach) ** 1.4;
      }
      const of = typeof part.of === 'function' ? part.of : part.of[Math.min(mat, part.of.length - 1)]!;
      faces.push({ at, near: at.reduce((v, i) => v + seen[i]![2], 0) / at.length, paint: of(Math.max(0, Math.min(1, 0.33 + 0.46 * l + flash + (part.lit ?? 0))), warm) });
    }
    faces.sort((a, b) => a.near - b.near);
    return { part, seen, near, faces };
  });
  if (sort) ready.sort((a, b) => a.near - b.near);
  g.save();
  g.globalAlpha *= alpha;
  g.lineJoin = 'round';
  for (const { part, seen, faces } of ready) {
    if (!faces.length) continue;
    const trace = (at: readonly number[]): void => {
      at.forEach((i, k) => g[k ? 'lineTo' : 'moveTo'](seen[i]![0], seen[i]![1]));
      g.closePath();
    };
    // The ink is what is left of a line around every face when the faces lie on it.
    if (!part.bare && ink > 0) {
      g.beginPath();
      for (const f of faces) trace(f.at);
      g.strokeStyle = INK;
      g.lineWidth = ink * 2 * e.u;
      g.stroke();
    }
    let last = '';
    g.lineWidth = 0.7;
    for (const f of faces) {
      if (f.paint !== last) {
        if (last) (g.fill(), g.stroke());
        g.beginPath();
        g.fillStyle = g.strokeStyle = last = f.paint;
      }
      trace(f.at);
    }
    // A hair of the same colour closes the gap that smooth edges leave between two faces.
    g.fill();
    g.stroke();
  }
  g.restore();
}

/** The outer line around points on the page. */
function outline(at: readonly Flat[]): Flat[] {
  const p = [...at].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly Flat[]): Flat[] => {
    const out: Flat[] = [];
    for (const q of list) {
      while (out.length > 1 && (out.at(-1)![0] - out.at(-2)![0]) * (q[1] - out.at(-2)![1]) - (out.at(-1)![1] - out.at(-2)![1]) * (q[0] - out.at(-2)![0]) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}
/** The shadow of these bodies on the table, or on whatever lies `level` above it (below zero, because y goes down). It falls to the right and away from the light. */
export function shadow(g: Pen, e: Eye, parts: readonly Part[], { level = 0, alpha = 0.4 }: { level?: number; alpha?: number } = {}): void {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = '#16040a';
  g.beginPath();
  for (const { body, m = STILL } of parts) {
    const at = body.points.map((p): Flat => {
      const [x, y, z] = toWorld(m, p);
      const k = Math.max(0, level - y) / -LIGHT[1];
      const s = see(e, [x - LIGHT[0] * k * 0.55, level, z - LIGHT[2] * k * 0.4]);
      return [s[0], s[1]];
    });
    outline(at).forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
    g.closePath();
  }
  g.fill();
  g.restore();
}

/** Draws on a flat side of something: from here on zero is the point `o` of the part, and x and y go along `right` and `down` in units. */
export function onSide(g: Pen, e: Eye, m: M, o: V, right: V, down: V, draw: () => void): void {
  const at = (v: V): readonly [number, number, number, number] => see(e, toWorld(m, [o[0] + v[0], o[1] + v[1], o[2] + v[2]]));
  const [a, b, c] = [at([0, 0, 0]), at(right), at(down)];
  g.save();
  g.transform(b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1], a[0], a[1]);
  draw();
  g.restore();
}

/**
 * The meme on a flat side: `w` by `h` units around the point `o` of the part, in true perspective. It is cut into strips along the
 * way on which it gets smaller. Afterwards the outline is the current path, for whatever has to be painted over it.
 */
export function picture(g: Pen, e: Eye, m: M, meme: HTMLCanvasElement, w: number, h: number, o: V = [0, 0, 0], { right = [1, 0, 0], down = [0, 1, 0], strips = 18 }: { right?: V; down?: V; strips?: number } = {}): boolean {
  const at = (a: number, b: number): readonly [number, number, number, number] => see(e, toWorld(m, [o[0] + right[0] * w * a + down[0] * h * b, o[1] + right[1] * w * a + down[1] * h * b, o[2] + right[2] * w * a + down[2] * h * b]));
  const [A, B, C, D] = [at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5)];
  const front = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]) > 0;
  if (front) {
    const sideways = Math.abs(B[3] - A[3]) > Math.abs(D[3] - A[3]);
    const [mw, mh] = [meme.width, meme.height];
    const same = Math.abs(B[3] - A[3]) + Math.abs(D[3] - A[3]) < 0.002 * A[3];
    const n = same ? 1 : strips;
    for (let i = 0; i < n; i++) {
      const [from, to] = [i / n, (i + 1) / n];
      const [p, q, r] = sideways ? [at(from - 0.5, -0.5), at(to - 0.5, -0.5), at(from - 0.5, 0.5)] : [at(-0.5, from - 0.5), at(0.5, from - 0.5), at(-0.5, to - 0.5)];
      const [sw, sh] = sideways ? [mw / n, mh] : [mw, mh / n];
      g.save();
      g.transform((q[0] - p[0]) / sw, (q[1] - p[1]) / sw, (r[0] - p[0]) / sh, (r[1] - p[1]) / sh, p[0], p[1]);
      // One pixel more than its share, so that no line is left between two strips.
      g.drawImage(meme, sideways ? i * sw : 0, sideways ? 0 : i * sh, sw, sh, 0, 0, sideways && i < n - 1 ? sw * 1.06 : sw, !sideways && i < n - 1 ? sh * 1.06 : sh);
      g.restore();
    }
  }
  g.beginPath();
  for (const p of [A, B, C, D]) g.lineTo(p[0], p[1]);
  g.closePath();
  return front;
}
