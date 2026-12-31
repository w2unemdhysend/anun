import { ANVILS, anvilAt, AURA, AURA_EVERY, BLAZE, cloneAt } from '../classes/gifts';
import type { PathId } from '../classes/paths';
import type { ClassId } from '../player/classes';
import type { Element } from '../player/weave';
import type { Hero } from '../realm/types';
import type { Spot } from '../world/plan';
import { gearOf, mainOf } from '../art/gearMeshes';
import type { Arm } from './arms';
import { etched, onlyOf, PLAINLY, type Dress, type Joints } from './cast';
import { PLAIN, SELF, type How, type Hue } from './figures';
import { CHIP, MARK, SPRITE } from './glsl-fx';
import type { Scene } from './scene';
import { EMBER, HUE, PATH, type Rgb } from './signs';

const { PI, sin, cos, min, hypot, random } = Math;
export const SPARKS: Record<Element, Rgb> = { fire: HUE.fire, water: HUE.water, frost: HUE.cold, storm: HUE.storm, force: HUE.force };
/** The light that belongs to each class. */
export const OWN: Record<ClassId, Rgb> = { warrior: HUE.amber, warlock: EMBER, ranger: HUE.gold, cleric: HUE.light, gravimancer: HUE.arcane, reaper: HUE.blood, weaver: HUE.bone, artificer: HUE.amber };
/** The rings under heroes: whoever sits here is bone white, the others have a colour each. */
export const SEATS: readonly Rgb[] = [[0.9, 0.62, 0.3], [0.4, 0.68, 0.9], [0.55, 0.8, 0.5], [0.8, 0.48, 0.62]];

/** The mirror clone: bone white, and one can tell that it is not there. */
const GHOST: Hue = [1.7, 1.62, 1.45, 1.4];
const GHOSTLY: How = [0.2, 0, 0.75, 0];
/** Skin of iron, and a hero that burns from the inside. */
const IRON: Hue = [1.35, 1.12, 0.86, 2.4];
const BLAZING: Hue = [1.7, 0.8, 0.46, 4];
const EMBERS: Rgb = [0.26, 0.12, 0.05];
const NONE: Joints = {};
/** The path shows in what they hold; the rest of them only leans towards its colour. */
const half = (t: Hue): Hue => [0.5 + t[0] / 2, 0.5 + t[1] / 2, 0.5 + t[2] / 2, t[3]];

/** Everything about a hero that is more than the figure: what the path has made of them, what they have woven, what their gift does. */
export class Heroes {
  private readonly dresses = new Map<PathId, Dress>();

  empty(): void {
  }

  /** How the figure itself is coloured. */
  dress(h: Hero): Dress {
    if (h.gift > 0) {
      if (h.path === 'infernalist') return BURNS;
      if (h.cls === 'warrior') return IRONED;
    }
    if (!h.path) return PLAINLY;
    let d = this.dresses.get(h.path);
    if (!d) this.dresses.set(h.path, (d = { tint: half(PATH[h.path].tint), how: PLAIN }));
    return d;
  }

  /** What they hold. It is sent for as soon as somebody needs it. */
  private readonly asked = new Set<Arm>();
  arm(h: Hero, { r, stage }: Pick<Scene, 'r' | 'stage'>): Arm {
    const arm = mainOf(h.cls, h.dress, h.path, r.level, r.run.loop);
    if (!this.asked.has(arm)) {
      this.asked.add(arm);
      stage.need(arm, h.cls === 'weaver' ? 8 : 4).catch(() => {});
    }
    return arm;
  }

