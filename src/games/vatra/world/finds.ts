import { draw } from '../items/items';
import { STANDS as SHELF, type Fixture } from '../items/fixtures';
import { craneAt } from '../art/orders';
import { ANCHORS, LOFT, ROOST, STOREY } from './architecturalPlans';
import { stand, STANDS } from './furnish';
import { floorAt, liftAt, pitAt, wallAt } from './ground';
import { CELL, DX, DZ, FLOOR, RISE, VOID, type Cue, type Place, type RoomPlan, type Spot } from './plan';
import { byDoor, cellsOf, crowded, evenAt, flat, inFlight, pick, type High, type Site } from './site';

/** What makes a place worth a second look: walls that hide something, fires on chains, high spots and what lies on them, and something to be thrown against. */

const { hypot, floor, atan2 } = Math;
const mid = (n: number): number => (n + 0.5) * CELL;

/* ------------------------------------------------------------ walls that hide something */

/** The vault of the room behind a wall, metres over its floor. */
export const NOOK = 5.5;
/** So far from each other two of them lie, in cells. */
const ASIDE = 9;

/** Digs one or two small rooms behind straight pieces of wall. Before the lines of the place are drawn, so that everything is made as if they stood open. */
export function secrets(s: Site): void {
  const { p, rnd } = s;
  const found: { i: number; k: number; dir: number; deep: number; r: RoomPlan }[] = [];
  const kind = (i: number, k: number): number => (i < 1 || k < 1 || i > p.w - 2 || k > p.d - 2 ? -1 : p.kind[k * p.w + i]!);
  for (const r of p.rooms) {
    const { rim } = s.land(r);
    // A rotunda has no straight wall, and in a wood there are no walls at all.
    if (r.kind === 'boss' || r.kind === 'entry' || r.kind === 'haven' || r.rounds || (rim !== 'wall' && rim !== 'houses' && rim !== 'cliff')) continue;
    for (let k = r.z; k < r.z + r.d; k++)
      for (let i = r.x; i < r.x + r.w; i++) {
        if (!flat(p, r, i, k) || p.loft[k * p.w + i] || s.keep?.has(k * p.w + i)) continue;
        for (let dir = 0; dir < 4; dir++) {
          const [tx, tz] = [DZ[dir]!, DX[dir]!];
          const at = (n: number, t: number): [number, number] => [i + DX[dir]! * n + tx * t, k + DZ[dir]! * n + tz * t];
          if (![-1, 1].every((t) => flat(p, r, ...at(0, t)) && !p.loft[at(0, t)[1] * p.w + at(0, t)[0]])) continue;
          const rows = [1, 2, 3].map((n) => [-1, 0, 1].every((t) => kind(...at(n, t)) === VOID));
          if (!rows[0] || !rows[1]) continue;
          if (s.doors.get(r.id)!.some((g) => cellsOf(g).some(([a, b]) => Math.max(Math.abs(a - i), Math.abs(b - k)) < 4))) continue;
          if (p.ends?.some((e) => i > e.i - 4 && k > e.k - 4 && i < e.i + e.w + 3 && k < e.k + e.d + 3)) continue;
          found.push({ i, k, dir, deep: rows[2] ? 2 : 1, r });
        }
      }
  }
  for (let left = rnd() < 0.55 ? 2 : 1; left > 0 && found.length; ) {
    const [q] = found.splice(floor(rnd() * found.length), 1);
    const { i, k, dir, r } = q!;
    if (p.secrets.some((e) => hypot(e.x / CELL - i, e.z / CELL - k) < ASIDE)) continue;
    const deep = q!.deep > 1 && rnd() < 0.6 ? 2 : 1;
    const cells = Array.from({ length: deep }, (_, n) => (k + DZ[dir]! * (n + 1)) * p.w + i + DX[dir]! * (n + 1));
    for (const c of cells) {
      p.kind[c] = FLOOR;
      p.level[c] = r.level;
      p.high[c] = r.level * RISE + NOOK;
      p.room[c] = -2;
      p.zone[c] = p.zone[k * p.w + i]!;
    }
    p.secrets.push({ x: mid(i) + DX[dir]! * 2, y: r.level * RISE, z: mid(k) + DZ[dir]! * 2, turn: atan2(-DX[dir]!, -DZ[dir]!), shut: cells, cells, holds: rnd() < 0.72 ? 'chest' : 'printer' });
    left--;
  }
}
/** Once the lines are drawn: from now on it is a wall, for everybody. */
export function wallUp(p: Place): void {
  for (const q of p.secrets) for (const c of q.shut) p.kind[c] = VOID;
}

