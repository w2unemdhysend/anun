import { lit } from '../maps/passage';
import { openAt, pitAt } from './ground';
import { carefully, court, hole, rift, terraces } from './levelCraft';
import { CELL, FLOOR, RISE, VOID, type Pillar, type RoomPlan } from './plan';
import { balcony, dais, early, house, isle, temple } from './shapes';
import { about, byDoor, crowded, evenAt, facing, flat, flatAt, inFlight, int, pick, set, spotIn, wallOf, type Site } from './site';

/** How thick and how high what stands in the way is, for size 1. High ones reach over every head. */
export const STANDS: Record<Pillar, { r: number; y: number }> = {
  column: { r: 0.92, y: 30 },
  trunk: { r: 0.72, y: 30 },
  boulder: { r: 1.25, y: 1.9 },
  stack: { r: 1.75, y: 9 },
  spire: { r: 1.25, y: 7 },
  obelisk: { r: 0.85, y: 7 },
  shroom: { r: 0.62, y: 30 },
  log: { r: 0.55, y: 0.95 },
  boiler: { r: 1.45, y: 4.2 },
};
/** What lies about between the pillars, by the kind of land. */
const BESIDE: Record<'halls' | 'woods' | 'city' | 'wilds', readonly Pillar[]> = { halls: [], woods: ['log', 'boulder'], city: ['boulder'], wilds: ['boulder', 'boulder'] };

/** Everything that stands in a room. Its floors and walls are there already. */
export function furnish(s: Site, r: RoomPlan): void {
  pillars(s, r);
  fires(s, r);
  if (s.land(r).kin === 'halls') alongWalls(s, r);
  nature(s, r);
  loot(s, r);
}

/** How many heights a room has. */
export function storeys(s: Site, r: RoomPlan): void {
  const { rnd } = s;
  const land = s.land(r);
  if (land.nature.shore) beach(s, r);
  if (r.kind === 'ritual') {
    const bare = [0, 1, 2, 3].filter((side) => !s.doors.get(r.id)!.some((g) => wallOf(g) === side) && !(land.nature.shore && side === s.p.sea));
    const side = pick(rnd, bare);
    // With doors on every side there is no wall for a gallery, but still a place that lies as high.
    if (side !== undefined) balcony(s, r, side);
    else if (!carefully(s, r, () => temple(s, r))) carefully(s, r, () => house(s, r));
  } else if (r.kind === 'hall') {
    early(s, r);
    const ways: Record<typeof land.kin, readonly [number, (s: Site, r: RoomPlan) => boolean][]> = {
      halls: [[0.3, rift], [0.22, terraces], [0.14, court], [0.1, dais], [0.1, hole], [0.14, isle]],
      woods: [[0.28, terraces], [0.24, temple], [0.22, rift], [0.08, hole], [0.12, isle]],
      city: land.rim === 'houses' ? [[0.44, house], [0.26, terraces], [0.1, court], [0.1, dais], [0.1, isle]] : [[0.3, terraces], [0.24, house], [0.2, dais], [0.16, court], [0.1, isle]],
      wilds: [[0.36, terraces], [0.3, rift], [0.12, hole], [0.14, isle]],
    };
    // Twice: a second try where the first did not fit.
    for (let go = 0; go < 3; go++) {
      let x = rnd();
      const what = ways[land.kin].find(([n]) => (x -= n) < 0)?.[1];
      if (!what) return;
      if (carefully(s, r, () => what(s, r))) return;
    }
  } else if (r.kind === 'boss' && land.kin === 'halls' && rnd() < 0.5) {
    // The master's hall is even in its middle, and a rift cuts off a piece at its rim.
    carefully(s, r, () => rim(s, r));
  }
}

