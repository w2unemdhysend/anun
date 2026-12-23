/**
 * Materials and pictures drawn by the game itself: the stand-in for every file in public/textures that does not arrive.
 * Pure arrays, no DOM, so they work anywhere. All surfaces repeat without a seam.
 */

export const SETS = ['walnut', 'cedar', 'timber', 'brass', 'flagstone', 'carbon', 'titanium', 'hull', 'felt', 'baize', 'leather'] as const;
export type SetId = (typeof SETS)[number];
export const ART = ['rune', 'circuit', 'petal', 'planet', 'nebula', 'ripple', 'foil', 'shock', 'spark', 'linen'] as const;
export type ArtId = (typeof ART)[number];

/** RGBA, first row on top. */
export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

type V3 = readonly [number, number, number];

const hash = (x: number, y: number, n = 0): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const mod = (a: number, n: number): number => ((a % n) + n) % n;
const clamp = (x: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, x));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Value noise that repeats after `nx` by `ny` cells. */
function noise(u: number, v: number, nx: number, ny: number, seed: number): number {
  const [x, y] = [u * nx, v * ny];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [smooth(0, 1, x - i), smooth(0, 1, y - j)];
  const h = (a: number, b: number): number => hash(mod(a, nx), mod(b, ny), seed);
  return lerp(lerp(h(i, j), h(i + 1, j), fx), lerp(h(i, j + 1), h(i + 1, j + 1), fx), fy);
}
const cloud = (u: number, v: number, n: number, seed: number): number =>
  noise(u, v, n, n, seed) * 0.5 + noise(u, v, n * 2, n * 2, seed + 1) * 0.3 + noise(u, v, n * 4, n * 4, seed + 2) * 0.2;

/** Distances to the nearest and the second nearest of n by n scattered points, and which one is nearest. */
function cells(u: number, v: number, n: number, seed: number): [number, number, number] {
  const [x, y] = [u * n, v * n];
  let [a, b, id] = [9, 9, 0];
  for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
    for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
      const [ci, cj] = [mod(i, n), mod(j, n)];
      const d = Math.hypot(i + 0.15 + 0.7 * hash(ci, cj, seed) - x, j + 0.15 + 0.7 * hash(ci, cj, seed + 5) - y);
      if (d < a) [a, b, id] = [d, a, hash(ci, cj, seed + 9)];
      else if (d < b) b = d;
    }
  }
  return [a, b, id];
}

/** Height 0..1 of a surface, a shade that multiplies its colour, and how rough it is there. */
type Surface = (u: number, v: number) => { h: number; shade: number; rough: number };

const wood = (planks: number): Surface => (u, v) => {
  const row = Math.floor(v * planks);
  const joint = Math.min(mod(v * planks, 1), 1 - mod(v * planks, 1));
  const bend = noise(u, v, 4, planks * 2, 3) * 0.5;
  const grain = noise(u, v + bend * 0.02, 5, planks * 14, row + 11) * 0.6 + noise(u, v, 9, planks * 24, 5) * 0.4;
  const gap = smooth(0, 0.05, joint);
  return { h: gap * (0.7 + 0.3 * grain), shade: (0.55 + 0.75 * grain) * (0.8 + 0.3 * hash(row, 1)) * (0.35 + 0.65 * gap), rough: 0.62 - 0.14 * grain };
};
const cloth = (n: number, contrast: number): Surface => (u, v) => {
  const weave = Math.abs(Math.sin(u * Math.PI * n)) * 0.5 + Math.abs(Math.sin(v * Math.PI * n)) * 0.5;
  const fuzz = noise(u, v, 64, 64, 4);
  return { h: weave * 0.5 + fuzz * 0.5, shade: 1 - contrast + contrast * (0.8 * fuzz + 1.2 * weave), rough: 0.92 };
};

