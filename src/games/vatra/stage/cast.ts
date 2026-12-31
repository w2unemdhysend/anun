import { gearOf, stoneOf } from '../art/gearMeshes';
import { vesselOf } from '../animation/breeds/censer';
import { canFall, Doll } from '../animation/doll';
import { BREEDS } from '../animation/breeds';
import type { Beast, Falling } from '../animation/breeds/types';
import { Cloth, wearsOf, type Stands, type Wears } from '../animation/cloth';
import { driveFoe, driveHero, NEAR, type Around } from '../animation/drive';
import { breathe, shift } from '../animation/layers';
import { bearingOf } from '../animation/manners';
import { Mover } from '../animation/mover';
import { pack, row, TILT } from '../animation/pack';
import { joint, type Solved } from '../animation/skeleton';
import { crawls, tips } from '../animation/wall';
import type { ClassId } from '../player/classes';
import { kit } from '../classes/kit';
import { shields } from '../network/coopParkour';
import type { Affix } from '../enemies/champions';
import { FOES, isBoss } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import type { Foe, FoeKind, Hero, News } from '../realm/types';
import { floorAt } from '../world/ground';
import type { Spot } from '../world/plan';
import { armOf, edgeOf, type Arm } from './arms';
import { Hung } from './hung';
import { hueOf, Struck } from './blows';
import { LED, lookOf, type Look } from './wear';
import type { Blow, How, Hue, More } from './figures';
import { frameOf, poseOf, solve, type Figure, type Joint } from './poses';
import type { Rgb } from './signs';
import type { Element } from '../player/weave';
import { FEEL, type Feel } from '../maps/feel';

type M = readonly number[];
export type Joints = Partial<Record<Joint, M>>;
/** Whoever draws gets this for every figure. */
export type Put = (kind: Figure | 'dummy' | Arm | `gear:${number}`, joints: Joints, x: number, y: number, z: number, turn: number, how: How, hue: Hue, size?: number, more?: More, blow?: Blow) => boolean | void;
export type Lay = (kind: Figure | 'dummy', world: readonly M[], how: How, hue: Hue, more?: More) => void;
/** The line of the edge of what a hero holds, in the world: from its root to its tip. `live` 0 to 1: how much it cuts right now. */
export interface Blade {
  bx: number;
  by: number;
  bz: number;
  tx: number;
  ty: number;
  tz: number;
  live: number;
}

/** What the picture remembers of somebody between two frames. */
interface Memo {
  /** Whoever has a body that is no human one moves by itself. */
  beast: Beast | null;
  body: Mover | null;
  cloth: Cloth | null;
  hp: number;
  lit: Struck;
  ice: number;
  seen: number;
  /** What struck it last. */
  how: Extract<News, { e: 'hit' }>['how'];
  /** A dummy swings on its post. */
  yaw: number;
  sx: number;
  sz: number;
  wx: number;
  wz: number;
  look: Look | null;
  /** So far away that it is worked out half as often. */
  far: boolean;
  /** Which groups of the own body are not drawn because something else is worn there, and what of that moves by itself. */
  hide: number;
  hung: Hung | null;
}
/** What is left of somebody: every joint falls by itself, or all of them together with the bones they hang on. */
interface Ruin {
  kind: Figure;
  /** `led` goes along with another part, and `rel` is how it stands to it. */
  parts: { m: number[]; v: [number, number, number]; w: [number, number, number]; r: number; size: number; led: number; rel: number[] | null }[];
  doll: Falling | null;
  age: number;
  life: number;
  hue: Hue;
  how: How;
  more: More;
}

