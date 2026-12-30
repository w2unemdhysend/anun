import type { Ail } from '../combat/ails';
import { FOES, isBoss } from '../realm/kinds';
import type { Foe, Omen } from '../realm/types';
import { LYING } from './cast';
import { BEAM, MARK, SPRITE } from './glsl-fx';
import { announce, carried, marked } from './habits';
import type { Scene } from './scene';
import { AFFIX, affixNo, AIL, curtainOf, gauged, grand, HUE, OMEN, SIGN, signsOf } from './signs';

const { PI, sin, cos, min, max, hypot, random } = Math;

/** How a blow is announced. The common dead only draw it on the ground, everybody larger puts a curtain up along its edge as well. */
export function warn(n: Scene, f: Foe, x: number, y: number, z: number): void {
  carried(n, f, x, y, z);
  if (f.act !== 'wind' && f.act !== 'dash') return;
  const b = FOES[f.kind].blows[f.mode];
  if (!b) return;
  const { fx } = n;
  const t = min(1, f.t / max(0.01, f.long));
  const winding = f.act === 'wind';
  const big = grand(f);
  const sign = big ? 1 + (f.id % 7) : 0;
  const curtain = curtainOf(f, b);
  if (winding && announce(n, f, b, x, y, z, t)) return;
  switch (b.mark) {
    case 'arc':
    case 'ring':
      if (!winding) return;
      if (b.does === 'wave') {
        // It starts here and runs a long way: only the start is marked, and that it goes outwards.
        fx.mark(MARK.charge, x, y, z, 2.6, HUE.blood, 0.95, 0, 0, t);
        fx.veils.ring(x, y, z, f.r + 0.7, t, HUE.blood, 0.8, sign, 1.2);
        return;
      }
      fx.mark(b.mark === 'arc' ? MARK.arc : MARK.ring, x, y, z, b.reach, HUE.blood, 0.95, f.yaw, b.half, t, 1, sign);
      if (b.does === 'pull') fx.mark(MARK.well, x, y, z, b.reach * 0.98, HUE.blood, 0.35 + 0.35 * t);
      if (curtain === 'arc') fx.veils.arc(x, y, z, b.reach, b.half, f.yaw, t, HUE.blood, 0.9, sign);
      else if (curtain) fx.veils.ring(x, y, z, b.reach, t, HUE.blood, 0.9, sign);
      return;
    case 'lane': {
      // Once it runs, only what still lies ahead of it is dangerous.
      const long = b.reach * (winding ? 1 : 1 - t);
      if (long < 0.6) return;
      const half = long / 2;
      const wide = b.half * 1.08;
      fx.mark(MARK.lane, x + cos(f.yaw) * half, y, z + sin(f.yaw) * half, half, HUE.blood, 0.95, f.yaw, 0, winding ? t : 1, wide / half, sign);
      if (curtain) fx.veils.lane(x, y, z, long, wide, f.yaw, winding ? t : 1, HUE.blood, 0.9, sign);
      return;
    }
    default:
  }
  if (!winding) return;
  if (f.kind === 'archer') fx.stretch(BEAM.line, x + cos(f.yaw) * (4 + 14 * t), y + 1.35, z + sin(f.yaw) * (4 + 14 * t), x, y + 1.35, z, 0.045, HUE.blood, 0.75 * t);
  else if (b.does === 'shoot' || b.does === 'embers') {
    const large = isBoss(f.kind) ? 2.4 : 1;
    const hue = b.leaves === 'fire' ? HUE.fire : HUE.soul;
    fx.sprite(SPRITE.orb, x + cos(f.yaw) * 0.5 * large, y + f.h * 0.74, z + sin(f.yaw) * 0.5 * large, (0.15 + 0.32 * t) * large, hue, t, f.id);
    if (large > 1) n.stage.lamp(x, y + f.h * 0.7, z, 9, hue, 1.8 * t);
  } else if (b.does === 'call' || b.does === 'rain') {
    fx.mark(MARK.sigil, x, y, z, 2.6, b.does === 'call' ? HUE.bone : HUE.blood, 0.8, 0, 0.5, min(1, t * 1.6), 1, 1 + (f.id % 7));
  }
}