const SURFACES: Record<SetId, { tone: V3; metal: number; relief: number; at: Surface }> = {
  walnut: { tone: [112, 68, 44], metal: 0, relief: 1.6, at: wood(5) },
  cedar: { tone: [190, 118, 76], metal: 0, relief: 1.4, at: wood(4) },
  timber: { tone: [70, 56, 50], metal: 0, relief: 2.2, at: wood(5) },
  brass: {
    tone: [198, 158, 82],
    metal: 1,
    relief: 1.6,
    at: (u, v) => {
      const [near] = cells(u, v, 9, 2);
      return { h: clamp(near * near), shade: 0.9 + 0.2 * noise(u, v, 24, 24, 6), rough: 0.3 + 0.12 * noise(u, v, 12, 12, 8) };
    },
  },
  flagstone: {
    tone: [98, 94, 92],
    metal: 0,
    relief: 3,
    at: (u, v) => {
      const [a, b, id] = cells(u, v, 5, 7);
      const gap = smooth(0.02, 0.14, b - a);
      return { h: gap * (0.75 + 0.25 * cloud(u, v, 8, 3)), shade: (0.25 + 0.75 * gap) * (0.7 + 0.35 * id) * (0.75 + 0.45 * cloud(u, v, 6, 1)), rough: 0.8 - 0.2 * gap };
    },
  },
  carbon: {
    tone: [52, 54, 58],
    metal: 0,
    relief: 1.4,
    at: (u, v) => {
      const [x, y] = [u * 16, v * 16];
      // Twill: every strand passes over two others and under the next two.
      const over = mod(Math.floor(x) + Math.floor(y), 4) < 2;
      const across = Math.abs(Math.sin(Math.PI * (over ? y : x)));
      return { h: 0.4 + 0.6 * across, shade: 0.55 + 0.75 * across * (over ? 1 : 0.72), rough: 0.42 };
    },
  },
  titanium: { tone: [136, 142, 150], metal: 1, relief: 0.35, at: (u, v) => ({ h: noise(u, v, 4, 64, 3), shade: 0.9 + 0.2 * noise(u, v, 4, 64, 4), rough: 0.34 + 0.12 * noise(u, v, 4, 64, 9) }) },
  hull: {
    tone: [128, 134, 146],
    metal: 1,
    relief: 2,
    at: (u, v) => {
      const [x, y] = [mod(u * 3, 1), mod(v * 4, 1)];
      const seam = smooth(0, 0.03, Math.min(x, 1 - x, y, 1 - y));
      return { h: seam, shade: (0.45 + 0.55 * seam) * (0.86 + 0.24 * hash(Math.floor(u * 3), Math.floor(v * 4), 3)), rough: 0.4 + 0.1 * noise(u, v, 16, 16, 2) };
    },
  },
  felt: { tone: [66, 66, 70], metal: 0, relief: 0.9, at: cloth(64, 0.4) },
  baize: { tone: [190, 188, 184], metal: 0, relief: 0.5, at: cloth(96, 0.16) },
  leather: {
    tone: [70, 62, 60],
    metal: 0,
    relief: 1.6,
    at: (u, v) => {
      const [a, b] = cells(u, v, 22, 4);
      const crease = smooth(0, 0.3, b - a);
      return { h: crease, shade: 0.72 + 0.36 * crease, rough: 0.6 - 0.14 * crease };
    },
  },
};

/** The colour a surface has from afar. Shown for the moment before its picture arrives. */
export const toneOf = (id: SetId): V3 => SURFACES[id].tone;
export const isMetal = (id: SetId): boolean => SURFACES[id].metal > 0;

export interface SetPixels {
  albedo: Pixels;
  normal: Pixels;
  arm: Pixels;
}

const sheet = (width: number, height = width): Pixels => ({ data: new Uint8ClampedArray(width * height * 4), width, height });

/** A flat piece of the surface, one pixel large. */
export function flatPixels(id: SetId): SetPixels {
  const one = (r: number, g: number, b: number): Pixels => ({ data: new Uint8ClampedArray([r, g, b, 255]), width: 1, height: 1 });
  return { albedo: one(...toneOf(id)), normal: one(128, 128, 255), arm: one(255, isMetal(id) ? 95 : 150, isMetal(id) ? 255 : 0) };
}

export function setPixels(id: SetId, size: number): SetPixels {
  const { tone, metal, relief, at } = SURFACES[id];
  const [albedo, normal, arm] = [sheet(size), sheet(size), sheet(size)];
  const high = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const s = at((x + 0.5) / size, (y + 0.5) / size);
      high[i] = s.h;
      for (let c = 0; c < 3; c++) albedo.data[i * 4 + c] = tone[c]! * clamp(s.shade, 0, 1.5);
      arm.data[i * 4] = 255 * (0.55 + 0.45 * clamp(s.h));
      arm.data[i * 4 + 1] = 255 * s.rough;
      arm.data[i * 4 + 2] = 255 * metal;
      albedo.data[i * 4 + 3] = arm.data[i * 4 + 3] = 255;
    }
  }
  const h = (x: number, y: number): number => high[mod(y, size) * size + mod(x, size)]!;
  const k = (relief * size) / 256;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [nx, ny] = [(h(x - 1, y) - h(x + 1, y)) * k, (h(x, y + 1) - h(x, y - 1)) * k];
      const l = Math.hypot(nx, ny, 1);
      normal.data.set([(nx / l) * 127 + 128, (ny / l) * 127 + 128, (1 / l) * 127 + 128, 255], (y * size + x) * 4);
    }
  }
  return { albedo, normal, arm };
}