/** Pits along the wall of a hall, away from its doors. */
function rim(s: Site, r: RoomPlan): boolean {
  const { p } = s;
  const doors = s.doors.get(r.id)!;
  const m = { i: r.x + r.w / 2, k: r.z + r.d / 2 };
  const far = Math.min(r.w, r.d) / 2;
  const cells: [number, number][] = [];
  for (let k = r.z; k < r.z + r.d; k++)
    for (let i = r.x; i < r.x + r.w; i++) {
      const [x, z] = [i + 0.5 - m.i, k + 0.5 - m.k];
      if (Math.hypot(x, z) < far - 1.6 || !flat(p, r, i, k)) continue;
      // Only on the side that lies opposite to the door.
      if (doors.some((g) => (g.i + 0.5 - m.i) * x + (g.k + 0.5 - m.k) * z > -0.35 * far * far)) continue;
      cells.push([i, k]);
    }
  if (cells.length < 4) return false;
  for (const [i, k] of cells) set(p, i, k, 3, r.level, 0, r.level * RISE + r.high, r.id);
  if (s.land(r).pit === 'lava') p.lamps.push({ kind: 'lava', x: (cells[cells.length >> 1]![0] + 0.5) * CELL, z: (cells[cells.length >> 1]![1] + 0.5) * CELL, y: r.level * RISE - p.deep + 2.4 });
  return true;
}

export function stand(s: Site, r: RoomPlan, kind: Pillar, x: number, z: number, size: number, turn: number): void {
  const { p } = s;
  const y = r.level * RISE;
  const t = STANDS[kind];
  p.decor.push({ kind, x, y, z, turn, size });
  if (kind !== 'log') p.posts.push({ x, z, r: t.r * size, y: y + t.y * (t.y > 20 ? 1 : size) });
  else for (const q of [-1.7, -0.6, 0.6, 1.7]) p.posts.push({ x: x + Math.cos(turn) * q * size, z: z - Math.sin(turn) * q * size, r: t.r * size, y: y + t.y * size });
}

function pillars(s: Site, r: RoomPlan): void {
  const { p, rnd } = s;
  const land = s.land(r);
  const y = r.level * RISE;
  if (land.order === 'rows') {
    // Where four cells of even floor meet, in two rows.
    const gap = r.kind === 'boss' ? 3 : pick(rnd, [2, 3]);
    const inset = r.kind === 'boss' ? 3 : 2;
    let left = r.kind === 'boss' ? 8 : land.pillars[1];
    if (r.kind === 'side') return;
    for (let k = inset; k <= r.d - inset; k += r.d - 2 * inset)
      for (let i = inset; i <= r.w - inset; i += gap) {
        const [a, b] = [r.x + i, r.z + k];
        if (left <= 0 || ![[0, 0], [-1, 0], [0, -1], [-1, -1]].every(([u, v]) => flat(p, r, a + u!, b + v!))) continue;
        const [x, z] = [a * CELL, b * CELL];
        if (byDoor(s, r, x, z, 6) || crowded(p, x, z, 1.6) || inFlight(p, x, z, 1.4)) continue;
        left--;
        // Some have broken long ago.
        if (land.pillar === 'column' && r.kind !== 'boss' && r.kind !== 'entry' && rnd() < (land.kin === 'city' ? 0.45 : 0.16)) {
          p.decor.push({ kind: 'stump', x, y, z, turn: rnd() * 6.28, size: 1 });
          p.posts.push({ x, z, r: 0.92, y: y + 1.5 });
        } else stand(s, r, land.pillar, x, z, 1, int(rnd, 0, 7) * (Math.PI / 4));
      }
    if (land.kin === 'halls') return;
  }
  // Whatever grew or fell there. In the middle of the master's ground there is room to run.
  const wild = land.order === 'wild';
  const share = (r.w * r.d) / 110;
  const list: Pillar[] = [];
  if (wild) for (let n = Math.round(int(rnd, land.pillars[0], land.pillars[1]) * share * (r.kind === 'boss' ? 0.55 : r.kind === 'side' ? 0.7 : 1)); n > 0; n--) list.push(land.pillar);
  for (let n = about(rnd, share * (wild ? 1.6 : 0.8)); n > 0 && BESIDE[land.kin].length; n--) list.push(pick(rnd, BESIDE[land.kin]));
  const m = { x: (r.x + r.w / 2) * CELL, z: (r.z + r.d / 2) * CELL };
  for (const kind of list)
    for (let go = 0; go < 14; go++) {
      const size = 0.8 + rnd() * 0.5;
      const reach = kind === 'log' ? 2.6 * size : STANDS[kind].r * size;
      const q = spotIn(s, r, 0, reach + 0.5);
      if (!q || byDoor(s, r, q.x, q.z, 7) || crowded(p, q.x, q.z, reach + 2.1) || inFlight(p, q.x, q.z, reach) || !evenAt(p, r, q.x, q.z, reach + 0.4)) continue;
      if (r.kind === 'boss' && Math.hypot(q.x - m.x, q.z - m.z) < Math.min(r.w, r.d) * CELL * 0.27) continue;
      if (r.kind === 'entry' && Math.hypot(q.x - m.x, q.z - m.z) < 5) continue;
      stand(s, r, kind, q.x, q.z, size, rnd() * 6.28);
      break;
    }
}

