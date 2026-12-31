import { leave, omen } from '../enemies/omens';
import { locals, summon } from '../enemies/shrine';
import { floorAt, openAt, pitAt, sees } from '../world/ground';
import type { Spot } from '../world/plan';
import { chasing, follows, throwsRock } from './chase';
import { change, plain, turnTo } from './habits/common';
import { HABITS } from './habits';
import { FOES, flies, isBoss, type Blow, type Deed } from './kinds';
import type { Realm } from './realm';
import type { Foe, FoeKind, Hero, Look, Omen } from './types';

/** No more than so many strike at one hero at once. The others wait around them. */
const CROWD = 3;
/** In which steps those with a habit of their own look for what to do next: every third one is enough. */
const LOOKS = 3;
/** What goes along a line is meant for where somebody is going, so many seconds ahead. The mark on the ground shows it. */
const LEAD = 0.32;
const AHEAD: ReadonlySet<Deed> = new Set<Deed>(['dash', 'pounce', 'anchor', 'roots']);
export { plain };

export function think(r: Realm, f: Foe, dt: number): void {
  if (f.kind === 'dummy') return stand(f, r, dt);
  const h = aimed(r, f);
  if (!h) return;
  f.rest -= dt;
  const [dx, dz] = [h.x - f.x, h.z - f.z];
  // Never nothing: it is divided by.
  const d = Math.hypot(dx, dz) || 0.01;
  let to = Math.atan2(dz, dx);
  const blow = FOES[f.kind].blows[f.mode]!;
  const boss = isBoss(f.kind);
  const fury = boss ? [1, 1.12, 1.35][phaseOf(f)]! : f.elite ? 1.15 : 1;
  const habit = HABITS[f.kind];
  if (habit) {
    f.q -= dt;
    f.k -= dt;
    if (habit.always?.(r, f, h, d, dt)) return;
  }
  if (chasing(r, f, h)) return;

  switch (f.act) {
    case 'rise':
      turnTo(f, to, dt * 2);
      if (f.t >= f.long) change(f, 'walk');
      return;
    case 'walk':
      if (throwsRock(r, f, h, d, dt)) return;
      if (f.rest <= 0 && (!habit || (r.beat + f.id) % LOOKS === 0)) {
        const mode = habit ? allowed(r, f, h, habit.picks(r, f, h, d)) : choose(r, f, h, d);
        if (mode >= 0) return begin(r, f, h, mode, fury);
      }
      if (follows(r, f, h, dt)) return;
      if (habit) {
        if (!habit.goes?.(r, f, h, d, dt)) walk(r, f, h, d, dt);
        else if (habit.steers) return;
        const goes = f.wx || f.wz;
        return turnTo(f, goes && (habit.ahead || d >= 14) ? Math.atan2(f.wz, f.wx) : to, dt * 7 * (habit.turns?.[0] ?? 1));
      }
      turnTo(f, d < 14 ? to : Math.atan2(f.vz, f.vx), dt * 7);
      return walk(r, f, h, d, dt);
    case 'wind': {
      // Until shortly before the blow it follows the hero. After that it is too late to change it.
      if (f.t < f.long * 0.62) {
        if (habit && AHEAD.has(blow.does)) to = Math.atan2(h.z + h.vz * LEAD - f.z, h.x + h.vx * LEAD - f.x);
        // Somebody who throws from the gallop does not turn round for it.
        if (!habit?.steers || blow.does !== 'shoot') turnTo(f, to, dt * (blow.does === 'shoot' ? 8 : 3.4) * (habit?.turns?.[1] ?? 1));
        [f.tx, f.ty, f.tz] = [h.x, h.y, h.z];
        if (habit && AHEAD.has(blow.does)) [f.tx, f.tz] = [h.x + h.vx * LEAD, h.z + h.vz * LEAD];
      }
      // Whoever is in the deep of it is dragged towards the middle all the while.
      if (blow.does === 'pull' && f.t > f.long * 0.35) drags(r, f, blow, dt);
      habit?.winds?.(r, f, h, blow, d, dt);
      if (f.t < f.long) return;
      // In steam it does not find anybody any more.
      if (blow.does === 'shoot' && f.blind > 0) return change(f, 'rest', 0.6);
      strike(r, f, h, blow);
      return;
    }
    case 'dash':
      return run(r, f, blow);
    case 'hit':
      if (blow.does === 'pounce') touch(r, f, blow, blow.half || 0.5);
      if (blow.does === 'embers') embers(r, f, blow);
      habit?.hits?.(r, f, h, blow, dt);
      if (f.t < f.long || habit?.over?.(r, f, h, blow)) return;
      return change(f, 'rest', blow.rest / fury);
    case 'rest':
      if (habit?.steers && blow.does === 'shoot') habit.goes!(r, f, h, d, dt);
      else turnTo(f, to, dt * 2.4 * (habit?.turns?.[0] ?? 1));
      if (f.t < f.long) return;
      change(f, 'walk');
      f.rest = habit ? (habit.waits?.(r, f) ?? r.rnd() * 0.5) : boss ? 0.35 / fury : f.kind === 'stalker' ? 0.8 + r.rnd() * 1.2 : r.rnd() * 0.5;
      return;
    case 'daze':
      if (f.t < f.long) return;
      change(f, 'walk');
      f.rest = 0.5;
  }
}

