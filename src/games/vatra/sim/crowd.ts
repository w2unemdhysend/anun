import { HALL } from '../types';
import type { Body } from './bodies';
import { BLOCKS } from './walk';

const CELL = 1.6;
const SIDE = Math.ceil((2 * HALL + 6) / CELL);
const HALF = (SIDE * CELL) / 2;
/** The widest of the dead. */
const WIDE = 1.3;

/** Who stands where: a grid with a chain of the dead in each cell, so nobody has to be measured against everybody. */
export class Crowd {
  private readonly head = new Int16Array(SIDE * SIDE);
  private chain = new Int16Array(512);
  private list: readonly Body[] = [];
  /** For each cell the only column that can be touched from it, or -1. */
  private readonly blocks = new Int8Array(SIDE * SIDE).fill(-1);

  constructor() {
    BLOCKS.forEach(([x, z, r], i) => {
      for (let row = 0; row < SIDE; row++)
        for (let col = 0; col < SIDE; col++) {
          const far = Math.hypot((col + 0.5) * CELL - HALF - x, (row + 0.5) * CELL - HALF - z);
          if (far < r + WIDE + CELL * 0.75) this.blocks[row * SIDE + col] = i;
        }
    });
  }

  sort(list: readonly Body[]): void {
    this.list = list;
    if (list.length > this.chain.length) this.chain = new Int16Array(list.length * 2);
    this.head.fill(-1);
    for (let i = 0; i < list.length; i++) {
      const cell = cellOf(list[i].z) * SIDE + cellOf(list[i].x);
      this.chain[i] = this.head[cell];
      this.head[cell] = i;
    }
  }

  /** Everybody touched by a circle, into a list that is used again and again. */
  near(x: number, z: number, r: number, out: Body[]): Body[] {
    out.length = 0;
    const [left, right, top, low] = [cellOf(x - r - WIDE), cellOf(x + r + WIDE), cellOf(z - r - WIDE), cellOf(z + r + WIDE)];
    for (let row = top; row <= low; row++)
      for (let col = left; col <= right; col++)
        for (let i = this.head[row * SIDE + col]; i >= 0; i = this.chain[i]) {
          const b = this.list[i];
          const reach = r + b.r;
          const dx = b.x - x;
          const dz = b.z - z;
          if (b.alive && dx * dx + dz * dz < reach * reach) out.push(b);
        }
    return out;
  }

  /** The dead make room for each other, softly: a crowd stays a crowd and does not fall into one point. */
  spread(): void {
    const { list, head, chain } = this;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const [col, row] = [cellOf(a.x), cellOf(a.z)];
      for (let z = Math.max(0, row - 1); z <= row + 1 && z < SIDE; z++)
        for (let x = Math.max(0, col - 1); x <= col + 1 && x < SIDE; x++)
          for (let j = head[z * SIDE + x]; j >= 0; j = chain[j]) {
            if (j <= i) continue;
            const b = list[j];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const room = (a.r + b.r) * 0.95;
            const far = dx * dx + dz * dz;
            if (far >= room * room) continue;
            const d = Math.sqrt(far);
            // Two in the very same place part to the side their numbers say.
            const nx = d > 0.001 ? dx / d : Math.cos(a.id);
            const nz = d > 0.001 ? dz / d : Math.sin(a.id);
            const push = (room - d) * 0.3;
            // The larger one hardly moves.
            const share = (b.r * b.r) / (a.r * a.r + b.r * b.r);
            a.x -= nx * push * share;
            a.z -= nz * push * share;
            b.x += nx * push * (1 - share);
            b.z += nz * push * (1 - share);
          }
    }
  }

  /** The column at this place, if there is one that could be touched. */
  block(x: number, z: number): readonly [number, number, number] | null {
    const i = this.blocks[cellOf(z) * SIDE + cellOf(x)];
    return i < 0 ? null : BLOCKS[i];
  }
}

const cellOf = (v: number): number => Math.min(SIDE - 1, Math.max(0, Math.floor((v + HALF) / CELL)));
