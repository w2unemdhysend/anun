import { HIGH, LOW, WIDE, type Brush, type Point } from './brush';
import { HALF, P, rows, TALL, TAU, type Vista } from './strokes';

/**
 * Mountains in mist, painted with one stick of ink. Whatever is far is only its crest; its foot was never drawn, because the
 * mist lies there. Most of the paper stays empty. Greys run from cool darks to warm lights, and nothing here has a colour.
 */

const MIST = '#d8d0bf';
const LAKE = -0.8;

/** A crag that stands by itself, as they do along such rivers: steep sides, a flat step or two, trees on its head. */
function crag(b: Brush, x: number, top: number, w: number, foot: number, dark: string, mid: string, stuff: 'flat' | 'rock' = 'flat'): void {
  const h = top - foot;
  const d = b.rnd() < 0.5 ? 1 : -1;
  const at = (u: number, v: number): Point => [x + u * w * d, foot + v * h];
  b.poly([at(-0.56, 0), at(-0.5, 0.34), at(-0.36, 0.42), at(-0.33, 0.72), at(-0.2, 0.8), at(-0.12, 0.97), at(0.06, 1), at(0.2, 0.88), at(0.26, 0.62), at(0.4, 0.52), at(0.47, 0.2), at(0.6, 0)], b.fade(top, foot, dark, mid, MIST, MIST), stuff);
  // The side away from the light, laid on with the flat of the brush, and dry strokes down the face.
  b.poly([at(0.04, 1), at(0.2, 0.88), at(0.26, 0.62), at(0.4, 0.52), at(0.44, 0.34), at(0.2, 0.36), at(0.1, 0.6), at(0.02, 0.76)], b.fade(top, foot + h * 0.24, '#33343d', dark, mid, MIST), 'flat');
  for (const _ of rows(Math.round(w * 7))) {
    const [u, v] = [b.rnd(-0.32, 0.16), b.rnd(0.5, 0.92)];
    if (Math.abs(u) > 0.42 - v * 0.34) continue;
    b.line([at(u, v), at(u + 0.03, v - b.rnd(0.08, 0.2))], P, v > 0.7 ? '#33343d' : dark);
  }
}

/** Pines on a crest, each two or three flat strokes over a thin stem. */
function trees(b: Brush, from: number, to: number, y: (x: number) => number, n: number, tone: string, k = 1): void {
  for (const i of rows(n)) {
    const x = from + ((to - from) * (i + b.rnd(0.2, 0.8))) / n;
    const [at, h] = [y(x), b.rnd(0.16, 0.3) * k];
    b.rect(x, at - 0.04, P, h, tone, 'flat');
    for (const [v, w] of [[0.45, 0.8], [0.75, 1], [1, 0.6]] as const) b.rect(x - (w * h) / 2 + b.rnd(-1, 1) * P, at + v * h - 0.04, w * h, 2 * P, tone, 'flat');
  }
}

/** Mist in long flat strips with round ends. It moves, and nothing else needs to. */
function veil(b: Brush, x: number, y: number, w: number, tone: string): void {
  b.live('drift', () => {
    for (const [u, v, k] of [[0, 0, 1], [0.16, 2, 0.7], [-0.12, -2, 0.6], [-0.06, 4, 0.34]] as const) b.round(x + (u - k / 2) * w, y + v * P, k * w, 3 * P, 1.5 * P, tone, 'flat');
  });
}

/** Bamboo close by: stalks with rings, and leaves that hang in hands of four. */
function bamboo(b: Brush, x: number, y: number, high: number, n: number, d: number): void {
  for (const i of rows(n)) {
    const back = i < n / 2;
    const [tone, ring, leaf] = back ? ['#8e8e8d', '#64666f', '#64666f'] : ['#4c4d58', '#1c1b24', '#1c1b24'];
    const [at, tall, lean] = [x + d * (i - n / 2) * 0.3 + b.rnd(-0.06, 0.06), high * b.rnd(0.78, 1), d * b.rnd(0.02, 0.2)];
    const wide = back ? P : 2 * P;
    const px = (v: number): number => at + lean * (v / tall) ** 2 * 2;
    b.live('sway', () => {
      b.thing(() => {
        for (let v = 0; v < tall; v += 0.36) b.poly([[px(v) - wide / 2, y + v], [px(v) + wide / 2, y + v], [px(v + 0.33) + wide / 2, y + v + 0.33], [px(v + 0.33) - wide / 2, y + v + 0.33]], tone, 'smooth');
      });
      for (let v = 0.33; v < tall; v += 0.36) {
        b.rect(px(v) - wide / 2 - P / 2, y + v, wide + P, P, ring, 'flat');
        if (v < tall * 0.45) continue;
        const s = Math.round(v / 0.36) % 2 ? 1 : -1;
        const tip: Point = [px(v) + s * 0.16, y + v + 0.08];
        b.line([[px(v), y + v], tip], P, ring);
        for (const [a, l] of [[-0.25, 0.42], [-0.9, 0.46], [0.35, 0.26]] as const) {
          const [u, w] = [Math.cos(a) * l * s, Math.sin(a) * l];
          b.poly([tip, [tip[0] + u * 0.4 - w * 0.16, tip[1] + w * 0.4 + u * 0.16], [tip[0] + u, tip[1] + w], [tip[0] + u * 0.4 + w * 0.16, tip[1] + w * 0.4 - u * 0.16]], leaf, 'flat');
        }
      }
    }, 'foot', back ? 0.3 : 0.42);
  }
}

