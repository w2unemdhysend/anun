import type { Pen } from '../letters';
import { clamp01, mix } from './kit';
import { add, cross, dot, LIGHT, see, sub, toWorld, unit, type Eye, type Face, type M, type Matter, type Solid, type V } from './solid';

/** Tools for whatever is alive or has grown by itself: skins around points, limbs with joints, and patches and lines on them. */

export const lerp = (a: V, b: V, k: number): V => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** Both sides of a face or a body from one of them. */
export const twins = (...at: readonly V[]): V[] => at.flatMap((p): V[] => (p[0] ? [p, [-p[0], p[1], p[2]]] : [p]));

/** The tight skin around some points: the way to say what a head looks like with a dozen corners. */
export function hull(points: readonly V[]): Solid {
  type Tri = readonly [number, number, number];
  const over = ([a, b, c]: Tri, p: V): number => dot(cross(sub(points[b]!, points[a]!), sub(points[c]!, points[a]!)), sub(p, points[a]!));
  const heart = points.reduce((s, p) => add(s, p, 1 / points.length), [0, 0, 0] as V);
  const out = (t: Tri): Tri => (over(t, heart) > 0 ? [t[0], t[2], t[1]] : t);
  // Four corners that do not lie in a plane, then one more after another: what a new corner sees goes, and its rim is joined with it.
  const first = [0, 1, 2, 3];
  search: for (let b = 1; b < points.length; b++)
    for (let c = b + 1; c < points.length; c++)
      for (let d = c + 1; d < points.length; d++)
        if (Math.abs(over([0, b, c], points[d]!)) > 1) {
          first.splice(1, 3, b, c, d);
          break search;
        }
  const [a, b, c, d] = first as [number, number, number, number];
  const middle = lerp(lerp(points[a]!, points[b]!, 0.5), lerp(points[c]!, points[d]!, 0.5), 0.5);
  let faces = ([[a, b, c], [a, b, d], [a, c, d], [b, c, d]] as Tri[]).map((t): Tri => (over(t, middle) > 0 ? [t[0], t[2], t[1]] : t));
  points.forEach((p, i) => {
    if (first.includes(i)) return;
    const seen = faces.filter((t) => over(t, p) > 1e-6);
    if (!seen.length) return;
    const edges = new Set(seen.flatMap(([x, y, z]) => [`${x} ${y}`, `${y} ${z}`, `${z} ${x}`]));
    faces = faces.filter((t) => !seen.includes(t));
    for (const edge of edges) {
      const [x, y] = edge.split(' ').map(Number) as [number, number];
      if (!edges.has(`${y} ${x}`)) faces.push([x, y, i]);
    }
  });
  const used = [...new Set(faces.flat())];
  return { points: used.map((i) => points[i]!), faces: faces.map((t) => ({ at: out(t).map((i) => used.indexOf(i)), mat: 0 })) };
}
/** The same body in other colours: told by where the middle of a face is. */
export const coat = (body: Solid, mat: (at: V) => number): Solid => ({ ...body, faces: body.faces.map((f) => ({ ...f, mat: mat(f.at.reduce((s, i) => add(s, body.points[i]!, 1 / f.at.length), [0, 0, 0] as V)) })) });

