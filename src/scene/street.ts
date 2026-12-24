import { HIGH, LOW, WIDE, type Brush, type Point, type Stuff } from './brush';
import { books, bush, HALF, lantern, P, rows, TALL, type Vista } from './strokes';

/**
 * A side street on a rainy evening, behind the Lo-Fi table. One rule holds it together: the night is violet and quiet, and only
 * what is lit is warm. Walls keep to a few dark tones and have no outline; lines are for the things one should look at.
 */

const WARM = '255,172,92';
/** Where the street lamps stand, in the picture and, much nearer, beside the table. */
export const LAMP_AT = [-13.6, -9.1, -4.6, 4.6, 9.1, 13.6] as const;

/** Where the pavement begins. */
export const GROUND = -2.3;

type Inside = 'cat' | 'plant' | 'reader' | 'desk' | 'shelf' | 'bare' | 'blind' | 'screen';

/** A cat that has seen something. `d` is the way it looks. */
function cat(b: Brush, x: number, y: number, fill: string, d = 1): void {
  b.disc(x, y + 2 * P, 2.6 * P, fill, 2.4 * P, 0, 'flat');
  b.rect(x - P + d * P, y + 3 * P, 3 * P, 4 * P, fill, 'flat');
  b.disc(x + d * 1.5 * P, y + 7.5 * P, 2 * P, fill, 1.8 * P, 0, 'flat');
  for (const k of [0, 3]) b.rect(x + d * 1.5 * P + (k - 2) * P, y + 9 * P, P, P, fill, 'flat');
  b.line([[x - d * 2 * P, y + P], [x - d * 4 * P, y + 2 * P], [x - d * 4 * P, y + 5 * P]], P, fill);
}

/** A window with a frame, a sill, and an evening behind it. Dark ones are only glass. */
function pane(b: Brush, x: number, y: number, w: number, h: number, what: Inside | null, drape = '#c8606c'): void {
  b.rect(x - 2 * P, y - 2 * P, w + 4 * P, h + 4 * P, '#8d86a8', 'smooth');
  if (!what) b.rect(x, y, w, h, b.fade(y + h, y, '#36447a', '#222a56', '#1a2046'), 'glass');
  else {
    const mid = x + w / 2;
    const dark = '#5a2c3c';
    b.shine(() => {
      b.rect(x, y, w, h, what === 'screen' ? b.fade(y + h, y, '#a8d8f0', '#6aa8dc', '#5078b8') : b.fade(y + h, y, '#fff0bc', '#ffd88c', '#f8b060'), 'flat');
      if (what === 'blind') for (let k = 0; k < h / P; k += 3) b.rect(x, y + k * P, w, P, '#d88a50', 'flat');
      else if (what !== 'screen') for (const d of [-1, 1]) {
        const wide = w * 0.2;
        b.rect(d < 0 ? x : x + w - wide, y, wide, h, drape, 'flat');
        b.rect(d < 0 ? x + wide - P : x + w - wide, y, P, h, '#8a3c50', 'flat');
        b.rect(d < 0 ? x : x + w - wide - P, y + h - 3 * P, wide + P, 3 * P, drape, 'flat');
      }
      if (what === 'cat') cat(b, mid, y, dark, x > 0 ? -1 : 1);
      else if (what === 'plant') {
        b.rect(mid - 2 * P, y, 4 * P, 3 * P, '#a8543c', 'flat');
        for (const [u, v] of [[0, 5], [-2, 6], [2, 7], [-1, 8], [1, 9], [-3, 4], [3, 5]] as const) b.rect(mid + (u - 1) * P, y + v * P, 2 * P, 2 * P, '#4a7a4c', 'flat');
      } else if (what === 'reader' || what === 'desk' || what === 'screen') {
        const at = what === 'desk' ? mid - 2 * P : mid;
        b.disc(at, y + 4 * P, 3.4 * P, dark, 3.4 * P, 0, 'flat');
        b.disc(at, y + 9 * P, 2.4 * P, dark, 2.6 * P, 0, 'flat');
        // Headphones, of course.
        if (what === 'desk') {
          b.rect(at - 3 * P, y + 8 * P, P, 3 * P, '#e86a5a', 'flat');
          b.rect(at + 2 * P, y + 8 * P, P, 3 * P, '#e86a5a', 'flat');
          b.rect(at - 2 * P, y + 11 * P, 4 * P, P, '#e86a5a', 'flat');
        }
      } else if (what === 'shelf') books(b, x + w * 0.24, y + h * 0.42, w * 0.56, h * 0.3, ['#a84848', '#4a6a8a', '#5a8a5c', '#c88a40']);
    }, what === 'screen' ? 'twinkle' : 'window');
    b.glow(mid, y + h / 2, w * 1.5 + 0.55, what === 'screen' ? '120,180,240' : WARM, 0.55);
  }
  if (w > 9 * P) b.rect(x + w / 2 - P / 2, y, P, h, '#8d86a8', 'flat');
  b.rect(x, y + h * 0.62, w, P, '#8d86a8', 'flat');
  b.rect(x - 3 * P, y - 4 * P, w + 6 * P, 2 * P, '#aba2c0', 'smooth');
  b.rect(x - 2 * P, y - 5 * P, w + 4 * P, P, '#241c3c', 'flat');
}

