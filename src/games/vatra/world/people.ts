import { HEAVY, LETTER, letterOf } from '../realm/kinds';
import { CELL, FLOOR, RISE, type RoomPlan } from './plan';
import { int, pick, spotIn, type Site } from './site';

/** Who waits in the rooms, and what else is to be found there. */
export function people(s: Site, r: RoomPlan): void {
  const { p, rnd, o } = s;
  if (r.kind === 'entry' || r.kind === 'boss' || r.kind === 'haven') return;
  const land = s.land(r);
  const doors = s.doors.get(r.id)!;
  const y = r.level * RISE;
  const many = o.mods?.packs ?? 1;
  const packs = r.kind === 'side' ? 1 : Math.round((r.kind === 'ritual' ? 3 : 2) + (o.tier > 5 ? 1 : 0) + (r.w * r.d > 120 ? 1 : 0));
  const crowd = land.crowd.slice(0, Math.min(land.crowd.length, 4 + o.tier));
  const common = [...new Set(land.crowd[0]! + land.crowd[1]!)].filter((l) => l !== 'm' && !HEAVY.has(LETTER[l]!));
  // Up on the gallery stands whoever strikes from afar here, or can come down from it.
  const above = ['a', 'i', 'w', 'v'].find((l) => land.crowd.some((c) => c.includes(l))) ?? 'a';
  for (let n = 0, go = 0; n < packs && go < 60; go++) {
    const q = spotIn(s, r, 1);
    if (!q || doors.some((g) => Math.hypot((g.i + 0.5) * CELL - q.x, (g.k + 0.5) * CELL - q.z) < 9)) continue;
    if (p.packs.some((e) => e.room === r.id && Math.hypot(e.x - q.x, e.z - q.z) < 7) || (p.keeper && Math.hypot(p.keeper.x - q.x, p.keeper.z - q.z) < 5)) continue;
    const elite = r.kind === 'side' || rnd() < 0.1 + 0.02 * o.tier + (o.mods?.elites ?? 0);
    const kinds = [...pick(rnd, crowd)];
    for (let more = Math.round(kinds.length * (many - 1) + o.tier / 4); more > 0; more--) kinds.push(pick(rnd, common));
    if (elite) kinds.unshift(letterOf(pick(rnd, land.keepers)));
    p.packs.push({ ...q, y, room: r.id, kinds, elite });
    n++;
  }
  if (r.kind !== 'ritual') return;
  // The gallery.
  for (let k = r.z; k < r.z + r.d; k++)
    for (let i = r.x; i < r.x + r.w; i++) {
      const c = k * p.w + i;
      if (p.kind[c] !== FLOOR || p.level[c] !== r.level + 2 || p.packs.some((e) => e.room === r.id && e.y > y + 1) || rnd() < 0.7) continue;
      p.packs.push({ x: (i + 0.5) * CELL, y: y + 2 * RISE, z: (k + 0.5) * CELL, room: r.id, kinds: Array.from({ length: o.tier > 4 ? 3 : 2 }, () => above), elite: false });
    }
}

/** A shrine beside the way, and the keeper of the middle of it. */
export function wonders(s: Site, mid: RoomPlan): void {
  const { p, rnd } = s;
  const free = (r: RoomPlan, far: number) => {
    for (let go = 0; go < 30; go++) {
      const q = spotIn(s, r, 1, 1);
      if (q && !p.posts.some((e) => Math.hypot(e.x - q.x, e.z - q.z) < e.r + far) && ![...p.pads, ...p.urns, ...p.barrels].some((e) => Math.hypot(e.x - q.x, e.z - q.z) < 2.6)) return { ...q, y: r.level * RISE };
    }
    return null;
  };
  const beside = p.rooms.filter((r) => r.kind === 'side');
  const r = beside.length ? pick(rnd, beside) : pick(rnd, p.rooms.filter((q) => q.kind === 'hall' && q.id > 0));
  if (r) {
    p.shrine = free(r, 2);
    if (p.shrine) {
      p.decor.push({ kind: 'shrine', ...p.shrine, turn: int(rnd, 0, 3) * (Math.PI / 2), size: 1 });
      p.posts.push({ x: p.shrine.x, z: p.shrine.z, r: 0.55, y: p.shrine.y + 2.1 });
    }
  }
  p.keeper = free(mid, 1.6);
}
