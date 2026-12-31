import { CLOTH, WINDOW } from '../stage/sheetPlan';
import { beyondAt, covered } from '../world/beyond';
import { BiomeRegistry } from '../world/biomes/registry';
import { luck } from '../world/chance';
import { cellAt, floorAt, wallAt } from '../world/ground';
import { grainAt, rockAt } from '../world/outline';
import { CELL, FLOOR, RISE, type Bay, type BayKind, type BiomeId, type Lift, type Place, type Post, type RoomPlan } from '../world/plan';
import type { Kit, Mason, Piece } from './plan';

/**
 * How the walls of a room are put together, from the floor to the vault: what stands along their foot, a cornice, windows and banners between thin
 * shafts, another cornice, and in the highest halls a gallery that nobody can reach. Every room chooses once for each kind of bay, and what lies
 * equally far from a door or from the ends of a wall gets the same: so both halves of a wall are alike. Some bays stay bare, or nothing would stand out.
 * Pure numbers, called by `settle` in ./plan.ts.
 */

/** From the floor: where the first cornice lies, and how high one is. */
const FIRST = 3.77;
const CORNICE = { long: 2, high: 0.46 } as const;
/** How far a wall has to go on above the upper windows for a second cornice, for a row of signs over it, and for a gallery. */
const [SECOND, ROW, GALLERY] = [0.75, 2.3, 3.95] as const;
/** So far a door lies behind the wall it is in, and how high its arches are. */
const [DOOR, OVER] = [0.65, 3.52] as const;

/** What may stand or hang in a bay. */
type Low = 'bare' | 'dado' | 'door' | 'bench' | 'spout' | 'shelves' | 'bones' | 'panels' | 'carving' | 'blank' | 'glass' | 'cloth' | 'sign' | 'pipes' | 'cogs' | 'hooks' | 'fire';
type High = 'bare' | 'glass' | 'twins' | 'tracery' | 'figure' | 'cloth' | 'sign' | 'carving' | 'fire' | 'hooks' | 'pipes' | 'cogs' | 'irons' | 'roots';
interface Walls {
  low: Partial<Record<BayKind, readonly Low[]>>;
  high: Partial<Record<BayKind, readonly High[]>>;
  /** Over the second cornice: where there is room for a gallery, and where there is less. */
  top: readonly High[];
  gallery: boolean;
}
const HALL: Walls = {
  low: { wall: ['dado', 'door', 'bench', 'panels', 'bare'], window: ['carving', 'blank', 'door', 'glass'], tapestry: ['cloth', 'cloth', 'sign', 'bench'], torch: ['dado', 'bare', 'bones'] },
  high: { window: ['glass', 'glass', 'twins', 'glass', 'tracery'], tapestry: ['cloth', 'figure', 'cloth', 'sign'], wall: ['bare', 'figure', 'sign', 'tracery', 'carving'] },
  top: ['sign', 'tracery'], gallery: true,
};
/** What each land with masonry has. The front rooms of the others are built like the land before them. */
export const WALLS: Partial<Record<BiomeId, Walls>> = {
  crypts: { ...HALL, low: { ...HALL.low, wall: ['shelves', 'dado', 'door', 'bench', 'spout', 'bones', 'panels'] } },
  catacombs: { ...HALL, low: { ...HALL.low, wall: ['shelves', 'bones', 'door', 'panels', 'shelves', 'bench'] }, high: { ...HALL.high, wall: ['bare', 'figure', 'roots', 'irons', 'carving'] } },
  nave: { ...HALL, low: { ...HALL.low, wall: ['panels', 'dado', 'spout', 'bench', 'door'] } },
  foundry: {
    low: { wall: ['pipes', 'cogs', 'hooks', 'spout', 'bare'], window: ['fire', 'pipes', 'cogs'], torch: ['bare', 'bones', 'bare'], tapestry: ['hooks', 'pipes', 'cogs'] },
    high: { window: ['fire', 'fire', 'pipes', 'fire', 'fire', 'hooks'], wall: ['hooks', 'bare', 'cogs', 'irons'], tapestry: ['hooks', 'cogs', 'pipes'] },
    top: ['pipes', 'cogs'], gallery: false,
  },
};
/** How wide each of them is, for whether it fits. */
const WIDE: Record<Low | High, number> = {
  bare: 0, dado: 2.4, door: 2.5, bench: 2.4, spout: 1.9, shelves: 2.5, bones: 1.6, panels: 1.9, carving: 3.2, blank: 1.5, glass: 1.5, cloth: 1.5, sign: 1.8, pipes: 2.7, cogs: 2.7, hooks: 2.5, fire: 2.45, twins: 3.4, tracery: 3.1, figure: 2.1, irons: 1.1, roots: 2.8,
};

