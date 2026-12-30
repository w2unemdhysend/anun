import { CLASSES, FOES, SHOTS, ZONES, type ClassId, type FoeId, type Hero, type ShotId, type ZoneId } from '../types';

/**
 * The quick packets, byte by byte. Each one is useful alone: the clock, the fire and all heroes are in every packet, then comes as
 * much of the rest as there is room for. Places take two bytes each, about a millimetre.
 */

export const MOST_BYTES = 1100;
const MARK = 0xb7;
const PLACE = 900;
const TURN = Math.PI * 2;

/** Deeds that may get lost. */
export const SMALL = ['swing', 'cast', 'hurt', 'heal', 'burst'] as const;
export type Small = (typeof SMALL)[number];

type Seen = Pick<Hero, 'id' | 'cls' | 'x' | 'z' | 'face' | 'moving' | 'hp' | 'maxHp' | 'shield' | 'down' | 'revive' | 'wait' | 'waitMax' | 'swing' | 'cast' | 'hurt' | 'light' | 'orbs' | 'orbit' | 'orbitR' | 'aura' | 'gone' | 'kills' | 'dealt'>;
export interface HeroBits extends Seen {
  /** How often this one had to be set back. */
  back: number;
}
export interface ZoneBits {
  id: number;
  kind: ZoneId;
  by: number;
  x: number;
  z: number;
  full: number;
  face: number;
  wide: number;
  age: number;
  life: number;
  grow: number;
}
export interface ShotBits {
  id: number;
  kind: ShotId;
  by: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
}
export interface DeedBits {
  type: Small;
  hero: number;
  x: number;
  z: number;
  amount: number;
}
export interface HitBits {
  id: number;
  amount: number;
  crit: boolean;
}
export interface FoeBits {
  id: number;
  kind: FoeId;
  rank: number;
  elite: boolean;
  x: number;
  z: number;
  face: number;
  /** The share of the health that is left. */
  left: number;
  burning: boolean;
  slowed: boolean;
  stunned: boolean;
  /** It has struck a moment ago. */
  struck: boolean;
}
export interface Quick {
  n: number;
  t: number;
  /** The dead walk: nobody is choosing, and it is not over. */
  runs: boolean;
  fire: number;
  xp: number;
  need: number;
  lit: number[];
  heroes: HeroBits[];
  zones: ZoneBits[];
  shots: ShotBits[];
  spent: number[];
  deeds: DeedBits[];
  hits: HitBits[];
  foes: FoeBits[];
}

/** How many bytes each part takes. */
export const SIZE = { head: 29, hero: 30, zone: 14, shot: 12, spent: 2, deed: 7, hit: 4, foe: 9 };

/** Writes numbers one after another, each within what fits. */
class Pen {
  readonly view = new DataView(new ArrayBuffer(MOST_BYTES));
  at = 0;
  private fit(v: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, Math.round(v) || 0));
  }
  u8(v: number): void {
    this.view.setUint8(this.at++, this.fit(v, 0, 255));
  }
  u16(v: number): void {
    this.view.setUint16(this.at, this.fit(v, 0, 65535));
    this.at += 2;
  }
  f32(v: number): void {
    this.view.setFloat32(this.at, v);
    this.at += 4;
  }
  place(v: number): void {
    this.view.setInt16(this.at, this.fit(v * PLACE, -32768, 32767));
    this.at += 2;
  }
  angle(v: number): void {
    this.view.setUint8(this.at++, Math.round((v / TURN) * 256) & 255);
  }
}
/** Reads them again. A DataView throws at the end of the bytes, and `unpack` catches that. */
class Eye {
  at = 0;
  constructor(private readonly view: DataView) {}
  u8(): number {
    return this.view.getUint8(this.at++);
  }
  u16(): number {
    this.at += 2;
    return this.view.getUint16(this.at - 2);
  }
  f32(): number {
    this.at += 4;
    const v = this.view.getFloat32(this.at - 4);
    if (!Number.isFinite(v)) throw new RangeError('not a number');
    return v;
  }
  place(): number {
    this.at += 2;
    return this.view.getInt16(this.at - 2) / PLACE;
  }
  angle(): number {
    return (this.u8() / 256) * TURN;
  }
  /** One of a list. A packet that names something else is broken. */
  of<T>(list: readonly T[], i: number): T {
    const one = list[i];
    if (one === undefined) throw new RangeError('unknown');
    return one;
  }
}

