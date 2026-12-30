import { Batch } from '../view/batch';
import type { Ray } from '../realm/types';
import type { Spot } from '../world/plan';
import { RAYS, STRAND } from './glsl-rays';
import { grid, sixteen, type Layer } from './layer';
import type { Rgb } from './signs';

export { STRAND } from './glsl-rays';
const WHITE: Rgb = [1, 0.96, 0.86];
const TURN = Math.PI * 2;

/** Everything a beam is woven of. */
export class Rays implements Layer {
  readonly batch: Batch;
  readonly code = RAYS;
  readonly order = 6;
  readonly lit = false;
  readonly uniforms = {};
  /** 0 the least, 2 all of it. */
  private readonly rank: number;

  constructor(most: number, pool: number) {
    this.batch = new Batch(['iA', 'iB', 'iHue', 'iMore'], most, -1);
    this.rank = pool < 300 ? 0 : pool < 800 ? 1 : 2;
    grid(this.batch, [8, 10, 14][this.rank]!, [16, 26, 44][this.rank]!, -1, true);
  }
  strand(kind: keyof typeof STRAND, a: Spot, b: Spot, wide: number, hue: Rgb, alpha: number, phase = 0, out = 0, winds = 0, fast = 0): void {
    const i = this.batch.next();
    if (i >= 0) sixteen(this.batch.data, i, a.x, a.y, a.z, wide, b.x, b.y, b.z, STRAND[kind], hue, alpha, phase, out, winds, fast);
  }
  /** All strands of one beam. `rich` leaves out what a small device can do without. */
  beam(el: Ray, a: Spot, b: Spot, hue: Rgb, alpha: number, seed: number, rich: boolean): void {
    const { rank } = this;
    if (rich && el !== 'oil' && el !== 'water') this.strand('halo', a, b, el === 'light' ? 0.75 : 0.95, hue, alpha * (el === 'force' ? 0.05 : 0.15), seed);
    switch (el) {
      case 'fire':
        this.strand('fire', a, b, 0.40, hue, alpha, seed);
        this.strand('fire', a, b, 0.21, hue, alpha * 1.1, seed + 2);
        this.strand('core', a, b, 0.085, hue, alpha * 0.8, seed);
        if (rank > 1) this.strand('fire', a, b, 0.30, hue, alpha * 0.7, seed + 5, 0.08, 1.1, 3.4);
        break;
      case 'water':
        for (let i = 0; i < 3; i++) this.strand('water', a, b, 0.095, hue, alpha, seed + (i * TURN) / 3, 0.105, 1.7, 2.2);
        if (rank > 1) this.strand('water', a, b, 0.05, hue, alpha, seed + 1.1, 0.22, 1.2, 1.6);
        break;
      case 'oil':
        this.strand('oil', a, b, 0.135, hue, alpha, seed, 0.05, 0.9, 3);
        this.strand('oil', a, b, 0.075, hue, alpha, seed + 3.1, 0.17, 1.5, 4);
        if (rank > 0) this.strand('oil', a, b, 0.04, hue, alpha, seed + 5.2, 0.23, 2.1, 3);
        break;
      case 'frost':
        this.strand('rime', a, b, 0.40, hue, alpha, seed);
        this.strand('needle', a, b, 0.36, hue, alpha, seed);
        this.strand('core', a, b, 0.05, hue, alpha * 0.6, seed);
        if (rank > 1) this.strand('needle', a, b, 0.22, hue, alpha * 0.8, seed + 1.7, 0.06, 0.6, 2);
        break;
      case 'storm':
        this.strand('storm', a, b, 0.034, hue, alpha, seed, 0.62);
        this.strand('storm', a, b, 0.019, hue, alpha * 0.8, seed + 3.3, 0.95);
        if (rank > 0) this.strand('storm', a, b, 0.013, hue, alpha * 0.7, seed + 6.1, 1.35);
        if (rank > 1) this.strand('storm', a, b, 0.010, hue, alpha * 0.6, seed + 8.7, 1.7);
        this.strand('core', a, b, 0.10, hue, alpha * 0.35, seed);
        break;
      case 'force':
        this.strand('force', a, b, 0.34, hue, alpha, seed);
        if (rank > 0) this.strand('thread', a, b, 0.012, hue, alpha * 0.5, seed, 0.36, 1.3, 5);
        break;
      case 'light':
        this.strand('light', a, b, 0.17, hue, alpha, seed);
        this.strand('core', a, b, 0.105, WHITE, alpha * 0.9, seed);
        if (rank > 0) for (let i = 0; i < rank + 1; i++) this.strand('thread', a, b, 0.013, hue, alpha * 0.8, seed + (i * TURN) / (rank + 1), 0.21, 1.15, 0.9);
    }
  }
}
