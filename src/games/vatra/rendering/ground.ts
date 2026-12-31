import { gridHeight } from '../world/outline';
import { PIT, type Place } from '../world/plan';
import { FAR, reliefOf } from '../world/reliefCraft';
import { wholeAt } from '../world/soil';
import type { Slices } from './slices';

/** Metres from point to point. */
export const FINE = 0.5;
export interface Ground {
  w: number;
  d: number;
  /** Four numbers a point: the height of the ground, metres to the nearest wall, metres to the nearest rim (both below zero beyond it), how whole the paving is. */
  data: Float32Array;
}

/** The ground of a place as the shaders know it: the same numbers the rules and the stones have (world/reliefCraft.ts), and further out than those go. */
export function* groundOf(p: Place): Slices<Ground> {
  const r = reliefOf(p);
  const { w, d, lift, own } = r;
  const n = w * d;
  const sw = w - 1;
  const data = new Float32Array(n * 4);
  const high = new Float32Array(n).fill(NaN);
  for (let k = 0; k < d; k++) {
    for (let i = 0; i < w; i++) {
      // Of the squares around a point the highest one that is open.
      const at = k * w + i;
      let c = -1;
      let h = -Infinity;
      for (let q = 0; q < 4; q++) {
        const a = i - (q & 1);
        const b = k - (q >> 1);
        if (a < 0 || b < 0 || a >= sw || b >= d - 1) continue;
        const o = own[b * sw + a]!;
        if (o < 0) continue;
        const up = gridHeight(p, o, i * FINE, k * FINE);
        if (up <= h) continue;
        h = up;
        c = o;
      }
      if (c < 0) continue;
      high[at] = h + (p.kind[c] === PIT ? 0 : lift[at]!);
      data[at * 4 + 3] = r.wall[at]! > -0.3 ? wholeAt(p, i * FINE, k * FINE, c) : 0;
    }
    if (k % 3 === 2) yield;
  }
  yield* spread(high, w, d);
  const [wall, rim] = [yield* further(r.wall, w, d), yield* further(r.pit, w, d)];
  yield;
  for (let c = 0; c < n; c++) {
    if (c % 50000 === 49999) yield;
    data[c * 4] = high[c]! === high[c]! ? high[c]! : 0;
    data[c * 4 + 1] = wall[c]!;
    data[c * 4 + 2] = rim[c]!;
  }
  return { w, d, data };
}

/** The relief measures no more than three metres to a line. Beyond that it goes on from point to point. */
function* further(exact: Float32Array, w: number, d: number): Slices<Float32Array> {
  const far = new Float32Array(w * d);
  for (let c = 0; c < far.length; c++) far[c] = Math.abs(exact[c]!) < FAR - 0.1 ? Math.abs(exact[c]!) : 1e3;
  const [one, two] = [FINE, FINE * Math.SQRT2];
  const near = (c: number, e: number, by: number): void => {
    if (far[e]! + by < far[c]!) far[c] = far[e]! + by;
  };
  for (let k = 0; k < d; k++) {
    for (let i = 0; i < w; i++) {
      const c = k * w + i;
      if (far[c]! < FAR - 0.1) continue;
      if (i) near(c, c - 1, one);
      if (k) near(c, c - w, one);
      if (i && k) near(c, c - w - 1, two);
      if (k && i < w - 1) near(c, c - w + 1, two);
    }
    if (k % 32 === 31) yield;
  }
  for (let k = d - 1; k >= 0; k--) {
    for (let i = w - 1; i >= 0; i--) {
      const c = k * w + i;
      if (far[c]! < FAR - 0.1) continue;
      if (i < w - 1) near(c, c + 1, one);
      if (k < d - 1) near(c, c + w, one);
      if (i < w - 1 && k < d - 1) near(c, c + w + 1, two);
      if (k < d - 1 && i) near(c, c + w - 1, two);
    }
    if (k % 32 === 31) yield;
  }
  for (let c = 0; c < far.length; c++) if (exact[c]! < 0) far[c] = -far[c]!;
  return far;
}
/** Points that know nothing take over from those beside them. */
function* spread(v: Float32Array, w: number, d: number): Slices<void> {
  const pass = function* (from: number, to: number, by: number, beside: number, below: number): Slices {
    for (let c = from; c !== to; c += by) {
      if (c % 16384 === 0) yield;
      if (v[c] === v[c]) continue;
      const [i, k] = [c % w, Math.floor(c / w)];
      const a = i + beside >= 0 && i + beside < w ? v[c + beside]! : NaN;
      const b = k + Math.sign(below) >= 0 && k + Math.sign(below) < d ? v[c + below]! : NaN;
      v[c] = a === a ? (b === b ? (a + b) / 2 : a) : b;
    }
  };
  yield* pass(0, w * d, 1, -1, -w);
  yield* pass(w * d - 1, -1, -1, 1, w);
}
