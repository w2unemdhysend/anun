import { GAP, LOFT, metres, ROOST, STOREY } from './architecturalPlans';
import { CELL, DX, DZ, FLOOR, PIT, RAMP, RISE, VOID, type RoomPlan } from './plan';
import { carefully, free, glow } from './levelCraft';
import { facing, int, pick, set, type Cell, type High, type Site } from './site';

/** What gives a room more than one storey. */

/** Over the floor of a high spot there has to be room for somebody who jumps. */
const HEAD = 2.5;
/** Whether a room is high enough for a floor so many levels up. */
const fits = (r: RoomPlan, levels: number): boolean => r.high >= metres(levels) + HEAD;

/** Floor where nobody gets on foot. */
function perch(s: Site, i: number, k: number, level: number, high: number, room: number): void {
  set(s.p, i, k, FLOOR, level, 0, high, room);
  s.p.loft[k * s.p.w + i] = 1;
}

/** A gallery along a wall, two levels up, a stair to it, a pit in front, and vents that throw one up and across. Where it is long enough it has broken off: what lies behind the gap is for whoever jumps. */
export function balcony(s: Site, r: RoomPlan, side: number): void {
  const { p, rnd } = s;
  const land = s.land(r);
  const mirror = rnd() < 0.5;
  const f = facing(r, side);
  const at = (u: number, v: number) => f.cell(mirror ? f.long - 1 - u : u, v);
  const down = mirror ? f.along : (f.along + 2) % 4;
  const y = r.level * RISE;
  const high = y + r.high;
  // The piece at its far end, two cells long, and the gap before it.
  const from = f.long >= 9 && rnd() < 0.8 ? 2 + GAP.run : 0;
  // One free cell at the foot, two of ramp, the rest is the gallery. In built rooms, cells the corners took away stay rock.
  const [far, gap]: [Cell[], Cell[]] = [[], []];
  for (let u = 0; u < f.long - 1; u++)
    for (let v = 0; v < 2; v++) {
      const [i, k] = at(u, v);
      if (p.kind[k * p.w + i] === VOID && !land.lay.ragged) continue;
      const step = f.long - 2 - u;
      if (step < 2) set(p, i, k, RAMP, r.level + step, down, high, r.id);
      else if (u >= from) set(p, i, k, FLOOR, r.level + 2, 0, high, r.id);
      else if (u >= from - GAP.run) {
        set(p, i, k, FLOOR, r.level, 0, high, r.id);
        gap.push({ i, k });
      }
      else {
        perch(s, i, k, r.level + 2, high, r.id);
        far.push({ i, k });
      }
    }
  if (far.length) {
    const [i, k] = at(from - GAP.run, 1);
    s.highs.push({ room: r.id, levels: STOREY, top: far, shaft: [], gap, foot: { i, k, dir: down } });
  }
  // The corner at the foot has to be floor, or nobody gets up.
  for (let v = 0; v < (land.lay.ragged ? 4 : 2); v++) {
    const [i, k] = at(f.long - 1, v);
    set(p, i, k, FLOOR, r.level, 0, high, r.id);
  }
  const doors = s.doors.get(r.id)!;
  let dug = 0;
  // It winds along in front of the gallery, and at the far end it runs into the wall.
  const [w1, w2] = [rnd() * 6.28, rnd() * 6.28];
  const most = Math.min(f.deep - 3, 8);
  for (let u = 0; u <= f.long - 4; u++) {
    const mid = (4 + most + 1) / 2 + Math.sin(u * 0.85 + w1) * (most > 6 ? 0.9 : 0.35);
    const half = 1.05 + (most - 4) * 0.16 + Math.sin(u * 1.35 + w2) * 0.45;
    for (let v = 4; v <= most; v++) {
      const [i, k] = at(u, v);
      const c = k * p.w + i;
      if (Math.abs(v + 0.5 - mid) > half || doors.some((g) => Math.abs(g.i - i) + Math.abs(g.k - k) < 4) || p.kind[c] !== FLOOR || p.level[c] !== r.level || p.room[c] !== r.id) continue;
      set(p, i, k, PIT, r.level, 0, high, r.id);
      dug++;
    }
  }
  const spot = (u: number, v: number) => f.spot(mirror ? f.long - u : u, v);
  const mid = (from + f.long - 3) / 2;
  if (dug && land.pit === 'lava') glow(s, r);
  const look = land.nature.caps ? 'cap' : 'vent';
  p.pads.push({ ...spot(mid - 0.5, 3), y, to: { ...spot(mid - 0.5, 1), y: y + 2 * RISE }, over: 1.6, look });
  const back = Math.min(f.deep - 1.2, 9.8);
  const [bi, bk] = [Math.floor(spot(f.long / 2 + 0.5, back).x / CELL), Math.floor(spot(f.long / 2 + 0.5, back).z / CELL)];
  if (p.kind[bk * p.w + bi] === FLOOR && p.level[bk * p.w + bi] === r.level && p.room[bk * p.w + bi] === r.id) p.pads.push({ ...spot(f.long / 2 + 0.5, back), y, to: { ...spot(Math.min(mid + 1, f.long - 3.8), 1), y: y + 2 * RISE }, over: 2.6, look });
  const urn = land.urns[0]!;
  p.urns.push({ ...spot(from + 1.5, 0.7), y: y + 2 * RISE, look: urn }, { ...spot(from + 1.9, 1.1), y: y + 2 * RISE, look: urn });
}