/* ------------------------------------------------------------ something to be thrown against */

/** Lower than this nobody is thrown against it, metres over the level of the room: uneven ground takes some of it away. */
const TALL = 1.2;
/** Metres from the middle of every cell under the open sky to the next wall, rock or pillar. -1 in ways, on galleries and terraces: there the edge is what counts. */
export function anchorage(p: Place): Float32Array {
  const far = new Float32Array(p.kind.length).fill(-1);
  const reach = 4;
  for (let c = 0; c < far.length; c++) {
    if (p.kind[c] !== FLOOR || p.room[c]! < 0 || p.level[c] !== p.rooms[p.room[c]!]!.level || p.loft[c] || p.high[c]! - p.level[c]! * RISE < 20) continue;
    const [i, k] = [c % p.w, floor(c / p.w)];
    const [x, z, y] = [mid(i), mid(k), p.level[c]! * RISE];
    let d = 99;
    for (let b = Math.max(0, k - reach); b <= Math.min(p.d - 1, k + reach); b++)
      for (let a = Math.max(0, i - reach); a <= Math.min(p.w - 1, i + reach); a++) {
        const n = b * p.w + a;
        if (p.kind[n] !== VOID && !(p.kind[n] === FLOOR && p.level[n]! >= p.level[c]! + STOREY)) continue;
        d = Math.min(d, hypot(Math.max(a * CELL - x, x - (a + 1) * CELL, 0), Math.max(b * CELL - z, z - (b + 1) * CELL, 0)));
      }
    for (const q of p.posts) if (q.y - y > TALL) d = Math.min(d, hypot(q.x - x, q.z - z) - q.r);
    far[c] = d;
  }
  return far;
}
/** Corners of the grid around a cell, the nearest first, the next ones once more, and then those a cell further off. */
const ASIDES: readonly (readonly [number, number])[] = (() => {
  const all: [number, number][] = [];
  for (let b = -2; b <= 3; b++) for (let a = -2; a <= 3; a++) all.push([a, b]);
  all.sort((q, e) => hypot(q[0] - 0.5, q[1] - 0.5) - hypot(e[0] - 0.5, e[1] - 0.5));
  return [...all.slice(0, 12), ...all.slice(0, 12), ...all.slice(12, 24)];
})();
/** Under the open sky something stands every so many metres. The ground of a master has a free middle, and so has whatever stands around a device: `heart` metres. */
export function anchors(s: Site, heart = 0): void {
  const { p, rnd } = s;
  if (!p.rooms.some((r) => s.land(r).open)) return;
  const given = new Set<number>();
  const far = anchorage(p);
  for (let go = 0; go < 60; go++) {
    let [worst, at] = [0, -1];
    for (let c = 0; c < far.length; c++) {
      const r = p.rooms[p.room[c]!];
      if (!r || given.has(c) || !s.land(r).open || (p.device && hypot(p.device.x - mid(c % p.w), p.device.z - mid(floor(c / p.w))) < heart)) continue;
      const over = far[c]! - (r.kind === 'boss' ? ANCHORS[1] - 0.5 : ANCHORS[0] - 0.5);
      if (over > worst) [worst, at] = [over, c];
    }
    if (at < 0) return;
    given.add(at);
    const r = p.rooms[p.room[at]!]!;
    const land = s.land(r);
    const m = { x: (r.x + r.w / 2) * CELL, z: (r.z + r.d / 2) * CELL };
    const [i, k] = [at % p.w, floor(at / p.w)];
    const size = land.pillar === 'stack' ? 0.6 + rnd() * 0.2 : 0.85 + rnd() * 0.3;
    const fat = STANDS[land.pillar].r * size;
    // On a corner of the grid: whoever walks goes through the middles of cells.
    const start = floor(rnd() * 4);
    for (let n = 0; n < ASIDES.length; n++) {
      const [a, b] = ASIDES[n < 4 ? (n + start) % 4 : n]!;
      const q = { x: (i + a) * CELL, z: (k + b) * CELL };
      // Beside a rift there is less room for its foot.
      if (!evenAt(p, r, q.x, q.z, fat + (n < 12 ? 0.5 : 0.15)) || byDoor(s, r, q.x, q.z, 6) || crowded(p, q.x, q.z, fat + 1.6) || inFlight(p, q.x, q.z, fat)) continue;
      if (r.kind === 'boss' && hypot(q.x - m.x, q.z - m.z) < 10) continue;
      if (s.keep && [[-1, -1], [0, -1], [-1, 0], [0, 0]].some(([a, b]) => s.keep!.has((q.z / CELL + b!) * p.w + q.x / CELL + a!))) continue;
      if (hypot(p.start.x - q.x, p.start.z - q.z) < fat + 3.5 || (p.device && hypot(p.device.x - q.x, p.device.z - q.z) < fat + heart)) continue;
      stand(s, r, land.pillar, q.x, q.z, size, floor(rnd() * 8) * (Math.PI / 4));
      for (let c = 0; c < far.length; c++) if (far[c]! > 0) far[c] = Math.min(far[c]!, hypot(mid(c % p.w) - q.x, mid(floor(c / p.w)) - q.z) - fat);
      break;
    }
  }
}