const { sin, cos, PI, min, max, hypot, exp, atan2, abs } = Math;
const wrap = (a: number): number => atan2(sin(a), cos(a));
/** Champions stand out by their colour. */
const ELITE: Hue = [1.25, 0.8, 0.55, 1.8];
const AFFIXED: Record<Affix, Hue> = { vampiric: [1.24, 0.62, 0.56, 1.9], molten: [1.3, 0.8, 0.52, 2.6], arcane: [0.98, 0.84, 1.22, 2.2], repulsor: [1.12, 1.08, 1.02, 1.7] };
/** What wounds a hero. */
const WOUND: Rgb = [1, 0.36, 0.2];
/** Black and wet. */
const OILED: Hue = [0.42, 0.38, 0.34, 0.8];
/** On its knee: pale, so that everybody turns to it. */
const LOW: Hue = [1.32, 1.16, 0.9, 0.35];
const SELF: Hue = [1, 1, 1, 1];
/** The thief of the endless road: hardly there, and its own light is stronger. */
const GHOST: Hue = [0.62, 0.86, 1.15, 2.2];
const CHARRED: Hue = [0.2, 0.17, 0.15, 0.5];
/** Seconds somebody stays on their knee. */
export const LYING = 3;
/** So many lie there at once, and so many of them still have bones. */
const MOST = 26;
const DOLLS = 11;
/** Metres from which on somebody who walks may be worked out less often. */
const RARE = 36;
/** How a hero looks beyond the class: a tint, how bright their own lights are, and what is on them, see How. */
export interface Dress {
  tint: Hue;
  how: How;
}
export const PLAINLY: Dress = { tint: SELF, how: [0, 0, 0, 0] };
/** `More` with nothing in it but its first number, one for each that was ever asked for. */
const only = new Map<number, More>();
export function onlyOf(first: number): More {
  let m = only.get(first);
  if (!m) only.set(first, (m = [first, 0, 0, 0]));
  return m;
}
/** The stone in a weapon stands above the bits of what is hidden (ETCHED in glsl-figure.ts). */
export const etched = (h: Pick<Hero, 'dress'>): More | undefined => {
  const n = stoneOf(h.dress?.ember.main);
  return n ? onlyOf(n * 16) : undefined;
};

export class Cast {
  private readonly heroes = new Map<number, Memo>();
  private readonly foes = new Map<number, Memo>();
  private ruins: Ruin[] = [];
  private frame = 0;
  private clock = 0;
  /** Where the hands of the heroes hold what they hold, for things that hang on them. */
  readonly hands = new Map<number, { x: number; y: number; z: number }>();
  readonly blades = new Map<number, Blade>();
  /** How each hero stands right now, for whoever has to look the same. */
  readonly stands = new Map<number, { joints: Joints; turn: number }>();

  /** Where the vessel of a censer is in the world, for its smoke. */
  vessel(id: number): readonly number[] | null | undefined {
    const m = this.foes.get(id)?.body;
    return m && vesselOf(m);
  }

  /** Eye comfort: who is struck hardly lights up. */
  calm = false;
  /** Whose bones are pale and cold, -1: nobody's. */
  ghost = -1;
  /** Chosen by whoever plays: how softly bodies go from one movement to the next, and how much they rock. See maps/feel.ts. */
  feel: Pick<Feel, 'smooth' | 'sway'> = FEEL;
  /** From where one looks. Whoever is far from there is worked out half as often. */
  readonly eye = { x: 0, y: 0, z: 0 };
  /** The wind at a place: metres a second. Whoever has weather puts it here. */
  wind: (x: number, z: number, out: { x: number; z: number }) => void = (_x, _z, out) => void (out.x = out.z = 0);
  /** The element each weaver called last. */
  private readonly woven = new Map<number, Element>();
  /** Says how a hero is dressed, and gets back which groups of their own body are not drawn. Whoever has the pictures puts it here. */
  wear: (h: Hero) => number = () => 0;
  /** Which joints the picture of somebody has. */
  has: (kind: string) => readonly Joint[] = () => [];
  private realm: Realm | null = null;
  private readonly around: Around = {
    above: 1,
    under: (x, z) => (this.realm ? floorAt(this.realm.place, x, z) : NaN),
    eyes: (id, out) => {
      const m = this.heroes.get(id)?.body;
      if (!m) return false;
      [out.x, out.y, out.z] = [m.x, m.y + 1.6, m.z];
      return true;
    },
    lifts: (h) => !!this.realm && shields(this.realm, h),
  };
  private readonly air = { x: 0, z: 0 };
  private readonly worn = new Map<Figure, Wears>();
  private readonly at: Stands = { x: 0, y: 0, z: 0, c: 1, s: 0, size: 1 };