function fires(s: Site, r: RoomPlan): void {
  const { p, rnd } = s;
  const land = s.land(r);
  const y = r.level * RISE;
  const kind = land.lamp;
  const boss = r.kind === 'boss';
  const bowls = boss ? 4 : r.kind === 'side' ? 1 : r.kind === 'entry' ? 2 : Math.max(2, Math.round((r.w * r.d) / 34));
  const corner = (n: number, inset: number) => ({ x: (r.x + (n & 1 ? r.w - inset : inset)) * CELL, z: (r.z + (n & 2 ? r.d - inset : inset)) * CELL });
  for (let n = 0, go = 0; n < bowls && go < 60; go++) {
    const q = boss && go < 4 ? corner(go, land.lay.ragged ? 3.6 : 2.6) : spotIn(s, r, 1);
    if (!q || !flatAt(p, r, q.x, q.z)) continue;
    if ((!boss || go >= 4) && (byDoor(s, r, q.x, q.z, 5) || crowded(p, q.x, q.z, 2.4))) continue;
    if (inFlight(p, q.x, q.z, 0.6)) continue;
    if (p.lamps.some((l) => Math.hypot(l.x - q.x, l.z - q.z) < 7)) {
      if (go < 40) continue;
    }
    n++;
    if (kind === 'brazier') {
      p.decor.push({ kind: 'brazier', ...q, y, turn: rnd() * 6.28, size: boss ? 1.35 : 1.1 });
      p.lamps.push({ kind: 'brazier', x: q.x, y: y + (boss ? 1.5 : 1.25), z: q.z });
      p.posts.push({ x: q.x, z: q.z, r: 0.6, y: y + 1.1 });
    } else if (kind === 'lantern') {
      p.decor.push({ kind: 'lantern', ...q, y, turn: rnd() * 6.28, size: boss ? 1.2 : 1 });
      p.lamps.push({ kind: 'lantern', x: q.x, y: y + 2.15, z: q.z });
      p.posts.push({ x: q.x, z: q.z, r: 0.28, y: y + 2.4 });
    } else {
      p.decor.push({ kind, ...q, y, turn: rnd() * 6.28, size: boss ? 1.4 : 0.9 + rnd() * 0.4 });
      p.lamps.push({ kind, x: q.x, y: y + 1.1, z: q.z });
      p.posts.push({ x: q.x, z: q.z, r: 0.5, y: y + 0.9 });
    }
  }
}

/** Tombs and rubble, each at a face of the wall. */
function alongWalls(s: Site, r: RoomPlan): void {
  const { p, rnd } = s;
  const y = r.level * RISE;
  const faces = p.bays.filter((b) => b.room === r.id && b.kind === 'wall' && Math.abs(b.y - y) < 0.1);
  for (let n = r.kind === 'boss' ? 4 : int(rnd, 2, 5), go = 0; n > 0 && go < 24 && faces.length; go++) {
    const b = pick(rnd, faces);
    const tomb = rnd() < (s.land(r).id === 'crypts' ? 0.6 : 0.3) && r.kind !== 'boss' && s.land(r).id !== 'foundry' && b.wide > 2.4;
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    const far = tomb ? 1.75 : 0.9;
    const q = { x: b.x + nx * far, z: b.z + nz * far };
    if (!flatAt(p, r, q.x, q.z) || !openAt(p, q.x, y + 1, q.z, 0.8) || byDoor(s, r, q.x, q.z, 6) || crowded(p, q.x, q.z, tomb ? 2.6 : 1.8) || pitAt(p, q.x, q.z) < 2) continue;
    n--;
    if (!tomb) {
      p.decor.push({ kind: 'rubble', ...q, y, turn: rnd() * 6.28, size: 0.8 + rnd() * 0.6 });
      continue;
    }
    // Its head to the wall.
    p.decor.push({ kind: rnd() < 0.4 ? 'tomb2' : 'tomb', ...q, y, turn: b.turn, size: 1 });
    for (const t of [-0.75, 0.75]) p.posts.push({ x: q.x + nx * t, z: q.z + nz * t, r: 0.85, y: y + 1.1 });
  }
}