/**
 * A block at a wall that is too high to pull oneself up, and beside it a shaft of one cell in which one kicks oneself up from side to side. Behind the shaft
 * is the wall of the room, a buttress, or a second block. All of it stands at the rim: the middle of a room belongs to the fight.
 * `soon`: only where one comes early. `loose`: a little nearer to doors, and with a way round behind it, as a ruin stands in a wood whose rim is nowhere straight.
 */
export function loft(s: Site, r: RoomPlan, { soon = false, loose = false } = {}): boolean {
  const { p, rnd } = s;
  if (!fits(r, LOFT) || Math.min(r.w, r.d) < 7) return false;
  const land = s.land(r);
  const levels = fits(r, ROOST) && rnd() < 0.22 ? ROOST : LOFT;
  const sides = [0, 1, 2, 3].filter((side) => !(land.nature.shore && side === p.sea));
  const solid = land.kin === 'halls' || land.rim === 'houses';
  // The wall of the room does for the other side of a shaft where it is straight. Banks and cliffs lean, a rotunda is round, and over an abyss there is no wall.
  const straight = solid && !r.rounds;
  type Way = { side: number; block: Cell[]; shaft: Cell[]; stop: Cell[]; foot: High['foot'] };
  const found: Way[] = [];
  const open = (q: readonly [number, number]): boolean => free(s, r, q[0], q[1], loose ? 2 : 3) && !p.pads.some((w) => [w, w.to].some((e) => Math.abs(e.x / CELL - q[0] - 0.5) < 1.6 && Math.abs(e.z / CELL - q[1] - 0.5) < 1.6));
  const rock = (q: readonly [number, number]): boolean => q[0] < 0 || q[1] < 0 || q[0] >= p.w || q[1] >= p.d || p.kind[q[1] * p.w + q[0]] === VOID;
  for (const side of sides) {
    const f = facing(r, side);
    for (let u0 = 0; u0 < f.long; u0++)
      for (const way of [1, -1]) {
        const u = (n: number): number => u0 + n * way;
        if (u(2) < 0 || u(2) >= f.long || (soon && away(s, ...f.cell(u(0), 0)) > EARLY - 2)) continue;
        // The first row in front of the wall, the same behind all of it.
        let v0 = 0;
        while (v0 < 4 && rock(f.cell(u(0), v0))) v0++;
        if (loose) v0++;
        for (const deep of [1, 2]) {
          const rows = Array.from({ length: deep }, (_, n) => v0 + n);
          if (v0 + deep + 3 > f.deep) continue;
          const all = [0, 1, 2].every((n) => (loose || rock(f.cell(u(n), v0 - 1))) && rows.every((v) => open(f.cell(u(n), v))) && [0, 1].every((e) => open(f.cell(u(n), v0 + deep + e))));
          // One has to get round it, or what lies behind it would be a trap.
          if (!all || (loose && ![-1, 0, 1, 2, 3, 4].every((n) => [-1, ...rows.map((v) => v - v0), deep].every((e) => open(f.cell(u(n), v0 + e)))))) continue;
          const next = rows.map((v) => f.cell(u(3), v));
          const wall = straight && !loose && next.every(rock);
          if (!wall && !(next.every(open) && (loose || rock(f.cell(u(3), v0 - 1))) && [0, 1].every((e) => open(f.cell(u(3), v0 + deep + e))))) continue;
          const cell = (n: number) => rows.map((v) => f.cell(u(n), v)).map(([i, k]) => ({ i, k }));
          const [i, k] = f.cell(u(0), v0 + deep);
          found.push({ side, block: [...cell(0), ...cell(1)], shaft: cell(2), stop: wall ? [] : cell(3), foot: { i, k, dir: (f.inward + 2) % 4 } });
        }
      }
  }
  if (!found.length) return false;
  const { block, shaft, stop, foot } = pick(rnd, found);
  const high = r.level * RISE + r.high;
  for (const q of block) perch(s, q.i, q.k, r.level + levels, high, r.id);
  // Masons built a buttress up to the vault. Under the sky a second rock stands there.
  for (const q of stop) solid ? set(p, q.i, q.k, VOID, 0, 0, 0, -1) : perch(s, q.i, q.k, r.level + levels, high, r.id);
  s.highs.push({ room: r.id, levels, top: block, shaft, foot });
  // Whoever wears plate kicks once and no more: every place throws one up in one spot.
  if (!s.highs.some((h) => h.pad)) {
    const [x, z] = [(foot.i + 0.5 - DX[foot.dir]!) * CELL, (foot.k + 0.5 - DZ[foot.dir]!) * CELL];
    const to = block[0]!;
    p.pads.push({ x, y: r.level * RISE, z, to: { x: (to.i + 0.5) * CELL, y: (r.level + levels) * RISE, z: (to.k + 0.5) * CELL }, over: Math.min(1.6, r.high - levels * RISE - 1.9), look: land.nature.caps ? 'cap' : 'vent' });
    s.highs.at(-1)!.pad = true;
  }
  return true;
}

