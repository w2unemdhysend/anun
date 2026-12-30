import { floorAt, kindAt, onIce, postsNear, vaultAt } from '../world/ground';
import { carryAt, pullAt } from '../world/nature';
import { CELL, PIT, VOID, type Place } from '../world/plan';
import { FINE as MESH, read, reliefOf } from '../world/reliefCraft';
import { STEP_UP } from '../world/ways';

/**
 * One set of rules for heroes, the dead, barrels and dummies: speed, weight, gravity, friction, walls, and what happens when
 * something heavy flies into something else. No engine: everything is an upright cylinder, and walls and steps are lines whose distance is
 * known everywhere (world/reliefCraft.ts).
 */
export interface Body {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Radius, height and kilograms. */
  r: number;
  h: number;
  mass: number;
  /** Where it wants to go by itself, metres a second. */
  wx: number;
  wz: number;
  grounded: boolean;
  /** So long is it at the mercy of a push: it cannot steer, and walls hurt. */
  thrown: number;
  stun: number;
  /** So long it flies along a line that was worked out before: nothing in the air changes its weight. */
  sure?: number;
  /** Wings: how fast it wants to go up. While there is a number here it has no weight. */
  wy?: number | undefined;
}

/** From this speed on (m/s) a wall does harm to somebody who was thrown. */
export const WALL_SPLAT = 6.5;
const SPLAT_STUN = 1;
const BOUNCE = 0.25;
/** How quickly the ground slows down or speeds up, m/s². */
const GRIP = { walk: 46, slide: 20, iceWalk: 6, iceSlide: 2.6, air: 14, wings: 70 };
/** Going down a slope the feet stay on it. */
const STICK = 0.5;
/** No step is longer than that, so nothing passes through a wall. */
const FINE = 0.2;

export type Bump = { x: number; y: number; z: number; speed: number } & ({ what: 'wall'; nx: number; nz: number } | { what: 'land' } | { what: 'pit' });

export const body = (b: Pick<Body, 'x' | 'y' | 'z' | 'r' | 'h' | 'mass'>): Body => ({ vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, grounded: true, thrown: 0, stun: 0, sure: 0, wy: undefined, ...b });

/** Gives a push, in kilograms times metres a second. */
export function shove(b: Body, jx: number, jy: number, jz: number): void {
  b.vx += jx / b.mass;
  b.vy = Math.max(b.vy, 0) + jy / b.mass;
  b.vz += jz / b.mass;
  if (b.vy > 0.5) b.grounded = false;
  if (Math.hypot(jx, jz) / b.mass > 2.5) b.thrown = Math.max(b.thrown, 0.45);
}

const toward = (v: number, to: number, by: number): number => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

export function step(p: Place, b: Body, dt: number, g: number, tell?: (e: Bump) => void): void {
  if (b.stun > 0) b.stun -= dt;
  if (b.thrown > 0) b.thrown -= dt;
  if (b.sure) b.sure = b.grounded ? 0 : Math.max(0, b.sure - dt);
  if (!b.grounded && !b.sure && p.low.length) g *= pullAt(p, b.x, b.y, b.z);
  const n = Math.max(1, Math.ceil((Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz) * dt) / FINE));
  for (let i = 0; i < n; i++) part(p, b, dt / n, g, tell);
}

function part(p: Place, b: Body, dt: number, g: number, tell?: (e: Bump) => void): void {
  const free = b.stun <= 0 && b.thrown <= 0;
  let [wx, wz] = free ? [b.wx, b.wz] : [0, 0];
  if (b.wy !== undefined) b.grounded = false;
  if (b.grounded) {
    // On a wheel everything goes along with it, whatever else it wants.
    const c = p.gears.length ? carryAt(p, b.x, b.y, b.z) : null;
    if (c) [wx, wz] = [wx + c.x, wz + c.z];
    const ice = p.ice.length > 0 && onIce(p, b.x, b.y, b.z);
    const by = (ice ? (free ? GRIP.iceWalk : GRIP.iceSlide) : free ? GRIP.walk : GRIP.slide) * dt;
    // Towards the wish in a straight line, so nobody drifts sideways into it.
    const d = Math.hypot(wx - b.vx, wz - b.vz);
    const k = d > by ? by / d : 1;
    b.vx += (wx - b.vx) * k;
    b.vz += (wz - b.vz) * k;
  } else {
    if (free && (wx || wz)) {
      b.vx = toward(b.vx, wx, GRIP.air * dt);
      b.vz = toward(b.vz, wz, GRIP.air * dt);
    }
    if (b.wy !== undefined) {
      b.vy = toward(b.vy, b.wy, GRIP.wings * dt);
      b.y += b.vy * dt;
    } else {
      b.y += b.vy * dt - 0.5 * g * dt * dt;
      b.vy -= g * dt;
    }
  }
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  walls(p, b, tell);

  const f = floorAt(p, b.x, b.z);
  if (b.grounded) {
    if (f >= b.y - STICK) b.y = f;
    else {
      b.grounded = false;
      b.vy = 0;
    }
  } else if (b.y <= f && (b.vy <= 0 || f - b.y > 0.02)) {
    const speed = -b.vy;
    b.y = f;
    if (b.vy <= 0) {
      b.vy = 0;
      b.grounded = true;
      if (speed > 3) tell?.({ what: 'land', speed, x: b.x, y: b.y, z: b.z });
    }
  }
  const top = vaultAt(p, b.x, b.z) - b.h;
  if (b.y > top && top > -Infinity) {
    b.y = top;
    b.vy = Math.min(b.vy, 0);
  }
  if (b.grounded && kindAt(p, b.x, b.z) === PIT) tell?.({ what: 'pit', speed: 0, x: b.x, y: b.y, z: b.z });
}

