import { PATH_IDS, type PathId } from '../classes/paths';
import { AILS, ailsOf, type Ail } from '../combat/ails';
import { AFFIXES, type Affix } from '../enemies/champions';
import { CLASSES, isClass } from '../player/classes';
import { ROLL } from '../player/moves';
import { ELEMENTS, type Element } from '../player/weave';
import { WEIGHTS } from '../player/weight';
import { isBoss, KINDS } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import type { Foe, FoeAct, FoeKind, Hero, Phase } from '../realm/types';
import type { Spot } from '../world/plan';

/** The small packets that go out many times a second. Only the newest one counts, so one that is lost hurts nobody. */

/** A packet over the open net should not be larger than this. */
export const MOST = 1100;
/** Whoever is farther away from a guest than this is of no interest there. */
const FAR = 46;
/** Metres are sent in steps of a 64th, a whole turn in 256 steps. */
const FINE = 64;
const ACTS: readonly FoeAct[] = ['sleep', 'walk', 'wind', 'hit', 'rest', 'dash', 'rise', 'dive', 'daze', 'climb'];
const PHASES: readonly Phase[] = ['haven', 'seek', 'boss', 'won', 'lost'];
const { min, max, round, hypot, PI } = Math;
const share = (v: number): number => round(min(1, max(0, v)) * 255);
const turn = (a: number): number => round((a / (2 * PI)) * 256) & 255;
const angle = (n: number): number => (n / 256) * 2 * PI - (n > 127 ? 2 * PI : 0);

class Pen {
  readonly v = new DataView(new ArrayBuffer(MOST));
  at = 0;
  u8 = (n: number): void => void this.v.setUint8(this.at++, max(0, min(255, n)));
  i8 = (n: number): void => void this.v.setInt8(this.at++, max(-127, min(127, round(n))));
  u16 = (n: number): void => void (this.v.setUint16(this.at, max(0, min(65535, round(n)))), (this.at += 2));
  u32 = (n: number): void => void (this.v.setUint32(this.at, n >>> 0), (this.at += 4));
  m = (n: number): void => void (this.v.setInt16(this.at, max(-32767, min(32767, round(n * FINE)))), (this.at += 2));
  f = (n: number): void => void (this.v.setFloat32(this.at, n), (this.at += 4));
  spot = (q: Spot): void => (this.m(q.x), this.m(q.y), this.m(q.z));
  get bytes(): ArrayBuffer {
    return this.v.buffer.slice(0, this.at) as ArrayBuffer;
  }
}
class Eye {
  at = 0;
  constructor(readonly v: DataView) {}
  u8 = (): number => this.v.getUint8(this.at++);
  i8 = (): number => this.v.getInt8(this.at++);
  u16 = (): number => ((this.at += 2), this.v.getUint16(this.at - 2));
  u32 = (): number => ((this.at += 4), this.v.getUint32(this.at - 4));
  m = (): number => ((this.at += 2), this.v.getInt16(this.at - 2) / FINE);
  f = (): number => ((this.at += 4), this.v.getFloat32(this.at - 4));
  spot = (): Spot => ({ x: this.m(), y: this.m(), z: this.m() });
}

const packWeave = (w: readonly Element[]): number => w.reduce((n, el, i) => n | ((ELEMENTS.indexOf(el) + 1) << (i * 3)), 0);
const readWeave = (n: number): Element[] => [0, 1, 2].map((i) => ELEMENTS[((n >> (i * 3)) & 7) - 1]).filter((el) => el !== undefined);

/**
 * What a hero does with hands and feet, in one byte: comes down, slides, has the sure blow, climbs, dashes, ends somebody. The last two bits
 * are its weight. When something begins, and where, is told by the news; this says for how long it goes on.
 */
export const DOES = { plunge: 1, slide: 2, flow: 4, climb: 8, dash: 16, finish: 32 } as const;
const packDoes = ({ m, dress }: Hero): number =>
  (m.plunge !== null ? DOES.plunge : 0) | (m.slide > 0 ? DOES.slide : 0) | (m.flow > 0 ? DOES.flow : 0) | (m.climb ? DOES.climb : 0) | (m.dash > 0 ? DOES.dash : 0) | (m.finish ? DOES.finish : 0) | (WEIGHTS.indexOf(dress.weight) << 6);

/* ------------------------------------------------------------ a hero, as its own player sees it */