/** A roof on four posts where somebody drinks tea and looks at the river. The one lamp in the whole picture hangs there. */
function pavilion(b: Brush, x: number, y: number, k: number): void {
  b.thing(() => {
    b.rect(x - 0.62 * k, y - 0.1 * k, 1.24 * k, 0.12 * k, '#64666f', 'stone');
    for (const u of [-0.48, -0.18, 0.18, 0.48]) b.rect(x + u * k - P, y, 2 * P, 0.56 * k, '#33343d', 'flat');
    b.rect(x - 0.52 * k, y + 0.1 * k, 1.04 * k, P, '#33343d', 'flat');
    b.poly([[x - 0.92 * k, y + 0.66 * k], [x - 0.68 * k, y + 0.54 * k], [x + 0.68 * k, y + 0.54 * k], [x + 0.92 * k, y + 0.66 * k], [x + 0.34 * k, y + 0.8 * k], [x + 0.08 * k, y + 1.06 * k], [x - 0.08 * k, y + 1.06 * k], [x - 0.34 * k, y + 0.8 * k]], '#282832', 'tiles');
    b.rect(x - 0.6 * k, y + 0.54 * k, 1.2 * k, P, '#8e8e8d', 'flat');
    b.rect(x - P, y + 1.04 * k, 2 * P, 0.16 * k, '#282832', 'flat');
  });
  b.glow(x, y + 0.34 * k, 0.9 * k, '255,236,196', 0.5);
  b.shine(() => b.rect(x - 1.5 * P, y + 0.28 * k, 3 * P, 4 * P, '#fff0c8', 'flat'), 'fire');
}

function rock(b: Brush, x: number, y: number, w: number, h: number): void {
  b.thing(() => b.poly([[x - w * 0.5, y], [x - w * 0.46, y + h * 0.5], [x - w * 0.2, y + h * 0.9], [x + w * 0.12, y + h], [x + w * 0.36, y + h * 0.62], [x + w * 0.5, y]], b.fade(y + h, y, '#a9a599', '#7d7d7f', '#4c4d58'), 'rock'));
  b.poly([[x + w * 0.1, y + h * 0.94], [x + w * 0.34, y + h * 0.6], [x + w * 0.44, y + P], [x + w * 0.1, y + P], [x + w * 0.2, y + h * 0.5]], '#4c4d58', 'flat');
}

/** Long leaves that grow from one point and bow under their own weight. */
function orchid(b: Brush, x: number, y: number, k: number): void {
  b.live('sway', () => {
    for (const [u, v, bow] of [[-0.7, 0.34, 0.3], [-0.46, 0.62, 0.2], [-0.12, 0.78, 0.04], [0.24, 0.7, 0.1], [0.52, 0.5, 0.24], [0.74, 0.24, 0.34]] as const) b.line([[x, y], [x + u * k * 0.4, y + (v * 0.6 + bow * 0.5) * k], [x + u * k, y + v * k]], 1.5 * P, Math.abs(u) > 0.5 ? '#64666f' : '#1c1b24', true);
  }, 'foot', 0.4);
}

