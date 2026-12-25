import { describe, expect, it } from 'vitest';
import { TIERS, FRESH, pick, planOf } from '../perf/tiers';
import { Brush, HIGH, LAMP, LIT, LOW, TALL, tone, WIDE, type Stuff } from './brush';
import { CELL, crowd, FOLK, FRAMES, sprite } from './folk';
import { THEMES } from './palette';
import { BOARD } from './boards';
import { along, dressed, joyOf, liftOf, stretchOf, wallOf } from './scenery';
import { paintPlace } from './place';
import { PUNTS, VISTAS } from './vistas';

const planAt = (t: (typeof TIERS)[number]) => planOf(pick(FRESH, t), t);

describe('painted surroundings', () => {
  it('only good computers get them', () => {
    expect(TIERS.map((t) => planAt(t).scenery)).toEqual([0, 0, 0, 1, 2]);
  });
  it('and only for those who picked them: any other table stays as it was', () => {
    const plan = planAt('ultra');
    expect(dressed(plan, 'pixel')).toBe(plan);
    expect(dressed(plan, 'plain')).toEqual({ ...plan, scenery: 0 });
  });

  const paint = (id: (typeof THEMES)[number], layer: 'far' | 'mid' | 'near') => {
    const draw = VISTAS[id][layer];
    if (!draw) return null;
    const b = new Brush();
    draw(b);
    return { w: b.w, h: b.h, data: b.develop(VISTAS[id].dusk[(['far', 'mid', 'near'] as const).indexOf(layer)]!) };
  };

  it.each(THEMES)('%s has a place around the table, and it is the same on every screen', (id) => {
    for (const layer of ['far', 'mid', 'near'] as const) {
      const one = paint(id, layer);
      if (!one) continue;
      expect(Buffer.from(one.data.buffer).equals(Buffer.from(paint(id, layer)!.data.buffer))).toBe(true);
      const alpha = new Set<number>();
      const tones = new Set<number>();
      for (let i = 0; i < one.data.length; i += 4) {
        alpha.add(one.data[i + 3]!);
        if (one.data[i + 3]) tones.add((one.data[i]! << 16) | (one.data[i + 1]! << 8) | one.data[i + 2]!);
      }
      // A pixel is painted, a lamp, or not there: nothing is half there.
      for (const a of alpha) expect([0, LIT, LAMP]).toContain(a);
      // Whoever travels sees the open sky behind the far picture.
      if (layer === 'far' && !VISTAS[id].slide) expect(alpha.has(0)).toBe(false);
      else expect(alpha.has(0)).toBe(true);
      // Close to a traveller there is only a calm bank of cloud.
      expect(tones.size).toBeGreaterThan(VISTAS[id].slide && layer === 'near' ? 4 : 24);
    }
  });

  it('in Lo-Fi the street and its people stand on the wet stones, not in them', () => {
    const { people, feel } = paintPlace('rain');
    const floor = -BOARD.rain.floor!.drop;
    const lift = liftOf('rain', feel.ground);
    expect(feel.ground! + lift).toBeCloseTo(floor);
    for (const { y } of people) expect(y + lift).toBeCloseTo(floor);
  });
  it.each(THEMES)('nobody in %s stands with their feet in the ground', (id) => {
    const { floor } = BOARD[id];
    if (floor) for (const { y } of crowd(id)) expect(y + liftOf(id, VISTAS[id].ground)).toBeGreaterThan(-floor.drop - 0.05);
  });
  it('everybody on the lake stands in a boat', () => {
    for (const { x } of crowd('raft')) expect(Math.min(...PUNTS.map((at) => Math.abs(at - x)))).toBeLessThan(0.75);
  });
  it('hangs as it was painted where it has no ground of its own', () => {
    expect(liftOf('rain', undefined)).toBe(0);
    expect(liftOf('orbital', -2)).toBe(0);
  });

  it('arrives from the painter as plain numbers, so another thread can do the work', () => {
    const place = structuredClone(paintPlace('orbital'));
    // There is no far picture out in space: the sky is behind it.
    expect(place.walls.map((w) => !!w)).toEqual([false, true, true]);
    for (const wall of place.walls) {
      if (!wall) continue;
      for (const map of [wall.px, wall.body, wall.lives]) expect(map.length).toBe(wall.w * wall.h * 4);
      expect(wall.top).toBeGreaterThan(2);
      expect(wall.top).toBeLessThanOrEqual(TALL);
    }
    expect(place.walls[1]!.wheels).toHaveLength(2);
    expect(place.folk.px.length).toBe(CELL * FRAMES * CELL * FOLK.orbital.length * 4);
    expect(place.folk.body.length).toBe(place.folk.px.length);
    expect(place.people).toEqual(crowd('orbital'));
  });

  it.each(THEMES)('nothing big hangs in the middle of the near picture of %s, where a rival sits', (id) => {
    const { w, data } = paint(id, 'near')!;
    let [open, all] = [0, 0];
    for (let y = Math.round((HIGH - 0.7) * 24); y < Math.round((HIGH + 0.8) * 24); y++) {
      for (let x = Math.round(w / 2 - 2.4 * 24); x < w / 2 + 2.4 * 24; x++, all++) if (!data[(y * w + x) * 4 + 3]) open++;
    }
    expect(open / all).toBeGreaterThan(0.85);
  });

  it.each(THEMES)('somebody lives in %s, and can be seen over the edge of the table', (id) => {
    const lift = liftOf(id, VISTAS[id].ground);
    const people = crowd(id);
    // Who travels meets only a few.
    expect(people.length).toBeGreaterThan(VISTAS[id].slide ? 2 : 7);
    expect(new Set(people.map((p) => p.who)).size).toBe(FOLK[id].length);
    for (const p of people) {
      expect(Math.abs(p.x)).toBeLessThan(WIDE / 2);
      expect(p.y).toBeGreaterThan(LOW);
      expect(p.y + lift + 1).toBeGreaterThan(-1.1);
      expect(p.y + lift + 1).toBeLessThan(1.1);
    }
    expect(crowd(id)).toEqual(people);
  });

  it.each(THEMES)('everybody in %s can rest and be glad, inside their own field', (id) => {
    FOLK[id].forEach((figure) => {
      const frames = Array.from({ length: FRAMES }, (_, f) => {
        const b = sprite(figure, f);
        const data = b.develop();
        expect([b.w, b.h]).toEqual([CELL, CELL]);
        const seen = { x: [CELL, 0], y: [CELL, 0] };
        for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) if (data[(y * CELL + x) * 4 + 3]) {
          seen.x = [Math.min(seen.x[0]!, x), Math.max(seen.x[1]!, x)];
          seen.y = [Math.min(seen.y[0]!, y), Math.max(seen.y[1]!, y)];
        }
        // One empty pixel all around, or the neighbour on the sheet would show.
        expect(seen.x[0]).toBeGreaterThan(0);
        expect(seen.x[1]).toBeLessThan(CELL - 1);
        expect(seen.y[0]).toBeGreaterThan(0);
        expect(seen.y[1]).toBeLessThan(CELL - 1);
        expect(seen.y[1]! - seen.y[0]!).toBeGreaterThan(11);
        return Buffer.from(data.buffer).toString('base64');
      });
      expect(frames[2]).not.toBe(frames[0]);
      expect(frames[3]).not.toBe(frames[2]);
    });
  });
});

