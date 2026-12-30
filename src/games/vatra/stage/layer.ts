import { BufferAttribute, type IUniform } from 'three';
import type { Batch } from '../view/batch';
import type { Rgb } from './signs';

/** A batch with its own shape and its own shader. `lit`: the lamps of the place shine on it. */
export interface Layer {
  readonly batch: Batch;
  readonly code: { vertex: string; fragment: string };
  readonly order: number;
  readonly lit: boolean;
  /** It lies on the ground and finds it by itself where the depth of the picture is known. */
  readonly lies?: boolean;
  readonly uniforms: Record<string, IUniform>;
}

/** Another shape than one square for everything in a batch: `u` by `v` squares, x from `from` to 1 and y from `low` to 1. `twice` lays a second one over it, with z = 1. */
export function grid(batch: Batch, u: number, v: number, from: 0 | -1, twice = false, low: 0 | -1 = 0): void {
  const n = (u + 1) * (v + 1);
  const planes = twice ? 2 : 1;
  const at = new Float32Array(n * 3 * planes);
  const index = new Uint16Array(u * v * 6 * planes);
  let [o, q] = [0, 0];
  for (let p = 0; p < planes; p++) {
    for (let k = 0; k <= v; k++)
      for (let i = 0; i <= u; i++) {
        at[o++] = from + ((1 - from) * i) / u;
        at[o++] = low + ((1 - low) * k) / v;
        at[o++] = p;
      }
    for (let k = 0; k < v; k++)
      for (let i = 0; i < u; i++) {
        const c = p * n + k * (u + 1) + i;
        index.set([c, c + 1, c + u + 1, c + u + 1, c + 1, c + u + 2], q);
        q += 6;
      }
  }
  batch.geometry.setAttribute('position', new BufferAttribute(at, 3));
  batch.geometry.setIndex(new BufferAttribute(index, 1));
}

/** Twelve and sixteen numbers of one instance, written one by one so that nothing has to be thrown away afterwards. */
export function twelve(d: Float32Array, i: number, a: number, b: number, c: number, e: number, f: number, g: number, h: number, k: number, hue: Rgb, l: number): void {
  d[i] = a;
  d[i + 1] = b;
  d[i + 2] = c;
  d[i + 3] = e;
  d[i + 4] = f;
  d[i + 5] = g;
  d[i + 6] = h;
  d[i + 7] = k;
  d[i + 8] = hue[0];
  d[i + 9] = hue[1];
  d[i + 10] = hue[2];
  d[i + 11] = l;
}
export function sixteen(d: Float32Array, i: number, a: number, b: number, c: number, e: number, f: number, g: number, h: number, k: number, hue: Rgb, l: number, m: number, n: number, o: number, p: number): void {
  twelve(d, i, a, b, c, e, f, g, h, k, hue, l);
  d[i + 12] = m;
  d[i + 13] = n;
  d[i + 14] = o;
  d[i + 15] = p;
}
