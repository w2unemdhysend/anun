import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import { dice } from './meadow';

/**
 * The city of a thousand and one nights as the carpet passes it: two rows of domes and minarets, painted once on one sheet.
 * Each row runs round without a seam, because whatever hangs over one end is painted again at the other.
 */

/** One row: pixels of the sheet, and table units it stands for. The foot of the houses lies `FOOT` units above its lower edge. */
export const ROW = { w: 2048, h: 512, near: { wide: 64, far: 46 }, far: { wide: 128, far: 104 } } as const;
export const FOOT = 0.16;

type G = CanvasRenderingContext2D;
/** What a row is painted with: walls in the light of the moon and away from it, roofs, windows. */
interface Dye {
  wall: readonly [lit: string, own: string, dark: string];
  roofs: readonly (readonly [lit: string, own: string, dark: string])[];
  gold: string;
  lamp: readonly string[];
}
const NEAR: Dye = {
  wall: ['#8d84cf', '#4a3f8c', '#251c56'],
  roofs: [['#7fb4dc', '#33659c', '#1b2c62'], ['#e6b476', '#9a5f56', '#4a2a50'], ['#a694e4', '#5a48a4', '#2b2060']],
  gold: '#ffdf9a',
  lamp: ['#ffb452', '#ffcf7a', '#ff9a40', '#ffe2a0'],
};
const FAR: Dye = {
  wall: ['#7a72bd', '#4b4290', '#352b72'],
  roofs: [['#7c8fd0', '#46508f', '#33336f'], ['#9a83c4', '#584a94', '#3a2e74']],
  gold: '#e8c48c',
  lamp: ['#f0a860', '#ffc684'],
};

/** Light comes from the upper left, so everything round is bright there and dark on the other side. */
const across = (g: G, x: number, w: number, [lit, own, dark]: readonly [string, string, string]): CanvasGradient => {
  const f = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  f.addColorStop(0, own);
  f.addColorStop(0.14, lit);
  f.addColorStop(0.42, own);
  f.addColorStop(1, dark);
  return f;
};

/** An onion: it swells over its drum and runs out into a point. `y` is its foot, up is less. */
function onion(g: G, x: number, y: number, r: number, tone: Dye['roofs'][number], gold: string, ribs = true): void {
  const top = y - r * 2.25;
  g.fillStyle = across(g, x, r * 2.1, tone);
  g.beginPath();
  g.moveTo(x - r * 0.82, y);
  g.bezierCurveTo(x - r * 1.35, y - r * 0.75, x - r * 0.85, y - r * 1.45, x - r * 0.16, y - r * 1.82);
  g.quadraticCurveTo(x - r * 0.05, y - r * 1.95, x, top);
  g.quadraticCurveTo(x + r * 0.05, y - r * 1.95, x + r * 0.16, y - r * 1.82);
  g.bezierCurveTo(x + r * 0.85, y - r * 1.45, x + r * 1.35, y - r * 0.75, x + r * 0.82, y);
  g.closePath();
  g.fill();
  if (ribs && r > 9) {
    g.lineWidth = Math.max(0.7, r * 0.035);
    for (const k of [-0.62, -0.24, 0.2, 0.6]) {
      g.strokeStyle = k < 0 ? 'rgba(255,240,220,.26)' : 'rgba(10,4,40,.28)';
      g.beginPath();
      g.moveTo(x + r * 0.82 * k, y);
      g.bezierCurveTo(x + r * 1.32 * k, y - r * 0.75, x + r * 0.85 * k, y - r * 1.45, x, y - r * 1.9);
      g.stroke();
    }
  }
  // The finial, and a small crescent on the big ones.
  g.fillStyle = gold;
  const pin = Math.max(1, r * 0.07);
  g.fillRect(x - pin / 2, top - r * 0.42, pin, r * 0.5);
  g.beginPath();
  g.arc(x, top - r * 0.1, pin * 1.3, 0, 7);
  g.fill();
  if (r > 16) {
    const [cy, big] = [top - r * 0.52, r * 0.13];
    g.beginPath();
    g.arc(x, cy, big, -0.35, Math.PI + 0.35);
    g.arc(x, cy - big * 0.42, big * 0.86, Math.PI + 0.1, -0.1, true);
    g.closePath();
    g.fill();
  }
}

/** A pointed arch with light behind it. */
function arch(g: G, x: number, y: number, w: number, h: number, fill: string | CanvasGradient): void {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(x - w / 2, y);
  g.lineTo(x - w / 2, y - h * 0.55);
  g.quadraticCurveTo(x - w / 2, y - h * 0.86, x, y - h);
  g.quadraticCurveTo(x + w / 2, y - h * 0.86, x + w / 2, y - h * 0.55);
  g.lineTo(x + w / 2, y);
  g.closePath();
  g.fill();
}

