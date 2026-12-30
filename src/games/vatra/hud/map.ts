import { HEAVY, isBoss } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import { BiomeRegistry } from '../world/biomes/registry';
import { CELL, PIT, RAMP, VOID, type Place } from '../world/plan';

/** The map in the corner. It knows only where somebody has been. */

/** Cells around a hero that are seen at once, and how far a whole room is. */
const ROUND = 2;

/** Marks what is seen from here. True when something of it is new. */
export function explore(seen: Uint8Array, p: Place, x: number, z: number): boolean {
  const [i, k] = [Math.floor(x / CELL), Math.floor(z / CELL)];
  let fresh = false;
  const mark = (a: number, b: number): void => {
    if (a < 0 || b < 0 || a >= p.w || b >= p.d) return;
    const c = b * p.w + a;
    if (seen[c] || p.kind[c] === VOID) return;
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

const PX = 7;
const SEATS = ['#e9dfc8', '#7fb6de', '#9bcf8e', '#d58fb0'] as const;

export class Chart {
  private readonly ground = document.createElement('canvas');
  private seen = new Uint8Array(0);
  private place: Place | null = null;
  private stale = true;
  private wait = 0;

  /** Another place. The sanctuary is known from the start. */
  begin(p: Place, known: boolean): void {
    this.place = p;
    this.seen = new Uint8Array(p.w * p.d).fill(known ? 1 : 0);
    [this.ground.width, this.ground.height] = [p.w * PX, p.d * PX];
    this.stale = true;
  }

  draw(canvas: HTMLCanvasElement | null, r: Realm, me: number, yaw: number, dt: number, ways: readonly { x: number; z: number }[]): void {
    const { place } = this;
    if (!canvas || !place) return;
    for (const h of r.heroes) if (!h.gone && explore(this.seen, place, h.x, h.z)) this.stale = true;
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.05;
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
      c.strokeStyle = '#ffb24a';
      c.lineWidth = 0.8;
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
    if (r.shrine && r.shrine.state !== 'won' && r.shrine.state !== 'lost') gem(r.shrine, 2, '#c4453a');
    if (r.altar && !h.path) gem(r.altar, 2.2, '#ffe2a0');
    for (const f of r.foes) if (f.act !== 'sleep' && f.kind !== 'dummy' && known(f)) dot(f.x, f.z, isBoss(f.kind) ? 2.4 : f.elite || HEAVY.has(f.kind) ? 1.5 : 0.9, '#d2452c');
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
    c.clearRect(0, 0, this.ground.width, this.ground.height);
    const pit = BiomeRegistry[p.biome].pit === 'lava' ? 'rgb(120 44 18 / 0.75)' : 'rgb(24 34 58 / 0.75)';
    const solid = (i: number, k: number): boolean => i < 0 || k < 0 || i >= p.w || k >= p.d || p.kind[k * p.w + i] === VOID;
    for (let k = 0; k < p.d; k++)
      for (let i = 0; i < p.w; i++) {
        const at = k * p.w + i;
        if (!this.seen[at]) continue;
        const kind = p.kind[at];
        const up = p.level[at]!;
        c.fillStyle = kind === PIT ? pit : `rgb(${72 + up * 26} ${68 + up * 24} ${60 + up * 20} / ${kind === RAMP ? 0.62 : 0.8})`;
        c.fillRect(i * PX, k * PX, PX + 0.4, PX + 0.4);
        if (kind === RAMP) {
          c.fillStyle = 'rgb(20 18 15 / 0.5)';
          const along = p.dir[at]! & 1;
          for (let q = 1; q < PX; q += 2) c.fillRect(i * PX + (along ? 0 : q), k * PX + (along ? q : 0), along ? PX : 1, along ? 1 : PX);
        }
        c.fillStyle = 'rgb(233 223 200 / 0.62)';
        if (solid(i, k - 1)) c.fillRect(i * PX, k * PX, PX, 1);
        if (solid(i, k + 1)) c.fillRect(i * PX, (k + 1) * PX - 1, PX, 1);
        if (solid(i - 1, k)) c.fillRect(i * PX, k * PX, 1, PX);
        if (solid(i + 1, k)) c.fillRect((i + 1) * PX - 1, k * PX, 1, PX);
      }
  }
}