  begin(dt: number, r: Realm | null = this.realm, above = 1): void {
    this.frame++;
    this.clock += dt;
    this.realm = r;
    this.around.above = above;
    this.around.stamp = r?.time;
    this.around.smooth = this.feel.smooth;
    this.around.sway = this.feel.sway;
  }
  /** Where a hero is in the round of their steps, and how much of a run it is: for the camera. */
  beat(id: number, out: { beat?: number; pace?: number }): void {
    const m = this.heroes.get(id)?.body;
    [out.beat, out.pace] = m?.known ? [m.feet.beat, m.pace.x * (0.4 + 0.6 * m.run.x)] : [0, 0];
  }
  private memo(all: Map<number, Memo>, id: number, kind: Figure | 'dummy', hp: number, yaw: number): Memo {
    let m = all.get(id);
    if (!m || (m.body && m.body.kind !== kind)) {
      m = { body: kind === 'dummy' ? null : new Mover(kind, frameOf(kind), id), cloth: null, beast: null, hp, lit: new Struck(), ice: 0, seen: 0, how: 'hit', yaw, sx: 0, sz: 0, wx: 0, wz: 0, look: null, far: false, hide: 0, hung: null };
      all.set(id, m);
    } else if (m.seen < this.frame - 2) {
      // Out of sight for a while, and now somewhere else.
      if (m.body) m.body.known = false;
      m.cloth?.lose();
      m.hung?.lose();
      m.hp = hp;
    }
    m.seen = this.frame;
    return m;
  }
  end(): void {
    if (this.frame % 240) return;
    for (const all of [this.heroes, this.foes]) for (const [k, m] of all) if (m.seen < this.frame - 60) all.delete(k);
  }
  empty(): void {
    this.heroes.clear();
    this.foes.clear();
    this.ruins = [];
    this.hands.clear();
    this.blades.clear();
    this.stands.clear();
  }
  /** The whole world has been moved: everybody goes along, and nobody notices. */
  move(by: Spot): void {
    for (const all of [this.heroes, this.foes])
      for (const m of all.values()) {
        m.body?.shift(by.x, by.y, by.z);
        m.beast?.shift?.(by.x, by.y, by.z);
        m.cloth?.shift(by.x, by.y, by.z);
        m.hung?.shift(by.x, by.y, by.z);
      }
    for (const q of this.ruins) {
      for (const p of q.parts) [p.m[3], p.m[7], p.m[11]] = [p.m[3]! + by.x, p.m[7]! + by.y, p.m[11]! + by.z];
      q.doll?.shift(by.x, by.y, by.z);
    }
  }

  /** Whether the picture stands still for a blink when something heavy hits. A choice of the player. */
  stops = true;
  /** Everybody around here stands still for so many seconds, and catches up then. The rules go on. */
  stand(x: number, z: number, r: number, long: number): void {
    for (const all of [this.heroes, this.foes]) for (const { body } of all.values()) if (body && hypot(body.x - x, body.z - z) < r) body.stop.hit(long);
  }
  /** What has just happened and moves somebody. */
  tell(r: Realm, e: News): void {
    // Edges, walls and friends: the body knows by itself what to do with them (animation/grasp.ts).
    if (e.e === 'kick' || e.e === 'plunge' || e.e === 'launch') this.heroes.get(e.by)?.body?.told(e);
    if (e.e === 'launch' && e.from !== e.by) this.heroes.get(e.from)?.body?.told(e);
    switch (e.e) {
      case 'hit': {
        const m = this.foes.get(e.id);
        if (!m) return;
        m.how = e.how;
        const f = r.foes.find((o) => o.id === e.id);
        const { body } = m;
        if (!f) return;
        const h = r.hero(e.by);
        const [dx, dz] = h ? [f.x - h.x, f.z - h.z] : [f.vx, f.vz];
        m.lit.from(-dx, -dz, hueOf(r, e, this.woven.get(e.by)));
        if (!body || e.how === 'burn') return;
        body.struck(dx, dz, min(1.3, 0.24 + (e.n / Math.max(1, f.max)) * 2.6) * (e.how === 'crit' ? 1.3 : 1));
        if (!h) return;
        // Heavy steel stands still for a blink in what it has hit. Where the rules hold somebody already, the picture need not.
        const act = h.m.act;
        if (!this.stops || e.how !== 'crit' || !act || hypot(dx, dz) > 4.6) return;
        const { kind } = kit(h, act.slot);
        if (kind !== 'sweep' && kind !== 'whirl' && kind !== 'fissure') return;
        if (h.hold <= 0) this.heroes.get(h.id)?.body?.stop.hit();
        if (f.hold <= 0) body.stop.hit();
        return;
      }
      case 'hurt': {
        const [m, h] = [this.heroes.get(e.id), r.hero(e.id)];
        if (!m?.body || !h) return;
        // From whoever stands nearest and strikes.
        let [best, dx, dz] = [36, -cos(h.yaw), -sin(h.yaw)];
        for (const f of r.foes) {
          const d = (f.x - h.x) ** 2 + (f.z - h.z) ** 2 - (f.act === 'hit' || f.act === 'dash' ? 16 : 0);
          if (d < best && f.act !== 'sleep') [best, dx, dz] = [d, h.x - f.x, h.z - f.z];
        }
        m.lit.from(-dx, -dz, WOUND);
        m.body.struck(dx, dz, max(0.3, min(1.4, (e.n / h.max) * 5)));
        return;
      }
      case 'spark':
        return void this.woven.set(e.by, e.el);
      case 'boom':
      case 'nova':
      case 'burst': {
        const reach = e.r * 1.5 + 1;
        for (const all of [this.heroes, this.foes])
          for (const m of all.values()) {
            const q = m.body;
            if (!q || m.seen < this.frame - 2) continue;
            const [dx, dz] = [q.x - e.x, q.z - e.z];
            const d = hypot(dx, dz);
            if (d > reach || d < 0.05) continue;
            const k = 1 - d / reach;
            // Whoever set it off stands in the middle and does not stagger.
            if (all === this.foes) q.struck(dx, dz, 0.3 + 0.9 * k);
            m.cloth?.push((dx / d) * 9 * k, 3.5 * k, (dz / d) * 9 * k);
          }
      }
    }
  }