describe('how pixels are lit', () => {
  it('a colour has a few steps from shade to light, never a smooth run', () => {
    const b = new Brush(24, 4, 4, 0, 4);
    b.disc(2, 2, 1.8, '#c04040');
    b.glow(1, 3, 3, '255,200,120', 0);
    const data = b.develop();
    const tones = new Set<string>();
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) tones.add([...data.slice(i, i + 3)].join());
    expect(tones.size).toBeGreaterThan(2);
    expect(tones.size).toBeLessThan(9);
  });
  it('an even surface stays even: no chequered noise on skies, suns and lit windows', () => {
    for (const dusk of [1, ...THEMES.flatMap((id) => VISTAS[id].dusk)]) {
      const b = new Brush(24, 2, 1, 0, 1);
      b.rect(0, 0, 1, 1, '#c08060', 'flat');
      b.shine(() => b.rect(1, 0, 1, 1, '#ffe0a0', 'flat'));
      const data = b.develop(dusk);
      const tones = [new Set<string>(), new Set<string>()];
      for (let y = 1; y < b.h - 1; y++) for (let x = 0; x < b.w; x++) if (Math.abs(x - 23.5) > 1) tones[x > 23 ? 1 : 0]!.add([...data.slice((y * b.w + x) * 4, (y * b.w + x) * 4 + 3)].join());
      expect([dusk, ...tones.map((t) => t.size)]).toEqual([dusk, 1, 1]);
    }
  });
  it('shade leans towards violet, light towards the sun', () => {
    const [dark, own, bright] = [0.1, 0.5, 0.95].map((k) => tone([120, 120, 120], k)) as unknown as [readonly number[], readonly number[], readonly number[]];
    expect(own.map(Math.round)).toEqual([120, 120, 120]);
    expect(dark[2]!).toBeGreaterThan(dark[1]!);
    expect(bright[0]!).toBeGreaterThan(bright[2]!);
  });
  it('a thing gets a dark line around it, and only around it', () => {
    const b = new Brush(24, 1, 1, 0, 1);
    b.thing(() => b.rect(10 / 24, 10 / 24, 4 / 24, 4 / 24, '#ffffff', 'flat'));
    const data = b.develop();
    const at = (x: number, y: number) => [...data.slice((y * 24 + x) * 4, (y * 24 + x) * 4 + 4)];
    expect(at(9, 11)[3]).toBe(LIT);
    expect(at(9, 11)[0]!).toBeLessThan(120);
    expect(at(11, 11)[0]!).toBeGreaterThan(200);
    expect(at(8, 11)[3]).toBe(0);
    expect(at(9, 9)[3]).toBe(0);
  });
});