/* ------------------------------------------------------------ fires on chains */

/** A vault has to be so high for one, and the bowl hangs so far over the floor. */
const VAULT = 9;
const BOWL = [4.9, 5.8] as const;

/** Bowls of fire over the places where the dead stand, and two over the ground of a master. */
export function hangings(s: Site): void {
  const { p, rnd } = s;
  for (const r of p.rooms) {
    if (s.land(r).open || r.high < VAULT || r.kind === 'entry') continue;
    const y = r.level * RISE;
    const m = { x: (r.x + r.w / 2) * CELL, z: (r.z + r.d / 2) * CELL };
    const over: { x: number; z: number }[] = p.packs.filter((q) => q.room === r.id && Math.abs(q.y - y) < 1);
    if (r.kind === 'boss' || !over.length) {
      const a = rnd() * 6.28;
      over.push(...[0, Math.PI].map((t) => ({ x: m.x + Math.cos(a + t) * 7.5, z: m.z + Math.sin(a + t) * 7.5 })));
    }
    let left = r.kind === 'side' ? 1 : 2;
    for (const q of over)
      for (let go = 0; go < 9 && left > 0; go++) {
        const [x, z] = [q.x + (rnd() - 0.5) * go, q.z + (rnd() - 0.5) * go];
        if (!evenAt(p, r, x, z, 1.8) || crowded(p, x, z, 1.7) || inFlight(p, x, z, 1.2) || p.hangings.some((e) => hypot(e.x - x, e.z - z) < 9) || p.breaches.some((b) => hypot(b.x - x, b.z - z) < b.r + 2.2)) continue;
        p.hangings.push({ x, y: y + BOWL[0] + rnd() * (BOWL[1] - BOWL[0]), z, top: y + r.high + 1.2, r: 0.95 });
        left--;
        break;
      }
  }
}

/* ------------------------------------------------------------ high spots, and what they are good for */

