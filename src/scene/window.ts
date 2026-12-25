import { seen, type Wheel } from './alive';
import { Brush, GRID } from './brush';
import { CELL, crowd, FLOOR, FOLK, FRAMES, sprite } from './folk';
import type { ThemeId } from './palette';
import { SKIES, VISTAS } from './vistas';

export const [W, H] = [160, 96];
/** The part of the walls that is shown: a little left of the middle, where most of them have something to see. */
const [LEFT, TOP] = [-6.2, 1.9];
/** The meadow around the table lies higher than the one in the picture. Here people stand in the picture. */
const STAND: Partial<Record<ThemeId, number>> = { glade: -1.66 };
/** What a window shows: the pictures behind each other, and who stands between them. */
export interface Sheet {
  layers: (null | { px: Uint8ClampedArray; lives: Uint8ClampedArray; wheels: readonly Wheel[] })[];
  /** Everybody's frames, and where they stand. */
  people: { frames: Uint8ClampedArray[]; x: number; y: number; flip: boolean; phase: number }[];
}
export function paintWindow(id: ThemeId): Sheet {
  const { far, mid, near, dusk } = VISTAS[id];
  const folk = FOLK[id].map((figure) => Array.from({ length: FRAMES }, (_, f) => sprite(figure, f).develop(0.9)));
  return {
    layers: [[SKIES[id], far], [mid], [near]].map((draws, i) => {
      if (!draws.some(Boolean)) return null;
      const b = new Brush(GRID, W / GRID, H / GRID, LEFT, TOP);
      for (const draw of draws) draw?.(b);
      return { px: b.develop(dusk[i]!), lives: b.lives(), wheels: b.wheels };
    }),
    people: [...crowd(id)]
      .sort((a, b) => b.deep - a.deep)
      .map(({ who, x, y, flip }, i) => ({ frames: folk[who]!, x: Math.round((x - LEFT) * GRID - CELL / 2), y: Math.round((TOP - (STAND[id] ?? y)) * GRID - CELL + FLOOR), flip, phase: (i * 0.618) % 1 }))
      .filter(({ x }) => x > -CELL && x < W),
  };
}

/** One moment of the place, `t` seconds in. */
export function drawWindow({ layers, people }: Sheet, t: number, out: ImageData): ImageData {
  const put = (px: Uint8ClampedArray, from: number, to: number, k: number): void => {
    for (const c of [0, 1, 2]) out.data[to * 4 + c] = px[from * 4 + c]! * k;
    out.data[to * 4 + 3] = 255;
  };
  layers.forEach((layer, i) => {
    if (i === 2) {
      for (const { frames, x, y, flip, phase } of people) {
        const wave = (t / 6 + phase) % 1 < 0.2;
        const f = wave ? 2 + (Math.floor(t * 4) % 2) : (t * 0.24 + phase * 7) % 1 > 0.95 ? 1 : (t * 0.4 + phase * 5) % 1 > 0.5 ? 4 : 0;
        const px = frames[f]!;
        const hop = wave && Math.floor(t * 4) % 2 ? 2 : 0;
        for (let v = 0; v < CELL; v++) {
          for (let u = 0; u < CELL; u++) {
            const [a, b, from] = [x + u, y + v - hop, v * CELL + (flip ? CELL - 1 - u : u)];
            if (a >= 0 && b >= 0 && a < W && b < H && px[from * 4 + 3]) put(px, from, b * W + a, 1);
          }
        }
      }
    }
    if (!layer) return;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const [from, k] = seen(layer.lives, W, H, x, y, t, layer.wheels);
        if (layer.px[from * 4 + 3]) put(layer.px, from, y * W + x, k);
      }
    }
  });
  return out;
}