  /** The joints of a hero with those of what they wear on top. */
  clothed(id: number): Joints | null {
    return this.heroes.get(id)?.hung?.all ?? null;
  }
  private wears(kind: Figure): Wears {
    let w = this.worn.get(kind);
    if (!w) {
      const joints = this.has(kind);
      w = wearsOf(joints);
      // As long as the picture is not here nobody knows.
      if (joints.length) this.worn.set(kind, w);
    }
    return w;
  }
  private dressed(m: Memo, body: Mover, dt: number): void {
    const { frame } = body;
    // What is worn is known only once the model is here.
    if (!m.cloth && !this.has(body.kind).length) return;
    // Whatever hides a part of the own body may be a cloak or a skirt that body never had.
    m.cloth ??= new Cloth(m.hide ? { ...this.wears(body.kind), cloak: true, robe: true, hem: true, tab: true } : this.wears(body.kind), frame.grown);
    const { at, air } = this;
    const turn = PI / 2 - body.yaw.x;
    [at.x, at.y, at.z, at.c, at.s, at.size] = [body.x, body.high.x, body.z, cos(turn), sin(turn), 1];
    // Only as long as they stand: in a roll the back is anywhere.
    at.spin = cos((body.pose[TILT]! * PI) / 180) > 0.7 ? (body.pose[TILT + 2]! * PI) / 180 : 0;
    this.wind(body.x, body.z, air);
    m.cloth.step(dt, at, body.joints, air.x, air.z);
  }