export const MISTY: Vista = {
  dusk: [1, 1, 0.9],
  air: 0.05,
  far: (b) => {
    b.rect(-HALF, LOW, WIDE, TALL, b.fade(HIGH, LAKE, '#a5a196', '#bdb7a9', '#d0c8b8', '#ddd5c4', '#e2dac8'), 'flat');
    // The sun behind thin cloud: bare paper, with a little ink around it.
    const sun: Point = [3.3, 1.2];
    b.disc(...sun, 0.86, '#cdc5b4', 0.86, 0, 'flat');
    b.shine(() => b.disc(...sun, 0.62, '#fbf4e2', 0.62, 0, 'flat'));
    // The furthest range is one stroke of nearly clear water, the next has a little more ink in it.
    b.sow(17).ridge(0.5, 0.95, 0.42, b.fade(1.5, -0.2, '#a4a39e', '#bdb8ac', '#d3cbba', '#ddd5c4'), true, 'flat');
    for (const [x, y, w] of [[-9, 0.62, 5.2], [1.6, 0.42, 4.6], [10.4, 0.7, 4.8]] as const) veil(b, x, y, w, '#d6cebd');
    b.sow(29);
    for (const [x, top, w] of [[-14.6, 1.4, 1.8], [-11.2, 1.98, 1.7], [-9.5, 1.2, 1.3], [-4.7, 1.32, 1.4], [-3.5, 0.74, 1], [6.4, 1.44, 1.5], [7.9, 0.98, 1.3], [12.4, 1.86, 1.9], [14.7, 1.24, 1.5]] as const) crag(b, x, top, w, LAKE, '#6c6d75', '#96958f');
    // A waterfall: paper that was left out.
    b.shine(() => b.line([[-11.05, 1.6], [-11, 1.1], [-10.86, 0.7], [-10.9, 0.2]], 3 * P, '#f2ead8'), 'twinkle');
    b.sow(3);
    trees(b, -11.6, -10.9, () => 1.94, 3, '#42434e');
    trees(b, 12, 12.8, () => 1.8, 3, '#42434e');
    trees(b, 6.1, 6.6, () => 1.4, 2, '#42434e', 0.8);
    for (const [x, y, w] of [[-13, 0.2, 4], [-7, 0.02, 5], [5.6, -0.02, 5.4], [13, 0.18, 4.4], [0, -0.3, 4]] as const) veil(b, x, y, w, '#e4dcca');
    // Cranes on their way home, in a line that is not quite straight.
    for (const i of rows(6)) {
      const [x, y] = [-7.9 + i * 0.42, 1.62 + i * 0.1 + (i % 2) * 0.07];
      b.live('drift', () => {
        b.line([[x - 0.17, y + 0.07], [x, y], [x + 0.17, y + 0.09]], P, '#33343d');
        b.rect(x - P, y - P / 2, 3 * P, P, '#33343d', 'flat');
      });
    }
  },
  mid: (b) => {
    // The river. It is only seen where something breaks it.
    b.rect(-HALF, LOW, WIDE, LAKE - LOW, b.fade(LAKE, -2.1, '#e0d8c6', '#cfc7b6', '#b4aea1', '#94918a'), 'flat');
    b.sow(71);
    for (const _ of rows(90)) b.rect(b.rnd(-HALF, HALF), LAKE - b.rnd(0.1, 1.3), b.rnd(0.2, 0.9), P, b.pick(['#b9b2a4', '#a29d93', '#ebe3d1']), 'flat');
    for (const i of rows(16)) b.shine(() => b.rect(3.3 + b.rnd(-0.5, 0.5) * (0.6 + i * 0.05) - 0.12, LAKE - 0.06 - i * 0.07, b.rnd(0.14, 0.4), P, '#fff8e6', 'flat'), 'twinkle');
    b.sow(43);
    for (const [x, top, w] of [[-13.4, 1.05, 2.4], [-7.3, 0.72, 2], [9.5, 0.92, 2.2], [14.2, 1.3, 2.2]] as const) {
      crag(b, x, top, w, LAKE - 0.24, '#42434e', '#74757a', 'rock');
      trees(b, x - w * 0.16, x + w * 0.14, () => top - 0.05, 3, '#1c1b24', 1.1);
    }
    pavilion(b, -5.5, -0.62, 0.72);
    for (const [x, w] of [[-5.4, 1.9], [5.7, 1.5]] as const) b.poly([[x - w * 0.6, -0.95], [x - w * 0.42, -0.72], [x + w * 0.1, -0.62], [x + w * 0.44, -0.74], [x + w * 0.62, -0.95]], b.fade(-0.62, -0.95, '#64666f', '#a29d93'), 'rock');
    // One pine leans out over the water.
    b.live('sway', () => {
      b.thing(() => b.line([[5.9, -0.7], [5.66, -0.3], [5.2, -0.02], [4.72, 0.02]], 3 * P, '#33343d', true, 'wood'));
      for (const [x, y, r] of [[4.7, 0.1, 0.4], [5.24, 0.2, 0.36], [5.72, 0.02, 0.3]] as const) {
        b.disc(x, y, r, '#42434e', r * 0.34, 0, 'leaves');
        b.disc(x - 2 * P, y + 2 * P, r * 0.66, '#74757a', r * 0.18, 0, 'flat');
      }
    }, 'foot', 0.3);
    // A boat, a pole and a straw hat.
    b.thing(() => b.poly([[1.75, -0.98], [1.98, -1.1], [2.9, -1.1], [3.16, -0.92], [2.84, -1.02], [2.1, -1.02]], '#33343d', 'wood'));
    b.thing(() => {
      b.poly([[2.52, -1.02], [2.74, -1.02], [2.7, -0.74], [2.56, -0.74]], '#64666f', 'cloth');
      b.poly([[2.44, -0.72], [2.82, -0.72], [2.63, -0.58]], '#a9a599', 'smooth');
    });
    b.line([[2.78, -0.5], [3.02, -1.24]], P, '#33343d');
    for (const [x, y, w] of [[-10.4, -0.62, 3.6], [-2.4, -0.86, 3], [7.6, -0.66, 3.4], [12.2, -0.56, 3.6]] as const) veil(b, x, y, w, '#e4dcca');
  },
  near: (b) => {
    // A bank of pale sand, with a wet dark edge where the water ends.
    const shore = (x: number): number => -1.62 + 0.07 * Math.sin(x * 0.9 + 1) + 0.04 * Math.sin(x * 2.3);
    const line: Point[] = rows(65).map((i) => [-HALF + (i * WIDE) / 64, shore(-HALF + (i * WIDE) / 64)]);
    b.poly([[-HALF, LOW], ...line, [HALF, LOW]], b.fade(-1.56, LOW, '#b4aea1', '#a09b91', '#827f7b', '#64646a'), 'smooth');
    b.line(line, 2 * P, '#64666f');
    b.sow(8);
    for (const _ of rows(70)) {
      const x = b.rnd(-HALF, HALF);
      b.rect(x, shore(x) - b.rnd(0.1, 0.7), b.rnd(3, 9) * P, P, b.pick(['#8e8e8d', '#c6bfb0', '#7d7d7f']), 'flat');
    }
    for (const [x, w, h] of [[-15.2, 1.7, 0.7], [-11.6, 1.2, 0.5], [-7.2, 1.3, 0.52], [-5.9, 0.7, 0.3], [6.3, 1.1, 0.46], [7.3, 0.6, 0.26], [11.4, 1.4, 0.56], [15, 1.8, 0.74]] as const) rock(b, x, shore(x) - 0.1, w, h);
    for (const [x, k] of [[-12.4, 0.8], [-6.5, 0.72], [-3.4, 0.5], [3.7, 0.46], [6.9, 0.7], [12.2, 0.8]] as const) orchid(b, x, shore(x) - 0.04, k);
    b.sow(14);
    bamboo(b, -14.1, -1.66, 4.1, 6, -1);
    bamboo(b, -8.9, -1.66, 3.1, 4, -1);
    bamboo(b, 9, -1.66, 3.2, 4, 1);
    bamboo(b, 13.6, -1.66, 4.1, 6, 1);
    // Lanterns of stone, not lit: it is still day.
    for (const x of [-10.2, 10.3]) b.thing(() => {
      b.rect(x - 0.2, shore(x) - 0.04, 0.4, 0.1, '#7d7d7f', 'stone');
      b.rect(x - 0.08, shore(x) + 0.04, 0.16, 0.34, '#7d7d7f', 'stone');
      b.rect(x - 0.18, shore(x) + 0.38, 0.36, 0.22, '#8e8e8d', 'stone');
      b.rect(x - 0.08, shore(x) + 0.42, 0.16, 0.13, '#282832', 'flat');
      b.poly([[x - 0.34, shore(x) + 0.64], [x + 0.34, shore(x) + 0.64], [x + 0.1, shore(x) + 0.82], [x - 0.1, shore(x) + 0.82]], '#a9a599', 'stone');
    });
    // Rings on the water where something has just come up for air.
    for (const [x, y] of [[-3.9, -1.34], [4.7, -1.3]] as const) b.live('drift', () => b.line(rows(13).map((i): Point => [x + Math.cos((i / 12) * TAU) * 0.26, y + Math.sin((i / 12) * TAU) * 0.07]), P, '#8e8e8d'));
  },
};