/** Danger that has a place of its own: something comes down there, or a ring starts from it. */
export function omen(n: Scene, o: Omen): void {
  if (!n.near(o) || marked(n, o)) return;
  const { fx } = n;
  const hue = OMEN[o.hue];
  const t = min(1, o.t / max(0.01, o.long));
  const seed = 1 + (o.id % 7);
  if (o.shape === 'disc') {
    fx.mark(MARK.ring, o.x, o.y, o.z, o.r, hue, 0.95, 0, PI, t, 1, seed);
    fx.veils.ring(o.x, o.y, o.z, o.r, t, hue, 0.9, seed);
    if (o.tied || o.by < 0) {
      // It comes out of whoever carries it, or out of what is left of them: it swells instead of falling.
      fx.sprite(SPRITE.wisp, o.x, o.y + 0.5, o.z, 0.4 + 0.9 * t, hue, 0.35 + 0.5 * t, seed);
      n.stage.lamp(o.x, o.y + 0.8, o.z, o.r + 3, hue, 1.6 * t);
      return;
    }
    // The last moment of the fall can be seen.
    const left = o.long - o.t;
    if (left > 0.5 || left < 0) return;
    const y = o.y + left * 24;
    fx.stretch(BEAM.line, o.x, y + 4.5, o.z, o.x, y, o.z, 0.30, hue, 0.9);
    fx.sprite(SPRITE.wisp, o.x, y, o.z, 0.55, hue, 1, seed);
    return;
  }
  if (o.t < o.long) {
    fx.mark(MARK.charge, o.x, o.y, o.z, 2.6, hue, 0.95, 0, 0, t);
    fx.veils.ring(o.x, o.y, o.z, 1.3, t, hue, 0.9, seed, 1.2);
    return;
  }
  const r = (o.t - o.long) * o.fast;
  if (r < 0.2 || r > o.r) return;
  const left = min(1, (o.r - r) / 2.2);
  fx.veils.wave(o.x, o.y, o.z, r, 0.72, hue, left, seed);
  // What it leaves on the ground right behind it.
  fx.mark(MARK.ring, o.x, o.y - 0.01, o.z, r, hue, 0.34 * left, 0, PI, 0);
  if (n.tick && n.rich)
    for (let i = 0; i < 3; i++) {
      const a = random() * PI * 2;
      fx.mote({ x: o.x + cos(a) * r, y: o.y + 0.2, z: o.z + sin(a) * r, vx: cos(a) * o.fast * 0.5, vy: 1 + random() * 2, vz: sin(a) * o.fast * 0.5, fall: 6, size: 0.05, life: 0.5, hue });
    }
}

const has: Ail[] = ['oiled', 'oiled', 'oiled', 'oiled', 'oiled'];
/** What stands over a head: how much is left of it and of its balance, what it is, and what others have laid on it. */
export function heads(n: Scene, f: Foe, x: number, y: number, z: number): void {
  if (f.act === 'sleep' || f.act === 'dive') return;
  const { fx, eye } = n;
  const [dx, dz] = [eye.x - x, eye.z - z];
  const far = max(0.1, hypot(dx, eye.y - y - f.h, dz));
  if (far > 30) return;
  const boss = isBoss(f.kind);
  let top = y + f.h + (f.kind === 'crawler' ? 0.5 : 0.38);
  let [px, pz] = [x, z];
  // A master is wider than its head is high, and from near one does not see the head at all: there it hangs in front of the chest.
  if (n.above < 0.5 && boss) {
    const flat = max(0.1, hypot(dx, dz));
    const k = min(0.6, (f.r + 1.9) / flat);
    [px, pz, top] = [x + dx * k, z + dz * k, max(y + 1.6, min(top + 0.4, eye.y + flat * (1 - k) * 0.27))];
  }
  const size = 0.105 + far * 0.0058;
  // A dummy shows how far it is only while somebody works on it.
  if (gauged(f) || f.jar > 0 || f.broken > 0) {
    const wide = (boss ? 1.05 : 0.62) * (0.62 + far * 0.026);
    if (f.id !== n.top) {
      fx.sprite(SPRITE.gauge, px, top, pz, wide, HUE.bone, 1, max(0, min(1, f.hp / f.max)), max(0, min(1, f.jar)), f.broken > 0 ? min(1, f.broken / LYING) : 0);
      if (f.affix) fx.sprite(SPRITE.sign, px, top, pz, size * 1.3, AFFIX[f.affix], 1, SIGN[f.affix], 1, -(wide / (size * 1.3) + 1.05));
    }
    top += wide * 0.15 + size * 1.25;
  }
  const many = signsOf(f.ail, has);
  for (let i = 0; i < many; i++) {
    const k = has[i]!;
    // It empties in the last three seconds.
    fx.sprite(SPRITE.sign, px, top, pz, size, AIL[k], 0.95, SIGN[k], min(1, f.ail[k] / 3), (i - (many - 1) / 2) * 2.05);
  }
}

