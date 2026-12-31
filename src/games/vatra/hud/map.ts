import { HEAVY, isBoss } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import { BiomeRegistry } from '../world/biomes/registry';
import { CELL, PIT, RAMP, VOID, type Place } from '../world/plan';

/** The map in the corner: lines of stone on nothing. It knows only where somebody has been. */

/** Cells around a hero that are seen at once, and how far a whole room is. */
const ROUND = 2;
/** The number of a room behind a secret wall, see world/plan.ts. */
const HIDDEN = -2;

/** Marks what is seen from here. True when something of it is new. */
export function explore(seen: Uint8Array, p: Place, x: number, z: number): boolean {
  const [i, k] = [Math.floor(x / CELL), Math.floor(z / CELL)];
  let fresh = false;
  // What lies behind a secret wall shows only to somebody who stands there.
  const inside = p.room[k * p.w + i] === HIDDEN;
  const mark = (a: number, b: number): void => {
    if (a < 0 || b < 0 || a >= p.w || b >= p.d) return;
    const c = b * p.w + a;
    if (seen[c] || p.kind[c] === VOID || (p.room[c] === HIDDEN && !inside)) return;
    seen[c] = 1;
    fresh = true;
  };
  for (let b = -ROUND; b <= ROUND; b++) for (let a = -ROUND; a <= ROUND; a++) if (a * a + b * b <= ROUND * ROUND + 1) mark(i + a, k + b);
  // Whoever is well inside of a room sees all of it.
  const r = p.rooms[p.room[k * p.w + i] ?? -1];
  if (r && r.w * r.d < p.w * p.d && i > r.x && k > r.z && i < r.x + r.w - 1 && k < r.z + r.d - 1) for (let b = r.z; b < r.z + r.d; b++) for (let a = r.x; a < r.x + r.w; a++) mark(a, b);
  return fresh;
}

/** The turn of the canvas with which `yaw` points to its top. */
export const turnOf = (yaw: number): number => -yaw - Math.PI / 2;

/** Pixels of a cell: as many as it gets on the canvas, so that lines stay lines. */
const PX = 12;
const SEATS = ['#e9dfc8', '#7fb6de', '#9bcf8e', '#d58fb0'] as const;

export class Chart {
  private readonly ground = document.createElement('canvas');
  private seen = new Uint8Array(0);
  /** What is on the picture already. A cell never changes, so each is drawn once. */
  private drawn = new Uint8Array(0);
  private place: Place | null = null;
  private stale = true;
  /** Secret walls that are open: their cells are stone no longer. */
  private open = 0;
  private wait = 0;

  /** Another place. The sanctuary is known from the start. */
  begin(p: Place, known: boolean): void {
    this.place = p;
    this.seen = new Uint8Array(p.w * p.d).fill(known ? 1 : 0);
    this.drawn = new Uint8Array(p.w * p.d);
    // This clears it as well.
    [this.ground.width, this.ground.height] = [p.w * PX, p.d * PX];
    this.stale = true;
    this.open = 0;
  }