/** On bare walls, on both sides of doors first, then wherever it would be dark. */
export function torches({ p, land }: Site): void {
  const far = (x: number, z: number, d: number) => !p.lamps.some((l) => l.kind === 'torch' && Math.hypot(l.x - x, l.z - z) < d);
  const own = lit(p);
  const list = p.bays.filter((b) => b.kind === 'wall' && b.wide >= 1.7 && b.wide < 40 && !own.has(b));
  const lay = (b: (typeof list)[number]): void => {
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    b.kind = 'torch';
    p.lamps.push({ kind: 'torch', x: b.x + nx * 0.12, y: b.y + 2.55, z: b.z + nz * 0.12, turn: Math.atan2(nz, nx) });
  };
  for (const b of list) {
    const r = p.rooms[b.room];
    const from = r ? land(r).rim : null;
    if (from !== null && from !== 'wall' && from !== 'houses') continue;
    if (far(b.x, b.z, b.room < 0 ? 11 : r?.kind === 'side' ? 16 : 12.5)) lay(b);
  }
}

/** Water, brush, pods, wheels and everything else the ground does by itself. */
function nature(s: Site, r: RoomPlan): void {
  const { p, rnd, o } = s;
  const n = s.land(r).nature;
  const y = r.level * RISE;
  if (r.kind === 'entry' && !n.shore) return;
  const boss = r.kind === 'boss';
  const share = (r.w * r.d) / 100;
  const patch = (list: { x: number; z: number; r: number }[], many: number, a: number, b: number, even: boolean, apart: number, put: (q: { x: number; z: number; r: number }) => void) => {
    for (let left = many, go = 0; left > 0 && go < 40; go++) {
      const size = a + rnd() * (b - a);
      const q = spotIn(s, r, 1);
      if (!q || (even && !evenAt(p, r, q.x, q.z, size)) || byDoor(s, r, q.x, q.z, even ? size + 2.5 : 3)) continue;
      if (list.some((e) => Math.hypot(e.x - q.x, e.z - q.z) < e.r + size + apart)) continue;
      put({ ...q, r: size });
      left--;
    }
  };
  if (n.shore) shore(s, r);
  else if (n.flood && rnd() < n.flood) p.water.push({ x: (r.x + r.w / 2) * CELL, y, z: (r.z + r.d / 2) * CELL, r: 0, w: r.w * CELL, d: r.d * CELL });
  else if (n.pools) patch(p.water, about(rnd, n.pools * share), 2.6, 4.6, false, 0, (q) => p.water.push({ ...q, y, w: 0, d: 0 }));
  const clean = (q: { x: number; z: number; r: number }) => !p.posts.some((e) => Math.hypot(e.x - q.x, e.z - q.z) < q.r + e.r + 0.3);
  if (n.gears) patch(p.gears, about(rnd, n.gears * share), 3.6, boss ? 5.2 : 4.6, true, 1.5, (q) => clean(q) && p.gears.push({ ...q, y, spin: (rnd() < 0.5 ? -1 : 1) * (0.42 + rnd() * 0.3) }));
  if (n.steams) patch([], about(rnd, n.steams * share), 1.1, 1.1, true, 0, (q) => clean(q) && p.steams.push({ x: q.x, y, z: q.z, at: rnd() * 5 }));
  if (n.brush) patch(p.brush, about(rnd, n.brush * share), 1.8, 3.2, true, 0.6, (q) => p.brush.push({ ...q, y }));
  if (n.pods) patch(p.pods.map((q) => ({ ...q, r: 0.6 })), about(rnd, n.pods * share), 0.6, 0.6, true, 2.5, (q) => clean(q) && p.pods.push({ x: q.x, y, z: q.z }));
  if (n.low) patch(p.low, about(rnd, n.low * share), 4.5, 6.5, false, 2, (q) => p.low.push({ ...q, y }));
  if (n.caps)
    patch([], about(rnd, n.caps * share), 1.5, 1.5, true, 0, (q) => {
      // Over a part of the room to another even spot of it.
      for (let go = 0; go < 14; go++) {
        const to = spotIn(s, r, 1);
        const far = to ? Math.hypot(to.x - q.x, to.z - q.z) : 0;
        if (!to || far < 8 || far > 17 || crowded(p, to.x, to.z, 1.5) || !clean({ ...q, r: 1 }) || p.posts.some((e) => e.y > y + 3 && between(e, q, to) < e.r + 0.9)) continue;
        p.pads.push({ x: q.x, y, z: q.z, to: { x: to.x, y, z: to.z }, over: 3.6 + rnd() * 1.2, look: 'cap' });
        return;
      }
    });
  if (n.ice) patch([], boss ? 2 : about(rnd, n.ice * share), 2.6, n.ice > 1 ? 6 : 4.6, false, 0, (q) => p.ice.push(q));
  for (let m = Math.round(o.mods?.ice ?? 0); m > 0; m--) {
    const q = spotIn(s, r, 1);
    if (q) p.ice.push({ ...q, r: 2.6 + rnd() * 2 });
  }
}