/** Tubes of light on a dark board: one picture each, about a hand high. */
function neon(b: Brush, x: number, y: number, what: 'bowl' | 'cup' | 'note' | 'moon' | 'cat' | 'brolly', hue: string, rgb: string): void {
  b.thing(() => b.round(x - 0.36, y - 0.36, 0.72, 0.72, 3 * P, '#221a3a', 'metal'));
  b.rect(x - P, y + 0.36, 2 * P, 3 * P, '#1a1430', 'flat');
  b.shine(() => {
    const dot = (u: number, v: number, w = 1, h = 1, tone = hue): void => b.rect(x + (u - 0.5) * P, y + (v - 0.5) * P, w * P, h * P, tone, 'flat');
    if (what === 'moon') {
      b.disc(x, y, 5.4 * P, hue, 5.4 * P, 0, 'flat');
      b.disc(x + 2.6 * P, y + 1.6 * P, 4.6 * P, '#221a3a', 4.6 * P, 0, 'flat');
      dot(4, 4, 1, 1, '#ffffff');
    } else if (what === 'bowl') {
      dot(-6, 0, 13, 1);
      for (const [v, u] of [[-1, 5], [-2, 5], [-3, 4], [-4, 3]] as const) { dot(-u, v); dot(u, v); }
      dot(-2, -5, 5, 1);
      for (const u of [-3, 0, 3]) { dot(u, 2); dot(u + 1, 3); dot(u, 4); }
    } else if (what === 'cup') {
      dot(-4, 1, 8, 1);
      for (const v of [0, -1, -2, -3]) { dot(-4, v); dot(3, v); }
      dot(-3, -4, 6, 1);
      dot(4, 0, 2, 1); dot(6, -1, 1, 1); dot(4, -2, 2, 1);
      for (const u of [-2, 1]) { dot(u, 3); dot(u + 1, 4); dot(u, 5); }
    } else if (what === 'note') {
      dot(-3, -3, 1, 8); dot(3, -2, 1, 8);
      dot(-3, 5, 7, 1); dot(-3, 4, 7, 1);
      dot(-5, -4, 3, 2); dot(1, -3, 3, 2);
    } else if (what === 'cat') {
      for (const [u, v] of [[-4, 4], [-4, 3], [-3, 3], [-2, 2], [-1, 2], [0, 2], [1, 2], [2, 3], [3, 3], [3, 4], [-5, 2], [4, 2], [-5, 1], [4, 1], [-5, 0], [4, 0], [-5, -1], [4, -1], [-4, -2], [3, -2], [-3, -3], [-2, -3], [-1, -3], [0, -3], [1, -3], [2, -3], [-3, 0], [2, 0]] as const) dot(u, v);
      dot(-1, -1, 2, 1, '#ffffff');
    } else {
      for (const [u, v] of [[-6, 0], [-5, 1], [-4, 2], [-3, 3], [-2, 4], [-1, 4], [0, 4], [1, 4], [2, 4], [3, 3], [4, 2], [5, 1], [6, 0]] as const) dot(u, v);
      dot(-6, 0, 13, 1);
      dot(0, -5, 1, 5); dot(1, -5); dot(2, -4);
    }
  }, 'neon');
  b.glow(x, y, 1.35, rgb, 0.75);
}