export interface Me extends Spot {
  round: number;
  /** How often the host has set this hero down somewhere. What was sent before the last time is void. */
  warp: number;
  n: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  aim: Spot;
  grounded: boolean;
  sprinting: boolean;
  roll: number;
  safe: number;
  dx: number;
  dz: number;
  weave: Element[];
  does: number;
}
const ME = 1;
const ME_LONG = 34;
export function packMe(h: Hero, round8: number, warp: number, n: number): ArrayBuffer {
  const p = new Pen();
  p.u8(ME);
  p.u8(round8 & 255);
  p.u8(warp & 255);
  p.u8((h.grounded ? 1 : 0) | (h.sprinting ? 2 : 0));
  p.f(n);
  p.spot(h);
  for (const v of [h.vx, h.vy, h.vz]) p.m(v);
  p.u8(turn(h.yaw));
  p.spot(h.aim);
  p.u8(share(h.m.roll / ROLL));
  p.u8(h.m.safe * 100);
  p.i8(h.m.dx * 127);
  p.i8(h.m.dz * 127);
  p.u16(packWeave(h.weave));
  p.u8(packDoes(h));
  return p.bytes;
}
export function readMe(bytes: ArrayBuffer): Me | null {
  if (bytes.byteLength !== ME_LONG) return null;
  const e = new Eye(new DataView(bytes));
  if (e.u8() !== ME) return null;
  const [round8, warp, flags, n] = [e.u8(), e.u8(), e.u8(), e.f()];
  if (!Number.isFinite(n)) return null;
  const at = e.spot();
  const [vx, vy, vz] = [e.m(), e.m(), e.m()];
  const yaw = angle(e.u8());
  const aim = e.spot();
  // Nobody is safe for longer than a leap takes, whatever a guest says.
  return { round: round8, warp, n, ...at, vx, vy, vz, yaw, aim, grounded: !!(flags & 1), sprinting: !!(flags & 2), roll: (e.u8() / 255) * ROLL, safe: min(1, e.u8() / 100), dx: e.i8() / 127, dz: e.i8() / 127, weave: readWeave(e.u16()), does: e.u8() };
}

/* ------------------------------------------------------------ everybody else, as the host sees them */

export interface HeroNow extends Spot {
  seat: number;
  cls: Hero['cls'];
  grounded: boolean;
  sprinting: boolean;
  down: boolean;
  /** How far a friend is with raising this hero. */
  raise: number;
  gone: boolean;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  max: number;
  shield: number;
  roll: number;
  dx: number;
  dz: number;
  weave: Element[];
  aim: Spot;
  path: PathId | null;
  gauge: number;
  /** The gift works, a beam stands. */
  gifted: boolean;
  ray: boolean;
  does: number;
}
export interface FoeNow extends Spot {
  id: number;
  kind: FoeKind;
  elite: boolean;
  affix: Affix | null;
  keeper: boolean;
  broken: boolean;
  /** How full the stagger is. */
  jar: number;
  ails: Ail[];
  burning: boolean;
  stun: boolean;
  thrown: boolean;
  /** A shield in front of it is up, somebody has laid a shield on it, somebody has roused it. */
  guard: boolean;
  veil: boolean;
  haste: boolean;
  act: FoeAct;
  mode: number;
  yaw: number;
  hp: number;
  t: number;
  long: number;
}
export interface KegNow extends Spot {
  id: number;
  fuse: number;
}
export interface Now {
  round: number;
  n: number;
  time: number;
  level: number;
  xp: number;
  portals: number;
  phase: Phase;
  heroes: HeroNow[];
  foes: FoeNow[];
  kegs: KegNow[];
}
const NOW = 2;
const FOE = 17;
/**
 * What somebody of the dead is and has, in 32 bits: kind 6, act 4, blow 3, affix 3, ails 5, and nine flags. Sixty-four kinds,
 * sixteen acts and eight blows have room in it.
 */
