import { HALL, NIGHT, type FoeId } from '../types';
import type { Body, Fighter } from './bodies';
import { ARCHER, CHAMPIONS, crowdOf, DARK, DAWN, FOE, KNIGHT, LOST, MOROK, morokHealth, rankAt, RUSHES, SEEN, SPAWN, waveAt } from './data';
import { BODY, settle, type Place } from './walk';
import { standing, type World } from './world';

/** Who comes, from where, and what the dead do. */

const TURN = Math.PI * 2;

/** Sends the dead: always some, now and then a crowd, a champion, and Morok at the end. */
export class Director {
  private owed = 0;
  private champion = 0;
  private rush = 0;
  private dawn = false;
  constructor(private readonly waves: boolean) {}

  send(w: World, dt: number): void {
    if (this.waves) this.night(w, dt);
    if (this.dawn || w.time < NIGHT) return;
    this.dawn = true;
    rise(w);
  }

  /** Somebody has kindled a brazier for the first time. */
  seen(w: World): void {
    const { count, minute } = SEEN;
    if (this.waves) rush(w, { kind: 'bones', count: count + (minute * w.time) / 60, ring: false }, crowdOf(w.heroes.length).rate * w.thin);
  }

  private night(w: World, dt: number): void {
    const wave = waveAt(w.time);
    const more = crowdOf(w.heroes.length).rate * w.thin;
    const free = Math.floor(w.room * wave.crowd) - w.foes.length;
    // When it is full nothing is saved up: a break stays a break.
    this.owed = free > 0 ? this.owed + wave.rate * more * dt * (this.dawn ? DAWN : 1) : 0;
    for (; this.owed >= 1; this.owed--) come(w, pick(w, wave.mix));
    while (CHAMPIONS[this.champion] && w.time >= CHAMPIONS[this.champion].at) champions(w, CHAMPIONS[this.champion++]);
    while (RUSHES[this.rush] && w.time >= RUSHES[this.rush].at) rush(w, RUSHES[this.rush++], more);
  }
}

function pick(w: World, mix: Partial<Record<FoeId, number>>): FoeId {
  let at = w.random();
  for (const kind in mix) if ((at -= mix[kind as FoeId] ?? 0) < 0) return kind as FoeId;
  return 'bones';
}

const rank = (w: World): number => Math.min(3, Math.floor(rankAt(w.time) + w.random()));

function come(w: World, kind: FoeId, at = spot(w), elite = false): Body {
  return w.add(kind, at.x, at.z, { rank: rank(w), elite });
}

/** In a full vault the farthest of the common dead goes, so that somebody more important can come. */
function makeRoom(w: World): void {
  const alive = w.foes.filter((b) => b.alive);
  if (alive.length < w.room) return;
  let far: Body | null = null;
  for (const b of alive) if (!b.elite && b.kind !== 'morok' && (!far || nearest(w, b.x, b.z) > nearest(w, far.x, far.z))) far = b;
  if (far) w.vanish(far);
}

function champions(w: World, { kind, count }: { kind: FoeId; count: number }): void {
  // Two more heroes meet one champion more.
  const all = count + Math.floor((w.heroes.length - 1) / 2);
  for (let i = 0; i < all; i++) {
    makeRoom(w);
    const { x, z } = come(w, kind, spot(w), true);
    w.tell({ type: 'elite', x, z });
  }
}

function rush(w: World, { kind, count, ring }: { kind: FoeId; count: number; ring: boolean }, more: number): void {
  const free = Math.max(0, w.room - w.foes.length);
  const all = Math.min(free, Math.max(1, Math.round(count * more)));
  const start = spot(w);
  const middle = someone(w);
  for (let i = 0; i < all; i++) {
    const angle = (i / all) * TURN;
    const far = ring ? SPAWN.near + 0.5 : Math.sqrt(i) * 0.6;
    const [x, z] = ring ? [middle.x + Math.cos(angle) * far, middle.z + Math.sin(angle) * far] : [start.x + Math.cos(i * 2.4) * far, start.z + Math.sin(i * 2.4) * far];
    come(w, kind, fits(w, x, z) ? { x, z } : ring ? spot(w) : start);
  }
}