function minaret(g: G, x: number, y: number, h: number, w: number, dye: Dye, lamp: string): void {
  const body = across(g, x, w, dye.wall);
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(x - w * 0.5, y);
  g.lineTo(x - w * 0.36, y - h);
  g.lineTo(x + w * 0.36, y - h);
  g.lineTo(x + w * 0.5, y);
  g.closePath();
  g.fill();
  // Two balconies on brackets that open upwards, light underneath them.
  for (const k of [0.62, 0.95]) {
    const at = y - h * k;
    const wide = w * (k < 0.8 ? 1.25 : 1.1);
    g.fillStyle = across(g, x, wide, dye.wall);
    g.beginPath();
    g.moveTo(x - w * 0.4, at + w * 0.75);
    g.lineTo(x - wide / 2, at);
    g.lineTo(x + wide / 2, at);
    g.lineTo(x + w * 0.4, at + w * 0.75);
    g.closePath();
    g.fill();
    g.fillRect(x - wide / 2, at - w * 0.3, wide, w * 0.32);
    g.fillStyle = lamp;
    g.fillRect(x - w * 0.3, at - w * 0.62, w * 0.6, Math.max(1, w * 0.2));
  }
  const top = y - h - w * 0.28;
  arch(g, x, top + w * 0.1, w * 0.4, w * 0.75, lamp);
  g.fillStyle = across(g, x, w * 0.8, dye.wall);
  for (const d of [-0.32, 0.32]) g.fillRect(x + d * w - w * 0.07, top - w * 0.7, w * 0.14, w * 0.8);
  onion(g, x, top - w * 0.66, w * 0.42, dye.roofs[0]!, dye.gold, false);
  for (let k = 0.14; k < 0.56; k += 0.14) {
    g.fillStyle = lamp;
    g.globalAlpha = 0.8;
    g.fillRect(x - w * 0.07, y - h * k, Math.max(1, w * 0.14), Math.max(1.5, w * 0.34));
    g.globalAlpha = 1;
  }
}

/** A row of windows: some are dark, and the lit ones are not all alike. */
function windows(g: G, rnd: () => number, x: number, y: number, w: number, n: number, size: number, dye: Dye, some: number): void {
  for (let i = 0; i < n; i++) {
    const at = x + ((i + 0.5) / n - 0.5) * w;
    const on = rnd() < some;
    g.globalAlpha = on ? 0.75 + 0.25 * rnd() : 0.5;
    arch(g, at, y, size, size * 1.9, on ? dye.lamp[Math.floor(rnd() * dye.lamp.length)]! : '#140c3a');
    g.globalAlpha = 1;
  }
}

function block(g: G, x: number, y: number, w: number, h: number, dye: Dye): void {
  g.fillStyle = across(g, x, w, dye.wall);
  g.fillRect(x - w / 2, y - h, w, h);
  g.fillStyle = dye.wall[0];
  g.globalAlpha = 0.7;
  g.fillRect(x - w / 2, y - h, w, Math.max(1, h * 0.03));
  g.globalAlpha = 1;
}

/** A dome on a drum on a block, with small ones at its corners. */
function hall(g: G, rnd: () => number, x: number, y: number, r: number, dye: Dye, which: number): void {
  const roof = dye.roofs[which % dye.roofs.length]!;
  const [w, h] = [r * 3.3, r * (1.3 + rnd() * 0.7)];
  const lip = r * 0.16;
  block(g, x, y, w, h, dye);
  // Teeth along the edge of the roof.
  g.fillStyle = dye.wall[1];
  for (let i = 0; i < 11; i++) g.fillRect(x - w / 2 + ((i + 0.25) / 11) * w, y - h - lip * 0.7, (w / 11) * 0.5, lip * 0.8);
  windows(g, rnd, x, y - h * 0.52, w * 0.86, 7, r * 0.17, dye, 0.62);
  windows(g, rnd, x, y - h * 0.1, w * 0.9, 9, r * 0.14, dye, 0.5);
  // The gate stands open, with all its lamps lit.
  const fire = g.createLinearGradient(0, y - h * 0.9, 0, y);
  fire.addColorStop(0, '#ff9c46');
  fire.addColorStop(1, '#ffe6a8');
  g.fillStyle = dye.wall[0];
  arch(g, x, y, r * 0.86, h * 0.94, across(g, x, r, dye.wall));
  arch(g, x, y, r * 0.52, h * 0.72, fire);
  for (const d of [-1, 1]) onion(g, x + d * w * 0.41, y - h, r * 0.32, roof, dye.gold, false);
  block(g, x, y - h, r * 1.72, r * 0.46, dye);
  windows(g, rnd, x, y - h - r * 0.1, r * 1.6, 7, r * 0.12, dye, 0.9);
  onion(g, x, y - h - r * 0.42, r, roof, dye.gold);
}