/** The way uphill in a field of distances, and how steep it is there. */
const slope = { x: 0, z: 0, k: 0 };
function uphill(f: Float32Array, w: number, u: number, v: number): void {
  const e = 0.6;
  slope.x = read(f, w, u + e, v) - read(f, w, u - e, v);
  slope.z = read(f, w, u, v + e) - read(f, w, u, v - e);
  const l = Math.hypot(slope.x, slope.z);
  slope.k = l / (2 * e * MESH);
  if (l > 1e-6) {
    slope.x /= l;
    slope.z /= l;
  }
}

/** Out of everything that is too high to step on. */
function walls(p: Place, b: Body, tell?: (e: Bump) => void): void {
  const r = reliefOf(p);
  const { w, d } = r;
  // Three times are enough even for a corner.
  for (let go = 0; go < 3; go++) {
    const u = Math.max(1, Math.min(w - 2.001, b.x / MESH));
    const v = Math.max(1, Math.min(d - 2.001, b.z / MESH));
    let moved = false;
    const wall = read(r.wall, w, u, v);
    if (wall < b.r - 1e-4) {
      uphill(r.wall, w, u, v);
      // In the middle of rock there is no nearest side.
      if (slope.k < 1e-3) return;
      push(b, slope.x, slope.z, (b.r - wall) / Math.max(0.5, Math.min(1, slope.k)), tell);
      moved = true;
    }
    // The foot of a higher level, and the side of a pit for whoever has fallen into it.
    for (const f of [r.edge, r.pit]) {
      const e = read(f, w, u, v);
      if (e >= 0 || -e >= b.r - 1e-4) continue;
      uphill(f, w, u, v);
      if (slope.k < 1e-3) continue;
      if (floorAt(p, b.x + slope.x * (0.12 - e), b.z + slope.z * (0.12 - e)) <= b.y + STEP_UP) continue;
      push(b, -slope.x, -slope.z, (b.r + e) / Math.max(0.5, Math.min(1, slope.k)), tell);
      moved = true;
    }
    if (!moved) break;
  }
  const [i0, k0] = [Math.floor(b.x / CELL), Math.floor(b.z / CELL)];
  // Gates that have fallen since the place was made: whole cells of stone.
  for (let k = k0 - 1; k <= k0 + 1; k++)
    for (let i = i0 - 1; i <= i0 + 1; i++) {
      const c = k * p.w + i;
      if (i < 0 || k < 0 || i >= p.w || k >= p.d || p.kind[c] !== VOID || r.kind[c] === VOID) continue;
      const nx = Math.max(i * CELL, Math.min(b.x, (i + 1) * CELL));
      const nz = Math.max(k * CELL, Math.min(b.z, (k + 1) * CELL));
      const [dx, dz] = [b.x - nx, b.z - nz];
      const len = Math.hypot(dx, dz);
      if (len >= b.r) continue;
      if (len > 1e-6) push(b, dx / len, dz / len, b.r - len, tell);
    }
  for (const q of postsNear(p, i0, k0)) {
    if (b.y > q.y - 0.25) continue;
    const [dx, dz] = [b.x - q.x, b.z - q.z];
    const want = q.r + b.r;
    const d = dx * dx + dz * dz;
    if (d >= want * want) continue;
    const len = Math.sqrt(d) || 1e-6;
    push(b, dx / len, dz / len, want - len, tell);
  }
}

function push(b: Body, nx: number, nz: number, by: number, tell?: (e: Bump) => void): void {
  b.x += nx * by;
  b.z += nz * by;
  const into = -(b.vx * nx + b.vz * nz);
  if (into <= 0) return;
  const hard = into > WALL_SPLAT && b.thrown > 0;
  const back = into * (hard ? 1 + BOUNCE : 1);
  b.vx += nx * back;
  b.vz += nz * back;
  if (!hard) return;
  b.thrown = 0;
  b.stun = Math.max(b.stun, SPLAT_STUN);
  tell?.({ what: 'wall', speed: into, nx, nz, x: b.x - nx * b.r, y: b.y + b.h * 0.55, z: b.z - nz * b.r });
}

/** Somebody who is thrown takes along whoever stands in the way. Gives how hard they met, 0 when they did not. */
export function bowl(a: Body, b: Body): number {
  if (a.thrown <= 0 && b.thrown <= 0) return 0;
  if (a.y > b.y + b.h || b.y > a.y + a.h) return 0;
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const want = a.r + b.r;
  const d = dx * dx + dz * dz;
  if (d >= want * want) return 0;
  const len = Math.sqrt(d) || 1e-6;
  const [nx, nz] = [dx / len, dz / len];
  const meet = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (meet < 3) return 0;
  const j = (1.1 * meet) / (1 / a.mass + 1 / b.mass);
  a.vx -= (j / a.mass) * nx;
  a.vz -= (j / a.mass) * nz;
  b.vx += (j / b.mass) * nx;
  b.vz += (j / b.mass) * nz;
  a.thrown = Math.max(a.thrown, 0.3);
  b.thrown = Math.max(b.thrown, 0.3);
  return meet;
}