  draw(n: Scene, h: Hero, x: number, y: number, z: number, hidden: boolean): void {
    const { fx, stage, clock, tick } = n;
    const f = n.under(x, z);
    const mine = h.id === n.me;
    // From behind the shoulder one does not see the own feet, only what lies in front of them.
    if (!mine || n.above > 0.5) fx.mark(MARK.own, x, f, z, 0.68, mine ? HUE.bone : SEATS[h.id % 4]!, mine ? 0.42 : 0.7, h.yaw);
    if (h.shield > 0) fx.mark(MARK.light, x, f, z, 1.05, HUE.gold, 0.6 * min(1, h.shield / 20));
    if (h.swift > 0 && tick) fx.mote({ x: x + (random() - 0.5) * 0.5, y: y + random() * 1.2, z: z + (random() - 0.5) * 0.5, size: 0.05, life: 0.5, hue: HUE.wind, drag: 1 });
    // What has been woven in goes around the hero until the next heavy blow.
    const { weave } = h;
    for (let i = 0; i < weave.length; i++) {
      const a = clock * 2.6 + (i * PI * 2) / 3;
      fx.sprite(SPRITE.orb, x + cos(a) * 0.62, y + 1.42 + sin(clock * 3 + i * 2) * 0.09, z + sin(a) * 0.62, 0.17, SPARKS[weave[i]!], 0.95, i * 0.3);
    }
    if (weave.length) stage.lamp(x, y + 1.5, z, 5, SPARKS[weave[weave.length - 1]!], 0.5 * weave.length);

    if (h.cls === 'cleric') {
      // The ground they stand on is holy. It beats when it heals.
      fx.mark(MARK.aura, x, f, z, AURA, h.path ? PATH[h.path].hue : HUE.light, 0.55, 0, 0, (n.time % AURA_EVERY) / AURA_EVERY);
      if (h.path === 'zealot' && h.gauge > 0.02) fx.mark(MARK.charge, x, f, z, 1.5, HUE.blood, 0.65, 0, 0, h.gauge);
    }
    if (h.path) this.path(n, h, h.path, x, y, z, f, hidden);
    if (h.gift > 0) this.gift(n, h, x, y, z, f, hidden);
    this.trail(n, h);
  }

