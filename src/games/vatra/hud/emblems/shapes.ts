/** Small tools for the emblems: outlines that would be tedious by hand. Everything lies on a grid of 48. */

const n2 = (v: number): string => String(Math.round(v * 100) / 100);
const at = (x: number, y: number, r: number, a: number): string => `${n2(x + Math.cos(a) * r)} ${n2(y + Math.sin(a) * r)}`;
const UP = -Math.PI / 2;

export const disc = (x: number, y: number, r: number, ry = r): string => `M${n2(x - r)} ${n2(y)}A${r} ${ry} 0 1 1 ${n2(x + r)} ${n2(y)} ${r} ${ry} 0 1 1 ${n2(x - r)} ${n2(y)}Z`;
/** The hole is cut out by the even-odd rule. */
export const ring = (x: number, y: number, big: number, small: number): string => disc(x, y, big) + disc(x, y, small);
export const star = (x: number, y: number, big: number, small: number, points: number, turn = 0): string =>
  `M${Array.from({ length: points * 2 }, (_, i) => at(x, y, i % 2 ? small : big, UP + turn + (i * Math.PI) / points)).join('L')}Z`;
export const gear = (x: number, y: number, big: number, small: number, teeth: number, hole = 0, turn = 0): string => {
  const step = (Math.PI * 2) / teeth;
  const pts = Array.from({ length: teeth }, (_, i) => {
    const a = turn + i * step;
    return [at(x, y, small, a - step * 0.33), at(x, y, big, a - step * 0.2), at(x, y, big, a + step * 0.2), at(x, y, small, a + step * 0.33)].join('L');
  });
  return `M${pts.join('L')}Z${hole ? disc(x, y, hole) : ''}`;
};
/** Lays a shape that was drawn around zero somewhere else: larger, turned, mirrored. Only for M, L, C, Q and Z. */
export const put = (d: string, x: number, y: number, size = 1, turn = 0, mirror = 1): string => {
  const [c, s] = [Math.cos((turn * Math.PI) / 180) * size, Math.sin((turn * Math.PI) / 180) * size];
  return d.replace(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g, (_, a: string, b: string) => {
    const [px, py] = [Number(a) * mirror, Number(b)];
    return `${n2(x + px * c - py * s)} ${n2(y + px * s + py * c)}`;
  });
};

export const FLAME = 'M0 11C-6 11 -9 6 -7.500 1.500 -6.500 -1 -4.500 -2.500 -5 -7 -1.500 -5.500 -0.500 -3 -0.500 -0.500 1.500 -3.500 1.500 -8 -1 -12 5.500 -9.500 9 -3 8.500 3 8 8 5 11 0 11Z';
export const TONGUE = 'M0 9C-3.500 9 -5 6.500 -4 3.500 -3 1 -1.500 0 -1 -3.500 2.500 -1 5 2 4.500 5 4 7.500 2.500 9 0 9Z';
export const DROP = 'M0 -10C1.500 -5 6.500 -0.500 6.500 4.500 6.500 8.500 3.500 10.500 0 10.500 -3.500 10.500 -6.500 8.500 -6.500 4.500 -6.500 -0.500 -1.500 -5 0 -10Z';
export const SKULL = 'M0 -10C-7 -10 -10 -5.500 -9.500 0 -9 3 -7.500 4.500 -5.500 5.500L-5 10 -2.500 9 -1 10.500 1 10.500 2.500 9 5 10 5.500 5.500C7.500 4.500 9 3 9.500 0 10 -5.500 7 -10 0 -10Z';
export const EYES = 'M-6.500 0C-6.500 -3.500 -2 -3.500 -1.500 -0.500 -1.500 2.500 -6 3.500 -6.500 0ZM6.500 0C6.500 -3.500 2 -3.500 1.500 -0.500 1.500 2.500 6 3.500 6.500 0ZM0 2L-1.500 5 1.500 5Z';
export const BOLT = 'M3 -13L-7 2 -1 2 -4 13 7 -3 1 -3 5 -13Z';
/** An arrow that points up, with its feathers. */
export const SHAFT = 'M-1 -9L1 -9 1 13 -1 13Z';
export const HEAD = 'M0 -17L4.500 -7 0 -9 -4.500 -7Z';
export const VANE = 'M0 8L4 11.500 4 17 0 13.500 -4 17 -4 11.500Z';
export const BLADE = 'M0 -20L3.500 -14 3 8 -3 8 -3.500 -14Z';
export const LEAF = 'M0 11C-7 6 -7 -3 0 -11 7 -3 7 6 0 11Z';
export const SHARD = 'M-2 -12L4 -5 6 4 0 12 -6 5 -5 -4Z';
/** Two fingers of wind. */
export const GUST = 'M-14 2C-6 2 2 2 6 0 10 -2 9 -7 5 -7 2 -7 1 -4.500 3 -3';