/** A bank of cloud: lumps along a flat foot, lit from below by the town. */
function bank(b: Brush, x: number, y: number, w: number, tones: readonly [top: string, body: string, under: string]): void {
  b.live('drift', () => tones.forEach((tone, k) => {
    for (const i of rows(9)) {
      const u = (i - 4) / 4;
      const r = (1 - u * u * 0.8) * w * 0.1;
      b.disc(x + u * w * 0.42, y - k * 2 * P, Math.max(w * 0.1, r * 1.5), tone, Math.max(2 * P, r * (0.72 - k * 0.22)), 0, 'flat');
    }
  }));
}

interface House {
  w: number;
  top: number;
  wall: string;
  stuff: Stuff;
  roof: 'gable' | 'flat' | 'mansard';
  /** What is behind its upper windows, from the left. */
  up: readonly (Inside | null)[];
  drape: string;
  shop: 'noodles' | 'books' | 'flowers' | 'records' | 'cafe';
  sign?: readonly ['bowl' | 'cup' | 'note' | 'moon' | 'cat' | 'brolly', string, string];
}

const HOUSES: readonly House[] = [
  { w: 3.3, top: 0.86, wall: '#5c4a78', stuff: 'plaster', roof: 'gable', up: ['blind', null, 'cat'], drape: '#c8606c', shop: 'flowers', sign: ['moon', '#ffd87c', '255,206,120'] },
  { w: 2.9, top: 1.14, wall: '#7c4656', stuff: 'brick', roof: 'flat', up: [null, 'reader'], drape: '#c87a50', shop: 'cafe', sign: ['cup', '#7ce8e0', '110,220,220'] },
  { w: 3.5, top: 0.78, wall: '#3e6274', stuff: 'planks', roof: 'mansard', up: ['plant', 'shelf', null], drape: '#d08a58', shop: 'noodles', sign: ['bowl', '#ff7c74', '255,110,100'] },
  { w: 2.7, top: 1.02, wall: '#6a5a86', stuff: 'plaster', roof: 'flat', up: ['screen', null], drape: '#a85a86', shop: 'records', sign: ['note', '#ff8cd0', '255,120,200'] },
  { w: 3.6, top: 0.8, wall: '#8a5054', stuff: 'brick', roof: 'gable', up: [null, 'desk', 'cat'], drape: '#c8606c', shop: 'books', sign: ['cat', '#ffc46c', '255,190,110'] },
  { w: 2.8, top: 1.1, wall: '#46608c', stuff: 'plaster', roof: 'mansard', up: ['plant', null], drape: '#d08a58', shop: 'cafe', sign: ['brolly', '#8cc8ff', '120,180,255'] },
];