  draw(canvas: HTMLCanvasElement | null, r: Realm, me: number, yaw: number, dt: number, ways: readonly { x: number; z: number }[]): void {
    const { place } = this;
    if (!canvas || !place) return;
    for (const h of r.heroes) if (!h.gone && explore(this.seen, place, h.x, h.z)) this.stale = true;
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.05;
    let open = 0;
    for (const q of place.secrets) if (place.kind[q.shut[0] ?? 0] !== VOID) open++;
    if (open !== this.open) {
      // The line of the wall goes away again.
      this.open = open;
      this.drawn.fill(0);
      this.ground.getContext('2d')?.clearRect(0, 0, this.ground.width, this.ground.height);
      this.stale = true;
    }
    if (this.stale) this.paint(place);
    const c = canvas.getContext('2d');
    const h = r.hero(me) ?? r.heroes[0];
    if (!c || !h) return;
    const size = canvas.width;
    const k = size / 160;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, size, size);
    c.translate(size / 2, size / 2);
    c.rotate(turnOf(yaw));
    const m = 1.55 * k;
    c.scale(m, m);
    c.translate(-h.x, -h.z);
    c.drawImage(this.ground, 0, 0, place.w * CELL, place.d * CELL);
    const dot = (x: number, z: number, d: number, fill: string): void => {
      c.fillStyle = fill;
      c.beginPath();
      c.arc(x, z, d, 0, Math.PI * 2);
      c.fill();
    };
    const known = (q: { x: number; z: number }): boolean => this.seen[Math.floor(q.z / CELL) * place.w + Math.floor(q.x / CELL)] === 1;
    for (const w of ways) if (known(w)) {
      c.strokeStyle = '#ffb657';
      c.lineWidth = 0.7;
      c.beginPath();
      c.arc(w.x, w.z, 1.9, 0, Math.PI * 2);
      c.stroke();
    }
    // A square stands on its point for everything one can lay a hand on.
    const gem = (q: { x: number; z: number }, d: number, fill: string): void => {
      if (!known(q)) return;
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(q.x, q.z - d);
      c.lineTo(q.x + d, q.z);
      c.lineTo(q.x, q.z + d);
      c.lineTo(q.x - d, q.z);
      c.fill();
    };
    if (r.shrine && r.shrine.state !== 'won' && r.shrine.state !== 'lost') gem(r.shrine, 2, '#e0604c');
    if (r.altar && !h.path) gem(r.altar, 2.2, '#ffe2a0');
    for (const f of r.foes) if (f.act !== 'sleep' && f.kind !== 'dummy' && known(f)) dot(f.x, f.z, isBoss(f.kind) ? 2.3 : f.elite || HEAVY.has(f.kind) ? 1.5 : 0.85, '#e0553c');
    for (const d of r.drops) if (d.kind === 'stone' || d.kind === 'chest') gem(d, d.kind === 'chest' ? 1.7 : 1.3, '#ffd789');
    for (const o of r.heroes) if (o !== h && !o.gone) dot(o.x, o.z, 1.3, SEATS[o.id % 4]!);
    // The own hero is a small arrow.
    c.translate(h.x, h.z);
    c.rotate(h.yaw);
    c.fillStyle = SEATS[0];
    c.beginPath();
    c.moveTo(2.5, 0);
    c.lineTo(-1.6, 1.6);
    c.lineTo(-0.7, 0);
    c.lineTo(-1.6, -1.6);
    c.fill();
  }

  private paint(p: Place): void {
    this.stale = false;
    const c = this.ground.getContext('2d');
    if (!c) return;
    const pit = BiomeRegistry[p.biome].pit === 'lava' ? 'rgb(214 84 36 / 0.3)' : 'rgb(108 148 196 / 0.2)';
    const { seen, drawn } = this;
    const at = (i: number, k: number): number => (i < 0 || k < 0 || i >= p.w || k >= p.d ? -1 : k * p.w + i);
    for (let k = 0; k < p.d; k++)
      for (let i = 0; i < p.w; i++) {
        const own = at(i, k);
        if (!seen[own] || drawn[own]) continue;
        drawn[own] = 1;
        const [x, y] = [i * PX, k * PX];
        const kind = p.kind[own];
        const up = p.level[own]!;
        c.fillStyle = kind === PIT ? pit : `rgb(214 204 182 / ${0.13 + 0.07 * Math.min(4, Math.max(0, up))})`;
        c.fillRect(x, y, PX, PX);
        if (kind === RAMP) {
          c.fillStyle = 'rgb(226 216 194 / 0.34)';
          const along = p.dir[own]! & 1;
          for (let q = 1; q < PX; q += 3) c.fillRect(x + (along ? 0 : q), y + (along ? q : 0), along ? PX : 1, along ? 1 : PX);
        }
        /** Bright where rock begins, faint where only the ground is higher or lower. */
        const edge = (n: number): string => {
          if (n < 0 || p.kind[n] === VOID || (p.room[n] === HIDDEN && p.room[own] !== HIDDEN)) return 'rgb(236 226 204 / 0.86)';
          if (p.kind[n] === PIT ? kind !== PIT : kind !== PIT && kind !== RAMP && p.kind[n] !== RAMP && p.level[n]! < up) return 'rgb(226 212 180 / 0.42)';
          return '';
        };
        for (const [n, ex, ey, w, d] of [[at(i, k - 1), x, y, PX, 1.5], [at(i, k + 1), x, y + PX - 1.5, PX, 1.5], [at(i - 1, k), x, y, 1.5, PX], [at(i + 1, k), x + PX - 1.5, y, 1.5, PX]] as const) {
          const ink = edge(n);
          if (!ink) continue;
          c.fillStyle = ink;
          c.fillRect(ex, ey, w, d);
        }
      }
  }
}
