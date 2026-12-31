import type { ClassId } from '../player/classes';
import { doomed } from '../player/parkourCombat';
import { FOES } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import { IDLE, type Foe, type FoeKind, type Hero, type Input } from '../realm/types';
import { DT, make } from './act';
import { hall } from './hall';

/** A simple hero who plays by itself: walks up, strikes, and gets out of most of what it can see coming. The same one for everybody it meets. */
export class Bot {
  private late = 0;
  private seed = 5;
  constructor(
    readonly far: number,
    /** How much of what comes it answers, and how many seconds it takes for that. */
    readonly wit = 0.7,
    readonly slow = 0.22,
    /** Whether it ends somebody who is broken with its hands. */
    readonly ends = false,
  ) {}
  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  private readonly seen = new Map<number, { t: number; heeds: boolean }>();
  play(r: Realm, h: Hero): Input {
    const foes = r.foes.filter((f) => f.hp > 0 && f.act !== 'sleep' && f.act !== 'dive');
    const at = foes.reduce<Foe | null>((b, f) => (!b || this.price(f, h) < this.price(b, h) ? f : b), null);
    const inp = IDLE({ x: (at ?? h).x, y: at ? at.y + at.h * 0.6 : 1, z: (at ?? h).z });
    if (at) {
      const [dx, dz] = [at.x - h.x, at.z - h.z];
      const d = Math.hypot(dx, dz) || 1;
      const far = this.far + at.r;
      const k = d > far ? 1 : d < far * 0.55 ? -0.7 : 0;
      // Around those who are strong in front.
      const side = d < far + 1.5 && FOES[at.kind].hp > 50 ? 0.6 : 0;
      [inp.x, inp.z] = [(dx / d) * k - (dz / d) * side, (dz / d) * k + (dx / d) * side];
      const on = d < far + 0.5 && at.y < h.y + 2.4;
      inp.primary = on;
      inp.heavy = on;
      inp.special = on;
      if (this.ends && doomed(r, h)) inp.use = true;
    }
    if (h.hp < h.max * 0.45 && h.flasks[0] >= 1 && h.heal <= 0) inp.flask = 0;
    this.away(r, h, inp);
    return inp;
  }
  private price(f: Foe, h: Hero): number {
    return Math.hypot(f.x - h.x, f.z - h.z) + (f.y > h.y + 2.4 ? 9 : 0) - (f.kind === 'censer' || f.act === 'daze' ? 4 : 0);
  }
  /** Out of the way of a blow it has seen for long enough. */
  private away(r: Realm, h: Hero, inp: Input): void {
    this.late = Math.max(0, this.late - DT);
    const now = new Set<number>();
    const notes = (id: number): boolean => {
      now.add(id);
      let q = this.seen.get(id);
      if (!q) this.seen.set(id, (q = { t: 0, heeds: this.rnd() < this.wit }));
      return (q.t += DT) > this.slow && q.heeds;
    };
    let roll: [number, number] | null = null;
    for (const f of r.foes) {
      if (f.act !== 'wind' && f.act !== 'dash') continue;
      const b = FOES[f.kind].blows[f.mode];
      // A rock on its way up: where it comes down is shown by its mark.
      if (!b) continue;
      const d = Math.hypot(f.x - h.x, f.z - h.z) || 1;
      const reach = b.mark === 'lane' || b.does === 'pounce' ? b.near + 1 : b.reach + 0.8;
      if (!b.dmg || b.does === 'wave' || b.does === 'lob' || b.does === 'shoot' || d > reach || !notes(f.id)) continue;
      const left = f.act === 'dash' ? (d - f.r - 1) / (b.fast ?? 13.5) : f.long - f.t + (b.does === 'dash' ? (d - f.r - 1) / (b.fast ?? 13.5) : 0);
      if (left > 0.16 || left < -0.1) continue;
      const [x, z] = [(h.x - f.x) / d, (h.z - f.z) / d];
      roll = b.mark === 'ring' || b.mark === 'arc' ? [x, z] : [-z, x];
    }
    for (const o of r.omens) {
      const d = Math.hypot(o.x - h.x, o.z - h.z) || 1;
      if (o.shape === 'spot') continue;
      if (o.shape === 'wave' || o.shape === 'line') {
        const gap = (o.shape === 'line' ? (h.x - o.x) * Math.cos(o.yaw) + (h.z - o.z) * Math.sin(o.yaw) : d) - (o.t - o.long) * o.fast;
        if (o.t > o.long && gap > 0 && gap < 2.4 && notes(1e6 + o.id)) inp.jump = true;
      } else if (d < o.r + 0.6 && notes(1e6 + o.id)) {
        [inp.x, inp.z] = [(h.x - o.x) / d, (h.z - o.z) / d];
        inp.primary = false;
        if (o.long - o.t < 0.25) roll = [inp.x, inp.z];
      }
    }
    for (const s of r.shots) {
      if (s.by >= 0) continue;
      const [dx, dz] = [h.x - s.x, h.z - s.z];
      const v = Math.hypot(s.vx, s.vz) || 1;
      const u = (dx * s.vx + dz * s.vz) / v;
      if (u < 0 || u / v > 0.22 || Math.abs(dx * s.vz - dz * s.vx) / v > 0.8 || !notes(-s.id)) continue;
      roll = [-s.vz / v, s.vx / v];
    }
    for (const id of [...this.seen.keys()]) if (!now.has(id)) this.seen.delete(id);
    if (!roll || this.late > 0) return;
    this.late = 0.5;
    Object.assign(inp, { roll: true, x: roll[0], z: roll[1] });
  }
}