/** A roof of tiles, with or without somebody living right under it. */
function roof(b: Brush, { w, top, roof: kind }: House, x: number, i: number): void {
  const slate = i % 2 ? '#3c4274' : '#4a3e6e';
  if (kind === 'flat') {
    b.thing(() => b.rect(x - 0.06, top - 0.06, w + 0.12, 0.14, '#6e6692', 'smooth'));
    // What stands on it: a tank on legs, a box that hums, an aerial.
    b.thing(() => {
      const at = x + w * 0.7;
      for (const d of [-0.22, 0.18]) b.rect(at + d, top + 0.08, 2 * P, 0.26, '#2a2444', 'metal');
      b.rect(at - 0.3, top + 0.34, 0.6, 0.46, '#7a5462', 'planks');
      b.poly([[at - 0.36, top + 0.8], [at + 0.36, top + 0.8], [at, top + 1.02]], '#4a3e6e', 'tiles');
    });
    b.thing(() => b.rect(x + w * 0.2, top + 0.08, 0.5, 0.26, '#6a7098', 'metal'));
    for (const k of rows(3)) b.rect(x + w * 0.2 + (3 + k * 3) * P, top + 0.08 + 2 * P, P, 3 * P, '#2a2e52', 'flat');
  } else {
    const [slope, high] = kind === 'gable' ? [0.36, 0.52] : [0.16, 0.56];
    b.thing(() => b.poly([[x - 0.14, top - 0.05], [x + slope, top + high], [x + w - slope, top + high], [x + w + 0.14, top - 0.05]], slate, 'tiles'));
    b.rect(x - 0.12, top - 0.1, w + 0.24, 2 * P, '#7a7298', 'smooth');
    const near = kind === 'gable' ? [0.5] : [0.3, 0.72];
    for (const [k, u] of near.entries()) {
      const at = x + w * u;
      b.thing(() => {
        b.rect(at - 0.3, top - 0.02, 0.6, 0.42, '#6e6692', 'plaster');
        b.poly([[at - 0.42, top + 0.38], [at, top + 0.68], [at + 0.42, top + 0.38]], slate, 'tiles');
      });
      const on = (i + k) % 3 !== 1;
      const put = (): void => b.rect(at - 5 * P, top + 0.05, 10 * P, 0.29, on ? b.fade(top + 0.34, top, '#fff0bc', '#ffc878') : '#26305c', 'flat');
      if (on) {
        b.shine(put, 'window');
        b.glow(at, top + 0.18, 0.8, WARM, 0.5);
      } else put();
      b.rect(at - P / 2, top + 0.05, P, 0.29, '#8d86a8', 'flat');
    }
    b.thing(() => {
      b.rect(x + w * 0.88 - 0.14, top + 0.3, 0.28, 0.5, '#6e4452', 'brick');
      b.rect(x + w * 0.88 - 0.18, top + 0.78, 0.36, 2 * P, '#8d86a8');
    });
  }
}