  hero(h: Hero, a: number, dt: number, put: Put, hidden = false, dress: Dress = PLAINLY, arm: Arm = armOf(h.cls)): void {
    const [x, y, z] = [h.ox + (h.x - h.ox) * a, h.oy + (h.y - h.oy) * a, h.oz + (h.z - h.oz) * a];
    const m = this.memo(this.heroes, h.id, h.cls, h.hp, h.yaw);
    const body = m.body!;
    m.lit.step(dt, true);
    // One's own hero stands in the middle of the picture: only ever the rim.
    if (h.hp < m.hp - 0.5) m.lit.hit(true);
    m.hp = h.hp;
    this.around.alpha = a;
    driveHero(body, h, x, y, z, dt, this.around);
    const hide = this.wear(h);
    if (hide !== m.hide) [m.hide, m.cloth] = [hide, null];
    this.dressed(m, body, dt);
    const joints: Joints = body.joints;
    const turn = PI / 2 - body.yaw.x;
    this.hold(h, arm, body, turn, dt);
    let stand = this.stands.get(h.id);
    if (!stand) this.stands.set(h.id, (stand = { joints, turn }));
    stand.joints = joints;
    stand.turn = turn;
    if (hidden) return;
    const glow = h.weave.length ? 1.5 + h.weave.length * 0.5 : 1;
    const { tint, how } = dress;
    const up = body.high.x;
    const [now, hue]: [How, Hue] = h.down > 0 ? [PALE, FALLEN] : [[max(how[0], m.lit.power * (this.calm ? 0.5 : 1)), how[1], how[2], how[3]], [tint[0], tint[1], tint[2], tint[3] * glow]];
    const blow = m.lit.power > 0 ? m.lit.blow : undefined;
    put(h.cls, joints, x, up, z, turn, now, hue, undefined, onlyOf(hide), blow);
    m.hung ??= new Hung();
    put(gearOf(h.id), m.hung.follow(joints, x, up, z, turn, dt, this.clock * (this.calm ? 0.4 : 1), h.dress?.look.off, !!h.dress?.tuck || !!h.m.climb), x, up, z, turn, now, hue, undefined, undefined, blow);
    this.armed(h.cls, arm, joints, x, up, z, turn, h.down > 0 ? PALE : how, hue, put, etched(h));
  }
  /** What they hold. The plain one as long as the other is on its way; a figure of before has it in its own mesh. */
  armed(cls: ClassId, arm: Arm, joints: Joints, x: number, y: number, z: number, turn: number, how: How, hue: Hue, put: Put, more?: More): void {
    const own = this.has(cls);
    if (own.includes('weapon') || own.includes('bow')) return;
    if (put(arm, joints, x, y, z, turn, how, hue, undefined, more) === false && arm !== `${cls}-arm`) put(`${cls}-arm`, joints, x, y, z, turn, how, hue, undefined, more);
  }
  /** Where hand and edge are, for everything that hangs on them or is drawn behind them. */
  private hold(h: Hero, arm: Arm, body: Mover, turn: number, dt: number): void {
    const j = body.joints;
    const hand = j.weapon ?? j.bow ?? j.hand_r;
    if (!hand) return;
    const [c, s] = [cos(turn), sin(turn)];
    const [x, y, z] = [body.x, body.high.x, body.z];
    let q = this.hands.get(h.id);
    if (!q) this.hands.set(h.id, (q = { x, y, z }));
    q.x = x + c * hand[3]! + s * hand[11]!;
    q.y = y + hand[7]!;
    q.z = z - s * hand[3]! + c * hand[11]!;
    const e = edgeOf(arm, h.cls);
    let b = this.blades.get(h.id);
    if (!b) this.blades.set(h.id, (b = { bx: 0, by: 0, bz: 0, tx: x, ty: y, tz: z, live: 0 }));
    const [ox, oy, oz] = [b.tx, b.ty, b.tz];
    for (let i = 0; i < 2; i++) {
      const [u, v, w] = [e[i * 3]!, e[i * 3 + 1]!, e[i * 3 + 2]!];
      const px = hand[0]! * u + hand[1]! * v + hand[2]! * w + hand[3]!;
      const py = hand[4]! * u + hand[5]! * v + hand[6]! * w + hand[7]!;
      const pz = hand[8]! * u + hand[9]! * v + hand[10]! * w + hand[11]!;
      const [wx, wy, wz] = [x + c * px + s * pz, y + py, z - s * px + c * pz];
      if (i) [b.tx, b.ty, b.tz] = [wx, wy, wz];
      else [b.bx, b.by, b.bz] = [wx, wy, wz];
    }
    // It cuts as long as it is fast, seen from the body that swings it.
    const v = dt > 0 ? hypot(b.tx - ox - body.vx.x * dt, b.ty - oy, b.tz - oz - body.vz.x * dt) / dt : 0;
    const to = (h.m.act || (h.m.finish && h.m.finish.t > 0.18) || h.m.plunge !== null) && h.cls !== 'ranger' && h.cls !== 'artificer' ? max(0, min(1, (v - 5) / 9)) : 0;
    b.live += (to - b.live) * (1 - exp(-dt * (to > b.live ? 60 : 16)));
  }

