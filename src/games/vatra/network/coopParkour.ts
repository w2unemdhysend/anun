import type { Doing } from '../link/talk';
import { DOES } from '../link/pack';
import { jumpSpeed } from '../player/moves';
import { WEIGHTS } from '../player/weight';
import { burdenOf, DASH, flows, footed } from '../player/parkour';
import { crash, doomed, finishes, HIGH } from '../player/parkourCombat';
import type { Realm } from '../realm/realm';
import type { Hero, News } from '../realm/types';
import { floorAt } from '../world/ground';
import type { Spot } from '../world/plan';

/**
 * What heroes do for each other on their way up, and what of the moves of a guest goes over the line. A guest moves its own hero and says what
 * it did; the host looks whether that can be, does what follows from it, and tells the others.
 */

/* ------------------------------------------------------------ up from a friend */

/** Metres a friend throws somebody up: over the edge of a roost, and high enough for a plunge. */
const THROW = 8.6;
/** The shield: how far from its middle the feet may be, and in which height above the feet of the warrior it lies. */
const RIM = 1.05;
const SHIELD = { low: 0.7, high: 2.3 } as const;
/** So long a warrior has to stand still until the shield is a step for others. Iron skin holds it at once. */
const HOLDS = 0.3;

/** This warrior holds the shield so that a friend can jump from it. */
export function shields(r: Realm, o: Hero): boolean {
  if (o.cls !== 'warrior' || o.down || o.gone || !o.grounded || o.m.roll > 0 || o.m.finish) return false;
  if (o.gift <= 0 && o.m.still < HOLDS) return false;
  return r.heroes.some((h) => h !== o && !h.down && !h.gone && !h.grounded && Math.hypot(h.x - o.x, h.z - o.z) < 4.5 && h.y > o.y - 0.5);
}
/** Whether a friend throws this hero up now. Once until its feet have been on the ground again. */
export function launches(r: Realm, h: Hero): boolean {
  const { m } = h;
  if (h.grounded || m.borne || m.climb || m.finish || h.stun > 0 || r.heroes.length < 2) return false;
  if (h.vy < 0.5)
    for (const o of r.heroes) {
      if (o === h || h.y - o.y < SHIELD.low || h.y - o.y > SHIELD.high || Math.hypot(h.x - o.x, h.z - o.z) > RIM || !shields(r, o)) continue;
      return throws(r, h, o.id, 'shield');
    }
  // Into the field with a jump: whoever only stands in it stays where they are.
  if (m.sprung)
    for (const z of r.zones) {
      if (z.kind !== 'stasis' || z.by === h.id || z.by < 0 || Math.hypot(h.x - z.x, h.z - z.z) > z.r || Math.abs(h.y - z.y) > z.r + 1) continue;
      return throws(r, h, z.by, 'field');
    }
  return false;
}
function throws(r: Realm, h: Hero, from: number, how: 'shield' | 'field'): boolean {
  const { m } = h;
  footed(m);
  Object.assign(m, { borne: true, sprung: true, plunge: null, fell: 0, dash: 0, roll: 0, want: 9, loose: 0.1 });
  Object.assign(h, { vy: jumpSpeed(r.g, THROW), thrown: 0, wy: undefined, sure: 0 });
  r.tell({ e: 'launch', by: h.id, from, x: h.x, y: h.y, z: h.z, how });
  return true;
}

/* ------------------------------------------------------------ over the line */

/** What a guest tells the host about its own moves, out of the news about its own hero. */
export function heard(n: News, h: Hero): Doing | null {
  if (!('by' in n) || n.by !== h.id) return null;
  const at = (q: Spot): Spot => ({ x: q.x, y: q.y, z: q.z });
  switch (n.e) {
    case 'climb':
      return { k: 'climb', at: at(n), to: { x: n.tx, y: n.ty, z: n.tz }, long: n.long };
    case 'kick':
      return { k: 'kick', at: at(n), nx: n.nx, nz: n.nz };
    case 'dash':
    case 'slide':
      return { k: n.e, at: at(n), dx: n.dx, dz: n.dz };
    case 'plunge':
      return { k: 'plunge', at: at(n), high: n.high };
    case 'launch':
      return n.how === 'chain' ? null : { k: 'launch', at: at(n), from: n.from, how: n.how };
    case 'finish':
      return { k: 'finish', id: n.id };
    default:
      return null;
  }
}

