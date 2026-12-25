import type { Wheel } from './alive';
import { Brush } from './brush';
import { CELL, crowd, FOLK, FRAMES, sprite, type Someone } from './folk';
import type { ThemeId } from './palette';
import { VISTAS, type Vista } from './vistas';

type Map4 = Uint8ClampedArray<ArrayBuffer>;
/** A finished picture, from its top left: colours, bodies (see `Brush.relief`) and lives (see alive.ts). */
export interface Picture {
  w: number;
  h: number;
  px: Map4;
  body: Map4;
  lives: Map4;
  wheels: readonly Wheel[];
  top: number;
}
/** Everything the table needs to know about the place around it. Nothing but numbers. */
export interface Place {
  walls: (Picture | null)[];
  /** One row for every figure, one column for every frame. */
  folk: { px: Map4; body: Map4; kinds: number };
  people: Someone[];
  feel: Pick<Vista, 'air' | 'swell' | 'beams' | 'ribbon' | 'ground' | 'slide'>;
}

export function paintPlace(theme: ThemeId): Place {
  const { far, mid, near, dusk, air, swell, beams, ribbon, ground, slide } = VISTAS[theme];
  const kinds = FOLK[theme];
  const [w, size] = [CELL * FRAMES, CELL * FRAMES * CELL * kinds.length * 4];
  const folk = { px: new Uint8ClampedArray(size), body: new Uint8ClampedArray(size), kinds: kinds.length };
  kinds.forEach((figure, row) => {
    for (let f = 0; f < FRAMES; f++) {
      const b = sprite(figure, f);
      for (const [to, cell] of [[folk.px, b.develop(0.9)], [folk.body, b.relief()]] as const) {
        for (let y = 0; y < CELL; y++) to.set(cell.subarray(y * CELL * 4, (y + 1) * CELL * 4), ((row * CELL + y) * w + f * CELL) * 4);
      }
    }
  });
  return {
    walls: [far, mid, near].map((draw, i) => {
      if (!draw) return null;
      const b = new Brush();
      draw(b);
      return { w: b.w, h: b.h, px: b.develop(dusk[i]!), body: b.relief(), lives: b.lives(), wheels: b.wheels, top: b.top };
    }),
    folk,
    people: crowd(theme),
    feel: { air, swell, beams, ribbon, ground, slide },
  };
}