/** How far a master has been brought down: 0, 1 from two thirds of its health on, 2 from the last third on. */
export const phaseOf = (f: Foe): 0 | 1 | 2 => (f.hp < f.max * 0.34 ? 2 : f.hp < f.max * 0.67 ? 1 : 0);

/** The nearest hero who is alive. A new one only when that is clearly nearer. */
function aimed(r: Realm, f: Foe): Hero | null {
  let [best, far] = [null as Hero | null, Infinity];
  for (const h of r.heroes) {
    if (h.down || h.gone) continue;
    const d = Math.hypot(h.x - f.x, h.z - f.z) - (h.id === f.target ? 3 : 0);
    if (d < far) [best, far] = [h, d];
  }
  f.target = best?.id ?? -1;
  return best;
}

/** A master that shows everything only once it is hurt. */
const LATER: Partial<Record<FoeKind, readonly number[]>> = { morok: [3], warden: [3], grove: [3], herald: [3], regent: [3] };

function choose(r: Realm, f: Foe, h: Hero, d: number): number {
  const high = Math.abs(h.y - f.y);
  const { blows } = FOES[f.kind];
  if (blows[0]!.does === 'shoot') return f.blind <= 0 && d < blows[0]!.near && sees(r.place, f.x, f.y + 1.4, f.z, h.x, h.y + 1.1, h.z) ? 0 : -1;
  if (isBoss(f.kind)) {
    const phase = phaseOf(f);
    const list: number[] = [];
    blows.forEach((b, i) => {
      if (LATER[f.kind]?.includes(i) && phase < 1) return;
      if (d > b.near) return;
      // Up there only what comes from above or runs along the ground gets to anybody.
      if (high > 2.4 && b.near <= 10) return;
      // Near ones when somebody is near, the far ones otherwise. Not the same one twice, if there is another.
      const far = b.near > 10;
      let n = far ? (d > 7 ? 3 : 1) : 3;
      if (i === f.mode) n = r.rnd() < 0.25 ? 1 : 0;
      if (b.does === 'call' && r.awake() >= Math.min(9 + r.heroes.length * 2, r.most)) n = 0;
      if (b.does === 'dash' && (d < 4 || !plain(r.place, f.x, f.y, f.z, h.x, h.z))) n = 0;
      if (phase === 2 && far) n++;
      for (; n > 0; n--) list.push(i);
    });
    return list[Math.floor(r.rnd() * list.length)] ?? (d < blows[0]!.near && high <= 2.4 ? 0 : -1);
  }
  if (high > 1.6) return -1;
  if (r.crowding(h.id) >= CROWD) return -1;
  if (f.kind === 'stalker') return d < blows[0]!.near && d > 1.5 && plain(r.place, f.x, f.y, f.z, h.x, h.z) ? 0 : -1;
  if (f.kind === 'knight' && d > 5 && d < blows[1]!.near && r.rnd() < 0.5 && plain(r.place, f.x, f.y, f.z, h.x, h.z)) return 1;
  // All around itself when several stand there, or from time to time.
  if (f.kind === 'sentinel' && d < blows[1]!.near + h.r && (r.rnd() < 0.3 || r.heroes.filter((o) => !o.down && Math.hypot(o.x - f.x, o.z - f.z) < 4).length > 1)) return 1;
  return d < blows[0]!.near + f.r + h.r - 0.4 ? 0 : -1;
}