export interface Duel {
  /** Seconds until all of them had fallen, `long` when they had not. */
  t: number;
  /** What it cost, in parts of the health of the hero, and the largest single piece of it. */
  lost: number;
  most: number;
  hits: number;
  left: number;
}
const FAR: Partial<Record<ClassId, number>> = { warrior: 1.7, reaper: 1.7, ranger: 8, warlock: 8, gravimancer: 7, artificer: 8 };
/** One pack against one hero, on even ground, until one of them is gone. The hero does not fall: what is taken from them is counted. */
export function duel(kinds: readonly FoeKind[], cls: ClassId, seed: number, o: { long?: number; hp?: number; dmg?: number; wit?: number; still?: boolean; ends?: boolean } = {}): Duel {
  const long = o.long ?? 60;
  const place = hall(14, 14);
  place.start = { x: 32, y: 0, z: 32 };
  const r = make(cls, place, { seed });
  const h = r.heroes[0]!;
  const max = h.max;
  const bot = new Bot(FAR[cls] ?? 2, o.wit ?? 0.7, 0.26, o.ends);
  kinds.forEach((kind, i) => {
    const a = seed * 1.7 + (i - kinds.length / 2) * 0.22;
    const f = Object.assign(r.spawn(kind, h.x + Math.cos(a) * (11 + (i % 2) * 1.2), 0, h.z + Math.sin(a) * (11 + (i % 2) * 1.2))!, { act: 'walk', rest: 0.3 + i * 0.1 });
    f.max = f.hp *= o.hp ?? 1;
    f.dmg *= o.dmg ?? 1;
  });
  let [lost, most, hits, t] = [0, 0, 0, 0];
  for (; t < long && r.foes.some((f) => f.hp > 0); t += DT) {
    h.hp = Math.max(h.hp, max * 0.3);
    r.level = 1;
    r.step(DT, { 0: o.still ? IDLE({ x: h.x + 3, y: 1, z: h.z }) : bot.play(r, h) });
    if (o.still) Object.assign(h, { x: 32, z: 32, vx: 0, vz: 0, y: 0, vy: 0, grounded: true, thrown: 0 });
    for (const n of r.take()) if (n.e === 'hurt') [lost, most, hits] = [lost + n.n / max, Math.max(most, n.n / max), hits + 1];
    h.hp = max;
    h.shield = 0;
  }
  return { t, lost, most, hits, left: r.foes.reduce((n, f) => n + Math.max(0, f.hp / f.max), 0) };
}
