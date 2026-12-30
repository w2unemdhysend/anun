import type { Stand } from '../items/economy';
import { ITEMS, type Grade } from '../items/items';
import type { Joints } from './cast';
import { PLAIN, SELF, type How, type Hue } from './figures';
import { BEAM, CHIP, MARK, SPRITE } from './glsl-fx';
import type { Scene } from './scene';
import { HUE, type Rgb } from './signs';
import type { Spot } from '../world/plan';

/**
 * What sells something. Those the place has had from the beginning are carved pieces of it (art/plan.ts, `furnished`), so here is only their
 * light: two or three sprites for each that is near, and a lamp for those that still have something. Used ones stay, dark.
 * What comes later is made out of figures that are there already.
 */
export const GRADE: Record<Grade, Rgb> = { iron: [0.42, 0.39, 0.33], silver: HUE.cold, gold: HUE.gold, ember: HUE.fire };
const LID: readonly Rgb[] = [GRADE.iron, GRADE.silver, GRADE.gold];
const LARGE = [0.85, 1.05, 1.35] as const;
const NONE: Joints = {};
const SPENT: Hue = [0.42, 0.42, 0.45, 1];
const HOT: How = [0, 0.4, 0, 0];
const WOOD: Rgb = [0.14, 0.11, 0.09];

const { sin, cos, random } = Math;

/** Something that lies there and turns: a glow of its grade with a thin thread of light above it. */
function ware(n: Scene, x: number, y: number, z: number, hue: Rgb, seed: number): void {
  const { fx, stage, clock } = n;
  const up = y + (n.calm ? 0 : 0.05 * sin(clock * 1.7 + seed));
  fx.sprite(SPRITE.star, x, up, z, 0.3, hue, 1, seed * 0.21, 0, n.calm ? 0 : clock * 0.6);
  fx.sprite(SPRITE.glow, x, up, z, 0.7, hue, 0.22);
  fx.stretch(BEAM.tether, x, up, z, x, up + 1.7, z, 0.05, hue, 0.5);
  stage.lamp(x, up + 0.4, z, 5, hue, 1);
}

/** `carved`: it stands there without us. */
export function stand(n: Scene, f: Stand, i: number, carved = false): void {
  if (!n.near(f)) return;
  const { fx, stage, clock } = n;
  const { x, y, z, turn, used } = f;
  const hue = f.item ? GRADE[ITEMS[f.item].grade] : LID[f.size]!;
  if (f.kind === 'chest') {
    const size = LARGE[f.size];
    if (!carved && !stage.put('chest', NONE, x, y, z, turn, PLAIN, used ? SPENT : SELF, size)) fx.block(CHIP.iron, x, y + 0.28 * size, z, 0.92 * size, WOOD, turn);
    if (used) return;
    fx.sprite(SPRITE.glow, x, y + 0.6 * size, z, 0.8 * size, hue, 0.24);
    fx.mark(MARK.sigil, x, y, z, 1.1 * size, hue, 0.3, 0, 0.3, 1, 1, 3);
    stage.lamp(x, y + 1, z, 4 + f.size * 2, hue, 0.8 + f.size * 0.4);
  } else if (f.kind === 'stall') {
    const top = !carved && stage.put('pedestal', NONE, x, y, z, turn, PLAIN, used ? SPENT : SELF, 0.85) ? 0.95 : 0.8;
    if (!used) ware(n, x, y + top + 0.28, z, hue, i);
  } else if (f.kind === 'printer') {
    if (!carved && !stage.put('anvil', NONE, x, y, z, turn, HOT, SELF, 2.3)) fx.block(CHIP.iron, x, y + 0.45, z, 1.1, WOOD, turn);
    ware(n, x, y + 1.35, z, hue, i);
    if (n.tick && random() < 0.4) fx.mote({ x: x + (random() - 0.5) * 0.7, y: y + 0.8, z: z + (random() - 0.5) * 0.7, vy: 0.9 + random() * 0.8, size: 0.03, life: 1.1, hue: HUE.fire, drag: 0.2 });
  } else {
    if (!carved && !stage.put('altar', NONE, x, y, z, turn, PLAIN, SELF, 0.7)) fx.block(CHIP.slab, x, y + 0.5, z, 1.2, WOOD, turn);
    // Four dull shards go around above it, one of each grade.
    Object.values(GRADE).forEach((h, k) => {
      const a = k * 1.571 + (n.calm ? 0 : clock * 0.5);
      fx.sprite(SPRITE.star, x + cos(a) * 0.42, y + 1.25, z + sin(a) * 0.42, 0.2, h, 0.8, k * 0.3);
    });
    stage.lamp(x, y + 1.4, z, 4, HUE.bone, 0.7);
  }
}

/** The anvil of the sanctuary, where relics are forged. An ember lies on it and never goes out. */
export function smithy(n: Scene, q: Spot, close: boolean): void {
  const { fx, stage, clock } = n;
  const { x, y, z } = q;
  const breath = n.calm ? 1 : 0.88 + 0.12 * sin(clock * 1.9);
  if (!stage.put('anvil', NONE, x, y, z, 0.7, HOT, SELF, 2.3)) fx.block(CHIP.iron, x, y + 0.45, z, 1.1, WOOD, 0.7);
  fx.mark(MARK.light, x, y + 0.03, z, 1.5, close ? HUE.amber : HUE.fire, (close ? 0.75 : 0.35) * breath);
  fx.sprite(SPRITE.glow, x, y + 1.15, z, 0.5, HUE.fire, 0.4 * breath);
  stage.lamp(x, y + 1.7, z, 7, HUE.fire, 1.3 * breath);
  if (n.tick && random() < 0.25) fx.mote({ x: x + (random() - 0.5) * 0.7, y: y + 1, z: z + (random() - 0.5) * 0.5, vy: 0.8 + random() * 0.7, size: 0.03, life: 1.3, hue: HUE.fire, drag: 0.2 });
}