/** Nobody strikes at somebody who stands a storey higher, and not everybody at once. */
function allowed(r: Realm, f: Foe, h: Hero, mode: number): number {
  const b = FOES[f.kind].blows[mode];
  if (!b || b.near >= 5 || b.does === 'step' || b.does === 'blink') return mode;
  return (!flies(f.kind) && Math.abs(h.y - f.y) > 1.6) || r.crowding(h.id) >= CROWD ? -1 : mode;
}

function begin(r: Realm, f: Foe, h: Hero, mode: number, fury: number): void {
  r.press(f, h.id);
  f.mode = mode;
  [f.tx, f.ty, f.tz] = [h.x, h.y, h.z];
  change(f, 'wind', FOES[f.kind].blows[mode]!.wind / fury);
  r.tell({ e: 'wind', id: f.id });
}

function walk(r: Realm, f: Foe, h: Hero, d: number, dt: number): void {
  // A stalker keeps away between two runs.
  const lurks = f.kind === 'stalker' && f.rest > 0;
  const shy = lurks ? 4.6 : (FOES[f.kind].shy ?? 0);
  const near = HABITS[f.kind]?.stands ?? FOES[f.kind].blows[0]!.near;
  const flying = flies(f.kind);
  const off = flying ? 0 : Math.abs(h.y - f.y);
  if ((f.gt -= dt) <= 0) {
    f.gt = 0.25 + r.rnd() * 0.15;
    if (d < 24 && off < 1 && (flying ? sees(r.place, f.x, h.y + 1.2, f.z, h.x, h.y + 1.2, h.z) : plain(r.place, f.x, f.y, f.z, h.x, h.z))) [f.gx, f.gz] = [h.x, h.z];
    else {
      const next = r.trail.next(f.x, f.z);
      [f.gx, f.gz] = next ? [next.x, next.z] : [h.x, h.z];
    }
    // A trunk or a pillar stands in the way: around it, and when that does not help, around the other side.
    const hangs = f.way > 0.25 && Math.hypot(f.x - f.lx, f.z - f.lz) < f.way * 0.35;
    f.hung = hangs ? f.hung + 1 : Math.max(0, f.hung - 0.5);
    [f.lx, f.lz, f.way] = [f.x, f.z, 0];
    if (f.hung) f.side = (f.id + Math.floor(f.hung / 4)) % 2 ? -1 : 1;
    else f.side = r.rnd() < 0.5 ? -1 : 1;
  }
  let [x, z] = [f.gx - f.x, f.gz - f.z];
  const n = Math.hypot(x, z) || 1;
  [x, z] = [x / n, z / n];
  let v = f.speed;
  if (shy && off < 1.5 && d < shy) {
    // Backwards, but not into a wall or a pit.
    const [bx, bz] = [f.x - ((h.x - f.x) / d) * 1.6, f.z - ((h.z - f.z) / d) * 1.6];
    if (!plain(r.place, f.x, f.y, f.z, bx, bz)) return;
    [x, z, v] = [-(h.x - f.x) / d, -(h.z - f.z) / d, f.speed * 0.8];
  } else if (shy && !lurks && d < near * 0.75 && sees(r.place, f.x, f.y + 1.4, f.z, h.x, h.y + 1.1, h.z)) return;
  else if (d < (lurks ? 6.4 : near * 0.85 + h.r) && off < 1.5) {
    // Around the hero, until it is its turn.
    [x, z, v] = [-z * f.side, x * f.side, f.speed * (lurks ? 0.8 : 0.35)];
  } else {
    f.way += v * dt;
    if (f.hung) {
      const a = (f.hung > 2 ? 1.9 : 1.2) * f.side;
      [x, z] = [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
    }
  }
  [f.wx, f.wz] = [x * v, z * v];
}

/** What embers and orbs are made of, and in what colour danger is drawn. */
const EMBER: Partial<Record<FoeKind, Look>> = { herald: 'orb', regent: 'shard' };
const HUE: Partial<Record<FoeKind, Omen['hue']>> = {
  colossus: 'fire', grove: 'spore', herald: 'water', regent: 'arcane',
  puff: 'spore', thorn: 'spore', serpent: 'spore', drowned: 'water', ogre: 'force', ringer: 'force', stag: 'force', scarab: 'force', censer: 'fire',
};
export const hueOf = (kind: FoeKind): Omen['hue'] => HUE[kind] ?? 'cold';
const HOW = { cold: 'cold', fire: 'fire', spore: 'spore', arcane: 'arcane', force: 'force', water: 'water', storm: 'storm' } as const;

function strike(r: Realm, f: Foe, h: Hero, b: Blow): void {
  const dmg = f.dmg * b.dmg;
  change(f, 'hit', b.hit);
  f.met = [];
  const habit = HABITS[f.kind];
  if (habit?.falls?.(r, f, h, b)) return;
  switch (b.does) {
    case 'shoot':
      return shoot(r, f, h, b, dmg);
    case 'pounce': {
      const d = Math.hypot(f.tx - f.x, f.tz - f.z) || 1;
      // From higher up it is longer in the air, and must not be past the hero by then.
      const air = (4 + Math.sqrt(16 + 2 * r.g * Math.max(0, f.y - f.ty))) / r.g;
      let v = Math.min(habit ? 15 : 11, d / air);
      // Where it comes down there has to be ground, and a little of it behind that.
      const pit = (far: number): boolean => pitAt(r.place, f.x + ((f.tx - f.x) / d) * far, f.z + ((f.tz - f.z) / d) * far) < 0.5;
      for (let go = 0; go < 4 && (pit(v * air) || pit(v * air * 1.2 + 0.9)); go++) v *= go < 3 ? 0.7 : 0;
      Object.assign(f, { vx: ((f.tx - f.x) / d) * v, vz: ((f.tz - f.z) / d) * v, vy: 4, grounded: false });
      return;
    }
    case 'dash':
      f.yaw = Math.atan2(f.tz - f.z, f.tx - f.x);
      return change(f, 'dash', habit?.past === undefined ? b.hit : Math.min(b.hit, (Math.hypot(f.tx - f.x, f.tz - f.z) + habit.past) / b.fast!));
    case 'embers':
      return;
    case 'call':
      return call(r, f);
    case 'rain':
      return rain(r, f, b, dmg);
    case 'wave':
      r.tell({ e: 'nova', x: f.x, y: f.y, z: f.z, r: 3, how: HOW[hueOf(f.kind)], by: -1 });
      return omen(r, f, { shape: 'wave', r: b.reach, long: 0.05, fast: b.fast ?? 9.5, dmg, push: b.push, up: b.up, hue: hueOf(f.kind), by: f.id });
    case 'rouse':
      return rouse(r, f, b);
    default:
  }
  // Both a blow with a weapon and the end of a pull hit whoever stands in the mark.
  if (isBoss(f.kind)) {
    const ring = b.mark === 'ring';
    const at = ring ? f : { x: f.x + Math.cos(f.yaw) * 3.6, y: f.y, z: f.z + Math.sin(f.yaw) * 3.6 };
    r.tell({ e: 'nova', x: at.x, y: f.y, z: at.z, r: ring ? b.reach : 3.4, how: HOW[hueOf(f.kind)], by: -1 });
  }
  for (const o of r.heroes) {
    const [dx, dz] = [o.x - f.x, o.z - f.z];
    const d = Math.hypot(dx, dz) || 0.01;
    const off = Math.atan2(dz, dx) - f.yaw;
    if (o.down || d > b.reach + o.r || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > b.half + 0.12) continue;
    // Whoever jumps is not there when the ground shakes.
    if (o.y - f.y > (b.mark === 'ring' ? 0.55 : f.h * 0.8) || f.y - o.y > 1.8) continue;
    r.hurt(o, dmg, dx / d, dz / d, b.push, b.up, f);
  }
  const front = { x: f.x + Math.cos(f.yaw) * b.reach * 0.6, y: f.y, z: f.z + Math.sin(f.yaw) * b.reach * 0.6 };
  r.smash(front.x, front.y, front.z, b.reach * 0.6);
  r.chip({ ...front, y: f.y + 0.8 }, b.reach * 0.5, dmg * 1.4, null);
  if (b.leaves) leave(r, b.mark === 'ring' ? f : front, b.leaves, b.mark === 'ring' ? b.reach * 0.55 : 2.6);
}

/** What flies: how fast, how thick, for how long, from which height, and at which height of the hero. */
interface Flight {
  look: Look;
  v: number;
  r: number;
  life: number;
  from: number;
  at: number;
  seeks?: boolean;
}
const ARROW: Flight = { look: 'deadarrow', v: 22, r: 0.15, life: 1.6, from: 1.4, at: 1 };
const SHOTS: Partial<Record<FoeKind, Flight>> = {
  mara: { look: 'orb', v: 7.5, r: 0.35, life: 5, from: 1.4, at: 1, seeks: true },
  // At the feet: the thread is for the ground.
  spider: { look: 'web', v: 13, r: 0.3, life: 2, from: 0.74, at: 0.1 },
  wisp: { look: 'orb', v: 9.5, r: 0.24, life: 2.2, from: 1, at: 1 },
  stag: { look: 'spear', v: 21, r: 0.18, life: 1.6, from: 2.3, at: 0.9 },
};
/** Everybody around it is faster for a while. */
const FASTER = 6;
function rouse(r: Realm, f: Foe, b: Blow): void {
  for (const o of r.near(f.x, f.z, b.reach)) if (o.kind !== 'dummy' && o.act !== 'sleep' && (o === f ? f.kind === 'hound' : !isBoss(o.kind)) && Math.abs(o.y - f.y) < 4) o.haste = FASTER;
  r.tell({ e: 'nova', x: f.x, y: f.y + f.h * 0.6, z: f.z, r: b.reach * 0.5, how: 'wind', by: -1 });
}

function shoot(r: Realm, f: Foe, h: Hero, b: Blow, dmg: number): void {
  const s = SHOTS[f.kind] ?? ARROW;
  const { v } = s;
  const [x, y, z] = [f.x + Math.cos(f.yaw) * 0.5, f.y + s.from, f.z + Math.sin(f.yaw) * 0.5];
  // Where the hero will be, not quite.
  const t = Math.hypot(h.x - x, h.z - z) / v;
  const [dx, dy, dz] = [f.tx + h.vx * t * 0.35 - x, f.ty + s.at - y, f.tz + h.vz * t * 0.35 - z];
  const n = Math.hypot(dx, dy, dz) || 1;
  r.shoot({ by: -1, look: s.look, x, y, z, vx: (dx / n) * v, vy: (dy / n) * v, vz: (dz / n) * v, r: s.r, dmg, push: b.push, up: 0, pierce: 0, blast: 0, fall: 0, life: s.life, brew: null, home: s.seeks ? h.id : -1, heavy: false, bounce: 0, ail: null, det: false });
}

/** Things come down where the heroes are, and where they are going. */
function rain(r: Realm, f: Foe, b: Blow, dmg: number): void {
  const hue = hueOf(f.kind);
  const list = r.heroes.filter((h) => !h.down && !h.gone);
  if (!list.length) return;
  for (let i = 0; i < b.many! + list.length - 1; i++) {
    const h = list[i % list.length]!;
    const k = Math.floor(i / list.length);
    const a = r.rnd() * Math.PI * 2;
    const d = k ? 2.4 + r.rnd() * 3 : 0;
    const [x, z] = [h.x + h.vx * 0.3 + Math.cos(a) * d, h.z + h.vz * 0.3 + Math.sin(a) * d];
    const y = floorAt(r.place, x, z);
    const at = Number.isFinite(y) && openAt(r.place, x, y + 0.6, z) ? { x, y, z } : { x: h.x, y: h.safe.y, z: h.z };
    omen(r, at, { r: b.reach, long: 0.85 + k * 0.22, dmg, push: b.push, up: b.up, hue, leaves: b.leaves ?? null, by: -1 });
  }
}

/** Everybody in the ring is drawn in while it takes a breath. */
function drags(r: Realm, f: Foe, b: Blow, dt: number): void {
  for (const h of r.heroes) {
    const [dx, dz] = [f.x - h.x, f.z - h.z];
    const d = Math.hypot(dx, dz) || 1;
    if (h.down || h.m.safe > 0 || d > b.near || d < f.r + 1.2) continue;
    // Slower than a run, so one gets out of it by running.
    r.shoved(h, (dx / d) * h.mass * 26 * dt, 0, (dz / d) * h.mass * 26 * dt);
  }
}

/** A run in a straight line. A wall ends it, and that is a good moment for everybody else. */
function run(r: Realm, f: Foe, b: Blow): void {
  const v = b.fast ?? 13.5;
  [f.vx, f.vz] = [Math.cos(f.yaw) * v, Math.sin(f.yaw) * v];
  f.thrown = 0.05;
  const habit = HABITS[f.kind];
  touch(r, f, b, habit ? b.half : f.r + 0.9, habit?.lead);
  if (b.leaves && f.t > 0.12 && Math.floor(f.t / 0.16) !== Math.floor((f.t - 1 / 60) / 0.16)) leave(r, f, b.leaves, 1.5);
  // Not over an edge.
  const ahead = floorAt(r.place, f.x + Math.cos(f.yaw) * 1.4, f.z + Math.sin(f.yaw) * 1.4);
  if (f.t < f.long && (flies(f.kind) || !(f.y - ahead > 1))) return;
  [f.vx, f.vz] = [f.vx * 0.2, f.vz * 0.2];
  f.thrown = 0;
  // Brass runs three times before it stops.
  if (f.kind === 'regent' && phaseOf(f) > 0 && f.side < 2) {
    const h = r.hero(f.target);
    f.side = f.side === 1.5 ? 2 : 1.5;
    if (h && !h.down) return again(r, f, h, b);
  }
  f.side = 1;
  change(f, 'rest', b.rest);
}
function again(r: Realm, f: Foe, h: Hero, b: Blow): void {
  [f.tx, f.ty, f.tz] = [h.x, h.y, h.z];
  f.yaw = Math.atan2(h.z - f.z, h.x - f.x);
  change(f, 'wind', b.wind * 0.7);
  r.tell({ e: 'wind', id: f.id });
}

function touch(r: Realm, f: Foe, b: Blow, reach: number, lead = 0): void {
  for (const h of r.heroes) {
    const [dx, dz] = [h.x - f.x - Math.cos(f.yaw) * lead, h.z - f.z - Math.sin(f.yaw) * lead];
    const d = Math.hypot(dx, dz) || 0.01;
    if (h.down || f.met.includes(h.id) || d > reach + h.r + 0.2 || h.y - f.y > f.h * 0.8 || f.y - h.y > 1.6) continue;
    f.met.push(h.id);
    r.hurt(h, f.dmg * b.dmg, dx / d, dz / d, b.push, b.up, f);
    if (b.leaves) leave(r, h, b.leaves, 1.4);
  }
}

/** Three rings of embers, each one turned a little. Brass sends out a turning wheel of them instead. */
function embers(r: Realm, f: Foe, b: Blow): void {
  const wheel = f.kind === 'regent';
  const n = Math.floor(f.t / (wheel ? 0.12 : 0.36));
  if (n > (wheel ? 10 : 2) || f.met.includes(-1 - n)) return;
  f.met.push(-1 - n);
  const count = wheel ? 4 : 14;
  const v = f.kind === 'herald' ? 7.5 : 9;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (wheel ? n * 0.24 : (n * Math.PI) / count);
    r.shoot({ by: -1, look: EMBER[f.kind] ?? 'shard', x: f.x + Math.cos(a) * 1.5, y: f.y + 1.1, z: f.z + Math.sin(a) * 1.5, vx: Math.cos(a) * v, vy: 0, vz: Math.sin(a) * v, r: 0.28, dmg: f.dmg * b.dmg, push: b.push, up: 0, pierce: 0, blast: 0, fall: 0, life: 3.4, brew: null, home: -1, heavy: false, bounce: 0, ail: null, det: false });
  }
}