/** From the middle of a cell towards `dir`: metres to where the ground is a good deal higher than there. NaN when it is not. */
export function faceOf(p: Place, i: number, k: number, dir: number, far = 5): number {
  const y = floorAt(p, mid(i), mid(k));
  for (let t = 0.5; t < far; t += 0.05) {
    const f = floorAt(p, mid(i) + DX[dir]! * t, mid(k) + DZ[dir]! * t);
    if (f > y + 1) return f === Infinity ? NaN : t;
  }
  return NaN;
}

/** Whether one can go up between both sides of a shaft: they are as far apart everywhere, and nothing leans. */
function upright(p: Place, i: number, k: number, dir: number): boolean {
  const [dx, dz] = [DX[dir]!, DZ[dir]!];
  const y = floorAt(p, mid(i), mid(k));
  for (const side of [1, -1]) {
    let [least, most] = [9, 0];
    for (const e of [-0.9, -0.3, 0.3, 0.9]) {
      let t = 0.4;
      while (t < 3 && !(floorAt(p, mid(i) + dx * t * side + dz * e, mid(k) + dz * t * side + dx * e) > y + 1)) t += 0.1;
      [least, most] = [Math.min(least, t), Math.max(most, t)];
    }
    if (least < 1.1 || most > 2.7 || most - least > 0.75) return false;
  }
  return !p.posts.some((q) => hypot(q.x - mid(i), q.z - mid(k)) < q.r + 1.1);
}

/** Something that can be opened stands there, and is in the way like everything else. */
function put(p: Place, f: Omit<Fixture, 'cost' | 'set'>): void {
  p.fixtures.push({ ...f, cost: 0, set: -1 });
  const { r, y } = SHELF[f.kind];
  p.posts.push({ x: f.x, z: f.z, r: r * (f.kind === 'chest' ? 1 + 0.2 * f.size : 1), y: f.y + y });
}

