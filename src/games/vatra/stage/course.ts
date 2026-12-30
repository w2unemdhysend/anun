import type { Vector4 } from 'three';
import { steaming } from '../world/nature';
import type { Spot } from '../world/plan';
import { BEAM, MARK, SPRITE } from './glsl-fx';
import type { Scene } from './scene';
import { HUE, type Rgb } from './signs';
import { dome, haven, vault } from './wonders';

/**
 * What a module draws on the ground of its place: the ring in which the way out is called, the light that is left of a
 * siege and the dark around it, and the sign over what somebody can wake. Costs one mark or some fifty short beams that
 * follow the ground, one lamp and a few motes; on low tiers half of the beams and fewer motes.
 */
/** So much of everything is still to be seen in the dark. */
const NIGHT = 0.8;
/** Parts of a ring. Every second one is left out where a device can only do few. */
const PARTS = 56;
/** Motes that rise along the ring with each beat. */
const RISE = 5;

const { sin, cos, random, PI, min } = Math;

export function course(n: Scene, across: number): void {
  const { r, fx, stage, clock, calm } = n;
  const { now } = r.course;
  const { device } = r.place;
  const dark = stage.shared.uSafe?.value as Vector4 | undefined;
  const siege = now.module === 'gauntlet' && now.r > 0 && r.phase !== 'won';
  // It gets dark slowly, and light again when it is over.
  if (dark) dark.set(now.x, now.z, siege ? now.r : dark.z, dark.w + ((siege ? NIGHT : 0) - dark.w) * min(1, n.dt * 1.5));
  if (device && now.goal === 'call' && n.near(device)) {
    const breath = calm ? 0.8 : 0.7 + 0.3 * sin(clock * 2.2);
    fx.mark(MARK.sigil, device.x, device.y, device.z, 2.6, HUE.gold, 0.55 * breath, 0, calm ? 0 : 0.25, 1, 1, 5);
    fx.sprite(SPRITE.glyph, device.x, device.y + 2.7, device.z, 0.34, HUE.light, 0.8 * breath, 0.6, 0, across);
    stage.lamp(device.x, device.y + 1.8, device.z, 8, HUE.gold, 1.6);
  }
  if (now.r <= 0) return;
  const f = n.under(now.x, now.z);
  const y = f < 90 ? f : now.y;
  if (now.hazard) ground(n);
  if (siege) return haven(n, { x: now.x, y, z: now.z }, now.r, 1);
  if (now.module !== 'arena' || now.goal === 'leave') return;
  // Nobody in it: it stands still and is dim.
  const lively = now.inside > 0;
  const wall = vault(r.place.biome);
  const hue = lively ? wall : HUE.bone;
  dome(n, { x: now.x, y, z: now.z }, now.r, now.charge, hue, lively ? 1 : 0.5);
  ring(n, now.x, y, now.z, now.r, hue, now.charge, lively ? 1 : 0.6);
  stage.lamp(now.x, y + 3, now.z, now.r * 0.9, hue, lively ? 1.6 + now.charge * 1.4 : 0.8);
  if (!n.tick || !lively) return;
  for (let i = fx.few(RISE); i > 0; i--) {
    const a = random() * PI * 2;
    const [x, z] = [now.x + cos(a) * now.r, now.z + sin(a) * now.r];
    const g = n.under(x, z);
    if (g < 90) fx.mote({ x, y: g + 0.1, z, vx: -cos(a) * 1.1, vz: -sin(a) * 1.1, vy: 2.4 + random() * 1.6, size: 0.06, life: 1.8, hue: wall, drag: 0.2 });
  }
}

/** What a hazard has laid into the place after it was built. The rest of them is drawn by whoever draws spikes, ice, oil and fire. */
function ground(n: Scene): void {
  const { r, fx, tick, clock } = n;
  const { hazard } = r.course.now;
  if (hazard === 'steam')
    for (const q of r.place.steams) {
      if (!n.near(q, 34)) continue;
      const { on, warn } = steaming(q.at, r.time);
      if (warn) fx.mark(MARK.ring, q.x, q.y, q.z, 2.1, HUE.steam, 0.34, 0, PI, 0.6);
      else if (!on) fx.mark(MARK.light, q.x, q.y, q.z, 1.1, HUE.steam, 0.45);
      if (tick && random() < (warn ? 0.9 : 0.25)) fx.smoke({ x: q.x, y: q.y + 0.1, z: q.z }, 1, warn ? 0.7 : 0.4, HUE.steam, 0.7);
    }
  else if (hazard === 'low')
    for (const q of r.place.low) {
      if (!n.near(q, 40)) continue;
      ring(n, q.x, q.y, q.z, q.r, HUE.arcane, 0, 0.9);
      if (!tick) continue;
      const [a, d] = [random() * PI * 2, Math.sqrt(random()) * q.r];
      fx.mote({ x: q.x + cos(a) * d, y: q.y + 0.1, z: q.z + sin(a) * d, vy: 0.9 + random() * 0.8, size: 0.05, life: 3, hue: HUE.arcane, drag: 0, a: 0.7 + 0.2 * sin(clock) });
    }
}

/** A line on the ground, uphill and down. `share` of it is bright, from the north on. */
function ring(n: Scene, x: number, y: number, z: number, r: number, hue: Rgb, share: number, alpha: number): void {
  const step = n.rich ? 1 : 2;
  const at = (i: number): Spot => {
    const a = (i / PARTS) * PI * 2 - PI / 2;
    const q = { x: x + cos(a) * r, y, z: z + sin(a) * r };
    const f = n.under(q.x, q.z);
    if (f < 90) q.y = f;
    q.y += 0.24;
    return q;
  };
  let a = at(0);
  for (let i = 0; i < PARTS; i += step) {
    const b = at(i + step);
    // Not over a pit, and not up a wall.
    if (Math.abs(a.y - b.y) < 1.5) n.fx.beam(BEAM.line, a, b, i / PARTS < share ? 0.2 : 0.09, hue, alpha * (i / PARTS < share ? 0.9 : 0.4));
    a = b;
  }
}

/** Stones come down where one came from, and dust hides it. `calm`: they only lie there. */
export function shut(n: Scene, at: Spot): void {
  const { fx, calm } = n;
  const dust: Rgb = [0.12, 0.11, 0.1];
  if (calm) return fx.smoke(at, fx.few(6), 1.4, dust, 0.6);
  for (let i = 0; i < 3; i++) {
    const q = { x: at.x + (random() - 0.5) * 5, y: at.y + 3 + i, z: at.z + (random() - 0.5) * 5 };
    fx.debris(q, fx.few(9), 3, null, [0.24, 0.22, 0.2], 0.3);
  }
  fx.smoke({ ...at, y: at.y + 0.6 }, fx.few(18), 2.2, dust, 2.2);
  n.quake(at, 0.9);
}