/** The ground floor: a bright window full of wares under an awning in two shades of one colour. */
function shop(b: Brush, { w, shop: kind }: House, x: number): void {
  const [cloth, deep] = { noodles: ['#c4545a', '#93394c'], books: ['#c8904c', '#97643c'], flowers: ['#4c8a80', '#33645f'], records: ['#8a62ac', '#644386'], cafe: ['#5478b4', '#3c5690'] }[kind] as [string, string];
  b.rect(x + 0.14, -2.3, w - 0.28, 1.36, '#3e2c44', 'wood');
  const [l, wide] = [x + 0.26, w - 1.06];
  b.shine(() => b.rect(l, -2.12, wide, 1.06, b.fade(-1.05, -2.12, '#ffeab4', '#ffcf80', '#f0a058'), 'flat'));
  b.glow(l + wide / 2, -1.7, 1.9, WARM, 1);
  if (kind === 'noodles') for (const k of rows(Math.floor(wide / 0.5))) {
    b.rect(l + 0.06 + k * 0.5, -1.42, 0.4, 0.34, '#b8444c', 'cloth');
    b.disc(l + 0.26 + k * 0.5, -1.86, 0.14, '#f0e4d8', 0.08, 0, 'flat');
  } else if (kind === 'books') for (const k of rows(3)) books(b, l + 0.04, -2.1 + k * 0.36, wide - 0.08, 0.32, ['#a8484c', '#48707c', '#5a5890', '#c88a48', '#7c4a58', '#d8c090']);
  else if (kind === 'flowers') for (const k of rows(Math.floor(wide / 0.42))) {
    b.rect(l + 0.1 + k * 0.42, -2.1, 0.24, 0.22, '#7c7ca4', 'metal');
    for (const j of rows(5)) b.disc(l + 0.12 + k * 0.42 + (j % 3) * 0.1, -1.8 + Math.floor(j / 3) * 0.13, 0.08, ['#e87a94', '#f0b868', '#e8dcf4', '#d85a6c', '#b080d0'][k % 5]!, 0.08, 0, 'flat');
  } else if (kind === 'records') for (const k of rows(Math.floor(wide / 0.5))) for (const j of [0, 1]) {
    b.rect(l + 0.06 + k * 0.5, -2.06 + j * 0.5, 0.4, 0.4, ['#c85a6c', '#4a7c94', '#d89a50', '#7a5aa8'][(k + j) % 4]!, 'flat');
    b.disc(l + 0.26 + k * 0.5, -1.86 + j * 0.5, 0.14, '#241c34', 0.14, 0, 'flat');
  } else for (const k of rows(Math.floor(wide / 0.62))) {
    b.rect(l + 0.1 + k * 0.62, -2.0, 0.44, P, '#8a5048', 'flat');
    b.rect(l + 0.3 + k * 0.62, -2.12, P, 3 * P, '#8a5048', 'flat');
    b.rect(l + 0.24 + k * 0.62, -1.96, 4 * P, 3 * P, '#f4ecdc', 'flat');
    b.line([[l + 0.32 + k * 0.62, -1.06], [l + 0.32 + k * 0.62, -1.3]], P, '#5a3a4a');
    b.disc(l + 0.32 + k * 0.62, -1.34, 0.09, '#fff6d8', 0.07, 0, 'flat');
  }
  // The door, with its own small light.
  const d = x + w - 0.66;
  b.rect(d, -2.3, 0.46, 1.24, '#5e3c50', 'planks');
  b.shine(() => b.rect(d + 0.08, -1.72, 0.3, 0.52, '#ffcf80', 'flat'), 'window');
  b.rect(d + 0.06, -1.9, P, 2 * P, '#f0c070', 'flat');
  const n = Math.round((w - 0.04) / 0.25);
  b.thing(() => {
    for (const k of rows(n)) {
      const u = x + 0.02 + (k * (w - 0.04)) / n;
      const s = (w - 0.04) / n;
      b.poly([[u, -0.76], [u + s, -0.76], [u + s, -1.08], [u + s * 0.75, -1.16], [u + s * 0.25, -1.16], [u, -1.08]], k % 2 ? cloth : deep, 'smooth');
    }
  });
  b.rect(x + 0.02, -0.78, w - 0.04, P, '#d8a890', 'flat');
  if (kind === 'noodles') for (const k of rows(3)) {
    // They hang under the awning, in front of the window.
    b.rect(x + 0.55 + k * 1.1, -1.26, P, 0.12, '#2a1410', 'flat');
    lantern(b, x + 0.55 + k * 1.1, -1.42, 0.14, '#d8483c', '255,120,70');
  }
}

function houses(b: Brush): void {
  b.sow(52);
  let x = -HALF - 0.9;
  for (let i = 0; x < HALF; i++) {
    const house = HOUSES[i % HOUSES.length]!;
    const { w, top, wall, stuff, up, drape, sign } = house;
    b.rect(x, LOW, w, top - LOW, wall, stuff);
    // It gets darker towards the roof and towards its neighbour: that is what tells the houses apart, not a black line.
    b.rect(x, top - 0.3, w, 0.3, 'rgba(24,14,52,.42)', 'flat');
    b.rect(x + w - 3 * P, LOW, 3 * P, top - LOW, 'rgba(24,14,52,.6)', 'flat');
    b.rect(x, -0.5, w, 3 * P, '#6e6692', 'smooth');
    b.rect(x, -0.5 - P, w, P, '#241c3c', 'flat');
    roof(b, house, x, i);
    const step = (w - 0.3) / up.length;
    up.forEach((what, k) => {
      const at = x + 0.15 + step * (k + 0.5) - 0.24;
      pane(b, at, -0.22, 0.5, 0.68, what, drape);
      if ((i + k) % 3 === 0) bush(b, at + 0.25, -0.38, 0.62, 0.2, ['#34604e', '#4a7c5c'], () => {
        for (const j of rows(4)) b.rect(at + j * 0.14, -0.3 + (j % 2) * 0.05, 2 * P, 2 * P, j % 2 ? '#e87a8c' : '#f0c890', 'flat');
      });
    });
    shop(b, house, x);
    // A pipe down the wall, and a sign that hangs out into the street.
    b.rect(x + 2 * P, -0.7, 2 * P, top + 0.6, '#38305a', 'metal');
    if (sign) neon(b, x + w - 0.12, 0.42, ...sign);
    x += w;
  }
}