/** On its knee: a ring that runs out, and sparks that circle slowly. */
export function broken(n: Scene, f: Foe, x: number, y: number, z: number): void {
  const { fx } = n;
  const left = min(1, f.broken / LYING);
  fx.mark(MARK.broken, x, y, z, f.r + 0.95, HUE.gold, 0.95, 0, 0, left);
  const many = n.rich ? 9 : 5;
  for (let i = 0; i < many; i++) {
    const a = n.clock * 0.9 + (i / many) * PI * 2;
    const r = f.r + 0.55;
    const h = y + f.h * (0.42 + 0.10 * sin(n.clock * 1.3 + i * 2.1));
    fx.sprite(SPRITE.ember, x + cos(a) * r, h, z + sin(a) * r, 0.085, HUE.gold, 0.95);
    fx.stretch(BEAM.line, x + cos(a - 0.3) * r, h, z + sin(a - 0.3) * r, x + cos(a) * r, h, z + sin(a) * r, 0.03, HUE.gold, 0.6);
  }
  n.stage.lamp(x, y + f.h * 0.6, z, 6, HUE.gold, 1.1 * min(1, f.broken * 2));
}

/** What a champion carries around. */
export function affix(n: Scene, f: Foe, x: number, y: number, z: number): void {
  const a = f.affix!;
  const { fx } = n;
  const hue = AFFIX[a];
  fx.mark(MARK.affix, x, n.under(x, z), z, f.r + 1.05, hue, 0.8, 0, affixNo(a), 0);
  const { tick } = n;
  switch (a) {
    case 'vampiric':
      // Blood comes to it from all sides.
      if (tick) {
        const q = random() * PI * 2;
        fx.mote({ x: x + cos(q) * 1.9, y: y + 0.2 + random() * 0.8, z: z + sin(q) * 1.9, vx: -cos(q) * 2.4, vy: 0.9, vz: -sin(q) * 2.4, drag: 0.4, size: 0.055, life: 0.65, hue });
      }
      break;
    case 'molten':
      if (tick) fx.mote({ x: x + (random() - 0.5) * f.r * 2, y: y + random() * f.h, z: z + (random() - 0.5) * f.r * 2, vx: (random() - 0.5) * 0.6, vy: random() < 0.5 ? -0.6 : 1.4, vz: (random() - 0.5) * 0.6, fall: random() < 0.5 ? 5 : 0, size: 0.05, life: 0.9, hue, drag: 0.3 });
      n.stage.lamp(x, y + f.h * 0.4, z, 5, hue, 0.9);
      break;
    case 'arcane':
      for (let i = 0; i < 3; i++) {
        const q = -n.clock * 1.1 + (i * PI * 2) / 3;
        fx.sprite(SPRITE.orb, x + cos(q) * (f.r + 0.62), y + f.h * 0.62 + 0.14 * sin(n.clock * 1.7 + i * 2), z + sin(q) * (f.r + 0.62), 0.15, hue, 0.9, i * 0.31);
      }
      break;
    case 'repulsor':
      fx.veils.dome(x, y + 0.05, z, f.r + 0.95, 1.5, hue, 0.42, (n.clock * 0.25) % 1, f.id);
  }
}