const flag = (on: boolean, bit: number): number => (on ? 1 << bit : 0);

export function pack(q: Quick): ArrayBuffer {
  const p = new Pen();
  p.u8(MARK);
  p.u8(flag(q.runs, 0));
  p.view.setUint16(p.at, q.n & 65535);
  p.at += 2;
  p.f32(q.t);
  p.u16(q.fire * 65535);
  p.f32(q.xp);
  p.f32(q.need);
  for (let i = 0; i < 4; i++) p.u8((q.lit[i] ?? 0) >= 1 ? 255 : Math.min(254, (q.lit[i] ?? 0) * 255));
  for (const list of [q.heroes, q.zones, q.shots, q.spent, q.deeds, q.hits, q.foes]) p.u8(list.length);
  for (const h of q.heroes) {
    p.u8(h.id | (CLASSES.indexOf(h.cls) << 2) | flag(h.moving, 4) | flag(h.down, 5) | flag(h.gone, 6));
    p.place(h.x);
    p.place(h.z);
    p.angle(h.face);
    // A hero with a last spark of life is not dead.
    p.u16(h.hp > 0 ? Math.max(1, h.hp * 10) : 0);
    p.u16(h.maxHp * 10);
    p.u16(h.shield * 10);
    p.u8(h.revive * 255);
    p.u8(h.wait * 10);
    p.u8(h.waitMax * 10);
    p.u8(h.swing * 50);
    p.u8(h.cast * 20);
    p.u8(h.hurt * 50);
    p.u8(h.light * 10);
    p.u8(h.orbs);
    p.angle(h.orbit);
    p.u8(h.orbitR * 40);
    p.u8(h.aura * 20);
    p.u8(h.back);
    p.u16(h.kills);
    p.f32(h.dealt);
  }
  for (const zone of q.zones) {
    p.u16(zone.id);
    p.u8(ZONES.indexOf(zone.kind) | ((zone.by + 1) << 4));
    p.place(zone.x);
    p.place(zone.z);
    p.u16(zone.full * 100);
    p.angle(zone.face);
    p.u8((zone.wide / TURN) * 255);
    p.u8(zone.age * 40);
    p.u8(zone.life * 40);
    p.u8(zone.grow * 100);
  }
  for (const s of q.shots) {
    p.u16(s.id);
    p.u8(SHOTS.indexOf(s.kind) | ((s.by + 1) << 4));
    p.place(s.x);
    p.place(s.z);
    p.view.setUint16(p.at, Math.round((Math.atan2(s.vz, s.vx) / TURN) * 65536) & 65535);
    p.at += 2;
    p.u8(Math.hypot(s.vx, s.vz) * 10);
    p.u16(s.life * 1000);
  }
  for (const id of q.spent) p.u16(id);
  for (const d of q.deeds) {
    p.u8(SMALL.indexOf(d.type) | (d.hero << 4));
    p.place(d.x);
    p.place(d.z);
    p.u16(d.amount * 10);
  }
  for (const h of q.hits) {
    p.u16(h.id);
    p.u16(Math.min(32767, h.amount) | (h.crit ? 32768 : 0));
  }
  for (const f of q.foes) {
    p.u16(f.id);
    p.place(f.x);
    p.place(f.z);
    p.u8(FOES.indexOf(f.kind) | (f.rank << 3) | flag(f.elite, 5) | flag(f.burning, 6) | flag(f.slowed, 7));
    p.u8((Math.round((f.face / TURN) * 64) & 63) | flag(f.stunned, 6) | flag(f.struck, 7));
    p.u8(Math.max(1, f.left * 255));
  }
  return p.view.buffer.slice(0, p.at);
}