/** A bay, how far it is counted from the door or from the nearer end of its wall, and what it leans on to its right. */
interface Held {
  b: Bay;
  q: number;
}

/** Bays that go on into each other are one wall. Each of them is counted from the door beside it, or from both ends. */
function wallsOf(p: Place, list: readonly Bay[]): Held[][] {
  const end = (b: Bay, s: number): [number, number] => [b.x + (Math.cos(b.turn) * b.wide * s) / 2, b.z - (Math.sin(b.turn) * b.wide * s) / 2];
  const left = new Set(list);
  const next = (b: Bay, s: 1 | -1): Bay | undefined => {
    const [x, z] = end(b, s);
    for (const o of left) {
      if (o === b || o.room !== b.room || Math.abs(o.y - b.y) > 0.1 || Math.cos(o.turn - b.turn) < 0.9) continue;
      const [u, v] = end(o, -s);
      if (Math.hypot(u - x, v - z) < 0.5) return o;
    }
    return undefined;
  };
  const doors = p.bays.filter((b) => b.kind === 'opening');
  const beside = (b: Bay, s: 1 | -1): boolean => {
    const [x, z] = end(b, s);
    return doors.some((d) => d.room === b.room && Math.hypot(d.x + Math.sin(d.turn) * DOOR - x, d.z + Math.cos(d.turn) * DOOR - z) < d.wide / 2 + 1.6);
  };
  const out: Held[][] = [];
  for (const first of list) {
    if (!left.has(first)) continue;
    left.delete(first);
    const wall = [first];
    for (const s of [1, -1] as const)
      for (let b = next(s > 0 ? wall.at(-1)! : wall[0]!, s); b; b = next(b, s)) {
        left.delete(b);
        if (s > 0) wall.push(b);
        else wall.unshift(b);
      }
    const n = wall.length;
    const [from, to] = [beside(wall[0]!, -1), beside(wall[n - 1]!, 1)];
    out.push(wall.map((b, j) => ({ b, q: from && !to ? j : to && !from ? n - 1 - j : Math.min(j, n - 1 - j) })));
  }
  return out;
}

/** All walls of all rooms of a place that somebody has built. Says which bays of the lower order are done. */
export function* dressWalls(p: Place, m: Mason, order: (zone: 0 | 1) => { up: readonly [Kit, Kit, number] | null; crown: readonly [Kit, Kit] | null }): Generator<void, Set<Bay>> {
  const done = new Set<Bay>();
  const landOf = (b: Bay): BiomeId => (b.zone ? p.from! : p.biome);
  for (const r of p.rooms) {
    const mine = (b: Bay): boolean => b.room === r.id && WALLS[landOf(b)] !== undefined;
    const low = p.bays.filter((b) => mine(b) && (b.kind === 'wall' || b.kind === 'window' || b.kind === 'tapestry' || b.kind === 'torch') && b.wide < 40);
    const high = p.upper.filter(mine);
    if (!low.length) continue;
    yield;
    const w = new Walling(p, m, r, WALLS[landOf(low[0]!)]!, high.length > 0);
    for (const wall of wallsOf(p, low)) for (const h of wall) {
      w.low(h);
      done.add(h.b);
    }
    for (const wall of wallsOf(p, high)) w.wall(wall, order(wall[0]!.b.zone));
    for (const b of p.bays) if (b.kind === 'opening' && mine(b)) w.over(b, high);
  }
  return done;
}

class Walling {
  private readonly own: (n: number) => number;
  /** What this room has in each kind of bay, in turns. */
  private readonly decks = new Map<string, readonly (Low | High)[]>();

  constructor(private readonly p: Place, private readonly m: Mason, r: RoomPlan, private readonly has: Walls, private readonly lofty: boolean) {
    // A room that two places have in common looks the same in both of them.
    const [x, z] = [(r.x + r.w / 2) * CELL, (r.z + r.d / 2) * CELL];
    const g = grainAt(p, Math.floor(x / CELL), Math.floor(z / CELL));
    this.own = (n) => luck(Math.round((x - g.x) * 2), Math.round((z - g.z) * 2), g.seed + 4000 + n);
  }