export const STREET: Vista = {
  dusk: [1, 0.62, 0.58],
  air: 0.08,
  ground: GROUND,
  far: (b) => {
    b.rect(-HALF, LOW, WIDE, TALL, b.fade(HIGH, 0.1, '#0e1230', '#161c46', '#262c62', '#443c7c', '#74508c', '#a86a88'), 'flat');
    b.sow(14);
    b.shine(() => {
      b.disc(6.3, 1.72, 0.46, '#e4dcf0', 0.46, 0, 'flat');
      b.disc(6.42, 1.8, 0.1, '#c4bcdc', 0.08, 0, 'flat');
      b.disc(6.14, 1.6, 0.13, '#c4bcdc', 0.1, 0, 'flat');
    });
    for (const [x, y, w] of [[-13, 2, 6], [-7.4, 1.72, 4.6], [-1.4, 2.1, 6.4], [6.9, 1.42, 4.4], [12.4, 2, 6]] as const) bank(b, x, y, w, ['#232a5c', '#343470', '#584684']);
    for (const [tone, dim, y0, y1, some] of [['#5a4a84', '#6c5890', 0.95, 1.55, 0.1], ['#342f68', '#443c7a', 0.7, 1.28, 0.2]] as const) for (let x = -HALF; x < HALF; ) {
      const [w, top] = [Math.round(b.rnd(0.6, 1.4) / P / 2) * 2 * P, b.rnd(y0, y1)];
      b.rect(x, LOW, w, top - LOW, tone, 'flat');
      const crown = b.rnd();
      if (crown < 0.34) b.rect(x + w * 0.25, top, w * 0.5, 0.12, tone, 'flat');
      else if (crown < 0.5) {
        b.rect(x + w * 0.5, top, P, 0.42, tone, 'flat');
        b.shine(() => b.rect(x + w * 0.5, top + 0.42, P, P, '#ff6a6a', 'flat'), 'twinkle');
      }
      for (let wy = top - 5 * P; wy > 0.3; wy -= 5 * P) for (let wx = x + 2 * P; wx < x + w - 3 * P; wx += 4 * P) {
        if (b.rnd() < some) b.shine(() => b.rect(wx, wy, 2 * P, 2 * P, b.pick(['#ffd08a', '#ffb878', '#f0a0a0']), 'flat'), 'window');
        else b.rect(wx, wy, 2 * P, 2 * P, dim, 'flat');
      }
      x += w;
    }
  },
  mid: (b) => {
    houses(b);
    for (const x of LAMP_AT) b.glow(x, 0.7, 2.4, '255,190,120', 0.45);
    // The wet pavement holds a long reflection of everything that is lit.
    b.rect(-HALF, LOW, WIDE, 0.3, b.fade(-2.3, LOW, '#4a4474', '#2a2850'), 'water');
    for (const _ of rows(90)) {
      const [x, w] = [b.rnd(-HALF, HALF), b.rnd(0.06, 0.26)];
      b.shine(() => b.rect(x, b.rnd(LOW, -2.4), w, P, b.pick(['#ffc078', '#ffa870', '#b87ab0', '#7c9cd8']), 'flat'), 'twinkle');
    }
  },
  near: (b) => {
    // Lamps with a string of bulbs from one to the next, high enough to leave the houses alone.
    const hang = (x: number): number => {
      const i = LAMP_AT.findIndex((at) => at > x);
      const [l, r] = [LAMP_AT[i - 1] ?? -18, i < 0 ? 18 : LAMP_AT[i]!];
      return 0.62 - 0.13 * Math.sin(((x - l) / (r - l)) * Math.PI);
    };
    const wire = rows(257).map((k): Point => [-HALF + k * 0.125, hang(-HALF + k * 0.125)]);
    b.line(wire, P, '#1c1838');
    b.across(0.75, (x, i) => {
      if (Math.abs(x) < 1.2) return;
      const y = hang(x);
      const hue = ['#ffe0a0', '#ffd08c', '#ffb8a0'][i % 3]!;
      b.shine(() => b.rect(x - P, y - 4 * P, 2 * P, 3 * P, hue, 'flat'), 'twinkle');
      b.glow(x, y - 0.1, 0.5, '255,200,130', 0.5);
    }, -15.75, 15.75);
    for (const x of LAMP_AT) lampPost(b, x);
    b.thing(() => {
      b.across(0.45, (x, i) => {
        b.rect(x, LOW, 2 * P, GROUND + 0.42 - LOW, '#4a4478', 'metal');
        if (i % 2) b.ring(x + P, GROUND + 0.24, 0.1, P, '#4a4478');
      });
      // No higher than a knee: whoever looks over it should be seen.
      b.rect(-HALF, GROUND + 0.4, WIDE, 0.09, '#6a62a0', 'metal');
      b.rect(-HALF, GROUND + 0.04, WIDE, 0.06, '#544c86', 'metal');
    });
    b.sow(53);
    // Flowers where nobody stands.
    for (const x of [-12, -7.75, -3.3, 5.5, 8.3, 12.9]) {
      b.thing(() => b.rect(x - 0.62, GROUND + 0.02, 1.24, 0.32, '#7c4a50', 'planks'));
      bush(b, x, GROUND + 0.34, 1.05, 0.36, ['#2c5648', '#44765a'], () => {
        for (const i of rows(12)) b.rect(x + b.rnd(-0.56, 0.56), GROUND + 0.37 + b.rnd(0, 0.28), 2 * P, 2 * P, ['#e87a90', '#f0c078', '#dcd0f0'][i % 3]!, 'flat');
      });
    }
  },
};