  /** What the path has made of them. */
  private path(n: Scene, h: Hero, path: PathId, x: number, y: number, z: number, f: number, hidden: boolean): void {
    const { fx, stage, clock, tick } = n;
    const look = PATH[path];
    const hand = n.cast.hands.get(h.id);
    if (h.id !== n.me || n.above > 0.5) fx.mark(MARK.sigil, x, f, z, 0.98, look.hue, 0.24, 0, 0.25, 1, 1, look.rune);
    if (hand && !hidden) {
      const breath = 0.9 + 0.1 * sin(clock * 2.4 + h.id);
      fx.sprite(SPRITE.glow, hand.x, hand.y, hand.z, 0.2, look.hue, 0.36 * breath);
      stage.lamp(hand.x, hand.y + 0.2, hand.z, 4, look.hue, 0.55 * breath);
      if (look.sheds === 'spin')
        for (let i = 0; i < 2; i++) {
          const a = clock * 3.1 + i * PI;
          fx.sprite(SPRITE.ember, hand.x + cos(a) * 0.24, hand.y + 0.1 * sin(a * 0.7), hand.z + sin(a) * 0.24, 0.055, look.hue, 0.95);
        }
      else if (tick && random() < 0.55) {
        if (look.sheds === 'ember') fx.mote({ x: hand.x, y: hand.y, z: hand.z, vx: (random() - 0.5) * 0.7, vy: 0.3, vz: (random() - 0.5) * 0.7, fall: 4, size: 0.035, life: 0.6, hue: look.hue });
        else if (look.sheds === 'rise') fx.mote({ x: hand.x, y: hand.y, z: hand.z, vx: (random() - 0.5) * 0.4, vy: 0.9 + random() * 0.7, vz: (random() - 0.5) * 0.4, size: 0.04, life: 0.7, hue: look.hue, drag: 0.4 });
        else if (look.sheds === 'smoke') fx.mote({ x: hand.x, y: hand.y, z: hand.z, kind: SPRITE.smoke, vy: path === 'cryoarchitect' ? -0.35 : 0.35, drag: 0.8, size: 0.13, grow: 0.3, life: 0.8, hue: [look.hue[0] * 0.24, look.hue[1] * 0.24, look.hue[2] * 0.24], a: 0.5, turn: random() * 6 });
      }
    }
    if (path === 'forgemaster')
      for (let i = 0; i < ANVILS; i++) {
        const q = anvilAt({ x, y, z }, i, n.time);
        if (!stage.put('anvil', NONE, q.x, q.y - 0.3, q.z, PI / 2 - q.yaw, HEATED, SELF)) fx.block(CHIP.iron, q.x, q.y, q.z, 0.56, EMBERS, q.yaw);
        for (let j = 1; j < 4; j++) {
          const b = anvilAt({ x, y, z }, i, n.time - j * 0.045);
          fx.sprite(SPRITE.glow, b.x, b.y - 0.12, b.z, 0.4 - j * 0.07, look.hue, 0.32 - j * 0.07);
        }
        fx.sprite(SPRITE.glow, q.x, q.y - 0.12, q.z, 0.42, look.hue, 0.3);
        if (tick && random() < 0.3) fx.mote({ x: q.x, y: q.y - 0.2, z: q.z, fall: 5, size: 0.04, life: 0.5, hue: HUE.fire });
        if (i === 0) stage.lamp(q.x, q.y, q.z, 5, look.hue, 0.8);
      }
    else if (path === 'archon') {
      const c = cloneAt({ x, y, z, yaw: h.yaw });
      const stand = n.cast.stands.get(h.id);
      const g = n.under(c.x, c.z);
      if (stand && stage.put('weaver', stand.joints, c.x, c.y, c.z, stand.turn, GHOSTLY, GHOST, undefined, onlyOf(stage.wear(h.id, h.cls, h.dress)))) {
        n.cast.armed('weaver', this.arm(h, n), stand.joints, c.x, c.y, c.z, stand.turn, GHOSTLY, GHOST, (...a) => stage.put(...a), etched(h));
        stage.put(gearOf(h.id), n.cast.clothed(h.id) ?? stand.joints, c.x, c.y, c.z, stand.turn, GHOSTLY, GHOST);
        if (g < 90) fx.mark(MARK.sigil, c.x, g, c.z, 0.8, HUE.bone, 0.45, 0, -0.4, 1, 1, look.rune);
        if (tick && random() < 0.5) fx.mote({ x: c.x + (random() - 0.5) * 0.6, y: c.y + random() * 1.7, z: c.z + (random() - 0.5) * 0.6, vy: 0.5, size: 0.035, life: 0.9, hue: HUE.bone, drag: 0.3 });
      }
    } else if (path === 'collector' && h.grown > 0.04 && hand && !hidden) {
      // The blade grows out of what it has taken.
      fx.sprite(SPRITE.wisp, hand.x, hand.y, hand.z, 0.2 + 0.24 * h.grown, HUE.soul, 0.3 + 0.25 * h.grown, 3);
    } else if (path === 'windrunner' && tick) {
      const v = hypot(h.vx, h.vz);
      if (v > 5) fx.mote({ x: x + (random() - 0.5) * 0.4, y: y + 0.2 + random() * 1.1, z: z + (random() - 0.5) * 0.4, vx: -h.vx * 0.15, vz: -h.vz * 0.15, size: 0.045, life: 0.45, hue: HUE.wind, drag: 1 });
    }
  }