  /** Three of what may be there, one of them often nothing, dealt anew for every room. */
  private deck<T extends Low | High>(name: string, all: readonly T[], n: number, many = 3): readonly T[] {
    let d = this.decks.get(name) as readonly T[] | undefined;
    if (!d) {
      const at = Math.floor(this.own(n) * all.length);
      // Neighbours in the list, so that nothing comes twice as long as there is something else.
      const list = Array.from({ length: Math.min(many, all.length) }, (_, i) => all[(at + i * (1 + Math.floor(this.own(n + 1) * 2))) % all.length]!);
      this.decks.set(name, (d = [...new Set(list)]));
    }
    return d;
  }
  private put(b: Bay, kit: Kit, t: number, y: number, more: Partial<Piece> = {}): void {
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    this.m.add({ kit, x: b.x + nz * t, y, z: b.z - nx * t, turn: b.turn, zone: b.zone, foot: b.y, ...(y > b.y + 3.6 ? { up: 1 as const } : {}), ...more });
  }
  /** What keeps people from walking through what stands out of a wall. */
  private stop(b: Bay, wide: number, out: number, high: number): void {
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    const n = Math.ceil(wide / 0.7);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5 - n / 2) * (wide / n);
      this.m.post(b.x + nx * (out - 0.34) + nz * t, b.z + nz * (out - 0.34) - nx * t, 0.34, b.y + high);
    }
  }
  /** Nobody has to squeeze past it, and it has even ground before it. */
  private stands(b: Bay, out: number): boolean {
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    return this.m.roomy(b.x + nx * 0.1, b.z + nz * 0.1, out, b.turn) && [-1, 1].every((s) => Math.abs(floorAt(this.p, b.x + nx * 0.8 + nz * s, b.z + nz * 0.8 - nx * s) - b.y) < 0.2);
  }

  /* ------------------------------------------------------------ up to four metres */

  low({ b, q }: Held): void {
    const all = this.has.low[b.kind];
    if (!all) return;
    const deck = this.deck(`low ${b.kind}`, all, b.kind.length * 10, b.kind === 'wall' ? 3 : 2);
    let what: Low = deck[q % deck.length]!;
    // Where one climbs, and before a wall that hides something, nothing is in the way.
    const { p } = this;
    const near = (o: { x: number; z: number }, d: number): boolean => Math.hypot(o.x - b.x, o.z - b.z) < b.wide / 2 + d;
    if (p.cues.some((o) => o.kind !== 'light' && near(o, 1.3)) || p.lifts.some((o) => near(o, 1.4)) || p.secrets.some((o) => near(o, 2))) return;
    // Every third piece of plain wall has nothing.
    if (b.kind === 'wall' && (q + Math.floor(this.own(9) * 3)) % 3 === 0) what = 'bare';
    if (what === 'glass' && this.lofty) what = 'carving';
    if (!this.m.bare(b, WIDE[what]) || !this.lay(b, what)) {
      const less = (['sign', 'blank'] as const)[Math.floor(this.own(7) * 2)]!;
      if (b.kind !== 'wall' && b.kind !== 'torch' && this.has.gallery && this.m.bare(b, WIDE[less])) this.lay(b, less);
    }
  }
  private lay(b: Bay, what: Low): boolean {
    const { m } = this;
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    switch (what) {
      case 'bare':
        return true;
      case 'dado': {
        const n = Math.floor((b.wide - 0.4) / 2);
        for (let i = 0; i < n; i++) this.put(b, 'dado', (i + 0.5 - n / 2) * 2, b.y - 0.02);
        return n > 0;
      }
      case 'door':
        this.put(b, 'stonedoor', 0, b.y - 0.02, { foot: b.y });
        this.stop(b, 2.2, 0.4, 3.3);
        return true;
      case 'bench':
        if (!this.stands(b, 0.6)) return false;
        this.put(b, 'bench', 0, b.y - 0.02);
        this.stop(b, 2.1, 0.62, 0.48);
        // Over it a sign, so that one knows why somebody sat there.
        if (this.own(11) < 0.6) this.put(b, 'roundel', 0, b.y + 2.3, { sx: 0.86, sy: 0.86, sz: 0.86 });
        return true;
      case 'spout':
        // Water once came out of its mouth.
        if (!this.stands(b, 0.8)) return false;
        this.put(b, 'spout', 0, b.y - 0.02);
        this.stop(b, 1.6, 0.84, 0.72);
        return true;
      case 'shelves':
        if (!this.stands(b, 0.6)) return false;
        this.put(b, 'ossuary', 0, b.y - 0.02);
        this.stop(b, 2.2, 0.52, 2.5);
        return true;
      case 'bones': {
        const g = this.own(13);
        this.m.add({ kit: 'bones', x: b.x + nx * 0.72 + nz * (g - 0.5), y: b.y - 0.02, z: b.z + nz * 0.72 - nx * (g - 0.5), turn: b.turn + (g - 0.5) * 1.2, zone: b.zone });
        return true;
      }
      case 'carving':
        this.put(b, 'carving', 0, b.y + 0.1);
        return true;
      case 'blank':
        this.put(b, 'window', 0, b.y);
        return true;
      case 'sign':
        this.put(b, 'roundel', 0, b.y + 2.1);
        return true;
      case 'hooks':
        this.put(b, 'hooks', 0, b.y + 0.9);
        return true;
      case 'fire':
        this.put(b, 'furnace', 0, b.y + 0.12);
        this.stop(b, 2.2, 0.42, 3.4);
        return true;
      case 'pipes':
      case 'cogs':
        m.hangOn(b, what);
        return true;
      default:
        // Panels, glass and cloth have pictures of their own.
        return m.painted(b, what, this.lofty ? FIRST - 0.08 : Infinity);
    }
  }

  /* ------------------------------------------------------------ above that */

  /** A cornice as long as the bay, and a little more, so that there is no gap in the corners of a round room. */
  private cornice(b: Bay, y: number, more: Partial<Piece> = {}): void {
    const long = b.wide + 0.06;
    const n = Math.max(1, Math.round(long / CORNICE.long));
    for (let i = 0; i < n; i++) this.put(b, 'cornice', ((i + 0.5) * long) / n - long / 2, y, { sx: long / n / CORNICE.long, ...more });
  }
  wall(list: readonly Held[], { up, crown }: { up: readonly [Kit, Kit, number] | null; crown: readonly [Kit, Kit] | null }): void {
    for (const { b, q } of list) {
      const floor = b.y - 4.2;
      const at: Bay = { ...b, y: floor };
      this.cornice(at, floor + FIRST);
      const all = this.has.high[b.kind];
      if (all) {
        const deck = this.deck(`high ${b.kind}`, all, 40 + b.kind.length * 3, b.kind === 'wall' ? 2 : 1);
        let what = deck[q % deck.length]!;
        const room = b.top - b.y;
        // What does not fit makes way for something narrower, but not on every wall.
        if (!this.fits(b, what, room)) what = b.kind === 'wall' ? 'bare' : this.fits(b, 'glass', room) && b.kind === 'window' && this.has.gallery ? 'glass' : this.fits(b, 'sign', room) && this.has.gallery ? 'sign' : 'bare';
        this.raise(at, what, b.y, room, q);
      }
      // Whatever goes on above the windows.
      const over = b.high - b.top;
      if (over < SECOND || b.top - b.y < 4) continue;
      // So high up there is nothing any more for whoever looks down from above.
      this.cornice(at, b.top + 0.06, { up: 2 });
      const y = b.top + 0.06 + CORNICE.high;
      if (this.has.gallery && over > GALLERY && b.wide > 2.5) {
        const n = Math.max(1, Math.round(b.wide / 4));
        for (let i = 0; i < n; i++) this.put(at, 'triforium', ((i + 0.5) * b.wide) / n - b.wide / 2, y, { sx: b.wide / n / 4, up: 2 });
      } else if (over > ROW) {
        const [what] = this.deck('top', this.has.top, 70, 1);
        if (what && q % 2 === 0 && this.fits(b, what, over - 0.6)) this.raise(at, what, y, over - 0.6, q, { up: 2 });
      }
    }
    // Thin shafts between them, from the cornice up to the vault. A narrow bay has none on its side.
    if (!up) return;
    for (let i = 1; i < list.length; i++) {
      const [a, b] = [list[i - 1]!.b, list[i]!.b];
      if (Math.min(a.wide, b.wide) < 2.6) continue;
      const turn = Math.atan2(Math.sin(a.turn) + Math.sin(b.turn), Math.cos(a.turn) + Math.cos(b.turn));
      const [x, z] = [b.x - (Math.cos(b.turn) * b.wide) / 2, b.z + (Math.sin(b.turn) * b.wide) / 2];
      if (!this.m.free(x, z, 1.3)) continue;
      const floor = b.y - 4.2;
      this.m.shafts({ x: x - Math.sin(turn) * 0.03, y: floor + FIRST + CORNICE.high - 0.06, z: z - Math.cos(turn) * 0.03, turn, zone: b.zone, foot: floor }, Math.min(a.high, b.high), up[1], up[2], crown?.[1]);
    }
  }
  private fits(b: Bay, what: High, room: number): boolean {
    if (what === 'bare') return true;
    const least: Partial<Record<High, number>> = { figure: 4.05, fire: 3.4, twins: 3.1, tracery: 2.6, irons: 3.4, carving: 3.35, roots: 2.6, pipes: 2.9, cogs: 2.9, hooks: 2.4, cloth: 2.6, sign: 2 };
    return this.m.bare(b, WIDE[what] + 0.35) && room > (least[what] ?? 2.5);
  }
  /** `at` has the height of the floor, so that everything knows what it goes up and down with. `y`: where this order begins, `room`: metres above that. */
  private raise(at: Bay, what: High, y: number, room: number, q: number, more: Partial<Piece> = {}): void {
    switch (what) {
      case 'bare':
        return;
      case 'glass':
      case 'twins': {
        const two = what === 'twins';
        const wide = WINDOW.wide + 2 * WINDOW.frame;
        const s = Math.min(1.24, (room - 0.12) / (WINDOW.high + 0.34), (at.wide - 0.5) / (two ? wide * 2 : wide));
        if (s < 0.55) return;
        // In the middle of what is there.
        const low = y + Math.max(0.08, (room - (WINDOW.high + 0.34) * s) / 2);
        // The windows of one room belong together: two pictures in turns.
        const cell = (Math.floor(this.own(21) * 8) + (q & 1) * 3) % 8;
        for (const t of two ? [-1, 1] : [0]) for (const kit of ['glass', 'lancet'] as const) this.put(at, kit, (t * wide * s) / 2, low, { sx: s, sy: s, sz: s, cell: kit === 'glass' ? cell : 0 });
        return;
      }
      case 'cloth': {
        // Longer than those below, for one sees them from far away.
        const s = Math.min(1.25, (at.wide - 0.5) / (CLOTH.wide + 0.6));
        const long = Math.min(room - 0.3, CLOTH.high * 1.34);
        const cell = Math.floor(this.own(23) * 8) % 8;
        const pair = at.wide > 3.4 && this.own(24) < 0.4;
        const w = pair ? Math.min(s, 0.95) : s;
        for (const t of pair ? [-1, 1] : [0]) {
          this.put(at, 'rod', t * 0.78, y + room - 0.2, { sx: w, sy: w, sz: 1, cell });
          this.put(at, 'banner', t * 0.78, y + room - 0.2, { sx: w, sy: long / CLOTH.high, sz: 1, cell });
        }
        return;
      }
      case 'figure': {
        const low = y + Math.max(0, (room - 4.15) / 2);
        this.put(at, 'blind', 0, low - 0.02, more);
        const who = (['keeper', 'mourner', 'warden'] as const)[(Math.floor(this.own(25) * 3) + (q >> 1)) % 3]!;
        const [nx, nz] = [Math.sin(at.turn), Math.cos(at.turn)];
        this.m.add({ kit: who, x: at.x + nx * 0.1, y: low + 0.6, z: at.z + nz * 0.1, turn: at.turn, zone: at.zone, foot: at.y, up: more.up ?? 1 });
        return;
      }
      case 'sign':
        this.put(at, 'roundel', 0, y + room / 2, { ...more, ...(room < 3 ? { sx: Math.min(1, room / 2.1), sy: Math.min(1, room / 2.1), sz: 1 } : { sx: 1.12, sy: 1.12, sz: 1 }) });
        return;
      case 'tracery':
        this.put(at, 'tracery', 0, y + 0.05, { sy: Math.min(1.12, (room - 0.2) / 3.5), ...more });
        return;
      case 'carving':
        this.put(at, 'carvingup', 0, y + Math.max(0.1, (room - 3.3) / 2));
        return;
      case 'fire':
        this.put(at, 'furnace', 0, y + Math.max(0.15, (room - 3.6) / 2));
        return;
      case 'hooks':
        this.put(at, 'hooks', 0, y + Math.max(0, (room - 2.5) * 0.7));
        return;
      case 'irons':
        this.put(at, 'irons', 0, y - 0.1);
        return;
      case 'roots':
        this.put(at, 'roots', 0, y + room, { sy: Math.min(1.25, (room - 0.2) / 2.8) });
        return;
      default:
        this.put(at, what, 0, y + 0.1, more);
    }
  }
  /**
   * Over a door the way behind it is still open up to its own low vault: a wall closes that, the cornice goes on over it, and somebody stands there
   * looking down at whoever leaves. Where an arch has fallen nothing of it is left.
   */
  over(d: Bay, high: readonly Bay[]): void {
    const { p } = this;
    const [nx, nz] = [Math.sin(d.turn), Math.cos(d.turn)];
    const gate = p.gates.some((g) => Math.hypot((g.i + 0.5) * CELL - d.x, (g.k + 0.5) * CELL - d.z) < 6);
    const behind = cellAt(p, d.x - nx * 1.4, d.z - nz * 1.4);
    if (behind < 0 || !(gate || this.m.whole.has(d))) return;
    const room = p.rooms.find((r) => r.id === d.room)!;
    const roof = room.level * RISE + room.high;
    const top = Math.min(p.high[behind]! + 1.9, roof + 0.8);
    const up = 2 as const;
    // Behind a great gate it stands farther back.
    const off = gate ? -0.75 : 0;
    if (top - d.y > OVER + 0.6) for (const q of courses(d.x + nx * (off + (gate ? 0.25 : 0.5)), d.y + OVER, d.z + nz * (off + (gate ? 0.25 : 0.5)), d.turn, d.wide + 1.3, top - d.y - OVER)) this.m.add({ ...q, zone: d.zone, foot: d.y, up });
    const b = high.find((o) => Math.cos(o.turn - d.turn) > 0.99 && Math.hypot(o.x - d.x, o.z - d.z) < d.wide / 2 + o.wide / 2 + 2);
    if (!b || gate) return;
    const floor = b.y - 4.2;
    const at: Bay = { ...d, x: d.x + nx * (DOOR - 0.1), z: d.z + nz * (DOOR - 0.1), y: floor, wide: d.wide + 1.24 };
    if (b.top - b.y < 3.9 || wallAt(p, at.x, at.z) <= 0) return;
    this.cornice(at, floor + FIRST, { up });
    this.raise(at, this.has.gallery ? 'figure' : 'cogs', b.y, b.top - b.y, 0, { up });
    if (at.wide > 6 && this.has.gallery) for (const s of [-1, 1]) this.put(at, 'roundel', s * 2.35, b.y + 2, { sx: 0.95, sy: 0.95, sz: 1, up });
    if (b.high - b.top > SECOND) this.cornice(at, b.top + 0.06, { up });
  }
}

