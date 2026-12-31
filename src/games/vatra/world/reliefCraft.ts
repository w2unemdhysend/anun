import { landAt } from './biomes/registry';
import { hills } from './chance';
import { grainAt, gridHeight, outline, rockAt, type Outline } from './outline';
import { CELL, FLOOR, PIT, RAMP, RISE, VOID, type Disc, type Place } from './plan';

/**
 * The shape of the ground, half a metre from point to point, worked out from the grid and the seed alone. The rules read it (world/ground.ts),
 * and the picture is made from the same numbers. Every machine gets the same.
 */
export const FINE = 0.5;
/** Points along a cell. */
const PER = CELL / FINE;
/** So far from a line distances are exact. Beyond it is "far". */
export const FAR = 3;

/** What runs through a half metre square. */
export const WALL = 1;
export const STEP = 2;
export const RIM = 4;

export interface Relief {
  w: number;
  d: number;
  /** Metres to the nearest wall: > 0 one can stand there, < 0 inside of stone. */
  wall: Float32Array;
  /** Metres to the rim of the nearest pit: > 0 firm ground, < 0 over the drop. */
  pit: Float32Array;
  /** Metres added to the height of the cell; the rules feel it. */
  lift: Float32Array;
  /** Metres to the nearest step between two levels: > 0 on the higher side. */
  edge: Float32Array;
  /** For every square of half a metre: the cell its ground belongs to, -1 for stone. Where a line runs through it, `low` is the cell on the lower side. */
  own: Int32Array;
  low: Int32Array;
  mix: Uint8Array;
  /** Where three terraces meet, a corner of a square may count from another line than the square itself, for which its upper side is the lower one. For those squares: metres from their own line to their four corners. */
  turn: Map<number, readonly [number, number, number, number]>;
  /** The grid as it was. A gate that has fallen since then is stone. */
  kind: Uint8Array;
  lines: Outline[];
}

const made = new WeakMap<Int8Array, Relief>();
/** How many there have been. Whoever keeps one at hand sees by it that there may be a newer one of the same place. */
export let drawn = 0;
const keep = (p: Place, r: Relief): void => {
  made.set(p.level, r);
  drawn++;
};
/** Worked out once for each place. Copies of a place share it as long as they share its levels. */
export function reliefOf(p: Place): Relief {
  let r = made.get(p.level);
  if (!r) {
    r = done(shape(p));
    done(heave(p, r));
    keep(p, r);
  }
  return r;
}
/** A place as it was built: behind walls that hide something there is a room already. The picture is made from this one, so nothing has to be built again when they fall. */
export const laid = (p: Place): Place => ({ ...p, kind: reliefOf(p).kind });
/** Goes through all the slices of a piece of work at once. */
export function done<T>(work: Generator<void, T>): T {
  for (;;) {
    const n = work.next();
    if (n.done) return n.value;
  }
}
/** While a place is being built: its walls and rims stand, its ground is still even. */
export function* shapeOf(p: Place): Generator<void, Relief> {
  const r = yield* shape(p);
  keep(p, r);
  return r;
}
/** Uneven ground, once everything stands where it belongs. */
export function* heaveOf(p: Place): Generator<void, void> {
  yield* heave(p, reliefOf(p));
}

