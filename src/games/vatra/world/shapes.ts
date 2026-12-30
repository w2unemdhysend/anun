import { CELL, FLOOR, PIT, RAMP, RISE, VOID, type RoomPlan } from './plan';
import { glow } from './levelCraft';
import { facing, int, set, type Site } from './site';

/** What gives a room more than one storey. */

/** A gallery of three metres along a wall, a ramp up to it, a pit in front, and vents that throw one up and across. */
export function balcony(s: Site, r: RoomPlan, side: number): void {
  const { p, rnd } = s;
  const land = s.land(r);
  const mirror = rnd() < 0.5;
  const f = facing(r, side);
  const at = (u: number, v: number) => f.cell(mirror ? f.long - 1 - u : u, v);
  const down = mirror ? f.along : (f.along + 2) % 4;
  const y = r.level * RISE;
  const high = y + r.high;
  // One free cell at the foot, two of ramp, the rest is the gallery. In built rooms, cells the corners took away stay rock.
  for (let u = 0; u < f.long - 1; u++)
    for (let v = 0; v < 2; v++) {
      const [i, k] = at(u, v);
      if (p.kind[k * p.w + i] === VOID && !land.lay.ragged) continue;
      const step = f.long - 2 - u;
      if (step < 2) set(p, i, k, RAMP, r.level + step, down, high, r.id);
      else set(p, i, k, FLOOR, r.level + 2, 0, high, r.id);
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
  const mid = (f.long - 3) / 2;
  if (dug && land.pit === 'lava') glow(s, r);
  const look = land.nature.caps ? 'cap' : 'vent';
  p.pads.push({ ...spot(mid - 0.5, 3), y, to: { ...spot(mid - 0.5, 1), y: y + 2 * RISE }, over: 1.6, look });
  const back = Math.min(f.deep - 1.2, 9.8);
  const [bi, bk] = [Math.floor(spot(f.long / 2 + 0.5, back).x / CELL), Math.floor(spot(f.long / 2 + 0.5, back).z / CELL)];
  if (p.kind[bk * p.w + bi] === FLOOR && p.level[bk * p.w + bi] === r.level && p.room[bk * p.w + bi] === r.id) p.pads.push({ ...spot(f.long / 2 + 0.5, back), y, to: { ...spot(mid + 1, 1), y: y + 2 * RISE }, over: 2.6, look });
  const urn = land.urns[0]!;
  p.urns.push({ ...spot(1.5, 0.7), y: y + 2 * RISE, look: urn }, { ...spot(1.9, 1.1), y: y + 2 * RISE, look: urn });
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
    return true;
  }
  return false;
}