/** A piece of masonry whose face goes through (x, y, z), from there on upwards: how wide and how high it is does not matter. */
export function courses(x: number, y: number, z: number, turn: number, wide: number, high: number): Pick<Piece, 'kit' | 'x' | 'y' | 'z' | 'turn' | 'sx' | 'sy'>[] {
  const [n, m] = [Math.max(1, Math.round(wide / 2)), Math.max(1, Math.round(high))];
  return Array.from({ length: n * m }, (_, i) => {
    const t = ((i % n) + 0.5 - n / 2) * (wide / n);
    return { kit: 'tympan', x: x + Math.cos(turn) * t, y: y + (Math.floor(i / n) * high) / m, z: z - Math.sin(turn) * t, turn, sx: wide / n / 2, sy: high / m };
  });
}

/** The foot of the crane that a chain hangs from, see stage/rigging.ts: nobody walks through it. */
export function craneAt(l: Lift): Post {
  const [dx, dz] = [l.to.x - l.x, l.to.z - l.z];
  const d = Math.hypot(dx, dz) || 1;
  const [ux, uz] = [dx / d, dz / d];
  return { x: l.x + ux * 1.14 + uz * 0.54, z: l.z + uz * 1.14 - ux * 0.54, r: 0.13, y: l.to.y + 1.7 };
}