/** Lines and ground are those of the place with its hidden rooms open, no matter whether somebody asks before or after a wall has gone up. */
function bare(p: Place): Place {
  const shut = p.secrets.flatMap((q) => q.shut).filter((c) => p.kind[c] === VOID);
  if (!shut.length) return p;
  const kind = p.kind.slice();
  for (const c of shut) kind[c] = FLOOR;
  return { ...p, kind };
}
function* shape(real: Place): Generator<void, Relief> {
  const p = bare(real);
  const [w, d] = [p.w * PER + 1, p.d * PER + 1];
  const n = w * d;
  const sw = w - 1;
  const squares = sw * (d - 1);
  const lines = yield* outline(p);
  yield;
  const r: Relief = { w, d, wall: new Float32Array(n).fill(FAR), pit: new Float32Array(n).fill(FAR), lift: new Float32Array(n), edge: new Float32Array(n).fill(FAR), own: new Int32Array(squares), low: new Int32Array(squares).fill(-1), mix: new Uint8Array(squares), turn: new Map(), kind: p.kind.slice(), lines };
  // What the grid says.
  for (let k = 0; k < d - 1; k++) {
    const row = Math.floor(k / PER) * p.w;
    for (let i = 0; i < sw; i++) {
      const c = row + Math.floor(i / PER);
      r.own[k * sw + i] = p.kind[c] === VOID ? -1 : c;
    }
  }
  for (let k = 0; k < d; k++)
    for (let i = 0; i < w; i++) {
      const c = Math.min(p.d - 1, Math.floor(k / PER)) * p.w + Math.min(p.w - 1, Math.floor(i / PER));
      if (p.kind[c] === VOID) r.wall[k * w + i] = -FAR;
      else if (p.kind[c] === PIT) r.pit[k * w + i] = -FAR;
    }
  yield;
  // Distances to the lines. In the middles of squares too: who owns them.
  const near = { wall: new Float32Array(squares).fill(FAR), rim: new Float32Array(squares).fill(FAR) };
  const wallCell = new Int32Array(squares).fill(-1);
  const rimHigh = new Int32Array(squares).fill(-1);
  const rimLow = new Int32Array(squares).fill(-1);
  const rimKind = new Uint8Array(squares);
  const rimLine = new Int32Array(squares).fill(-1);
  const best = new Float32Array(n);
  /**
   * Whether a square belongs to a room behind the wall, which a rim has nothing to do with: its cell is no neighbour of the two that meet there.
   * A rim reaches three metres and a wall may be only one cell thick, so there would be a hole in the firm ground of the room next door.
   */
  const foreign = (i: number, k: number, q: { cell: number; low: number }): boolean => {
    const here = Math.min(p.d - 1, Math.floor(k / PER)) * p.w + Math.min(p.w - 1, Math.floor(i / PER));
    const c = p.kind[here] !== VOID ? here : wallCell[Math.min(d - 2, k) * sw + Math.min(sw - 1, i)]!;
    if (c < 0) return false;
    const off = (o: number): boolean => o < 0 || Math.abs((c % p.w) - (o % p.w)) > 1 || Math.abs(Math.floor(c / p.w) - Math.floor(o / p.w)) > 1;
    return off(q.cell) && off(q.low);
  };
  let work = 0;
  for (const kind of ['wall', 'pit', 'step'] as const) {
    const field = kind === 'wall' ? r.wall : kind === 'pit' ? r.pit : r.edge;
    best.fill(FAR * FAR);
    for (const [n1, l] of lines.entries()) {
      if (l.kind !== kind) continue;
      const m = l.pts.length;
      for (let j = 0; j < (l.closed ? m : m - 1); j++) {
        const [a, b] = [l.pts[j]!, l.pts[(j + 1) % m]!];
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const ll = dx * dx + dz * dz || 1e-9;
        const len = Math.sqrt(ll);
        const far = FAR;
        // What lies beyond the end of a line belongs to the one that goes on from there, though both are as near.
        const past = (t: number): number => (!l.closed && ((t <= 0 && !j) || (t >= 1 && j === m - 2)) ? 1e-5 : 0);
        const [i0, i1] = [Math.max(0, Math.ceil((Math.min(a.x, b.x) - far) / FINE)), Math.min(w - 1, Math.floor((Math.max(a.x, b.x) + far) / FINE))];
        const [k0, k1] = [Math.max(0, Math.ceil((Math.min(a.z, b.z) - far) / FINE)), Math.min(d - 1, Math.floor((Math.max(a.z, b.z) + far) / FINE))];
        for (let k = k0; k <= k1; k++) {
          const z = k * FINE - a.z;
          for (let i = i0; i <= i1; i++) {
            const x = i * FINE - a.x;
            let t = (x * dx + z * dz) / ll;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const [qx, qz] = [x - dx * t, z - dz * t];
            const e = qx * qx + qz * qz;
            const at = k * w + i;
            const cost = e + past(t);
            if (cost > best[at]! + 1e-9 || (kind === 'pit' && e < FAR * FAR && foreign(i, k, a))) continue;
            // At a corner both of its pieces are as near: their common normal says on which side one is.
            const side = t <= 0 ? qx * a.nx + qz * a.nz : t >= 1 ? qx * b.nx + qz * b.nz : (qz * dx - qx * dz) / len;
            best[at] = cost;
            field[at] = side < 0 ? -Math.sqrt(e) : Math.sqrt(e);
          }
        }
        const reach = kind === 'wall' ? FAR : 2.2;
        const [s0, s1] = [Math.max(0, Math.floor((Math.min(a.x, b.x) - reach) / FINE)), Math.min(sw - 1, Math.floor((Math.max(a.x, b.x) + reach) / FINE))];
        const [v0, v1] = [Math.max(0, Math.floor((Math.min(a.z, b.z) - reach) / FINE)), Math.min(d - 2, Math.floor((Math.max(a.z, b.z) + reach) / FINE))];
        const list = kind === 'wall' ? near.wall : near.rim;
        for (let k = v0; k <= v1; k++)
          for (let i = s0; i <= s1; i++) {
            const [x, z] = [(i + 0.5) * FINE - a.x, (k + 0.5) * FINE - a.z];
            let t = (x * dx + z * dz) / ll;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const [qx, qz] = [x - dx * t, z - dz * t];
            const e = Math.sqrt(qx * qx + qz * qz) + past(t);
            const at = k * sw + i;
            if (e >= Math.abs(list[at]!) - 1e-7 || e > reach || (kind === 'pit' && foreign(i, k, a))) continue;
            const side = t <= 0 ? qx * a.nx + qz * a.nz : t >= 1 ? qx * b.nx + qz * b.nz : (qz * dx - qx * dz) / len;
            list[at] = side < 0 ? -e : e;
            if (kind === 'wall') wallCell[at] = a.cell;
            else {
              // The whole piece is that of its first point, however long it is.
              rimHigh[at] = a.cell;
              rimLow[at] = a.low;
              rimKind[at] = kind === 'pit' ? RIM : STEP;
              rimLine[at] = n1;
            }
          }
        if (++work % 160 === 0) yield;
      }
    }
  }
  const heightOf = (c: number, x: number, z: number): number => gridHeight(p, c, x, z);
  /** The squares near the end of a terrace's edge: another one goes on there, or passes by. */
  const knots = new Uint8Array(squares);
  for (const l of lines) if (l.kind === 'step' && !l.closed) for (const e of [l.pts[0]!, l.pts[l.pts.length - 1]!]) {
    const [i, k] = [Math.floor(e.x / FINE), Math.floor(e.z / FINE)];
    for (let b = Math.max(0, k - 6); b < Math.min(d - 1, k + 6); b++) knots.fill(1, b * sw + Math.max(0, i - 6), b * sw + Math.min(sw, i + 6));
  }
  /** Metres from a line to the four corners of a square, if one of them counts from another line and lies on its other side. */
  const turned = (line: number, i: number, k: number): [number, number, number, number] | null => {
    const l = lines[line]!;
    const m = l.pts.length;
    const of = (cx: number, cz: number): number => {
      let [near, side] = [Infinity, 1];
      for (let j = 0; j < (l.closed ? m : m - 1); j++) {
        const [a, b] = [l.pts[j]!, l.pts[(j + 1) % m]!];
        const [dx, dz, px, pz] = [b.x - a.x, b.z - a.z, cx - a.x, cz - a.z];
        if (Math.abs(px) > 6 || Math.abs(pz) > 6) continue;
        const ll = dx * dx + dz * dz || 1e-9;
        const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / ll));
        const [qx, qz] = [px - dx * t, pz - dz * t];
        const far = Math.hypot(qx, qz);
        if (far > near) continue;
        near = far;
        side = t <= 0 ? qx * a.nx + qz * a.nz : t >= 1 ? qx * b.nx + qz * b.nz : qz * dx - qx * dz;
      }
      return side < 0 ? -near : near;
    };
    const at = k * w + i;
    const own = [of(i * FINE, k * FINE), of((i + 1) * FINE, k * FINE), of(i * FINE, (k + 1) * FINE), of((i + 1) * FINE, (k + 1) * FINE)] as [number, number, number, number];
    return [at, at + 1, at + w, at + w + 1].some((g, n) => r.edge[g]! > 0 !== own[n]! > 0) ? own : null;
  };
  yield;
  for (let k = 0; k < d - 1; k++)
    for (let i = 0; i < sw; i++) {
      const at = k * sw + i;
      const wall = near.wall[at]!;
      let c = r.own[at]!;
      let mix = 0;
      if (Math.abs(wall) < FAR) {
        if (wall < -0.5) {
          r.own[at] = -1;
          continue;
        }
        if (wall < 0.5) mix |= WALL;
        if (c < 0) c = wallCell[at]!;
      }
      if (c < 0) continue;
      const rim = near.rim[at]!;
      const high = rimHigh[at]!;
      if (high >= 0 && Math.abs(rim) < 1.5) {
        const low = rimLow[at]!;
        const [x, z] = [(i + 0.5) * FINE, (k + 0.5) * FINE];
        const turn = rimKind[at] === STEP && knots[at] && Math.abs(rim) < 0.8 ? turned(rimLine[at]!, i, k) : null;
        if (turn && turn.every((e) => e > 0 === turn[0]! > 0)) c = turn[0]! > 0 ? high : low;
        else if (Math.abs(rim) < 0.55) {
          mix |= rimKind[at]!;
          c = high;
          r.low[at] = low;
          if (turn) r.turn.set(at, turn);
        } else {
          // Unless its own cell lies on that side as well.
          const pit = p.kind[c] === PIT;
          const over = rim > 0;
          const right = rimKind[at] === RIM ? pit !== over : !pit && (over ? heightOf(c, x, z) > heightOf(high, x, z) - 0.02 : heightOf(c, x, z) < heightOf(high, x, z) - 0.08);
          if (!right) c = over ? high : low;
        }
      }
      r.own[at] = c;
      r.mix[at] = mix;
      // Far from every rim, and beyond the cells: still over the drop.
      if (p.kind[c] !== PIT || r.kind[Math.floor(k / PER) * p.w + Math.floor(i / PER)] !== VOID) continue;
      for (const q of [k * w + i, k * w + i + 1, (k + 1) * w + i, (k + 1) * w + i + 1]) if (r.pit[q] === FAR) r.pit[q] = -FAR;
    }
  // The rest of a round room that reaches far beyond its cells.
  for (let go = 0, more = true; more && go < 8; go++) {
    more = false;
    for (let k = 1; k < d - 1; k++)
      for (let i = 1; i < w - 1; i++) {
        const at = k * w + i;
        if (r.wall[at] !== -FAR || Math.max(r.wall[at - 1]!, r.wall[at + 1]!, r.wall[at - w]!, r.wall[at + w]!) < FAR - 1) continue;
        r.wall[at] = FAR;
        more = true;
      }
  }
  for (let go = 0, more = true; more && go < 8; go++) {
    more = false;
    for (let k = 1; k < d - 2; k++)
      for (let i = 1; i < sw - 1; i++) {
        const at = k * sw + i;
        if (r.own[at]! >= 0 || r.wall[k * w + i]! <= 0.5 || r.wall[(k + 1) * w + i + 1]! <= 0.5) continue;
        const c = Math.max(r.own[at - 1]!, r.own[at + 1]!, r.own[at - sw]!, r.own[at + sw]!);
        if (c < 0) continue;
        r.own[at] = c;
        more = true;
      }
  }
  // Where another edge is nearer than the rim: whoever stands before the rim stands on the ground, whatever its cell was.
  for (let go = 0, more = true; more && go < 8; go++) {
    more = false;
    for (let k = 1; k < d - 2; k++)
      for (let i = 1; i < sw - 1; i++) {
        const at = k * sw + i;
        const c = r.own[at]!;
        if (c < 0 || r.mix[at]! & RIM) continue;
        const q = k * w + i;
        const [a, b, e, f] = [r.pit[q]!, r.pit[q + 1]!, r.pit[q + w]!, r.pit[q + w + 1]!];
        const over = p.kind[c] === PIT;
        if (over ? Math.min(a, b, e, f) <= 0 : Math.max(a, b, e, f) >= 0) continue;
        for (const n of [at - 1, at + 1, at - sw, at + sw, at - sw - 1, at - sw + 1, at + sw - 1, at + sw + 1]) {
          const o = r.own[n]!;
          if (o < 0 || (p.kind[o] === PIT) === over) continue;
          r.own[at] = o;
          more = true;
          break;
        }
      }
  }
  // Behind a wall another room has a pit: that is none of this one's business. And where a rim ends at a wall nobody knows on which side of it one is in there.
  for (let k = 0; k < d - 1; k++)
    for (let i = 0; i < sw; i++) {
      const c = r.own[k * sw + i]!;
      if (c < 0 || r.mix[k * sw + i]! & RIM) continue;
      const q = k * w + i;
      const four = [q, q + 1, q + w, q + w + 1];
      if (p.kind[c] !== PIT ? four.every((e) => r.pit[e]! < 0) : four.every((e) => r.pit[e]! > 0) && four.some((e) => r.wall[e]! < 0)) for (const e of four) r.pit[e] = -r.pit[e]!;
    }
  return r;
}