/** null for anything that is not one of these packets. */
export function unpack(bytes: ArrayBuffer): Quick | null {
  try {
    return read(new Eye(new DataView(bytes)));
  } catch {
    return null;
  }
}

function read(e: Eye): Quick | null {
  if (e.u8() !== MARK) return null;
  const runs = (e.u8() & 1) > 0;
  const n = e.u16();
  const [t, fire, xp, need] = [e.f32(), e.u16() / 65535, e.f32(), e.f32()];
  const lit = [0, 0, 0, 0].map(() => e.u8() / 255);
  const [heroes, zones, shots, spent, deeds, hits, foes] = Array.from({ length: 7 }, () => e.u8());
  if (t < 0 || heroes! > 4) return null;
  const list = <T>(count: number | undefined, one: () => T): T[] => Array.from({ length: count! }, one);
  return {
    n, t, runs, fire, xp, need, lit,
    heroes: list(heroes, () => heroOf(e)),
    zones: list(zones, () => zoneOf(e)),
    shots: list(shots, () => shotOf(e)),
    spent: list(spent, () => e.u16()),
    deeds: list(deeds, () => {
      const code = e.u8();
      return { type: e.of(SMALL, code & 15), hero: code >> 4, x: e.place(), z: e.place(), amount: e.u16() / 10 };
    }),
    hits: list(hits, () => {
      const [id, amount] = [e.u16(), e.u16()];
      return { id, amount: amount & 32767, crit: amount > 32767 };
    }),
    foes: list(foes, () => foeOf(e)),
  };
}

function heroOf(e: Eye): HeroBits {
  const bits = e.u8();
  const cls: ClassId = CLASSES[(bits >> 2) & 3];
  return {
    id: bits & 3, cls, moving: (bits & 16) > 0, down: (bits & 32) > 0, gone: (bits & 64) > 0,
    x: e.place(), z: e.place(), face: e.angle(), hp: e.u16() / 10, maxHp: e.u16() / 10, shield: e.u16() / 10, revive: e.u8() / 255,
    wait: e.u8() / 10, waitMax: e.u8() / 10, swing: long(e.u8(), 50), cast: long(e.u8(), 20), hurt: long(e.u8(), 50), light: e.u8() / 10,
    orbs: e.u8(), orbit: e.angle(), orbitR: e.u8() / 40, aura: e.u8() / 20, back: e.u8(), kills: e.u16(), dealt: e.f32(),
  };
}
/** The largest number a byte can hold means that it was long ago. */
const long = (v: number, per: number): number => (v === 255 ? 99 : v / per);

function zoneOf(e: Eye): ZoneBits {
  const id = e.u16();
  const code = e.u8();
  return { id, kind: e.of(ZONES, code & 15), by: (code >> 4) - 1, x: e.place(), z: e.place(), full: e.u16() / 100, face: e.angle(), wide: (e.u8() / 255) * TURN, age: e.u8() / 40, life: e.u8() / 40, grow: e.u8() / 100 };
}

function shotOf(e: Eye): ShotBits {
  const id = e.u16();
  const code = e.u8();
  const [x, z, angle, speed] = [e.place(), e.place(), (e.u16() / 65536) * TURN, e.u8() / 10];
  return { id, kind: e.of(SHOTS, code & 15), by: (code >> 4) - 1, x, z, vx: Math.cos(angle) * speed, vz: Math.sin(angle) * speed, life: e.u16() / 1000 };
}

function foeOf(e: Eye): FoeBits {
  const [id, x, z, bits, more, left] = [e.u16(), e.place(), e.place(), e.u8(), e.u8(), e.u8()];
  return {
    id, x, z, kind: e.of(FOES, bits & 7), rank: (bits >> 3) & 3, elite: (bits & 32) > 0, burning: (bits & 64) > 0, slowed: (bits & 128) > 0,
    face: ((more & 63) / 64) * TURN, stunned: (more & 64) > 0, struck: (more & 128) > 0, left: left / 255,
  };
}