  foe(f: Foe, a: number, dt: number, put: Put): void {
    const [x, y, z] = [f.ox + (f.x - f.ox) * a, f.oy + (f.y - f.oy) * a, f.oz + (f.z - f.oz) * a];
    const m = this.memo(this.foes, f.id, f.kind, f.hp, f.yaw);
    m.lit.step(dt, this.calm);
    // Whoever burns has light enough on them.
    if (f.hp < m.hp - 0.5 && !(m.how === 'burn' && f.burning > 0)) m.lit.hit(this.calm);
    m.hp = f.hp;
    m.ice += ((f.ail.chilled > 0 ? 1 : 0) - m.ice) * min(1, dt * 6);
    const low = f.broken > 0;
    // Broken, it has an edge of light that breathes slowly: now is the time.
    const edge = low ? (this.calm ? 0.2 : 0.24 + 0.08 * sin(this.clock * 5)) : 0;
    const blow = m.lit.power > edge ? m.lit.blow : undefined;
    const how: How = [max(m.lit.power, edge), f.burning > 0 ? 0.8 : 0, m.ice, 0];

    if (f.kind === 'dummy') {
      m.yaw += wrap(f.yaw - m.yaw) * (1 - exp(-dt * 12));
      // It is on a spring: what pushes it bends it, and it swings back.
      const [ax, az] = [f.vx * 1.6, f.vz * 1.6];
      m.wx += (ax * 6 - m.sx * 190 - m.wx * 7) * dt;
      m.wz += (az * 6 - m.sz * 190 - m.wz * 7) * dt;
      m.sx = max(-1, min(1, m.sx + m.wx * dt));
      m.sz = max(-1, min(1, m.sz + m.wz * dt));
      const turn = PI / 2 - m.yaw;
      const [c, s] = [cos(turn), sin(turn)];
      // The lean in its own space: around its feet, away from the blow.
      const [lx, lz] = [c * m.sx - s * m.sz, s * m.sx + c * m.sz];
      const n = max(1e-4, hypot(lx, lz));
      const [q, w] = [sin(n), cos(n)];
      // Upright it leans nowhere, and nowhere has no direction.
      const [ux, uz] = n > 1e-4 ? [lx / n, lz / n] : [1, 0];
      const root = [ux * ux * w + uz * uz, ux * q, ux * uz * (w - 1), 0, -ux * q, w, -uz * q, 0, ux * uz * (w - 1), uz * q, uz * uz * w + ux * ux, 0];
      put('dummy', { root }, x, y, z, turn, how, SELF, undefined, undefined, blow);
      return;
    }
    const body = m.body!;
    const { eye } = this;
    const d = (x - eye.x) ** 2 + (z - eye.z) ** 2;
    // Whoever walks along the line does not change over and over.
    const far = (m.far = d > (m.far ? NEAR - 1 : NEAR + 1) ** 2 && !isBoss(f.kind));
    this.around.alpha = a;
    this.around.rare = d > RARE ** 2;
    // Whoever sleeps need not be worked out again and again.
    if (f.act !== 'sleep' || !body.known) {
      const slow = 1 - 0.45 * m.ice;
      if ((m.beast ??= BREEDS[f.kind]?.beast?.() ?? null)) {
        if (far) body.finds();
        else body.nears();
        crawls(m.beast, body, f, x, y, z, dt, far, slow, this.around);
        if (far) body.evens(dt);
        tips(body, f, dt);
      } else if (f.kind === 'crawler') {
        crawls(null, body, f, x, y, z, dt, far, slow, this.around);
        tips(body, f, dt);
      } else driveFoe(body, f, x, y, z, dt, far, slow, this.around);
      BREEDS[f.kind]?.after?.(body, f, dt);
      if (!far && body.joints.cloak && (this.wears(f.kind).cloak || CLOAKED.has(f.kind))) this.dressed(m, body, dt);
      else m.cloth?.lose();
    }
    const look = (m.look ??= lookOf(f.kind, f.id, f.elite || !!f.affix));
    put(f.kind, body.joints, x, body.high.x + body.wall.rise, z, PI / 2 - body.yaw.x, how, low ? LOW : f.id === this.ghost ? GHOST : f.affix ? AFFIXED[f.affix] : f.elite ? ELITE : f.ail.oiled > 0 ? OILED : look.hue, f.h / FOES[f.kind].h, look.more, blow);
  }