/** Houses that stand close together, cube on cube. */
function houses(g: G, rnd: () => number, from: number, to: number, y: number, unit: number, dye: Dye): void {
  for (let x = from; x < to; ) {
    const [w, h] = [unit * (0.7 + rnd() * 0.9), unit * (0.5 + rnd() * 1.5)];
    block(g, x + w / 2, y, w, h, dye);
    if (rnd() < 0.24) onion(g, x + w / 2, y - h, w * 0.27, dye.roofs[Math.floor(rnd() * dye.roofs.length)]!, dye.gold, false);
    windows(g, rnd, x + w / 2, y - h * 0.62, w * 0.8, 3, unit * 0.13, dye, 0.55);
    if (h > unit) windows(g, rnd, x + w / 2, y - h * 0.24, w * 0.8, 3, unit * 0.13, dye, 0.5);
    x += w * 0.86;
  }
}

/** Paints `fn` at x and once more a whole row further on, wherever it hangs over the end. */
function round(g: G, wide: number, x: number, half: number, fn: () => void): void {
  for (const by of [0, -wide, wide]) {
    if (x + by + half < 0 || x + by - half > wide) continue;
    g.save();
    g.translate(by, 0);
    fn();
    g.restore();
  }
}

function row(g: G, seed: number, unit: number, dye: Dye, big: readonly (readonly [x: number, r: number])[], thin: readonly (readonly [x: number, h: number, w: number])[]): void {
  const { w, h } = ROW;
  const foot = h * (1 - FOOT);
  const each = (x: number, half: number, fn: (rnd: () => number) => void): void => round(g, w, x, half, () => fn(dice(seed + Math.round(x))));
  for (const [x, high, wide] of thin) if (high > unit * 5) each(x, wide * 2, (rnd) => minaret(g, x, foot, high, wide, dye, dye.lamp[Math.floor(rnd() * dye.lamp.length)]!));
  // Two streets, the one behind a little higher.
  for (const [k, up] of [[1.25, unit * 0.5], [1, 0]] as const) for (let x = 0; x < w; x += unit * 6) each(x + unit * 3, unit * 5, (rnd) => houses(g, rnd, x, x + unit * 6, foot - up, unit * k, dye));
  big.forEach(([x, r], i) => each(x, r * 2.4, (rnd) => hall(g, rnd, x, foot, r, dye, i)));
  for (const [x, high, wide] of thin) if (high <= unit * 5) each(x, wide * 2, (rnd) => minaret(g, x, foot, high, wide, dye, dye.lamp[Math.floor(rnd() * dye.lamp.length)]!));
  // The streets below throw their light up the walls.
  g.globalCompositeOperation = 'source-atop';
  const warm = g.createLinearGradient(0, foot - unit * 3.2, 0, foot);
  warm.addColorStop(0, 'rgba(255,140,80,0)');
  warm.addColorStop(1, 'rgba(255,150,84,.46)');
  g.fillStyle = warm;
  g.fillRect(0, foot - unit * 3.2, w, unit * 3.2);
  // Down there everything ends in mist.
  g.globalCompositeOperation = 'destination-out';
  const mist = g.createLinearGradient(0, foot - unit * 0.9, 0, foot);
  mist.addColorStop(0, 'rgba(0,0,0,0)');
  mist.addColorStop(1, '#000');
  g.fillStyle = mist;
  g.fillRect(0, foot - unit * 0.9, w, h);
  g.globalCompositeOperation = 'source-over';
}

/** The sheet: the near row in its upper half, the far one below it. `half` paints it at half the size, for weak computers. */
export function skyline(half: boolean): CanvasTexture {
  const c = document.createElement('canvas');
  const k = half ? 0.5 : 1;
  [c.width, c.height] = [ROW.w * k, ROW.h * 2 * k];
  const g = c.getContext('2d')!;
  g.scale(k, k);
  const part = (at: number, fn: () => void): void => {
    g.save();
    g.beginPath();
    g.rect(0, at + 4, ROW.w, ROW.h - 8);
    g.clip();
    g.translate(0, at);
    fn();
    g.restore();
  };
  part(0, () => row(g, 7, 34, NEAR, [[250, 62], [905, 44], [1290, 74], [1760, 50]], [[128, 262, 17], [372, 300, 18], [590, 190, 14], [812, 214, 15], [1000, 236, 15], [1140, 318, 19], [1440, 330, 19], [1560, 176, 13], [1650, 246, 16], [1880, 272, 17], [2010, 168, 13]]));
  part(ROW.h, () => row(g, 31, 17, FAR, [[140, 26], [420, 36], [700, 22], [960, 30], [1210, 24], [1480, 40], [1730, 26], [1930, 32]], [[60, 92, 7], [230, 118, 8], [350, 150, 9], [500, 142, 9], [620, 88, 7], [840, 126, 8], [1040, 134, 8], [1130, 90, 7], [1390, 160, 10], [1570, 152, 9], [1660, 104, 7], [1840, 128, 8], [2010, 96, 7]]));
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.premultiplyAlpha = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = 4;
  return map;
}