/** The skin between rings of equal length, made anew for every frame, so it does nothing that is not needed. */
export function skin(rings: readonly (readonly V[])[], mat: (band: number, side: number) => number = () => 0): Solid {
  const n = rings[0]!.length;
  const faces: Face[] = [{ at: Array.from({ length: n }, (_, i) => n - 1 - i), mat: mat(0, 0) }];
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) faces.push({ at: [k * n + i, k * n + ((i + 1) % n), (k + 1) * n + ((i + 1) % n), (k + 1) * n + i], mat: mat(k, i) });
  faces.push({ at: Array.from({ length: n }, (_, i) => (rings.length - 1) * n + i), mat: mat(rings.length - 2, 0) });
  return { points: rings.flat(), faces };
}
/** A soft line through a few points. */
export const thread = (pts: readonly V[], t: number): V => {
  const v = clamp01(t) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(v));
  const k = v - i;
  const [a, b, c, d] = [pts[Math.max(0, i - 1)]!, pts[i]!, pts[i + 1]!, pts[Math.min(pts.length - 1, i + 2)]!];
  return [0, 1, 2].map((z) => 0.5 * (2 * b[z]! + (c[z]! - a[z]!) * k + (2 * a[z]! - 5 * b[z]! + 4 * c[z]! - d[z]!) * k * k + (3 * b[z]! - a[z]! - 3 * c[z]! + d[z]!) * k ** 3)) as unknown as V;
};
/** Something long and round along such a line: `at` are the places of its rings, 0..1, `r` how thick it is there. */
export function limb(pts: readonly V[], at: readonly number[], r: (t: number) => number, sides: number, mat?: (band: number, side: number) => number): Solid {
  // It begins with the axis it runs along least, and from there the same side stays up, so it is never wrung.
  const [x, y, z] = sub(pts.at(-1)!, pts[0]!).map(Math.abs) as unknown as V;
  let side: V = z <= x && z <= y ? [0, 0, 1] : y <= x ? [0, 1, 0] : [1, 0, 0];
  return skin(
    at.map((t): V[] => {
      const [p, way] = [thread(pts, t), unit(sub(thread(pts, t + 0.02), thread(pts, t - 0.02)))];
      const across = unit(cross(way, side));
      side = unit(cross(across, way));
      const q = r(t);
      return Array.from({ length: sides }, (_, j) => add(add(p, across, Math.cos((j / sides) * Math.PI * 2) * q), side, -Math.sin((j / sides) * Math.PI * 2) * q));
    }),
    mat,
  );
}
/** Where the joint is between two bones, when it wants to go to the side of `pole`. A limb that is too short stretches. */
export function joint(from: V, to: V, upper: number, lower: number, pole: V): V {
  const way = sub(to, from);
  const d = Math.hypot(...way) || 1;
  const along = Math.min(d, (upper * upper - lower * lower + d * d) / (2 * d));
  const w = unit(way);
  return add(add(from, w, along), unit(add(pole, w, -dot(pole, w))), Math.sqrt(Math.max(0, upper * upper - along * along)));
}
/** Something that lies along z, brought to a place so that it looks along `way` and has `up` above it. */
export const aim = (at: V, way: V, up: V = [0, -1, 0]): M => {
  const z = unit(way);
  const x = unit(cross(z, up));
  const y = cross(z, x);
  return [x[0], y[0], z[0], at[0], x[1], y[1], z[1], at[1], x[2], y[2], z[2], at[2]];
};
/** Half way between two places, and square again afterwards. */
export const blend = (a: M, b: M, k: number): M => {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const m = a.map((v, i) => mix(v, b[i]!, k));
  return aim([m[3]!, m[7]!, m[11]!], [m[2]!, m[6]!, m[10]!], [-m[1]!, -m[5]!, -m[9]!]);
};
/** A flat patch painted on a body: it has the light of the face it lies on, and is gone when that looks away. */
export function mark(g: Pen, e: Eye, m: M, of: Matter, at: readonly V[], warm = 0): void {
  const world = at.map((p) => toWorld(m, p));
  const seen = world.map((p) => see(e, p));
  let area = 0;
  seen.forEach((a, i) => (area += a[0] * seen[(i + 1) % seen.length]![1] - seen[(i + 1) % seen.length]![0] * a[1]));
  if (area < 0.5) return;
  const n = unit(cross(sub(world[1]!, world[0]!), sub(world[2]!, world[0]!)));
  g.beginPath();
  for (const p of seen) g.lineTo(p[0], p[1]);
  g.closePath();
  g.fillStyle = of(clamp01(0.33 + 0.46 * dot(n, LIGHT)), warm);
  g.fill();
}
/** A line of ink, or of any other colour, along points of a body. */
export function line(g: Pen, e: Eye, m: M, at: readonly V[], wide: number, color: string): void {
  g.beginPath();
  let k = 1;
  for (const p of at) {
    const s = see(e, toWorld(m, p));
    g.lineTo(s[0], s[1]);
    k = s[3];
  }
  g.lineWidth = wide * k;
  g.strokeStyle = color;
  g.stroke();
}
/** Several bodies that never touch each other, as one part. */
export const join = (...all: readonly Solid[]): Solid => {
  const points: V[] = [];
  const faces: { at: number[]; mat: number }[] = [];
  for (const b of all) {
    const from = points.length;
    points.push(...b.points);
    for (const f of b.faces) faces.push({ at: f.at.map((i) => i + from), mat: f.mat });
  }
  return { points, faces };
};
/** The same body on the other side of x = 0. */
export const mirror = (b: Solid): Solid => ({ points: b.points.map(([x, y, z]): V => [-x, y, z]), faces: b.faces.map((f) => ({ ...f, at: [...f.at].reverse() })) });