/* ------------------------------------------------------------ rock instead of walls */

/** What is found along bare rock, by turns. The last ones to work there have left irons in it. */
const ROCK: Partial<Record<BiomeId, readonly ('crystals' | 'roots' | 'irons')[]>> = {
  fungal: ['crystals', 'roots', 'crystals', 'roots', 'irons'], glacier: ['crystals', 'irons', 'crystals'], coast: ['roots', 'irons'], dunes: ['irons', 'roots'],
  crypts: ['roots', 'irons'], catacombs: ['roots', 'irons', 'roots'], nave: ['roots', 'irons'],
};
/** How high a wall has to be for them. */
const NEEDS = { crystals: 0, roots: 5.6, irons: 4.4 } as const;
/** What grows and hangs along the rims of caves, and under cliffs. */
export function dressRims(p: Place, m: Mason): void {
  for (const r of p.rooms) {
    const zone: 0 | 1 = p.from && p.zone[cellAt(p, (r.x + r.w / 2) * CELL, (r.z + r.d / 2) * CELL)] ? 1 : 0;
    const land = BiomeRegistry[zone ? p.from! : p.biome];
    const kinds = ROCK[land.id];
    if (!kinds || r.kind === 'entry') continue;
    const most = land.id === 'fungal' ? 7 : 5;
    const c = (n: number): number => luck(r.x * 7 + r.id, r.z * 5 + n, p.seed + 1700);
    const spots: { x: number; z: number }[] = [];
    for (let n = 0, many = 0; n < 60 && many < most; n++) {
      let [x, z] = [(r.x + c(n * 3) * r.w) * CELL, (r.z + c(n * 3 + 1) * r.d) * CELL];
      const cell = cellAt(p, x, z);
      if (cell < 0 || p.room[cell] !== r.id || p.kind[cell] !== FLOOR) continue;
      const [gx, gz] = [wallAt(p, x + 0.6, z) - wallAt(p, x - 0.6, z), wallAt(p, x, z + 0.6) - wallAt(p, x, z - 0.6)];
      const long = Math.hypot(gx, gz);
      const far = wallAt(p, x, z);
      if (long < 0.5 || far <= 0 || far > 3) continue;
      const [nx, nz] = [gx / long, gz / long];
      [x, z] = [x - nx * far, z - nz * far];
      const y = floorAt(p, x + nx * 0.9, z + nz * 0.9);
      const turn = Math.atan2(gx, gz);
      if (!Number.isFinite(y) || spots.some((q) => Math.hypot(q.x - x, q.z - z) < 5)) continue;
      const near = (q: { x: number; z: number }, d: number): boolean => Math.hypot(q.x - x, q.z - z) < d;
      if (p.cues.some((q) => near(q, 3)) || p.lifts.some((q) => near(q, 3)) || p.pads.some((q) => near(q, 3.4)) || p.secrets.some((q) => near(q, 4))) continue;
      const front = cellAt(p, x + nx * 0.6, z + nz * 0.6);
      if (front < 0 || !rockAt(p, front, x + nx * 0.6, z + nz * 0.6)) continue;
      const kind = kinds[many % kinds.length]!;
      const tall = covered(p, front) ? p.high[front]! - y : beyondAt(p, x - nx * 1.8, z - nz * 1.8) - y;
      if (!(tall > NEEDS[kind]) && kind !== 'crystals') continue;
      const s = 0.62 + c(n * 3 + 2) * 0.5;
      // Roots come out of the vault, or over the edge of a cliff.
      if (kind === 'irons') m.add({ kit: 'irons', x: x + nx * 0.06, y: y + 0.5, z: z + nz * 0.06, turn, zone, foot: y, sz: 1.3 });
      else if (kind === 'roots') m.add({ kit: 'roots', x: x + nx * 0.12, y: y + tall + (covered(p, front) ? 0.5 : 0.1), z: z + nz * 0.12, turn, zone, foot: y, sx: 1.3, sy: 1.5, sz: 1.6 });
      else {
        if (!m.roomy(x + nx * 0.3, z + nz * 0.3, 0.8 * s, turn) || !p.urns.every((q) => !near(q, 1.8)) || !p.decor.every((q) => !near(q, 2))) continue;
        m.add({ kit: 'crystals', x: x + nx * 0.25, y: y - 0.05, z: z + nz * 0.25, turn, zone, sx: s, sy: s, sz: s });
        m.post(x + nx * 0.25, z + nz * 0.25, 0.85 * s, y + 2 * s);
      }
      spots.push({ x, z });
      many++;
    }
  }
}