const FLAGS = ['keeper', 'elite', 'broken', 'burning', 'stun', 'thrown', 'guard', 'veil', 'haste'] as const;
const FLAG = 21;
export function packNow(r: Realm, round8: number, n: number, eye: Spot): ArrayBuffer {
  const p = new Pen();
  p.u8(NOW);
  p.u8(round8 & 255);
  p.f(n);
  p.f(r.time);
  p.u8(r.level);
  p.u8(share(r.share));
  p.u8(r.portals);
  p.u8(PHASES.indexOf(r.phase));
  p.u8(r.heroes.length);
  for (const h of r.heroes) {
    p.u8(h.id | (CLASSES.indexOf(h.cls) << 4));
    p.u8((h.grounded ? 1 : 0) | (h.sprinting ? 2 : 0) | (h.down ? 4 : 0) | (h.gone ? 8 : 0) | (h.gift > 0 ? 16 : 0) | (h.ray > 0 ? 32 : 0));
    p.spot(h);
    for (const v of [h.vx, h.vy, h.vz]) p.i8(v * 4);
    p.u8(turn(h.yaw));
    p.u16(Math.ceil(h.hp));
    p.u16(h.max);
    p.u8(h.shield);
    p.u8(share(h.m.roll / ROLL));
    p.i8(h.m.dx * 127);
    p.i8(h.m.dz * 127);
    p.u16(packWeave(h.weave));
    p.spot(h.aim);
    p.u8(h.path ? PATH_IDS.indexOf(h.path) + 1 : 0);
    p.u8(share(h.gauge));
    p.u8(packDoes(h));
    if (h.down) p.u8(share(h.raise));
  }
  const kegs = r.barrels.filter((b) => b.fuse >= 0 || hypot(b.vx, b.vy, b.vz) > 0.05).slice(0, 8);
  p.u8(kegs.length);
  for (const b of kegs) {
    p.u16(b.id);
    p.spot(b);
    p.u8(b.fuse < 0 ? 255 : min(254, b.fuse * 100));
  }
  const far = (f: Foe): number => (f.x - eye.x) ** 2 + (f.z - eye.z) ** 2;
  const awake = r.foes.filter((f) => f.act !== 'sleep' && f.hp > 0 && (far(f) < FAR * FAR || isBoss(f.kind))).sort((a, b) => far(a) - far(b));
  for (const f of awake.slice(0, Math.floor((MOST - p.at) / FOE))) {
    p.u16(f.id);
    let is = KINDS.indexOf(f.kind) | (ACTS.indexOf(f.act) << 6) | (f.mode << 10) | ((f.affix ? AFFIXES.indexOf(f.affix) + 1 : 0) << 13);
    for (const k of ailsOf(f.ail)) is |= 1 << (16 + AILS.indexOf(k));
    FLAGS.forEach((k, i) => (is |= +f[k] > 0 ? 1 << (FLAG + i) : 0));
    p.u32(is);
    p.spot(f);
    p.u8(turn(f.yaw));
    p.u8(max(1, share(f.hp / f.max)));
    p.u8(share(f.long ? f.t / f.long : 0));
    p.u8(f.long * 50);
    p.u8(share(f.jar));
  }
  return p.bytes;
}
export function readNow(bytes: ArrayBuffer): Now | null {
  if (bytes.byteLength < 20 || bytes.byteLength > MOST) return null;
  const e = new Eye(new DataView(bytes));
  try {
    if (e.u8() !== NOW) return null;
    const now: Now = { round: e.u8(), n: e.f(), time: e.f(), level: max(1, e.u8()), xp: e.u8() / 255, portals: e.u8(), phase: PHASES[e.u8()] ?? 'seek', heroes: [], foes: [], kegs: [] };
    if (!Number.isFinite(now.n) || !Number.isFinite(now.time)) return null;
    for (let i = e.u8(); i > 0; i--) {
      const who = e.u8();
      const flags = e.u8();
      const at = e.spot();
      const cls = CLASSES[who >> 4];
      const h: HeroNow = { seat: who & 15, cls: isClass(cls) ? cls : 'warrior', grounded: !!(flags & 1), sprinting: !!(flags & 2), down: !!(flags & 4), raise: 0, gone: !!(flags & 8), ...at, vx: e.i8() / 4, vy: e.i8() / 4, vz: e.i8() / 4, yaw: angle(e.u8()), hp: e.u16(), max: e.u16(), shield: e.u8(), roll: (e.u8() / 255) * ROLL, dx: e.i8() / 127, dz: e.i8() / 127, weave: readWeave(e.u16()), aim: e.spot(), path: PATH_IDS[e.u8() - 1] ?? null, gauge: e.u8() / 255, gifted: !!(flags & 16), ray: !!(flags & 32), does: e.u8() };
      if (h.down) h.raise = e.u8() / 255;
      now.heroes.push(h);
    }
    for (let i = e.u8(); i > 0; i--) {
      const [id, at, fuse] = [e.u16(), e.spot(), e.u8()];
      now.kegs.push({ id, ...at, fuse: fuse === 255 ? -1 : fuse / 100 });
    }
    while (e.at + FOE <= bytes.byteLength) {
      const [id, is] = [e.u16(), e.u32()];
      const on = (k: (typeof FLAGS)[number]): boolean => !!((is >>> (FLAG + FLAGS.indexOf(k))) & 1);
      const at = e.spot();
      const [yaw, hp, t, long, jar] = [angle(e.u8()), e.u8() / 255, e.u8() / 255, e.u8() / 50, e.u8() / 255];
      now.foes.push({
        id, kind: KINDS[is & 63] ?? 'bones', act: ACTS[(is >>> 6) & 15] ?? 'walk', mode: (is >>> 10) & 7, affix: AFFIXES[((is >>> 13) & 7) - 1] ?? null, ails: AILS.filter((_, i) => is & (1 << (16 + i))),
        keeper: on('keeper'), elite: on('elite'), broken: on('broken'), burning: on('burning'), stun: on('stun'), thrown: on('thrown'), guard: on('guard'), veil: on('veil'), haste: on('haste'), jar, ...at, yaw, hp, t: t * long, long,
      });
    }
    return now;
  } catch {
    // A packet that ends in the middle of something.
    return null;
  }
}