/** What the host still believes: a word may come late, and two packets may have changed places. */
const PATIENCE = 0.4;
const NEAR = 9;
/** Where each guest was last, and when: nobody is suddenly somewhere else. */
const seen = new WeakMap<Hero, Spot & { t: number }>();
const FASTEST = 42;
/**
 * Whether a hero can be there now, coming from where it was. A dash is 34 m/s and a plunge 26, so there is room for all of that and for packets
 * that come in a bunch, and not for a leap across the map.
 */
export function follows(r: Realm, h: Hero, at: Spot): boolean {
  const was = seen.get(h);
  const far = was ? Math.hypot(at.x - was.x, at.y - was.y, at.z - was.z) : Math.hypot(at.x - h.x, at.y - h.y, at.z - h.z);
  const time = was ? r.time - was.t : 0;
  if (far > NEAR + FASTEST * Math.min(3, time)) return false;
  if (was) Object.assign(was, { x: at.x, y: at.y, z: at.z, t: r.time });
  else seen.set(h, { x: at.x, y: at.y, z: at.z, t: r.time });
  return true;
}
/** The host has set somebody down there: they begin anew at that place, whatever their last packets said. */
export const setDown = (r: Realm, h: Hero, at: Spot): void => void seen.set(h, { x: at.x, y: at.y, z: at.z, t: r.time });

/** What a packet says about hands and feet of somebody who is played elsewhere. When it began was told by the news already. */
export function moved(h: Hero, does: number): void {
  const { m } = h;
  if (does & DOES.plunge) {
    if (m.plunge === null) Object.assign(m, { plunge: h.y, fell: 0 });
  } else if (m.plunge !== null && m.fell > 0.12) m.plunge = null;
  if (does & DOES.slide) m.slide ||= 1e-3;
  else if (m.slide > 0.12) m.slide = 0;
  // Let go, or on top already.
  if (!(does & DOES.climb) && m.climb && m.climb.t > (m.climb.chain ? 0.6 : 0.12)) m.climb = null;
  const weight = WEIGHTS[does >> 6];
  if (weight && weight !== h.dress.weight) h.dress = { ...h.dress, weight };
}
/** So deep, and no deeper, somebody can get into the ground in one step. Whoever is deeper stands beside a block, and not in it. */
const SUNK = 1;
/** Between two packets everybody goes on as fast as before. An edge and the ground end that: out of a plunge it would be 75 cm into the stone. */
export function ends(r: Realm, h: Hero): void {
  const { climb } = h.m;
  if (climb && h.y > climb.to.y + 0.02) h.y = climb.to.y + 0.02;
  const low = floorAt(r.place, h.x, h.z);
  if (h.y < low && h.y > low - SUNK) h.y = low;
}
/** News of a friend's hero, in the browser of a guest: from here on it runs by itself. */
export function shown(h: Hero, n: News): void {
  const { m } = h;
  switch (n.e) {
    case 'climb':
      return void Object.assign(m, { climb: { t: 0, long: n.long, from: { x: n.x, y: n.y, z: n.z }, to: { x: n.tx, y: n.ty, z: n.tz } }, dash: 0, slide: 0, plunge: null, act: null });
    case 'kick':
      return void Object.assign(m, { kicks: m.kicks + 1, kicked: 0, kx: n.nx, kz: n.nz, climb: null, dash: 0 });
    case 'dash':
      return void Object.assign(m, { dash: DASH, dx: n.dx, dz: n.dz, act: null, climb: null });
    case 'slide':
      return void Object.assign(m, { slide: 1e-3, dx: n.dx, dz: n.dz, act: null });
    case 'plunge':
      return void Object.assign(m, { plunge: null, fell: 0 });
    case 'launch':
      if (n.how === 'chain') return;
      return void Object.assign(m, { plunge: null, climb: null, dash: 0, borne: true });
    case 'finish':
      return void Object.assign(m, { finish: { t: 0, long: n.long, foe: n.id, duo: n.duo }, act: null, roll: 0 });
  }
}