  /** Somebody dies. What killed them decides how: burnt, frozen and shattered, thrown away, or simply no longer held together. */
  fall(id: number, kind: FoeKind, joints: readonly Joint[], x: number, y: number, z: number, yaw: number, vx: number, vy: number, vz: number, elite: boolean): void {
    if (kind === 'dummy') return;
    if (this.ruins.length > MOST) this.ruins.shift();
    const memo = this.foes.get(id);
    const known: Solved = memo?.body?.known ? memo.body.joints : solve(kind, poseOf(kind, { what: 'stand' }), {});
    const turn = PI / 2 - (memo?.body?.known ? memo.body.yaw.x : yaw);
    const [c, s] = [cos(turn), sin(turn)];
    const boss = isBoss(kind);
    const heavy = boss ? 0.35 : FOES[kind].mass > 200 ? 0.6 : 1;
    const any = (a: number) => (Math.random() - 0.5) * 2 * a;
    const world = (j: Joint): number[] => {
      const m = known[j] ?? known.chest ?? ONE;
      const w: number[] = [];
      for (let q = 0; q < 4; q++) {
        const [a, b, e] = [m[q]!, m[4 + q]!, m[8 + q]!];
        const o = q === 3 ? 1 : 0;
        w[q] = c * a + s * e + o * x;
        w[4 + q] = b + o * y;
        w[8 + q] = -s * a + c * e + o * z;
      }
      return w;
    };
    const iced = !!memo && memo.ice > 0.5;
    const burnt = memo?.how === 'burn';
    const look = memo?.look ?? lookOf(kind, id, elite);
    const hue: Hue = burnt ? CHARRED : elite ? ELITE : look.hue;
    const how: How = [0, burnt ? 0.7 : 0, iced ? 1 : 0, 0];
    const speed = hypot(vx, vz);
    const whole = !iced && (bearingOf(kind).ends === 'whole' || (burnt && !boss)) && canFall(known) && this.ruins.filter((q) => q.doll instanceof Doll).length < DOLLS;
    // A skin in one piece falls by bones of its own.
    const own = BREEDS[kind]?.falls;
    if (own) {
      const [px, pz] = [vx * 0.75 * heavy, vz * 0.75 * heavy];
      const top = FOES[kind].h;
      const doll = own(joints, joints.map(world), (_, _x, py) => {
        const k = 0.45 + 0.85 * min(1, max(0, (py - y) / top));
        return [px * k + any(0.4), max(0, vy * 0.6) * k + (speed > 4 ? 1.6 : 0.2) * k, pz * k + any(0.4)];
      }, 1, iced);
      this.ruins.push({ kind, parts: [], doll, age: 0, life: boss ? 7 : 3.4, hue, how, more: look.more });
      return;
    }
    if (whole) {
      const points: Solved = {};
      for (const j in known) points[j as Joint] = world(j as Joint);
      // The blow takes the upper half along, and the feet stay a little longer.
      const [px, pz] = [vx * 0.75 * heavy, vz * 0.75 * heavy];
      const top = frameOf(kind).grown * 1.8;
      const doll = new Doll(joints, joints.map((j) => points[j] ?? world(j)), points, frameOf(kind).grown, (_, _x, py) => {
        const k = 0.45 + 0.85 * min(1, max(0, (py - y) / top));
        return [px * k + any(0.5), max(0, vy * 0.6) * k + (speed > 4 ? 1.6 : 0.2) * k, pz * k + any(0.5)];
      });
      this.ruins.push({ kind, parts: [], doll, age: 0, life: boss ? 7 : 3.4, hue, how, more: look.more });
      return;
    }
    // Struck lightly it only comes apart, struck hard it flies.
    const hard = iced ? 1.5 : 0.45 + min(1, speed / 7);
    const all = joints.map(world);
    this.ruins.push({
      kind, doll: null, age: 0, life: boss ? 6 : iced ? 1.7 : 2.9, hue, how, more: look.more,
      parts: joints.map((j, i) => {
        const w = all[i]!;
        const led = joints.indexOf(LED[j] as Joint);
        const [ox, oz] = [w[3]! - x, w[11]! - z];
        return {
          m: w, v: [vx * 0.6 + any(1.9) * heavy * hard + ox * 2 * hard, max(0, vy * 0.6) + (0.5 + Math.random() * 3.2) * heavy * hard, vz * 0.6 + any(1.9) * heavy * hard + oz * 2 * hard],
          w: [any(8) * heavy * hard, any(8) * heavy * hard, any(8) * heavy * hard], r: j.startsWith('cloak') || j.startsWith('robe') || j.startsWith('tab') ? 0.05 : 0.09, size: hypot(w[1]!, w[5]!, w[9]!) || 1, led, rel: led < 0 ? null : seen(all[led]!, w),
        };
      }),
    });
  }