const someone = (w: World): Fighter => {
  const here = w.heroes.filter(standing);
  const all = here.length ? here : w.heroes.filter((h) => !h.gone);
  return all[Math.floor(w.random() * all.length)];
};

const nearest = (w: World, x: number, z: number): number => {
  let near = Infinity;
  for (const h of w.heroes) if (!h.gone) near = Math.min(near, Math.hypot(h.x - x, h.z - z));
  return near;
};
const fits = (w: World, x: number, z: number): boolean => Math.hypot(x, z) < HALL - 1.2 && nearest(w, x, z) >= SPAWN.near;

/** A place just outside of what a hero can see, in the hall and not in a column. */
function spot(w: World): Place {
  let best: Place = { x: 0, z: 0 };
  let most = -1;
  for (let i = 0; i < 30; i++) {
    const h = someone(w);
    const angle = w.random() * TURN;
    const far = SPAWN.near + 0.3 + w.random() * (SPAWN.far - SPAWN.near - 0.3);
    const at = { x: h.x + Math.cos(angle) * far, z: h.z + Math.sin(angle) * far };
    settle(at, 1.2);
    if (fits(w, at.x, at.z)) return at;
    const near = nearest(w, at.x, at.z);
    if (near > most) [best, most] = [at, near];
  }
  return best;
}

/* ------------------------------------------------------------ what they do */

export function throwBack(b: Body, x: number, z: number, metres: number): void {
  if (b.kind === 'morok') return;
  const far = Math.hypot(b.x - x, b.z - z) || 1;
  // The friction below stops a throw after a sixth of its speed.
  const force = (metres * 6) / (b.elite || b.kind === 'knight' ? 3 : 1);
  b.px = ((b.x - x) / far) * force;
  b.pz = ((b.z - z) / far) * force;
}

/** Throws back and stuns everybody around. */
export function scare(w: World, x: number, z: number, r: number, metres: number, stun: number): void {
  w.zone('bell', x, z, r, 0.6, { grow: 0.4 });
  for (const b of w.near(x, z, r)) {
    throwBack(b, x, z, metres);
    if (b.kind !== 'morok') b.stun = Math.max(b.stun, stun);
  }
}

export function act(w: World, dt: number): void {
  const friction = Math.exp(-6 * dt);
  // Whoever comes during this step has time until the next one.
  const count = w.foes.length;
  for (let i = 0; i < count; i++) {
    const b = w.foes[i];
    if (!b.alive) continue;
    b.hurt += dt;
    b.swing += dt;
    for (let seat = 0; seat < 4; seat++) if (b.touch[seat] > 0) b.touch[seat] -= dt;
    if (b.burnLeft > 0 && !smoulder(w, b, dt)) continue;
    b.slowed = b.slowLeft > 0;
    if (b.slowed) b.slowLeft -= dt;
    b.dark = !w.lit(b.x, b.z);
    b.think -= dt;
    if (b.think <= 0 && !look(w, b)) continue;
    if (b.stun > 0) b.stun = Math.max(0, b.stun - dt);
    else if (b.goal >= 0) MINDS[b.kind](w, b, w.hero(b.goal)!, dt);
    b.x += b.px * dt;
    b.z += b.pz * dt;
    b.px *= friction;
    b.pz *= friction;
  }
  w.crowd.spread();
  for (const b of w.foes) if (b.alive) hold(w, b);
}

/** How often fire counts. */
const TICK = 0.4;
/** Returns false when the fire was the end of it. */
function smoulder(w: World, b: Body, dt: number): boolean {
  b.burning = true;
  b.burnLeft -= dt;
  b.scorch += b.burn * dt;
  b.ticks += dt;
  if (b.ticks < TICK && b.burnLeft > 0) return true;
  const { scorch } = b;
  b.scorch = b.ticks = 0;
  if (b.burnLeft <= 0) b.burning = false;
  // While it burns a death counts as one by fire.
  b.burnLeft = Math.max(b.burnLeft, 1e-6);
  const left = w.strike(b, scorch, b.burnBy, false);
  if (!b.burning) b.burnLeft = 0;
  return left > 0;
}