/** How near a point comes to the straight line between two others. */
function between(e: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }): number {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.max(0, Math.min(1, ((e.x - a.x) * dx + (e.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a.x + dx * t - e.x, a.z + dz * t - e.z);
}

/** The sea lies on the same side of every room: three rows of it can be waded, behind them it is deep. */
function beach(s: Site, r: RoomPlan): void {
  const { p } = s;
  const f = facing(r, p.sea);
  const y = r.level * RISE;
  for (let u = 0; u < f.long; u++)
    for (let v = 1; v < 3; v++) {
      const [i, k] = f.cell(u, v);
      // The beach reaches into the water in a crooked line, but there is always a beach.
      if (p.kind[k * p.w + i] === VOID) set(p, i, k, FLOOR, r.level, 0, y + r.high, r.id);
    }
}
function shore({ p }: Site, r: RoomPlan): void {
  const f = facing(r, p.sea);
  const [a, b] = [f.spot(0, 0), f.spot(f.long, 3)];
  p.water.push({ x: (a.x + b.x) / 2, y: r.level * RISE, z: (a.z + b.z) / 2, r: 0, w: Math.abs(b.x - a.x), d: Math.abs(b.z - a.z) });
}

/** Urns stand together, barrels where something will come running. */
function loot(s: Site, r: RoomPlan): void {
  const { p, rnd, o } = s;
  const land = s.land(r);
  const y = r.level * RISE;
  for (let n = r.kind === 'side' ? 3 : int(rnd, 1, 3) + (land.open ? 1 : 0), go = 0; n > 0 && go < 20; go++) {
    const q = spotIn(s, r, 0);
    if (!q || byDoor(s, r, q.x, q.z, 4)) continue;
    n--;
    const look = pick(rnd, land.urns);
    for (let m = int(rnd, 2, 4); m > 0; m--) {
      const [x, z] = [q.x + (rnd() - 0.5) * 2.4, q.z + (rnd() - 0.5) * 2.4];
      if (openAt(p, x, y + 0.5, z, 0.3) && flatAt(p, r, x, z)) p.urns.push({ x, y, z, look });
    }
  }
  const barrels = (r.kind === 'hall' || r.kind === 'ritual' ? int(rnd, 1, 3) : r.kind === 'boss' ? 2 : 0) + Math.round((o.mods?.barrels ?? 0) * (r.kind === 'entry' ? 0 : 1));
  for (let n = barrels, go = 0; n > 0 && go < 30; go++) {
    const q = spotIn(s, r, 1);
    if (!q || byDoor(s, r, q.x, q.z, 4) || crowded(p, q.x, q.z, 1.6)) continue;
    p.barrels.push({ ...q, y });
    n--;
  }
}
