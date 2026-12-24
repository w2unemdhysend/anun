import { HIGH, LOW, WIDE, type Brush, type Point } from './brush';
import { bush, HALF, P, rows, TAU, TALL, type Vista } from './strokes';

/**
 * A lake at sunset when the cherry trees are in flower. What is far is only a shape in the colour of the sky, and grows
 * paler towards its foot, where the mist lies; lines, light and texture belong to the few things that stand close by.
 */

const PETALS = ['#a8447c', '#de7aa6', '#ffb2ca', '#ffdce4'] as const;
const LAKE = -0.72;

/** A long flat cloud, as on an old print: rows with round ends, each a little shifted. */
function veil(b: Brush, x: number, y: number, w: number, tone: string, light: string): void {
  b.live('drift', () => {
    for (const [u, v, k] of [[0, 0, 1], [0.12, 2, 0.72], [-0.1, 4, 0.4]] as const) b.round(x + (u - k / 2) * w, y + v * P, k * w, 3 * P, 1.5 * P, tone, 'flat');
    for (const [u, k] of [[0.05, 0.5], [-0.18, 0.26]] as const) b.rect(x + (u - k / 2) * w, y + (u > 0 ? 4 : 6) * P, k * w, P, light, 'flat');
  });
}

/** One cloud of flowers: four tones laid over each other, each a little higher and further to the light. */
function flowers(b: Brush, clouds: readonly (readonly [x: number, y: number, r: number])[], k: number): void {
  // No cloud is a ball: smaller ones grow out of it wherever they like.
  const lumps = clouds.flatMap(([x, y, r]) => [
    [x, y, r] as const,
    ...rows(3).map((i) => {
      const a = b.rnd(0, 2) + i * 2.1;
      return [x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.5, r * b.rnd(0.42, 0.72)] as const;
    }),
  ]);
  b.live('sway', () => {
    b.thing(() => {
      PETALS.slice(0, 2).forEach((tone, i) => lumps.forEach(([x, y, r]) => b.disc(x - i * 1.5 * P, y + i * 2 * P, r * (1 - i * 0.12), tone, r * (0.78 - i * 0.12), 0, 'smooth')));
    });
    lumps.forEach(([x, y, r]) => {
      b.disc(x - 2.5 * P, y + r * 0.26, r * 0.54, PETALS[2], r * 0.36, 0, 'flat');
      b.disc(x - 3.5 * P, y + r * 0.4, r * 0.3, PETALS[3], r * 0.18, 0, 'flat');
    });
    // Single flowers, always two pixels wide: one alone would look like dirt.
    lumps.forEach(([x, y, r]) => rows(Math.max(2, Math.round(r * 16))).forEach((i) => {
      const [a, far] = [b.rnd(0, TAU), Math.sqrt(b.rnd(0.2, 1)) * r * 0.92];
      b.rect(x + Math.cos(a) * far, y + Math.sin(a) * far * 0.72, 2 * P, P, PETALS[i % 3 ? 2 : Math.sin(a) > 0 ? 3 : 1]!, 'flat');
    }));
  }, 'foot', k);
}

function cherry(b: Brush, x: number, y: number, k: number, d = 1): void {
  const bark = '#5a3448';
  b.thing(() => {
    b.line([[x - 0.06 * d * k, y], [x + 0.05 * d * k, y + 0.5 * k], [x - 0.12 * d * k, y + 0.95 * k], [x + 0.16 * d * k, y + 1.5 * k]], 0.19 * k, bark, true, 'wood');
    b.line([[x - 0.02 * d * k, y + 0.66 * k], [x - 0.42 * d * k, y + 1.05 * k], [x - 0.66 * d * k, y + 1.4 * k]], 0.1 * k, bark, true, 'wood');
    b.line([[x, y + 0.95 * k], [x + 0.5 * d * k, y + 1.25 * k], [x + 0.8 * d * k, y + 1.32 * k]], 0.09 * k, bark, true, 'wood');
  });
  const at = ([u, v, r]: readonly [number, number, number]): readonly [number, number, number] => [x + u * d * k, y + v * k, r * k];
  flowers(b, ([[-1.02, 1.34, 0.3], [0.98, 1.3, 0.32], [-0.66, 1.52, 0.42], [0.62, 1.52, 0.42], [-0.2, 1.42, 0.36], [0.24, 1.36, 0.3], [-0.36, 1.82, 0.42], [0.34, 1.86, 0.42], [0, 2.04, 0.36]] as const).map(at), 0.5);
}

