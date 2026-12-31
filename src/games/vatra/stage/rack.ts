import { GOLD, IRON, WOOD, type Mason, type V } from './pieces';

/** Weapons that lean on two beams at a wall: a spear, a sword, an axe, a maul and a shield. 2 m wide, 0.4 m deep, its front looks to +z. */
const { hypot } = Math;

/** A straight beam from one point to another, `w` wide from side to side and `d` thick, thinner by `tip` at its end. */
function beam(m: Mason, a: V, b: V, w: number, d: number, mat: number, tip = 1): Mason {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = hypot(dx, dy, dz);
  const [ux, uy, uz] = [dx / l, dy / l, dz / l];
  // Across it, as level as it goes, and what stands on both.
  const flat = hypot(uy, uz) < 0.2;
  let [sx, sy, sz] = flat ? [0, 1, 0] : [1, 0, 0];
  const k = sx * ux + sy * uy + sz * uz;
  [sx, sy, sz] = [sx - ux * k, sy - uy * k, sz - uz * k];
  const n = hypot(sx, sy, sz);
  [sx, sy, sz] = [sx / n, sy / n, sz / n];
  const [tx, ty, tz] = [sy * uz - sz * uy, sz * ux - sx * uz, sx * uy - sy * ux];
  const at = (p: V, i: number, j: number, s: number): V => [p[0] + (sx * i * w + tx * j * d) * 0.5 * s, p[1] + (sy * i * w + ty * j * d) * 0.5 * s, p[2] + (sz * i * w + tz * j * d) * 0.5 * s];
  const [c, e] = [[[-1, -1], [1, -1], [1, 1], [-1, 1]] as const, [1, 2, 3, 0]];
  for (let i = 0; i < 4; i++) {
    const [p, q] = [c[i]!, c[e[i]!]!];
    m.quad(at(a, p[0], p[1], 1), at(a, q[0], q[1], 1), at(b, q[0], q[1], tip), at(b, p[0], p[1], tip), mat);
  }
  return m.quad(at(b, -1, -1, tip), at(b, 1, -1, tip), at(b, 1, 1, tip), at(b, -1, 1, tip), mat).quad(at(a, -1, 1, 1), at(a, 1, 1, 1), at(a, 1, -1, 1), at(a, -1, -1, 1), mat);
}

export function rack(m: Mason): Mason {
  for (const s of [-1, 1]) {
    m.box(s * 0.94 - 0.05, 0, -0.16, s * 0.94 + 0.05, 1.32, -0.06, WOOD, 'rlufb').box(s * 0.94 - 0.06, 0, -0.18, s * 0.94 + 0.06, 0.09, 0.22, WOOD, 'rlufb');
    beam(m, [s * 0.94, 0.06, 0.16], [s * 0.94, 0.62, -0.08], 0.06, 0.06, WOOD);
  }
  m.box(-1.02, 1.08, -0.07, 1.02, 1.18, 0, WOOD, 'rludfb').box(-1, 0.2, 0.06, 1, 0.27, 0.13, WOOD, 'rludfb');
  // Every one stands on the lower beam and leans on the upper one.
  const lean = (x: number, y: number, dx = 0): V => [x + dx * y, 0.27 + y, 0.09 - y * 0.11];
  // Spear.
  beam(m, lean(-0.76, 0, 0.03), lean(-0.76, 1.62, 0.03), 0.036, 0.036, WOOD);
  beam(m, lean(-0.76, 1.6, 0.03), lean(-0.76, 1.7, 0.03), 0.1, 0.035, IRON);
  beam(m, lean(-0.76, 1.7, 0.03), lean(-0.76, 1.98, 0.03), 0.1, 0.03, IRON, 0.08);
  // Sword, its point down.
  beam(m, lean(-0.4, 0.86, -0.02), lean(-0.4, 0, -0.02), 0.075, 0.022, IRON, 0.35);
  beam(m, [-0.56, 1.14, 0.0], [-0.27, 1.14, 0.0], 0.05, 0.05, GOLD);
  beam(m, lean(-0.4, 0.88, -0.02), lean(-0.4, 1.08, -0.02), 0.038, 0.038, WOOD);
  beam(m, lean(-0.4, 1.08, -0.02), lean(-0.4, 1.14, -0.02), 0.06, 0.06, GOLD, 0.7);
  // Axe.
  beam(m, lean(-0.02, 0, 0.02), lean(-0.02, 1.2, 0.02), 0.042, 0.042, WOOD);
  beam(m, [0.02, 1.33, -0.02], [0.22, 1.33, -0.02], 0.16, 0.05, IRON, 1.9);
  beam(m, [-0.02, 1.33, -0.02], [-0.13, 1.33, -0.02], 0.12, 0.05, IRON, 0.3);
  // Maul.
  beam(m, lean(0.36, 0, -0.01), lean(0.36, 0.98, -0.01), 0.045, 0.045, WOOD);
  beam(m, [0.2, 1.24, 0], [0.5, 1.24, 0], 0.17, 0.17, IRON);
  // Shield: eight sides, a rim and a boss.
  const [cx, cy, r] = [0.7, 0.62, 0.27];
  const ring = (k: number, q: number, z: number): V => [cx + Math.sin((k + 0.5) * (Math.PI / 4)) * q, cy + Math.cos((k + 0.5) * (Math.PI / 4)) * q * 1.12, z - (Math.cos((k + 0.5) * (Math.PI / 4)) * q) * 0.12];
  for (let k = 0; k < 8; k++) {
    m.quad(ring(k + 1, r, 0.17), ring(k, r, 0.17), ring(k, r * 0.86, 0.19), ring(k + 1, r * 0.86, 0.19), IRON);
    m.quad(ring(k + 1, r * 0.86, 0.18), ring(k, r * 0.86, 0.18), ring(k, r * 0.3, 0.215), ring(k + 1, r * 0.3, 0.215), WOOD);
    m.tri(ring(k + 1, r * 0.3, 0.215), ring(k, r * 0.3, 0.215), [cx, cy, 0.27], GOLD);
    m.quad(ring(k, r, 0.17), ring(k + 1, r, 0.17), ring(k + 1, r, 0.13), ring(k, r, 0.13), IRON);
  }
  return m;
}