/** Those who live here come up around it. */
function call(r: Realm, f: Foe): void {
  const kinds = locals(r);
  summon(r, f as Spot, 3 + r.heroes.length, 5, 7.5, f.room, kinds.length ? kinds : ['bones']);
  r.tell({ e: 'nova', x: f.x, y: f.y, z: f.z, r: 6, how: HOW[hueOf(f.kind)], by: -1 });
}

/** A dummy walks back to its place when it has been left alone for a while. */
function stand(f: Foe, r: Realm, dt: number): void {
  const home = f.home!;
  let [best, far] = [null as Hero | null, 14];
  for (const h of r.heroes) {
    const d = Math.hypot(h.x - f.x, h.z - f.z);
    if (d < far) [best, far] = [h, d];
  }
  if (best) turnTo(f, Math.atan2(best.z - f.z, best.x - f.x), dt * 5);
  const [dx, dz] = [home.x - f.x, home.z - f.z];
  const d = Math.hypot(dx, dz);
  if (f.still < 1.5 || !f.grounded || d === 0) return;
  if (d < 0.12 || Math.abs(f.y - home.y) > 0.5) return void Object.assign(f, { ...home, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, ox: home.x, oy: home.y, oz: home.z });
  const v = Math.min(4.5, d * 6);
  [f.wx, f.wz] = [(dx / d) * v, (dz / d) * v];
}