/** Floor at a wall with a pit around it. */
export function isle(s: Site, r: RoomPlan): boolean {
  const { p, rnd, land } = s;
  if (Math.min(r.w, r.d) < 8) return false;
  const found: { side: number; u: number; v: number; left: number; right: number }[] = [];
  const rock = (q: readonly [number, number]): boolean => p.kind[q[1] * p.w + q[0]] === VOID;
  for (const side of [0, 1, 2, 3]) {
    if (land(r).nature.shore && side === p.sea) continue;
    const f = facing(r, side);
    // Three cells on one side where there is room: that is for whoever can dash in the air.
    for (const [left, right] of [[GAP.run, GAP.dash], [GAP.dash, GAP.run], [GAP.run, GAP.run]] as const)
      for (let u = left; u + 2 + right <= f.long; u++) {
        let v = 0;
        while (v < 3 && rock(f.cell(u, v))) v++;
        const wide = Array.from({ length: left + 2 + right }, (_, n) => u - left + n);
        if (v + 5 > f.deep || !wide.every((a) => [0, 1, 2, 3].every((e) => free(s, r, ...f.cell(a, v + e), 3))) || ![0, 1].every((n) => rock(f.cell(u + n, v - 1)))) continue;
        found.push({ side, u, v, left, right });
      }
  }
  if (!found.length) return false;
  const { side, u, v, left, right } = pick(rnd, found);
  const f = facing(r, side);
  const high = r.level * RISE + r.high;
  const [top, gap]: [Cell[], Cell[]] = [[], []];
  for (let a = u - left; a < u + 2 + right; a++)
    for (let e = 0; e <= GAP.run; e++) {
      const [i, k] = f.cell(a, v + e);
      if (e || a < u || a > u + 1) {
        set(p, i, k, PIT, r.level, 0, high, r.id);
        gap.push({ i, k });
      } else {
        perch(s, i, k, r.level, high, r.id);
        top.push({ i, k });
      }
    }
  const [i, k] = f.cell(u, v + GAP.run + 1);
  s.highs.push({ room: r.id, levels: 0, top, shaft: [], gap, foot: { i, k, dir: (f.inward + 2) % 4 } });
  if (land(r).pit === 'lava') glow(s, r);
  return true;
}