/** Looks for the nearest hero, twice a second. Returns false when it was left behind and has gone to another side. */
function look(w: World, b: Body): boolean {
  b.think = 0.4 + w.random() * 0.2;
  let near = Infinity;
  b.goal = -1;
  for (const h of w.heroes) {
    const far = Math.hypot(h.x - b.x, h.z - b.z);
    if (standing(h) && far < near) [near, b.goal] = [far, h.id];
  }
  if (b.goal < 0 || near < LOST || b.elite || b.kind === 'morok') return true;
  const at = spot(w);
  const other = w.add(b.kind, at.x, at.z, { rank: b.rank });
  Object.assign(other, { hp: b.hp, maxHp: b.maxHp });
  w.vanish(b);
  return false;
}

function hold(w: World, b: Body): void {
  if (b.kind !== 'mara' && b.kind !== 'morok') {
    const block = w.crowd.block(b.x, b.z);
    if (block) around(w, b, block);
  }
  const far = Math.hypot(b.x, b.z);
  if (far <= HALL - b.r) return;
  b.x *= (HALL - b.r) / far;
  b.z *= (HALL - b.r) / far;
}

/** Out of a column, and on around it on the side that is nearer. */
function around(w: World, b: Body, [x, z, r]: readonly [number, number, number]): void {
  const [dx, dz] = [b.x - x, b.z - z];
  const far = Math.hypot(dx, dz) || 0.001;
  if (far >= r + b.r) return;
  const [nx, nz] = [dx / far, dz / far];
  b.x = x + nx * (r + b.r);
  b.z = z + nz * (r + b.r);
  const h = b.stun > 0 ? undefined : w.hero(b.goal);
  if (!h) return;
  const turn = nx * (h.z - b.z) - nz * (h.x - b.x);
  // Straight behind the column each of them picks a side, so they part like water.
  const side = Math.abs(turn) < 0.3 ? (b.id % 2 ? 1 : -1) : Math.sign(turn);
  const step = b.speed / 60;
  b.x -= nz * side * step;
  b.z += nx * side * step;
}

/** One step towards a place, or away from it with a negative `way`. */
function go(b: Body, x: number, z: number, dt: number, way = 1): void {
  const [dx, dz] = [x - b.x, z - b.z];
  const far = Math.hypot(dx, dz);
  if (far < 0.01) return;
  const step = (b.speed * (b.dark ? DARK.speed : 1) * (b.slowed ? 1 - b.slow : 1) * way * dt) / far;
  b.x += dx * step;
  b.z += dz * step;
}

const gap = (b: Body, h: Fighter): number => Math.hypot(h.x - b.x, h.z - b.z) - b.r - BODY;
const damageOf = (b: Body): number => b.damage * (b.dark ? DARK.damage : 1);
const eye = (b: Body, h: Fighter): void => void (b.face = Math.atan2(h.z - b.z, h.x - b.x));

/** The arm goes up, stays there for a moment and comes down. Returns true at the moment of the blow. */
function swings(b: Body, near: boolean, dt: number): boolean {
  const { every, lift } = FOE[b.kind];
  b.next -= dt;
  if (b.lift > 0) return (b.lift -= dt) <= 0;
  if (!near || b.next > 0) return false;
  b.next = every;
  b.lift = lift;
  b.swing = 0;
  return false;
}

/** Walks up and hits. Whoever has stepped back in time is not hit. */
function brawl(w: World, b: Body, h: Fighter, dt: number): void {
  const { reach } = FOE[b.kind];
  eye(b, h);
  const far = gap(b, h);
  if (swings(b, far < reach, dt)) {
    if (gap(b, h) < reach + 0.35) w.wound(h, damageOf(b));
  } else if (b.lift <= 0 && far > reach * 0.5) go(b, h.x, h.z, dt);
}