/** A guest has done something with its own hero. */
export function does(r: Realm, h: Hero, d: Extract<Doing, { k: 'climb' | 'kick' | 'dash' | 'slide' | 'plunge' | 'launch' | 'finish' }>): void {
  const { m } = h;
  if (h.down || h.gone) return;
  const b = burdenOf(h);
  if ('at' in d && Math.hypot(d.at.x - h.x, d.at.y - h.y, d.at.z - h.z) > NEAR) return;
  const late = (more = 0): void => {
    flows(h);
    m.flow += PATIENCE + more;
  };
  switch (d.k) {
    case 'climb': {
      const y = floorAt(r.place, d.to.x, d.to.z);
      if (!(Math.abs(y - d.to.y) < 0.6) || d.to.y - d.at.y > b.hold + 0.6 || Math.hypot(d.to.x - d.at.x, d.to.z - d.at.z) > 2.6) return;
      m.climb = { t: 0, long: Math.max(0.1, Math.min(1, d.long)), from: d.at, to: d.to };
      footed(m);
      late(m.climb.long);
      return r.tell({ e: 'climb', by: h.id, ...d.at, tx: d.to.x, ty: d.to.y, tz: d.to.z, long: m.climb.long });
    }
    case 'kick':
      // One more than allowed is a packet that was late, and not a cheat.
      if (m.kicks > b.kicks) return;
      Object.assign(m, { kicks: m.kicks + 1, kicked: 0, dash: 0, dashes: 0, climb: null });
      late();
      return r.tell({ e: 'kick', by: h.id, ...d.at, nx: d.nx, nz: d.nz });
    case 'dash':
      if (m.dashes > 1) return;
      Object.assign(m, { dash: DASH, dashes: m.dashes + 1, dx: d.dx, dz: d.dz, act: null, safe: Math.max(m.safe, 0.2), climb: null });
      r.dives.delete(h.id);
      late(DASH);
      return r.tell({ e: 'dash', by: h.id, ...d.at, dx: d.dx, dz: d.dz });
    case 'slide':
      Object.assign(m, { slide: 1e-4, dx: d.dx, dz: d.dz, act: null, safe: Math.max(m.safe, 0.28) });
      late();
      return r.tell({ e: 'slide', by: h.id, ...d.at, dx: d.dx, dz: d.dz });
    case 'launch': {
      const o = r.hero(d.from);
      if (!o || o === h || m.borne) return;
      if (d.how === 'shield' ? o.cls !== 'warrior' || Math.hypot(o.x - d.at.x, o.z - d.at.z) > RIM + 2.5 : !r.zones.some((z) => z.kind === 'stasis' && z.by === o.id)) return;
      footed(m);
      m.borne = true;
      return r.tell({ e: 'launch', by: h.id, from: d.from, ...d.at, how: d.how });
    }
    case 'plunge': {
      const y = floorAt(r.place, d.at.x, d.at.z);
      if (d.high < HIGH - 0.4 || d.high > 40 || !(Math.abs(y - d.at.y) < 1)) return;
      m.plunge = null;
      return crash(r, h, d.at, d.high);
    }
    case 'finish': {
      const f = doomed(r, h);
      const it = f?.id === d.id ? f : r.foes.find((q) => q.id === d.id && q.hp > 0 && Math.hypot(q.x - h.x, q.z - h.z) < q.r + 7);
      if (!it) return;
      // It broke here a little earlier than there, and may just have got up again.
      if (it.broken <= 0 && !(it.jar === 0 && it.rest > 0)) return;
      return finishes(r, h, it);
    }
  }
}