describe('pixels have a height', () => {
  const field = (draw: (b: Brush) => void, side = 2) => {
    const b = new Brush(24, side, side, 0, side);
    draw(b);
    const [map, look] = [b.relief(), b.develop()];
    const at = (x: number, y: number) => {
      const [r, g, h, a] = map.slice((y * b.w + x) * 4, (y * b.w + x) * 4 + 4) as unknown as [number, number, number, number];
      return { nx: r / 127.5 - 1, ny: g / 127.5 - 1, h: (h / 255) * TALL, gloss: a / 255 };
    };
    const bright = (x: number, y: number): number => look.slice((y * b.w + x) * 4, (y * b.w + x) * 4 + 3).reduce((s, v) => s + v, 0);
    return { at, bright, w: b.w, map };
  };

  it('a ball is round: it faces left on its left, up at its top, and the viewer in the middle', () => {
    const { at } = field((b) => b.disc(1, 1, 0.5, '#888888'));
    expect(at(13, 24).nx).toBeLessThan(-0.3);
    expect(at(35, 24).nx).toBeGreaterThan(0.3);
    expect(at(24, 13).ny).toBeGreaterThan(0.3);
    expect(at(24, 35).ny).toBeLessThan(-0.3);
    expect(Math.hypot(at(24, 24).nx, at(24, 24).ny)).toBeLessThan(0.1);
    expect(at(24, 24).h).toBeGreaterThan(at(13, 24).h + 1);
  });
  it('mortar lies deeper than bricks, and what is empty has no height at all', () => {
    const { at } = field((b) => b.rect(0, 0, 2, 1, '#884433', 'brick'));
    // Every fourth row of pixels is mortar.
    expect(at(24, 35).h).toBeLessThan(at(26, 33).h - 0.5);
    expect(at(24, 6)).toMatchObject({ h: 0, gloss: 0 });
  });
  it('what is painted over something stands out from it, and paint without a body follows what is under it', () => {
    const { at } = field((b) => {
      b.rect(0, 0, 2, 2, '#777777', 'plaster');
      b.rect(0.5, 0.5, 0.5, 0.5, '#aa6633', 'wood');
      b.rect(1.3, 0.5, 0.3, 0.3, '#ffffff', 'flat');
    });
    expect(at(18, 30).h).toBeGreaterThan(at(6, 6).h + 0.8);
    expect(Math.abs(at(34, 32).h - at(34, 20).h)).toBeLessThan(0.8);
  });
  it('a thing throws its shadow down and to the right, away from the light', () => {
    const { bright } = field((b) => {
      b.rect(0, 0, 2, 2, '#888888', 'smooth');
      for (let i = 0; i < 4; i++) b.rect(0.7, 0.8, 0.5, 0.5, '#cccccc', 'smooth');
    });
    const [under, over, open] = [bright(24, 30), bright(24, 14), bright(40, 40)];
    expect(under).toBeLessThan(open);
    expect(over).toBeGreaterThanOrEqual(open);
  });
  it('metal and glass shine more than cloth and bricks', () => {
    const gloss = (stuff: Stuff) => field((b) => b.rect(0, 0, 2, 2, '#888888', stuff)).at(24, 24).gloss;
    expect(Math.min(gloss('metal'), gloss('glass'), gloss('water'))).toBeGreaterThan(Math.max(gloss('cloth'), gloss('brick'), gloss('leaves')) + 0.3);
  });
  it.each(THEMES)('the relief of %s fits into its map, whatever lies on top of each other', (id) => {
    const b = new Brush();
    (VISTAS[id].slide ? VISTAS[id].mid! : VISTAS[id].near)(b);
    const map = b.relief();
    let top = 0;
    for (let i = 2; i < map.length; i += 4) top = Math.max(top, map[i]!);
    expect(top).toBeGreaterThan(40);
    expect(top).toBeLessThan(255);
    expect(b.top).toBeGreaterThanOrEqual((top / 255) * TALL - 0.1);
  });
});