function pagoda(b: Brush, x: number, y: number, k: number): void {
  b.thing(() => {
    b.rect(x - 0.8 * k, y - 0.16 * k, 1.6 * k, 0.18 * k, '#8a7a94', 'stone');
    for (const j of rows(5)) {
      const w = (1.06 - j * 0.14) * k;
      const at = y + j * 0.5 * k;
      b.rect(x - w * 0.52, at, w * 1.04, 0.32 * k, '#9c3444', 'smooth');
      for (const u of [-0.52, -0.18, 0.18, 0.5]) b.rect(x + u * w - P / 2, at, P, 0.32 * k, '#6a2438', 'flat');
      b.shine(() => rows(3).forEach((d) => b.rect(x + (d - 1) * w * 0.34 - w * 0.09, at + 0.07 * k, w * 0.18, 0.17 * k, '#ffd68a', 'flat')), 'window');
      b.glow(x, at + 0.1 * k, 0.9 * k, '255,180,100', 0.5);
      // The eaves turn up at their ends and throw a shadow on the wall below.
      b.rect(x - w * 0.56, at + 0.27 * k, w * 1.12, 2 * P, '#4c2038', 'flat');
      b.poly([[x - w * 1.16, at + 0.4 * k], [x - w * 0.8, at + 0.36 * k], [x - w * 0.36, at + 0.56 * k], [x + w * 0.36, at + 0.56 * k], [x + w * 0.8, at + 0.36 * k], [x + w * 1.16, at + 0.4 * k], [x + w * 0.92, at + 0.28 * k], [x - w * 0.92, at + 0.28 * k]], '#4a5488', 'tiles');
      b.rect(x - w * 0.9, at + 0.28 * k, w * 1.8, P, '#c8788c', 'flat');
    }
    b.rect(x - P, y + 2.56 * k, 2 * P, 0.66 * k, '#e8b45c', 'flat');
    for (const j of rows(4)) b.rect(x - 2 * P, y + (2.64 + j * 0.13) * k, 4 * P, P, '#e8b45c', 'flat');
  });
}

/** A gate that stands in the water. */
function gate(b: Brush, x: number, y: number, k: number): void {
  const [red, dark] = ['#d8483c', '#8c2838'];
  b.thing(() => {
    for (const d of [-1, 1]) {
      b.poly([[x + d * 0.98 * k - 0.1 * k, y], [x + d * 0.98 * k + 0.1 * k, y], [x + d * 0.84 * k + 0.085 * k, y + 1.7 * k], [x + d * 0.84 * k - 0.085 * k, y + 1.7 * k]], red, 'smooth');
      b.rect(x + d * 0.98 * k - 0.14 * k, y, 0.28 * k, 0.16 * k, '#3c2844');
    }
    b.rect(x - 1.14 * k, y + 1.12 * k, 2.28 * k, 0.14 * k, red, 'smooth');
    b.rect(x - 1.14 * k, y + 1.12 * k, 2.28 * k, P, dark, 'flat');
    b.rect(x - 0.1 * k, y + 1.26 * k, 0.2 * k, 0.32 * k, '#3c2844');
    b.poly([[x - 1.36 * k, y + 1.74 * k], [x - 1.26 * k, y + 1.56 * k], [x + 1.26 * k, y + 1.56 * k], [x + 1.36 * k, y + 1.74 * k], [x, y + 1.68 * k]], red, 'smooth');
    b.poly([[x - 1.56 * k, y + 2 * k], [x - 1.42 * k, y + 1.74 * k], [x, y + 1.68 * k], [x + 1.42 * k, y + 1.74 * k], [x + 1.56 * k, y + 2 * k], [x, y + 1.86 * k]], '#40365c', 'smooth');
  });
  b.rect(x - 0.05 * k, y + 1.32 * k, 0.1 * k, 0.2 * k, '#f0c878', 'flat');
}

