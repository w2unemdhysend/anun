import type { Foe, Hero } from '../../realm/types';
import type { Joint } from '../../stage/poses';
import { clamp, cos, ease, PI, sin } from '../../stage/posing';
import type { M, Solved } from '../skeleton';
import { fresh, hangs, type V } from './hanging';

/**
 * The anchor of the drowned while it is in the air, and the chain behind it. His own body has only a few links; this is the whole of it, the model
 * `flung` (scripts/vatra/dead4/flung.py). Where it is follows from f.t and f.long alone, so it is the same in every browser. Whom it has caught the
 * host knows; a guest works it out from who stands in its way, and from who has lost health.
 */
export const LINKS: readonly Joint[] = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12', 's13', 's14', 's15', 's16', 'l1a', 'l1b', 'l1c', 'l1d', 'l2a', 'l2b', 'l2c', 'l2d', 'l3a', 'l3b', 'l3c', 'l3d'];
/** So much of its time it flies out (realm/habits/dead.ts). The rest it comes back. */
export const OUT = 0.6;
/** He is so much larger than a man. Metres of the world: a piece of the chain, from the ring of the anchor to its arms, and how high the ring lies on the ground. */
const GROWN = 1.25;
const PIECE = 0.27 * GROWN;
const SHANK = 0.5 * GROWN;
const LIES = 0.19 * GROWN;
/** As long as the chain is that he holds himself: that much is out when he lets go, and when it is back. */
export const OWN = 4 * PIECE;
const { min, max, hypot, sqrt, ceil } = Math;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

export interface Flight {
  /** The end of the chain in his fist, and the ring of the anchor, in the world. */
  fist: V | null;
  ring: V | null;
  /** Who hangs on it, -1: nobody. Since when, seconds of the blow, whether it has hurt them, and whom it has let go. */
  hero: number;
  since: number;
  hurt: boolean;
  freed: number;
  t: number;
  /** What everybody had left a picture ago. */
  readonly left: Map<number, number>;
}
const all = new WeakMap<Foe, Flight>();
export function flightOf(f: Foe): Flight {
  let o = all.get(f);
  if (!o) all.set(f, (o = { fist: null, ring: null, hero: -1, since: 0, hurt: false, freed: -1, t: 9, left: new Map() }));
  // Another throw.
  if (f.t < o.t - 0.1) {
    Object.assign(o, { hero: -1, since: 0, hurt: false, freed: -1 });
    o.left.clear();
  }
  o.t = f.t;
  return o;
}

/** So long a guest waits for the word that it has hurt whoever it met. */
const WORD = 0.16;
/** Whether somebody hangs on it now. `far`: how far it flies here, `half`: how wide the lane is, `told`: whether it is known here whom it has met. */
export function catches(o: Flight, f: Foe, heroes: readonly Hero[], far: number, half: number, told: boolean): Hero | null {
  if (told) {
    const h = heroes.find((q) => q.id === f.met[0]);
    if (h && o.hero < 0) o.since = f.t;
    o.hero = h?.id ?? -1;
    return h && !h.down && !h.gone ? h : null;
  }
  // The same rule as in realm/habits/dead.ts, for the picture alone. If they lose nothing, they were safe, and it lets them go.
  const [c, s] = [cos(f.yaw), sin(f.yaw)];
  const out = min(1, f.t / max(0.01, f.long * OUT)) * far;
  for (const h of heroes) {
    const left = h.hp + h.shield;
    const lost = left < (o.left.get(h.id) ?? left) - 0.01;
    o.left.set(h.id, left);
    if (h.down || h.gone) continue;
    if (h.id === o.hero) {
      o.hurt ||= lost;
      continue;
    }
    if (o.hero >= 0 || (o.freed === h.id && !lost)) continue;
    const [dx, dz] = [h.x - f.x, h.z - f.z];
    const [u, v] = [dx * c + dz * s, Math.abs(dx * s - dz * c)];
    // Whoever has lost something is a little out of its way already.
    const more = lost ? 0.5 : 0;
    if (u < 0.6 || u > out + h.r + more || v > half + h.r + more || Math.abs(h.y - f.y) > 1.3 || (h.m.safe > 0 && !lost) || (out >= far && !lost)) continue;
    [o.hero, o.since, o.hurt] = [h.id, f.t, lost];
  }
  if (o.hero >= 0 && !o.hurt && f.t > o.since + WORD) [o.freed, o.hero] = [o.hero, -1];
  const h = heroes.find((q) => q.id === o.hero);
  return h && !h.down && !h.gone ? h : null;
}