describe('the wall around the table', () => {
  const tables = [{ x: 5.74, z: 4.27 }, { x: 10.3, z: 4.07 }, { x: 3.23, z: 4.2 }];
  it.each(tables)('stands clear of the table and what stands beside it ($x x $z)', (oval) => {
    const wall = wallOf(oval);
    expect(wall.x).toBeGreaterThan(oval.x * 1.5 + 0.8);
    expect(wall.z).toBeGreaterThan(oval.z * 1.5 + 0.8);
  });

  it.each(tables)('is as long as it says, so nothing painted on it is stretched ($x x $z)', (oval) => {
    const wall = wallOf(oval);
    const far = stretchOf(wall);
    let last = along(wall, -far);
    for (let s = -far + 0.1; s <= far; s += 0.1) {
      const at = along(wall, s);
      expect(Math.hypot(at.x - last.x, at.z - last.z)).toBeCloseTo(0.1, 1);
      last = at;
    }
    const middle = along(wall, 0);
    expect(middle.x).toBeCloseTo(0);
    expect(middle.z).toBeCloseTo(-wall.z);
    expect(along(wall, 3).x).toBeGreaterThan(0);
  });
});

describe('the people around are glad for you', () => {
  it('not before it happened, a moment later farther away, and only for a while', () => {
    expect(joyOf(-0.1, 0, 1)).toBe(0);
    expect(joyOf(0.1, 0, 1)).toBeGreaterThan(0.5);
    expect(joyOf(0.1, 12, 1)).toBe(0);
    expect(joyOf(0.9, 12, 1)).toBeGreaterThan(0.3);
    expect(joyOf(9, 0, 1)).toBeLessThan(0.02);
  });
  it('more for bigger things', () => {
    expect(joyOf(0.5, 2, 1)).toBeGreaterThan(joyOf(0.5, 2, 0.4));
  });
});

it('covers what every screen shows of it', () => {
  expect(HIGH).toBeGreaterThan(1.8);
  expect(LOW).toBe(-2.6);
});
