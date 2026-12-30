import { Vector4 } from 'three';
import { GRASS, type Grass } from '../../world/meadow';

/** How a kind of grass looks. Colours are what the light finds, not what the eye sees: linear, and rather dark. */
interface Sort {
  /** Times the height the meadow says, metres across at the widest, how far it bends over by itself (radians), how much of its height the wind moves. */
  form: readonly [high: number, wide: number, curl: number, soft: number];
  root: readonly [number, number, number];
  tip: readonly [number, number, number];
  dry: readonly [number, number, number];
  /** 0 a blade, 1 a needle, 2 a broad leaf, 3 a stalk with an ear. */
  shape: 0 | 1 | 2 | 3;
  rough: number;
  /** How much light gets through. */
  thin: number;
  /** How much it stands in tufts: 0 evenly, 1 each tuft by itself. */
  tuft: number;
  glow?: readonly [number, number, number];
}
export const SORTS: Record<Grass, Sort> = {
  none: { form: [0, 0, 0, 0], root: [0, 0, 0], tip: [0, 0, 0], dry: [0, 0, 0], shape: 0, rough: 1, thin: 0, tuft: 0 },
  lush: { form: [1, 0.0105, 0.95, 0.34], root: [0.018, 0.034, 0.01], tip: [0.082, 0.128, 0.03], dry: [0.2, 0.168, 0.066], shape: 0, rough: 0.46, thin: 0.5, tuft: 0.5 },
  moss: { form: [1, 0.0085, 1.15, 0.05], root: [0.018, 0.026, 0.007], tip: [0.07, 0.094, 0.022], dry: [0.13, 0.112, 0.045], shape: 0, rough: 0.8, thin: 0.35, tuft: 0.25 },
  needle: { form: [1, 0.006, 0.75, 0.3], root: [0.036, 0.046, 0.022], tip: [0.17, 0.2, 0.098], dry: [0.33, 0.265, 0.14], shape: 1, rough: 0.55, thin: 0.35, tuft: 0.85 },
  scarlet: { form: [1, 0.0085, 0.8, 0.34], root: [0.062, 0.028, 0.014], tip: [0.34, 0.088, 0.034], dry: [0.4, 0.21, 0.08], shape: 0, rough: 0.5, thin: 0.5, tuft: 0.7 },
  straw: { form: [1.05, 0.0058, 0.62, 0.34], root: [0.05, 0.036, 0.016], tip: [0.25, 0.185, 0.082], dry: [0.33, 0.255, 0.128], shape: 3, rough: 0.52, thin: 0.35, tuft: 0.7 },
  dune: { form: [1, 0.0056, 0.85, 0.38], root: [0.055, 0.052, 0.026], tip: [0.165, 0.158, 0.078], dry: [0.32, 0.245, 0.13], shape: 1, rough: 0.5, thin: 0.3, tuft: 0.95 },
  weed: { form: [1, 0.0075, 0.8, 0.3], root: [0.034, 0.037, 0.015], tip: [0.105, 0.11, 0.04], dry: [0.27, 0.212, 0.1], shape: 0, rough: 0.6, thin: 0.4, tuft: 0.8 },
  sedge: { form: [1, 0.0095, 0.9, 0.3], root: [0.017, 0.028, 0.012], tip: [0.068, 0.098, 0.034], dry: [0.2, 0.158, 0.07], shape: 0, rough: 0.42, thin: 0.35, tuft: 0.9 },
  reed: { form: [1, 0.013, 0.32, 0.22], root: [0.04, 0.046, 0.02], tip: [0.12, 0.128, 0.05], dry: [0.255, 0.19, 0.095], shape: 3, rough: 0.5, thin: 0.35, tuft: 0.65 },
  thread: { form: [1, 0.0036, 1, 0.3], root: [0.03, 0.05, 0.052], tip: [0.08, 0.16, 0.17], dry: [0.16, 0.13, 0.17], shape: 1, rough: 0.4, thin: 0.8, tuft: 0.8, glow: [0.05, 0.32, 0.34] },
  rime: { form: [1, 0.0064, 0.4, 0.12], root: [0.11, 0.125, 0.13], tip: [0.46, 0.52, 0.58], dry: [0.3, 0.27, 0.22], shape: 0, rough: 0.42, thin: 0.55, tuft: 0.9 },
  leafy: { form: [0.62, 0.03, 1.05, 0.16], root: [0.018, 0.036, 0.012], tip: [0.07, 0.122, 0.03], dry: [0.17, 0.14, 0.05], shape: 2, rough: 0.42, thin: 0.5, tuft: 0.55 },
  pale: { form: [1, 0.0044, 0.9, 0.3], root: [0.045, 0.05, 0.07], tip: [0.19, 0.2, 0.28], dry: [0.22, 0.18, 0.2], shape: 1, rough: 0.45, thin: 0.6, tuft: 0.8 },
};

/** Four rows of numbers for each kind, as the shaders read them. */
export const ROWS = 4;
export function sheet(): Vector4[] {
  return GRASS.flatMap((g) => {
    const s = SORTS[g];
    const [r, t, d, e] = [s.root, s.tip, s.dry, s.glow ? 1 : 0];
    return [new Vector4(...s.form), new Vector4(r[0], r[1], r[2], s.rough), new Vector4(t[0], t[1], t[2], s.thin + 2 * e), new Vector4(d[0], d[1], d[2], s.shape + s.tuft * 0.99)];
  });
}