/** Light on the water: short dashes that grow wider and rarer towards the shore. */
function dashes(b: Brush, x: number, wide: number, n: number, tone: string, life: boolean): void {
  for (const i of rows(n)) {
    const v = LAKE - 2 * P - (i / n) ** 1.3 * 1.5;
    const w = b.rnd(0.3, 1) * wide * (0.5 + i / n);
    const put = (): void => b.rect(x + b.rnd(-0.5, 0.5) * wide * 0.7 - w / 2, v, w, P, tone, 'flat');
    if (life) b.shine(put, 'twinkle');
    else put();
  }
}

export const BLOSSOM: Vista = {
  dusk: [1, 1, 0.82],
  air: 0.05,
  far: (b) => {
    b.rect(-HALF, LOW, WIDE, TALL, b.fade(HIGH, LAKE, '#1f1846', '#3c2668', '#73397e', '#b85686', '#ec8494', '#ffb89c', '#ffe0b4'), 'flat');
    b.sow(61);
    for (const _ of rows(26)) b.shine(() => b.rect(b.rnd(-HALF, HALF), b.rnd(1.7, 2.7), P, P, '#ffe4ec', 'flat'), 'twinkle');
    const sun: Point = [-3.1, 0.44];
    b.disc(...sun, 1.12, '#ffcfa4', 1.12, 0, 'flat');
    b.shine(() => b.disc(...sun, 0.9, '#fff2c8', 0.9, 0, 'flat'));
    // It sinks behind thin bars of cloud.
    for (const [y, w] of [[-0.02, 1.9], [-0.2, 2.2], [0.2, 1.1]] as const) b.round(sun[0] - w / 2 + y, y, w, 2 * P, P, '#ffbf9c', 'flat');
    for (const [x, y, w] of [[-13, 1.32, 4.4], [-7.4, 0.86, 3.6], [-0.2, 1.36, 4.6], [4.4, 0.78, 3], [12.8, 1.24, 4.2]] as const) veil(b, x, y, w, '#d8708e', '#ffb09c');
    // The mountain, its shaded side to the right, and snow that runs down in tongues.
    const [mx, top] = [8.2, 1.62];
    const side = (d: number): Point[] => [[mx + d * 0.34, top], [mx + d * 1.3, top - 0.78], [mx + d * 2.9, top - 1.5], [mx + d * 5.4, LAKE - 0.1]];
    const haze = (a: string, c: string, e: string) => b.fade(top, LAKE, a, c, e);
    b.poly([...side(-1).reverse(), ...side(1)], haze('#8a5496', '#a8649a', '#f09c9c'), 'flat');
    b.poly([[mx + 0.02, top], [mx + 0.24, top - 0.5], [mx + 0.1, top - 0.9], [mx + 0.9, top - 1.5], [mx + 1.2, LAKE - 0.1], ...side(1).reverse()], haze('#6e4488', '#8c5490', '#e08c9a'), 'flat');
    b.poly([[mx - 0.34, top], [mx - 1.02, top - 0.55], [mx - 0.84, top - 0.52], [mx - 0.66, top - 0.8], [mx - 0.42, top - 0.5], [mx - 0.2, top - 0.94], [mx + 0.06, top - 0.56], [mx + 0.06, top]], b.fade(top, top - 0.9, '#fff4f0', '#ffdcd8'), 'flat');
    b.poly([[mx + 0.04, top], [mx + 0.06, top - 0.56], [mx + 0.28, top - 0.86], [mx + 0.46, top - 0.5], [mx + 0.72, top - 0.74], [mx + 0.98, top - 0.52], [mx + 0.34, top]], b.fade(top, top - 0.8, '#e4c0dc', '#cc9cc4'), 'flat');
    b.poly([[-15.6, LAKE], [-13.8, 0.2], [-12.9, 0.62], [-11.9, 0.26], [-10.6, 0.02], [-8.6, LAKE]], b.fade(0.6, LAKE, '#9c5c98', '#f09c9c'), 'flat');
    b.sow(37).ridge(-0.36, 0.3, 0.5, b.fade(-0.1, LAKE, '#a45c92', '#c87498', '#f4a49e'), false, 'flat');
    // Woods along the far shore: rounded crowns in flower and dark firs between them.
    b.sow(44);
    for (let x = -HALF; x < HALF; x += b.rnd(0.14, 0.3)) {
      const r = b.rnd(0.1, 0.2);
      if (b.rnd() < 0.24) b.poly([[x - 0.09, LAKE], [x + 0.09, LAKE], [x, LAKE + r * 2.3]], '#6c3c78', 'flat');
      else {
        b.disc(x, LAKE + r * 0.7, r, '#b85c8c', r * 0.9, 0, 'flat');
        b.disc(x - P, LAKE + r * 0.7 + P, r * 0.6, '#e08aa6', r * 0.5, 0, 'flat');
      }
    }
    b.rect(-HALF, LAKE - P, WIDE, 2 * P, '#7c4478', 'flat');
  },
  mid: (b) => {
    b.rect(-HALF, LOW, WIDE, LAKE - LOW, b.fade(LAKE, -2, '#ffbfa0', '#e88c96', '#b0608c', '#6c3e78'), 'flat');
    b.sow(71);
    for (const _ of rows(120)) b.rect(b.rnd(-HALF, HALF), LAKE - b.rnd(0.06, 1.4), b.rnd(0.12, 0.5), P, b.pick(['#ffd0ac', '#d87c94', '#c06c90']), 'flat');
    dashes(b, -3.1, 1.1, 26, '#fff0c4', true);
    dashes(b, 2.7, 1.5, 12, '#b8485c', false);
    gate(b, 2.7, -1.02, 0.94);
    for (const [x, w] of [[-7.2, 2.6], [12.2, 2.4]] as const) {
      b.thing(() => b.poly([[x - w, -1.3], [x - w * 0.7, -0.86], [x - w * 0.2, -0.66], [x + w * 0.3, -0.7], [x + w * 0.78, -0.94], [x + w, -1.3]], '#5a7454', 'smooth'));
      for (const _ of rows(24)) b.rect(x + b.rnd(-0.8, 0.8) * w, b.rnd(-1.24, -0.96), 3 * P, P, b.pick(['#ffb2ca', '#7c9464']), 'flat');
    }
    b.sow(19);
    cherry(b, -9, -0.96, 0.84, -1);
    cherry(b, 13.9, -0.96, 0.8, 1);
    pagoda(b, -7.1, -0.58, 0.72);
    pagoda(b, 12.1, -0.6, 0.62);
    cherry(b, -5.6, -0.98, 0.62);
    cherry(b, 10.5, -0.98, 0.62, -1);
    // A boat nobody is in a hurry to row.
    b.thing(() => {
      b.poly([[5.1, -0.98], [5.3, -1.12], [6.3, -1.12], [6.56, -0.94], [6.2, -1.01], [5.4, -1.01]], '#6c3c4c', 'wood');
      b.round(5.58, -1.02, 0.5, 0.24, 0.08, '#c8a078', 'smooth');
    });
    b.shine(() => b.rect(6.24, -0.9, 3 * P, 3 * P, '#ffd68a', 'flat'), 'fire');
    b.rect(6.24 + P, -1, P, 0.1, '#4a2434', 'flat');
    b.glow(6.26, -0.86, 0.7, '255,190,110', 0.9);
  },
  near: (b) => {
    b.rect(-HALF, LOW, WIDE, 0.94, '#7c4048', 'planks');
    b.thing(() => {
      b.across(1.6, (x) => b.rect(x - 0.09, -1.68, 0.18, 0.7, '#c8483e', 'smooth'));
      b.rect(-HALF, -1.7, WIDE, 0.12, '#a83e40', 'smooth');
      b.rect(-HALF, -1.4, WIDE, 0.06, '#a83e40', 'smooth');
      b.rect(-HALF, -1.14, WIDE, 0.11, '#dc5a48', 'smooth');
    });
    b.rect(-HALF, -1.05, WIDE, P, '#ff9a78', 'flat');
    b.across(1.6, (x) => b.thing(() => {
      b.rect(x - 0.11, -1, 0.22, 2 * P, '#a87434', 'metal');
      b.disc(x, -0.87, 0.1, '#f0c060', 0.1, 0, 'metal');
      b.rect(x - P / 2, -0.78, P, 2 * P, '#f0c060', 'flat');
    }));
    for (const x of [-12.8, -8, 8, 12.8]) {
      const [stone, light] = ['#9088a4', '#b4acc4'];
      b.glow(x, -0.9, 1.7, '255,190,110', 1);
      b.thing(() => {
        b.rect(x - 0.26, -1.62, 0.52, 0.1, stone, 'smooth');
        b.rect(x - 0.1, -1.54, 0.2, 0.34, stone, 'smooth');
        b.rect(x - 0.3, -1.22, 0.6, 0.11, light, 'smooth');
        b.rect(x - 0.2, -1.12, 0.4, 0.34, stone, 'smooth');
        b.poly([[x - 0.48, -0.72], [x - 0.4, -0.82], [x + 0.4, -0.82], [x + 0.48, -0.72], [x + 0.14, -0.52], [x - 0.14, -0.52]], light, 'smooth');
        b.disc(x, -0.45, 0.07, light, 0.08);
      });
      b.shine(() => b.rect(x - 0.13, -1.07, 0.26, 0.23, b.fade(-0.84, -1.07, '#ffe9b0', '#ffb860'), 'flat'), 'fire');
      b.rect(x - P / 2, -1.07, P, 0.23, '#6a6080', 'flat');
    }
    b.sow(23);
    for (const x of [-15.2, -10.4, -5.4, 5.4, 10.4, 15.2]) bush(b, x, -1.66, 1.2, 0.46, ['#3f6a50', '#58885e'], () => {
      for (const _ of rows(14)) b.rect(x + b.rnd(-0.56, 0.56), -1.6 + b.rnd(0, 0.34), 2 * P, 2 * P, b.pick(['#ff9ab8', '#ffd0dc', '#f0708c']), 'flat');
    });
    // Branches that reach into the picture from above.
    for (const [x, d] of [[-HALF, 1], [HALF, -1], [-9.4, 1], [9.4, -1]] as const) {
      const stem: Point[] = [[x, 2.7], [x + d * 1.3, 2.02], [x + d * 2.4, 1.86], [x + d * 3.5, 1.36]];
      b.thing(() => {
        b.line(stem, 0.13, '#5a3448', true, 'wood');
        b.line([[x + d * 1.5, 1.98], [x + d * 2, 1.56], [x + d * 2.3, 1.42]], 0.07, '#5a3448', true, 'wood');
      });
      flowers(b, [[0.3, 2.5, 0.24], [0.95, 2.2, 0.15], [1.25, 2.12, 0.2], [2.05, 1.98, 0.13], [2.5, 1.9, 0.2], [2.85, 1.66, 0.12], [3.45, 1.42, 0.17], [1.95, 1.6, 0.11], [2.35, 1.4, 0.15]].map(([u, v, r]) => [x + d * u!, v!, r!] as const), 0.3);
    }
  },
};