  /** While the gift works. */
  private gift(n: Scene, h: Hero, x: number, y: number, z: number, f: number, hidden: boolean): void {
    const { fx, stage, clock, tick } = n;
    if (h.path === 'infernalist') {
      fx.mark(MARK.aura, x, f, z, BLAZE, HUE.fire, 0.75, 0, 0, (clock * 0.8) % 1);
      fx.mark(MARK.fire, x, f, z, 1.15, HUE.fire, 0.8);
      const many = n.rich ? 6 : 3;
      for (let i = 0; i < many; i++) {
        const a = i * 2.4 + clock * 0.5;
        const d = 0.34 + 0.16 * (i % 2);
        fx.flame(x + cos(a) * d, y + 0.05 + 0.24 * (i % 3), z + sin(a) * d, 0.6 + 0.2 * (i % 3), (i * 0.31) % 1, hidden ? 0.25 : 0.62);
      }
      if (tick) for (let i = 0; i < 2; i++) fx.mote({ x: x + (random() - 0.5) * 0.9, y: y + random() * 1.8, z: z + (random() - 0.5) * 0.9, vy: 1.5 + random() * 1.6, size: 0.045, life: 0.9, hue: HUE.amber, drag: 0.3 });
      stage.lamp(x, y + 1.3, z, 9, HUE.fire, 2.4 * (0.94 + 0.06 * sin(clock * 5)));
      return;
    }
    const hue = h.path ? PATH[h.path].hue : OWN[h.cls];
    const left = min(1, h.gift * 2);
    fx.mark(MARK.aura, x, f, z, 1.5, hue, 0.8 * left, 0, 0, (clock * 0.7) % 1);
    if (tick) {
      const a = random() * PI * 2;
      fx.mote({ x: x + cos(a) * 0.7, y: y + 0.1, z: z + sin(a) * 0.7, vy: 1.4 + random() * 1.4, size: 0.045, life: 0.8, hue, drag: 0.4 });
    }
    stage.lamp(x, y + 1.2, z, 6, hue, 0.9 * left);
  }

  /** Light that follows the edge of what they hold. It is only seen while it cuts. */
  private trail(n: Scene, h: Hero): void {
    const blade = n.cast.blades.get(h.id);
    if (!blade) return;
    const look = h.path ? PATH[h.path] : null;
    const woven = h.weave[h.weave.length - 1];
    n.fx.blades.follow(h.id, blade, n.dt, h.m.act?.flow ? HUE.gold : woven ? SPARKS[woven] : (look?.hue ?? OWN[h.cls]), look ? 0.75 + look.trail * 0.06 : 0.8);
  }
}
const BURNS: Dress = { tint: BLAZING, how: [0, 0.95, 0, 0] };
const IRONED: Dress = { tint: IRON, how: [0.06, 0, 0, 0] };
const HEATED: How = [0, 0.45, 0, 0];

/** The two ways of a class, cut into two tablets that float above a pedestal and turn their face to whoever looks. Once one is chosen the other one is dark. */
export function altar(n: Scene, q: Spot, paths: readonly [PathId, PathId], chosen: PathId | null, across: number): void {
  if (!n.near(q)) return;
  const { fx, stage, clock } = n;
  const y = stage.put('pedestal', NONE, q.x, q.y, q.z, 0, PLAIN, SELF) ? q.y + 1.75 : q.y + 1.4;
  fx.mark(MARK.sigil, q.x, q.y, q.z, 2.1, HUE.gold, 0.7, 0, 0.18, 1, 1, 3);
  fx.sprite(SPRITE.glow, q.x, y - 0.35, q.z, 1.1, HUE.gold, 0.35 + 0.06 * sin(clock * 1.6));
  for (let i = 0; i < 2; i++) {
    const p = paths[i]!;
    const dim = chosen && chosen !== p ? 0.12 : 1;
    const side = i ? 0.62 : -0.62;
    const up = y + 0.07 * sin(clock * 1.2 + i * 2.2);
    const [px, pz] = [q.x + cos(across) * side, q.z + sin(across) * side];
    const turn = Math.atan2(n.eye.x - px, n.eye.z - pz) + 0.3 * sin(clock * 0.6 + i * 2.6);
    fx.block(CHIP.slab, px, up, pz, 0.85, STONE, turn);
    fx.sprite(SPRITE.glyph, px + sin(turn) * 0.09, up, pz + cos(turn) * 0.09, 0.27, PATH[p].hue, dim, PATH[p].rune, 0, -turn);
    fx.sprite(SPRITE.glow, px, up, pz, 0.6, PATH[p].hue, 0.22 * dim);
  }
  stage.lamp(q.x, y + 0.5, q.z, 9, HUE.gold, 1.7);
  if (n.tick) fx.mote({ x: q.x + (random() - 0.5) * 1.6, y: q.y + 0.2 + random(), z: q.z + (random() - 0.5) * 1.6, vy: 0.7 + random() * 0.6, size: 0.035, life: 1.6, hue: HUE.gold, drag: 0.2 });
}
const STONE: Rgb = [0.17, 0.165, 0.16];