/** How it lies in the air: the ring, which way the arms are from there, and to which side they are spread. */
interface Lies {
  ring: V;
  down: V;
  side: V;
  /** How far the chain hangs through, and how far it waves, metres. */
  slack: number;
  wave: number;
}
/** `at`: whoever hangs on it. `under`: how high the ground is, more than 90 where there is none. */
export function flies(o: Flight, f: Foe, spot: V, far: number, at: V | null, under: (x: number, z: number) => number): Lies {
  const t = clamp(f.t / max(0.01, f.long));
  const [c, s] = [cos(f.yaw), sin(f.yaw)];
  const fist = o.fist ?? [spot[0] - s * 0.4 + c * 0.5, spot[1] + 1.3, spot[2] + c * 0.4 + s * 0.5];
  const [ax, az] = [fist[0] - spot[0], fist[2] - spot[2]];
  const [ahead, aside] = [ax * c + az * s, -ax * s + az * c];
  const floor = (x: number, z: number, else_: number): number => {
    const g = under(x, z);
    return g > 90 ? else_ : g;
  };
  // Its arms, not its ring, are what reaches so far.
  const end = max(ahead + 0.35, far - SHANK);
  const k = min(1, t / OUT);
  const back = clamp((t - OUT) / (1 - OUT));
  // Back on the ground his own few links must reach down to it.
  const near = min(end, ahead + (back ? sqrt(max(0.3, OWN * OWN - (fist[1] - spot[1] - LIES) ** 2)) : OWN * 0.96));
  const u = back ? lerp(end, near, ease(0, 1, back)) : lerp(near, end, k);
  const v = aside * (1 - ease(0, 1, k * 1.5)) + aside * 0.6 * back;
  const [x, z] = [spot[0] + c * u - s * v, spot[2] + s * u + c * v];
  const g = floor(x, z, spot[1]);
  // From over his head down to the height of a breast, and without anybody on it it falls and is dragged over the ground.
  const lands = ease(0, 1, back * 3.2);
  let y = lerp(lerp(fist[1], g + 0.95, ease(0, 1, k * 1.15)), g + LIES + 0.10 * Math.abs(sin(back * 11)) * (1 - back), lands);
  const roll = 2 * PI * 0.9 * (1 - k);
  let ring: V = [x, y, z];
  let down: V = [c, lerp(-0.10 - 0.1 * k, -0.28, lands), s];
  let side: V = [-s * cos(roll), sin(roll), c * cos(roll)];
  let [slack, wave] = back ? [0.05 + 0.05 * (1 - back), 0.05 * (1 - back)] : [0.10 + 0.12 * k * (1 - k), 0.16 * (1 - 0.7 * k)];
  if (at) {
    // One arm behind their back, the shank past the hip.
    const [dx, dz] = [at[0] - fist[0], at[2] - fist[2]];
    const l = hypot(dx, dz) || 1;
    const [p, q] = [dx / l, dz / l];
    const held = ease(0, 1, (f.t - o.since) / 0.06 + 0.35);
    const [hx, hz] = [at[0] - p * 0.24 - q * 0.30, at[2] - q * 0.24 + p * 0.30];
    y = lerp(y, at[1] + 1.02, held);
    ring = [lerp(x, hx, held), y, lerp(z, hz, held)];
    down = [lerp(c, p, held), lerp(down[1], -0.06, held), lerp(s, q, held)];
    side = [lerp(side[0], -q, held), lerp(side[1], 0, held), lerp(side[2], p, held)];
    [slack, wave] = [lerp(slack, 0.015, held), lerp(wave, 0, held)];
  }
  o.ring = ring;
  o.fist = fist;
  return { ring, down, side, slack, wave };
}

const N = 40;
const [xs, ys, zs, ls] = [0, 1, 2, 3].map(() => new Float64Array(N + 1)) as [Float64Array, Float64Array, Float64Array, Float64Array];
const joints: Solved = {};
for (const j of [...LINKS, 't5'] as const) joints[j] = fresh();
/** Every joint of `flung`, from `spot` in the world. There is one set of them: it is good until the next one is asked for. */
export function strung(o: Flight, a: Lies, spot: V, time: number, under: (x: number, z: number) => number): Solved {
  const [f, r] = [o.fist!, a.ring];
  const [dx, dy, dz] = [f[0] - r[0], f[1] - r[1], f[2] - r[2]];
  const flat = hypot(dx, dz) || 1;
  const long = hypot(flat, dy);
  hangs([r[0] - spot[0], r[1] - spot[1], r[2] - spot[2]], a.down, a.side, GROWN, joints.t5! as M);
  // From the ring back to the fist.
  for (let i = 0; i <= N; i++) {
    const v = i / N;
    const w = a.wave * sin(v * 9 + time * 24) * sin(PI * v);
    xs[i] = r[0] + dx * v - (dz / flat) * w;
    zs[i] = r[2] + dz * v + (dx / flat) * w;
    const y = r[1] + dy * v - a.slack * long * 2 * v * (1 - v);
    const g = under(xs[i]!, zs[i]!);
    ys[i] = g > 90 ? y : max(y, g + 0.03);
    ls[i] = i ? ls[i - 1]! + hypot(xs[i]! - xs[i - 1]!, ys[i]! - ys[i - 1]!, zs[i]! - zs[i - 1]!) : 0;
  }
  const whole = ls[N]!;
  const n = min(LINKS.length, max(1, ceil(whole / PIECE - 0.02)));
  let q = 0;
  const spotAt = (l: number): V => {
    while (q < N - 1 && ls[q + 1]! < l) q++;
    const k = clamp((l - ls[q]!) / max(1e-6, ls[q + 1]! - ls[q]!));
    return [lerp(xs[q]!, xs[q + 1]!, k) - spot[0], lerp(ys[q]!, ys[q + 1]!, k) - spot[1], lerp(zs[q]!, zs[q + 1]!, k) - spot[2]];
  };
  let from = spotAt(0);
  for (let i = 0; i < LINKS.length; i++) {
    const m = joints[LINKS[i]!]! as M;
    if (i >= n) {
      // Not needed yet: it is in his fist.
      m.fill(0);
      [m[0], m[5], m[10], m[3], m[7], m[11]] = [1e-4, 1e-4, 1e-4, f[0] - spot[0], f[1] - spot[1], f[2] - spot[2]];
      continue;
    }
    const to = spotAt((whole * (i + 1)) / n);
    const way: V = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    hangs(from, way, a.side, GROWN, m);
    // A little closer or wider, so that the last link is in his hand.
    const k = sqrt(way[0] ** 2 + way[1] ** 2 + way[2] ** 2) / PIECE;
    for (const e of [1, 5, 9]) m[e] = m[e]! * k;
    from = to;
  }
  return joints;
}