/** Between four points. */
export function read(f: Float32Array, w: number, u: number, v: number): number {
  const i = Math.floor(u);
  const k = Math.floor(v);
  const [s, t] = [u - i, v - k];
  const at = k * w + i;
  const a = f[at]!;
  const b = f[at + w]!;
  return (a + (f[at + 1]! - a) * s) * (1 - t) + (b + (f[at + w + 1]! - b) * s) * t;
}

const ease = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Metres up and down, for masonry and for open ground. */
const SETTLED = 0.12;
const ROLLING = 0.5;

/** Settled floors, hills and hollows. Even where something has to lie even. */
function* heave(real: Place, r: Relief): Generator<void, void> {
  const p = bare(real);
  const { w, d, lift } = r;
  lift.fill(0);
  if (!p.rooms.length) return;
  const sw = w - 1;
  // Even discs: from the first radius on it begins to roll.
  const even: (Disc & { to: number })[] = [];
  const disc = (q: { x: number; z: number } | null, a: number, to: number) => q && even.push({ x: q.x, z: q.z, r: a, to });
  for (const q of p.pads) {
    disc(q, 1.6, 3.4);
    disc(q.to, 1.2, 3);
  }
  for (const q of p.gears) disc(q, q.r + 0.4, q.r + 2.2);
  for (const q of p.steams) disc(q, 0.9, 2);
  for (const q of p.spikes) disc(q, 0.9, 2.2);
  disc(p.shrine, 1.2, 3);
  disc(p.boss, 3, 6);
  disc(p.device ?? null, 3.5, 7);
  // In a drift one begins in the tunnel, and that is the same piece in both places.
  if (!p.ends?.some((e) => e.side === 'in')) disc(p.start, 1.5, 4);
  for (const q of p.decor) if (q.kind === 'altar' || q.kind === 'pedestal') disc(q, q.kind === 'altar' ? 2.6 : 1, q.kind === 'altar' ? 4.6 : 2);
  for (const q of 'portals' in p ? (p as { portals: { x: number; z: number }[] }).portals : []) disc(q, 1.8, 3.2);
  for (const q of 'dummies' in p ? (p as { dummies: { x: number; z: number }[] }).dummies : []) disc(q, 0.6, 1.6);
  for (const q of [...p.gates, ...p.pass]) disc({ x: (q.i + 0.5) * CELL, z: (q.k + 0.5) * CELL }, 2.4, 5);
  const calm = new Float32Array(w * d).fill(1);
  for (const q of even)
    for (let k = Math.max(0, Math.ceil((q.z - q.to) / FINE)); k <= Math.min(d - 1, (q.z + q.to) / FINE); k++)
      for (let i = Math.max(0, Math.ceil((q.x - q.to) / FINE)); i <= Math.min(w - 1, (q.x + q.to) / FINE); i++) {
        const e = (i * FINE - q.x) ** 2 + (k * FINE - q.z) ** 2;
        if (e < q.to * q.to) calm[k * w + i] = Math.min(calm[k * w + i]!, ease(q.r, q.to, Math.sqrt(e)));
      }
  // Ramps are straight, and so is what they lead to.
  for (let c = 0; c < p.kind.length; c++) {
    if (p.kind[c] !== RAMP) continue;
    const [x0, z0] = [(c % p.w) * CELL, Math.floor(c / p.w) * CELL];
    for (let k = Math.max(0, z0 / FINE - 4); k <= Math.min(d - 1, z0 / FINE + PER + 4); k++)
      for (let i = Math.max(0, x0 / FINE - 4); i <= Math.min(w - 1, x0 / FINE + PER + 4); i++) {
        const e = Math.hypot(Math.max(0, x0 - i * FINE, i * FINE - x0 - CELL), Math.max(0, z0 - k * FINE, k * FINE - z0 - CELL));
        calm[k * w + i] = Math.min(calm[k * w + i]!, ease(0.25, 2, e));
      }
  }
  // Ways roll less than rooms do, and where one ends and the other begins there is no step.
  const rolls = (c: number, x: number, z: number): number => {
    const own = p.room[c]! < 0 ? 0.6 : 1;
    const [a, b] = [x / CELL - 0.5, z / CELL - 0.5];
    const [i, k] = [Math.floor(a), Math.floor(b)];
    let sum = 0;
    for (const [e, f] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const n = (k + f) * p.w + i + e;
      const other = i + e < 0 || k + f < 0 || i + e >= p.w || k + f >= p.d || p.kind[n] === VOID ? own : p.room[n]! < 0 ? 0.6 : 1;
      sum += other * (e ? a - i : 1 - a + i) * (f ? b - k : 1 - b + k);
    }
    return sum;
  };
  // One entry for every cell: what it is made of.
  const kinds = new Float32Array(p.kind.length * 4);
  for (let c = 0; c < p.kind.length; c++) {
    if (p.kind[c] === VOID) continue;
    const [i, k] = [c % p.w, Math.floor(c / p.w)];
    const land = landAt(p, i, k);
    const g = grainAt(p, i, k);
    const soft = land.kin === 'woods' ? 1 : land.kin === 'wilds' ? 0.95 : 0;
    kinds.set([soft, g.x, g.z, g.seed % 100003], c * 4);
  }
  yield;
  for (let k = 0; k < d; k++) {
    if (k % 40 === 39) yield;
    for (let i = 0; i < w; i++) {
      const at = k * w + i;
      if (r.wall[at]! < -1.8) continue;
      const still = calm[at]!;
      // The square to the lower right, or one of its neighbours.
      const [a, b] = [Math.min(sw - 1, i), Math.min(d - 2, k)];
      let c = r.own[b * sw + a]!;
      if (c < 0) for (const [u, v] of [[-1, 0], [0, -1], [-1, -1], [1, 0], [0, 1], [-2, 0], [0, -2], [2, 0], [0, 2], [-2, -2], [1, -2], [-2, 1], [1, 1], [-3, 0], [0, -3], [3, 0], [0, 3]] as const) {
        const [e, f] = [a + u, b + v];
        if (e >= 0 && f >= 0 && e < sw && f < d - 1 && (c = r.own[f * sw + e]!) >= 0) break;
      }
      if (c < 0) continue;
      const [x, z] = [i * FINE, k * FINE];
      const soft = kinds[c * 4]!;
      const [u, v, s] = [x - kinds[c * 4 + 1]!, z - kinds[c * 4 + 2]!, kinds[c * 4 + 3]!];
      const free = still * ease(0.15, 2.2, Math.abs(r.edge[at]!));
      if (!free) continue;
      let y: number;
      if (soft) {
        y = (hills(u / 9.5, v / 9.5, s + 41) - 0.5) * 1.5 + (hills(u / 3.4, v / 3.4, s + 42) - 0.5) * 0.34;
        // It rises towards the rocks and trees at its rim.
        y += (1 - ease(0, 3, r.wall[at]!)) * 0.16;
        y = Math.max(-ROLLING, Math.min(ROLLING, y * soft)) * rolls(c, x, z);
      } else {
        const g = hills(u / 5.3, v / 5.3, s + 41) - 0.5;
        const sunk = ease(0.66, 0.86, hills(u / 4.1, v / 4.1, s + 43));
        const bare = rockAt(p, c, x, z);
        y = g * 0.13 + (hills(u / 1.7, v / 1.7, s + 44) - 0.5) * 0.045 - sunk * 0.1;
        y = Math.max(-SETTLED, Math.min(SETTLED, y)) * (bare ? 1.25 : 1);
      }
      lift[at] = y * free;
    }
  }
  yield;
  // Pools lie in hollows, and the beach runs down into the sea.
  for (const q of p.water) {
    if (q.r) {
      const to = q.r + 1.6;
      for (let k = Math.max(0, Math.ceil((q.z - to) / FINE)); k <= Math.min(d - 1, (q.z + to) / FINE); k++)
        for (let i = Math.max(0, Math.ceil((q.x - to) / FINE)); i <= Math.min(w - 1, (q.x + to) / FINE); i++) {
          const at = k * w + i;
          const [x, z] = [i * FINE, k * FINE];
          const e = Math.hypot(x - q.x, z - q.z) + (hills(x / 2.3, z / 2.3, p.seed + 61) - 0.5) * 1.6;
          const t = 1 - ease(q.r - 0.4, to, e);
          if (t <= 0) continue;
          const still = calm[at]! * ease(0.15, 1.2, Math.abs(r.edge[at]!));
          lift[at] = (lift[at]! * (1 - t) + (-0.24 + 0.42 * ease(q.r * 0.35, q.r, e)) * t) * still;
        }
      continue;
    }
    if (p.sea < 0) continue;
    // Along the way out to the sea.
    const [dx, dz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][p.sea]!;
    const long = dx ? q.w : q.d;
    for (let k = Math.max(0, Math.ceil((q.z - q.d / 2 - 4) / FINE)); k <= Math.min(d - 1, (q.z + q.d / 2 + 4) / FINE); k++)
      for (let i = Math.max(0, Math.ceil((q.x - q.w / 2 - 4) / FINE)); i <= Math.min(w - 1, (q.x + q.w / 2 + 4) / FINE); i++) {
        const at = k * w + i;
        const [x, z] = [i * FINE, k * FINE];
        // 0 where the sea begins to be deep, 1 at the end of the shallow part.
        const out = 0.5 - ((x - q.x) * dx! + (z - q.z) * dz!) / long + (hills(x / 5, z / 5, p.seed + 62) - 0.5) * 0.4;
        // Beside the beach the ground is what it was.
        const beside = dx ? Math.abs(z - q.z) - q.d / 2 : Math.abs(x - q.x) - q.w / 2;
        const t = (1 - ease(0.95, 1.3, out)) * (r.pit[at]! < 0 ? 1 : (1 - ease(-2, 3, beside)) * ease(-0.3, -0.02, out));
        const still = calm[at]! * ease(0.15, 1.2, Math.abs(r.edge[at]!));
        lift[at] = (lift[at]! * (1 - t) + (-0.42 + 0.74 * ease(-0.05, 1.15, out)) * t) * still;
      }
  }
}

/** Metres of the vault over the caps of the walls that are seen from above. */
export const CAP = 3.4;
export const capOf = (p: Place, c: number): number => (p.level[c]! + (p.kind[c] === RAMP ? 1 : 0)) * RISE + CAP;