const MINDS: Record<FoeId, (w: World, b: Body, h: Fighter, dt: number) => void> = {
  bones: brawl,
  crawler: brawl,
  mara: brawl,
  archer(w, b, h, dt) {
    eye(b, h);
    const far = gap(b, h);
    if (swings(b, far < FOE.archer.reach, dt)) {
      const { speed } = ARCHER;
      w.shoot({ kind: 'bone', x: b.x, z: b.z, vx: Math.cos(b.face) * speed, vz: Math.sin(b.face) * speed, life: 2, by: -1, damage: damageOf(b), through: 0, r: 0.22, burst: 0, goal: null });
    } else if (b.lift <= 0 && far > FOE.archer.reach * 0.8) go(b, h.x, h.z, dt);
    else if (b.lift <= 0 && far < ARCHER.shy) go(b, h.x, h.z, dt, -0.7);
  },
  /** The sword comes down where the hero stood when it went up. */
  knight(w, b, h, dt) {
    const far = gap(b, h);
    const { reach, lift } = FOE.knight;
    if (b.lift <= 0) eye(b, h);
    const before = b.lift;
    swings(b, far < reach, dt);
    if (b.lift > 0 && before <= 0) w.zone('warn', h.x, h.z, KNIGHT.r * (b.elite ? 1.25 : 1), lift, { blow: damageOf(b) });
    if (b.lift <= 0 && far > reach * 0.6) go(b, h.x, h.z, dt);
  },
  morok(w, b, h, dt) {
    brawl(w, b, h, dt);
    const boss = b.boss!;
    const share = b.hp / b.maxHp;
    const stage = 1 + MOROK.stages.filter((s) => share <= s).length;
    if (stage > boss.stage) {
      boss.stage = stage;
      boss.call = boss.slam = 0.5;
      b.speed = FOE.morok.speed * MOROK.speed[stage - 1];
      w.tell({ type: 'morok', stage, x: b.x, z: b.z });
    }
    boss.fan -= dt;
    boss.slam -= dt;
    boss.call -= dt;
    boss.blow -= dt;
    const at = boss.stage - 1;
    if (boss.fan <= 0) {
      boss.fan = MOROK.fan.every[at];
      fan(w, b, h, MOROK.fan.bolts[at]);
    }
    if (boss.slam <= 0) {
      boss.slam = MOROK.slam.every[at];
      for (let i = 0; i < MOROK.slam.count[at]; i++) warn(w, i);
    }
    if (boss.call <= 0) {
      boss.call = MOROK.call.every[at];
      const free = w.room - w.foes.length;
      for (let i = 0; i < Math.min(free, MOROK.call.count[at]); i++) come(w, 'mara');
    }
    if (boss.blow <= 0) {
      boss.blow = MOROK.blow.every[at];
      blowOut(w);
    }
  },
};

/** Morok. */
function rise(w: World): void {
  makeRoom(w);
  const at = spot(w);
  const b = w.add('morok', at.x, at.z);
  b.hp = b.maxHp = morokHealth(w.heroes.length);
  b.boss = { stage: 1, fan: 3, slam: 5, call: 9, blow: 14 };
  w.tell({ type: 'morok', stage: 1, x: b.x, z: b.z });
}

function fan(w: World, b: Body, h: Fighter, bolts: number): void {
  const { apart, speed, damage, life } = MOROK.fan;
  const middle = Math.atan2(h.z - b.z, h.x - b.x);
  for (let i = 0; i < bolts; i++) {
    const face = middle + apart * (i - (bolts - 1) / 2);
    w.shoot({ kind: 'dark', x: b.x, z: b.z, vx: Math.cos(face) * speed, vz: Math.sin(face) * speed, life, by: -1, damage, through: 0, r: 0.3, burst: 0, goal: null });
  }
}

/** The first blow is meant for a hero, the others come down around him. */
function warn(w: World, i: number): void {
  const { r, warn: life, damage, ground } = MOROK.slam;
  const h = someone(w);
  const angle = w.random() * TURN;
  const far = i ? 3 + w.random() * 3 : 0;
  w.zone('warn', h.x + Math.cos(angle) * far, h.z + Math.sin(angle) * far, r, life, { blow: damage, stays: ground });
}

/** The next brazier goes out. It can be seen coming. */
function blowOut(w: World): void {
  const burning = w.braziers.flatMap((b, i) => (b.lit >= 1 ? [i] : []));
  if (!burning.length) return;
  const index = burning[Math.floor(w.random() * burning.length)];
  const { x, z } = w.braziers[index];
  w.zone('warn', x, z, 2.2, MOROK.blow.warn, { brazier: index });
}