/** Chains that can be let down, chests, and the few signs that tell where one gets up. Once the ground has settled and everything stands. */
export function rewards(s: Site): void {
  const { p, rnd } = s;
  const cue = (kind: Cue['kind'], q: Spot, dir: number, wide: number): void => void p.cues.push({ kind, x: q.x, y: q.y, z: q.z, turn: atan2(DX[dir]!, DZ[dir]!), wide });
  /** The rim one meets on the way from a cell to `dir`: chips lie on it, and they look back at whoever comes. */
  const rim = (i: number, k: number, dir: number, kind: Cue['kind']): void => {
    const t = faceOf(p, i, k, dir);
    if (!(t < 5)) return;
    const [x, z] = [mid(i) + DX[dir]! * t, mid(k) + DZ[dir]! * t];
    cue(kind, { x, y: floorAt(p, x + DX[dir]! * 0.3, z + DZ[dir]! * 0.3), z }, (dir + 2) % 4, 2.6);
  };
  for (const h of s.highs) {
    const r = p.rooms[h.room]!;
    const land = s.land(r);
    const { foot } = h;
    const [bx, bz] = [h.top.reduce((n, q) => n + mid(q.i), 0) / h.top.length, h.top.reduce((n, q) => n + mid(q.k), 0) / h.top.length];
    const top = floorAt(p, bx, bz);
    if (!Number.isFinite(top)) continue;
    cue('light', { x: bx, y: top + 2.4, z: bz }, (foot.dir + 2) % 4, 2);
    if (h.shaft.length) {
      const q = h.shaft[0]!;
      const dir = [0, 1, 2, 3].find((d) => h.top.some((e) => e.i === q.i + DX[d]! && e.k === q.k + DZ[d]!));
      if (dir !== undefined && upright(p, q.i, q.k, dir)) rim(q.i, q.k, dir, 'chip');
    } else if (h.levels === 0) {
      // Over the pit: the rim of the island itself.
      const q = h.top[0]!;
      const [x, z] = [mid(q.i) - DX[foot.dir]! * (CELL / 2 - 0.4), mid(q.k) - DZ[foot.dir]! * (CELL / 2 - 0.4)];
      if (pitAt(p, x, z) > 0) cue('chip', { x, y: floorAt(p, x, z), z }, (foot.dir + 2) % 4, 2.6);
    }
    // Two levels can be climbed by everybody.
    if (h.levels === STOREY) rim(foot.i, foot.k, foot.dir, land.kin === 'woods' || land.kin === 'city' ? 'vine' : 'chip');
    if (h.levels >= LOFT) {
      const t = faceOf(p, foot.i, foot.k, foot.dir);
      if (t < 5) {
        const [dx, dz] = [DX[foot.dir]!, DZ[foot.dir]!];
        const at = (d: number, aside: number): Spot => {
          const [x, z] = [mid(foot.i) + dx * d + dz * aside, mid(foot.k) + dz * d - dx * aside];
          return { x, y: floorAt(p, x, z), z };
        };
        // Its crane stands beside the way of whoever a pad throws up here.
        const hung = [0, 0.75, -1.7, 1.3].map((aside) => ({ ...at(t - 0.75, aside), to: at(t + 1.1, aside) }));
        const l = hung.find((q) => Math.abs(q.to.y - top) < 0.4 && q.to.y - q.y > (LOFT - 0.5) * RISE && !inFlight(p, craneAt(q).x, craneAt(q).z, 0.13)) ?? hung[0]!;
        p.lifts.push(l);
        p.posts.push(craneAt(l));
      }
    }
    // Its back to the wall, or to the side that nobody comes from. Never where a chain or a pad sets somebody down.
    const back = (() => {
      const deep = (q: { i: number; k: number }): number => (q.i - foot.i) * DX[foot.dir]! + (q.k - foot.k) * DZ[foot.dir]!;
      const aside = (q: { i: number; k: number }): number => Math.abs((q.i - foot.i) * DZ[foot.dir]! - (q.k - foot.k) * DX[foot.dir]!);
      const last = h.top.reduce((a, b) => (deep(b) > deep(a) || (deep(b) === deep(a) && aside(b) > aside(a)) ? b : a));
      for (let d = 1.4; d >= 0; d -= 0.1) {
        const [x, z] = [mid(last.i) + DX[foot.dir]! * d, mid(last.k) + DZ[foot.dir]! * d];
        if (wallAt(p, x, z) > 0.62 && Math.abs(floorAt(p, x, z) - top) < 0.3) return { x, z };
      }
      return { x: mid(last.i), z: mid(last.k) };
    })();
    put(p, { kind: 'chest', ...back, y: floorAt(p, back.x, back.z), turn: atan2(-DX[foot.dir]!, -DZ[foot.dir]!), size: h.levels >= ROOST ? 1 : 0, item: null });
    p.urns = p.urns.filter((q) => hypot(q.x - back.x, q.z - back.z) > 1.2);
  }
  for (const q of p.secrets) {
    const last = q.cells.at(-1)!;
    const [nx, nz] = [Math.sin(q.turn), Math.cos(q.turn)];
    const [x, z] = [mid(last % p.w) - nx * 1.05, mid(floor(last / p.w)) - nz * 1.05];
    const y = q.y + liftAt(p, x, z);
    put(p, { kind: q.holds, x, y, z, turn: q.turn, size: 1, item: q.holds === 'printer' ? draw(pick(rnd, ['silver', 'silver', 'gold'] as const), rnd) : null });
  }
}

/** Cells in which nothing may stand: shafts, the ground from which one jumps or is pulled up, and the tops themselves. */
export function kept(s: Site): Set<number> {
  const out = new Set<number>();
  for (const h of s.highs) for (const q of [...h.shaft, ...h.top, ...(h.gap ?? []), h.foot]) out.add(q.k * s.p.w + q.i);
  return out;
}
/** The same for whoever only knows the place: pillars that stand there for as long as they look. */
export const fenced = (s: Site): { x: number; z: number; r: number; y: number }[] => s.highs.flatMap((h: High) => [...h.shaft, ...h.top, h.foot]).map((q) => ({ x: mid(q.i), z: mid(q.k), r: 1.9, y: 99 }));