/** The same lamp that stands beside the table, further away. */
function lampPost(b: Brush, x: number): void {
  const iron = '#3a3868';
  b.glow(x, 0.86, 1.9, '255,190,110', 1);
  b.thing(() => {
    b.rect(x - 5 * P, LOW, 10 * P, 0.5, iron, 'metal');
    b.rect(x - 3 * P, LOW + 0.5, 6 * P, 0.24, iron, 'metal');
    b.rect(x - 1.5 * P, -1.9, 3 * P, 2.42, iron, 'metal');
    for (const y of [-1.3, 0.1]) b.rect(x - 2.5 * P, y, 5 * P, 2 * P, iron, 'metal');
    b.rect(x - 7 * P, 0.36, 14 * P, P, iron, 'metal');
    b.poly([[x - 2 * P, 0.5], [x + 2 * P, 0.5], [x + 4 * P, 0.64], [x - 4 * P, 0.64]], iron, 'metal');
    b.poly([[x - 7.5 * P, 1.02], [x + 7.5 * P, 1.02], [x + 2 * P, 1.28], [x - 2 * P, 1.28]], iron, 'metal');
    b.rect(x - P, 1.28, 2 * P, 3 * P, iron, 'metal');
  });
  b.shine(() => {
    b.poly([[x - 3.6 * P, 0.64], [x + 3.6 * P, 0.64], [x + 6 * P, 1.02], [x - 6 * P, 1.02]], b.fade(1.02, 0.64, '#ffe8a8', '#fff6d8', '#ffd080'), 'flat');
  });
  b.rect(x - P / 2, 0.64, P, 0.38, iron, 'flat');
}