/** A stage of one level in the middle, with a ramp on two sides. */
export function dais({ p }: Site, r: RoomPlan): boolean {
  if (r.w < 8 || r.d < 8) return false;
  const [i0, k0] = [r.x + 3, r.z + 3];
  const [i1, k1] = [r.x + r.w - 4, r.z + r.d - 4];
  const high = r.level * RISE + r.high;
  for (let k = k0 - 1; k <= k1 + 1; k++) for (let i = i0 - 2; i <= i1 + 2; i++) if (p.kind[k * p.w + i] !== FLOOR || p.level[k * p.w + i] !== r.level) return false;
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) if (Math.min(i - i0, i1 - i) + Math.min(k - k0, k1 - k) > 0 || i1 - i0 < 3) set(p, i, k, FLOOR, r.level + 1, 0, high, r.id);
  const m = Math.floor((k0 + k1) / 2);
  for (let k = m; k <= m + 1; k++) {
    set(p, i0 - 1, k, RAMP, r.level, 0, high, r.id);
    set(p, i1 + 1, k, RAMP, r.level, 2, high, r.id);
  }
  return true;
}

/** A stepped temple, or a knoll: two levels, and stairs straight up from two sides. A vent at its back. */
export function temple(s: Site, r: RoomPlan): boolean {
  const { p, rnd } = s;
  if (r.w < 10 || r.d < 9) return false;
  const [i0, k0] = [r.x + Math.floor((r.w - 6) / 2) + 2, r.z + Math.floor((r.d - 4) / 2) + 1];
  for (let k = k0 - 1; k <= k0 + 2; k++) for (let i = i0 - 3; i <= i0 + 4; i++) if (p.kind[k * p.w + i] !== FLOOR || p.level[k * p.w + i] !== r.level) return false;
  const y = r.level * RISE;
  const high = y + r.high;
  for (let k = k0 - 1; k <= k0 + 2; k++)
    for (let i = i0 - 1; i <= i0 + 2; i++) {
      const core = i >= i0 && i <= i0 + 1 && k >= k0 && k <= k0 + 1;
      set(p, i, k, FLOOR, r.level + (core ? 2 : 1), 0, high, r.id);
    }
  for (const [a, dir] of [[i0 - 2, 0], [i0 + 3, 2]] as const)
    for (let k = k0; k <= k0 + 1; k++) {
      set(p, a, k, RAMP, r.level, dir, high, r.id);
      set(p, dir ? a - 1 : a + 1, k, RAMP, r.level + 1, dir, high, r.id);
    }
  const x = (i0 + 1) * CELL;
  const south = rnd() < 0.5;
  const z = (south ? k0 + 3.6 : k0 - 1.6) * CELL;
  const c = Math.floor(z / CELL) * p.w + Math.floor(x / CELL);
  if (p.kind[c] === FLOOR && p.level[c] === r.level) p.pads.push({ x, y, z, to: { x, y: y + 2 * RISE, z: (k0 + 1) * CELL }, over: 2, look: s.land(r).nature.caps ? 'cap' : 'vent' });
  return true;
}