  remains(r: Realm, dt: number, lay: Lay): void {
    let kept = 0;
    for (const q of this.ruins) if ((q.age += dt) < q.life) this.ruins[kept++] = q;
    this.ruins.length = kept;
    const under = (x: number, z: number): number => floorAt(r.place, x, z);
    for (const q of this.ruins) {
      const t = q.age / q.life;
      const from = q.doll ? 0.55 : 0.45;
      const how: How = [q.how[0], q.how[1] * max(0, 1 - t * 1.4), q.how[2], t < from ? 0 : (t - from) / (1 - from)];
      const hue: Hue = [q.hue[0], q.hue[1], q.hue[2], max(0, 1 - q.age * 1.5)];
      if (q.doll) {
        if (q.doll.still < 0.5) q.doll.step(min(dt, 0.05), under);
        lay(q.kind, q.doll.out, how, hue, q.more);
        continue;
      }
      for (const p of q.parts) {
        if (p.rel) continue;
        p.v[1] -= 19 * dt;
        let [x, y, z] = [p.m[3]! + p.v[0] * dt, p.m[7]! + p.v[1] * dt, p.m[11]! + p.v[2] * dt];
        const f = under(x, z);
        if (f - y > 1) {
          [p.v[0], p.v[2]] = [-p.v[0] * 0.3, -p.v[2] * 0.3];
          [x, z] = [p.m[3]!, p.m[11]!];
        } else if (y < f + p.r) {
          y = f + p.r;
          p.v[1] = abs(p.v[1]) > 2 ? -p.v[1] * 0.3 : 0;
          const rub = exp(-dt * 14);
          p.v[0] *= rub;
          p.v[2] *= rub;
          p.w[0] *= rub;
          p.w[1] *= rub;
          p.w[2] *= rub;
        }
        spin(p.m, p.w[0] * dt, p.w[1] * dt, p.w[2] * dt, p.size);
        [p.m[3], p.m[7], p.m[11]] = [x, y, z];
      }
      for (const p of q.parts) if (p.rel) onto(q.parts[p.led]!.m, p.rel, p.m);
      lay(q.kind, q.parts.map((p) => p.m), how, hue, q.more);
    }
  }

  /** Somebody who only stands there: on a pedestal, in the menu. */
  private readonly posed = row();
  still(cls: ClassId, x: number, y: number, z: number, yaw: number, put: Put, how: How, hue: Hue, alive = 0): void {
    const p = pack(poseOf(cls, { what: 'stand', t: 0 }), this.posed);
    if (alive) {
      breathe(p, this.clock * 1.8, 1);
      shift(p, this.clock, 1);
    }
    const [joints, turn] = [joint(frameOf(cls), p, {}), PI / 2 - yaw];
    put(cls, joints, x, y, z, turn, how, hue);
    this.armed(cls, armOf(cls), joints, x, y, z, turn, how, hue, put);
  }
}
/** Those of the dead whose cloak is one stiff piece as long as they have no other. */
const CLOAKED: ReadonlySet<FoeKind> = new Set<FoeKind>(['knight', 'morok', 'mara', 'warden', 'grove', 'herald', 'regent', 'archer']);
const ONE: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const PALE: How = [0, 0, 0, 0];
const FALLEN: Hue = [0.5, 0.5, 0.55, 0];
/** How b stands as seen from a. */
function seen(a: M, b: M): number[] {
  const k = 1 / (a[0]! ** 2 + a[4]! ** 2 + a[8]! ** 2 || 1);
  const o: number[] = [];
  for (let q = 0; q < 4; q++) {
    const [x, y, z] = q < 3 ? [b[q]!, b[4 + q]!, b[8 + q]!] : [b[3]! - a[3]!, b[7]! - a[7]!, b[11]! - a[11]!];
    for (let r = 0; r < 3; r++) o[r * 4 + q] = (a[r]! * x + a[4 + r]! * y + a[8 + r]! * z) * k;
  }
  return o;
}
/** And from there back into the world. */
function onto(a: M, r: M, o: number[]): void {
  for (let i = 0; i < 12; i += 4) for (let q = 0; q < 4; q++) o[i + q] = a[i]! * r[q]! + a[i + 1]! * r[4 + q]! + a[i + 2]! * r[8 + q]! + (q === 3 ? a[i + 3]! : 0);
}
/** Turns the first three columns a little around the axes of the world. */
function spin(m: number[], a: number, b: number, c: number, size: number): void {
  for (let q = 0; q < 3; q++) {
    const [x, y, z] = [m[q]!, m[4 + q]!, m[8 + q]!];
    m[q] = x + b * z - c * y;
    m[4 + q] = y + c * x - a * z;
    m[8 + q] = z + a * y - b * x;
  }
  // Small steps do not stay orthogonal by themselves.
  let n = hypot(m[0]!, m[4]!, m[8]!) || 1;
  const [ax, ay, az] = [m[0]! / n, m[4]! / n, m[8]! / n];
  const d = ax * m[1]! + ay * m[5]! + az * m[9]!;
  let [bx, by, bz] = [m[1]! - ax * d, m[5]! - ay * d, m[9]! - az * d];
  n = hypot(bx, by, bz) || 1;
  [bx, by, bz] = [bx / n, by / n, bz / n];
  [m[0], m[4], m[8]] = [ax * size, ay * size, az * size];
  [m[1], m[5], m[9]] = [bx * size, by * size, bz * size];
  [m[2], m[6], m[10]] = [(ay * bz - az * by) * size, (az * bx - ax * bz) * size, (ax * by - ay * bx) * size];
}