/** Rings, ticks and marks around a centre: what both inlays have in common. */
function dial(r: number, a: number, marks: number, seed: number): number {
  const line = (at: number, w: number): number => 1 - smooth(w, w * 2, Math.abs(r - at));
  const cell = (a / (Math.PI * 2) + 0.5) * marks;
  const on = hash(Math.floor(cell), seed) > 0.35 ? 1 : 0;
  const band = on * smooth(0.36, 0.28, Math.abs(mod(cell, 1) - 0.5)) * smooth(0.035, 0.025, Math.abs(r - 0.52));
  const ticks = smooth(0.2, 0.12, Math.abs(mod(cell * 3, 1) - 0.5)) * smooth(0.02, 0.014, Math.abs(r - 0.68));
  return clamp(line(0.76, 0.006) + line(0.72, 0.004) + line(0.6, 0.005) + line(0.44, 0.005) + line(0.24, 0.004) + band + ticks * 0.7);
}

export function artPixels(id: ArtId, size: number): Pixels {
  const wide = id === 'planet' || id === 'nebula';
  const p = sheet(size, wide ? size / 2 : size);
  for (let j = 0; j < p.height; j++) {
    for (let i = 0; i < size; i++) {
      const [u, v] = [(i + 0.5) / size, (j + 0.5) / p.height];
      const [x, y] = [u * 2 - 1, v * 2 - 1];
      const r = Math.hypot(x, y);
      const a = Math.atan2(y, x);
      let c: readonly [number, number, number, number];
      const light = (l: number): typeof c => [255 * l, 255 * l, 255 * l, 255];
      switch (id) {
        case 'rune':
          c = light(dial(r, a, 40, 3));
          break;
        case 'circuit':
          c = light(dial(r, a, 24, 8));
          break;
        case 'spark':
          c = light(Math.max(0, 1 - r) ** 2.2);
          break;
        case 'shock':
          c = light(Math.exp(-Math.abs(r - 0.78) * 26) * smooth(1, 0.9, r) + 0.35 * smooth(0.45, 0.78, r) * (r < 0.78 ? noise(a / (Math.PI * 2) + 0.5, r, 48, 6, 2) : 0));
          break;
        case 'ripple':
          c = light(r < 0.68 ? (0.5 + 0.5 * Math.cos(r * 28)) * smooth(0.68, 0.4, r) : 0);
          break;
        case 'foil': {
          const [d, e] = [mod((u + v) * 4, 1), mod((u - v) * 4, 1)];
          c = light(0.35 + 0.5 * Math.abs(d - 0.5) + 0.5 * Math.abs(e - 0.5));
          break;
        }
        case 'linen': {
          const [nx, ny] = [Math.cos(u * Math.PI * 2 * 64) * 0.18, Math.cos(v * Math.PI * 2 * 64) * 0.18];
          c = [128 + nx * 127, 128 + ny * 127, 250, 255];
          break;
        }
        case 'petal': {
          const wing = 0.62 * Math.sqrt(clamp(1 - ((y + 0.08) / 0.92) ** 2)) * (1 - 0.35 * smooth(0, 1, y));
          const notch = 0.16 * smooth(0.14, 0, Math.abs(x));
          const inside = smooth(0, 0.03, wing - Math.abs(x)) * smooth(0, 0.03, y + 0.94 - notch);
          c = [255, 176 + 50 * smooth(-0.6, 0.9, y), 198 + 34 * smooth(-0.6, 0.9, y), 255 * inside];
          break;
        }
        case 'planet': {
          const land = noise(u, v, 8, 4, 1) * 0.5 + noise(u, v, 16, 8, 2) * 0.3 + noise(u, v, 40, 20, 3) * 0.2;
          const ice = smooth(0.84, 0.95, Math.abs(y));
          const mist = smooth(0.6, 0.8, noise(u, v, 12, 10, 7));
          const dry = smooth(0.52, 0.56, land);
          c = [lerp(lerp(14, 96, dry), 230, Math.max(ice, mist * 0.7)), lerp(lerp(52, 128, dry), 238, Math.max(ice, mist * 0.7)), lerp(lerp(104, 116, dry), 244, Math.max(ice, mist * 0.7)), 255];
          break;
        }
        case 'nebula': {
          const gas = Math.max(0, noise(u, v, 6, 3, 4) * 0.6 + noise(u, v, 14, 7, 5) * 0.4 - 0.45) * 2;
          const star = hash(i, j, 3) > 0.9985 ? 150 : 0;
          c = [6 + 40 * gas + star, 9 + 48 * gas + star, 20 + 70 * gas + star, 255];
          break;
        }
      }
      p.data.set(c, (j * size + i) * 4);
    }
  }
  return p;
}