/** The flat roof of a low house: one gets up by the stairs at its side, or thrown up from the street. */
export function house(s: Site, r: RoomPlan): boolean {
  const { p, rnd } = s;
  if (r.w < 9 || r.d < 9) return false;
  const [w, d] = [int(rnd, 2, 3), int(rnd, 2, 3)];
  const y = r.level * RISE;
  const high = y + r.high;
  for (let go = 0; go < 12; go++) {
    const [i0, k0] = [r.x + int(rnd, 2, r.w - w - 5), r.z + int(rnd, 2, r.d - d - 2)];
    const clear = (a: number, b: number, c: number, e: number) => {
      for (let k = b; k <= e; k++) for (let i = a; i <= c; i++) if (p.kind[k * p.w + i] !== FLOOR || p.level[k * p.w + i] !== r.level) return false;
      return true;
    };
    if (!clear(i0 - 1, k0 - 1, i0 + w + 3, k0 + d)) continue;
    for (let k = k0; k < k0 + d; k++) for (let i = i0; i < i0 + w; i++) set(p, i, k, FLOOR, r.level + 2, 0, high, r.id);
    // The stairs are one cell wide, along the front.
    set(p, i0 + w, k0, RAMP, r.level + 1, 2, high, r.id);
    set(p, i0 + w + 1, k0, RAMP, r.level, 2, high, r.id);
    const [x, z] = [(i0 + w / 2) * CELL, (k0 + d + 0.5) * CELL];
    p.pads.push({ x, y, z, to: { x, y: y + 2 * RISE, z: (k0 + d / 2) * CELL }, over: 2.4, look: 'vent' });
    // A tower without a stair, one or two cells away: from roof to roof.
    for (const far of rnd() < 0.5 ? [1, 2] : [2, 1])
      for (const [a, b, dir] of [[i0 - far - 2, k0, 0], [i0, k0 - far - 2, 1]] as const) {
        if (!clear(a - 1, b - 1, a + 2, b + 2) || !fits(r, LOFT)) continue;
        const top: Cell[] = [];
        for (let k2 = b; k2 < b + 2; k2++) for (let i2 = a; i2 < a + 2; i2++) {
          perch(s, i2, k2, r.level + LOFT, high, r.id);
          top.push({ i: i2, k: k2 });
        }
        // Between both walls it is as narrow as a shaft when they are one cell apart.
        const gap = [0, 1].flatMap((n) => Array.from({ length: far }, (_, m) => (dir ? { i: a + n, k: b + 2 + m } : { i: a + 2 + m, k: b + n })));
        s.highs.push({ room: r.id, levels: LOFT, top, shaft: far > 1 ? [] : gap, gap, foot: { i: dir ? a : a - 1, k: dir ? b - 1 : b, dir } });
        return true;
      }
    return true;
  }
  return false;
}

/** Climbing is something to meet early: so many metres from the start there is a high spot, if there is a hall. */
const EARLY = 88;
const away = ({ p }: Site, x: number, z: number): number => {
  const from = p.rooms[0]!;
  return Math.hypot(x - from.x - from.w / 2, z - from.z - from.d / 2) * CELL;
};
const met = (s: Site): boolean => s.highs.some((h) => h.levels >= LOFT && h.top.some((q) => away(s, q.i + 0.5, q.k + 0.5) < EARLY));
/** Whether any of the room is that near. */
const close = (s: Site, r: RoomPlan): boolean => {
  const { x, z, w, d } = s.p.rooms[0]!;
  const [a, b] = [x + w / 2, z + d / 2];
  return away(s, Math.max(r.x, Math.min(r.x + r.w, a)), Math.max(r.z, Math.min(r.z + r.d, b))) < EARLY;
};
/** The first high spot takes its place in a hall before anything else does. */
export function early(s: Site, r: RoomPlan): void {
  if (!met(s) && close(s, r)) carefully(s, r, () => loft(s, r, { soon: true }));
}
/** High spots, first one in every room that has place for it: one at least, or the place is dug once more. */
export function heights(s: Site, want = 2 + (s.p.tier > 5 ? 1 : 0)): boolean {
  const { p, rnd } = s;
  const rooms = p.rooms.filter((r) => r.kind === 'hall' || r.kind === 'ritual' || r.kind === 'side');
  for (let n = rooms.length - 1; n > 0; n--) {
    const m = Math.floor(rnd() * (n + 1));
    [rooms[n], rooms[m]] = [rooms[m]!, rooms[n]!];
  }
  // Where none of the first rooms has place for it at a wall, it stands a step away from one.
  for (const loose of [false, true]) for (const r of rooms) if (!met(s) && close(s, r)) carefully(s, r, () => loft(s, r, { soon: true, loose }));
  const count = (): number => s.highs.filter((h) => h.levels >= LOFT).length;
  for (let go = 0; go < want; go++) for (const r of rooms) if (count() < want) carefully(s, r, () => loft(s, r));
  return count() > 0;
}
