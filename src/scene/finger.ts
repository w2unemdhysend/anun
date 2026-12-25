import { Vector3, type PerspectiveCamera } from 'three';
import type { Oval } from './furniture';
import { rimOf } from './outline';

/** Where the canvas is on the page. */
export type Frame = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

/** The place on the ground under a point of the page, or null where the table or nothing at all is under it. */
export function footing(px: number, py: number, box: Frame, eye: PerspectiveCamera, table: Oval, drop: number): Vector3 | null {
  const from = new Vector3().setFromMatrixPosition(eye.matrixWorld);
  const way = new Vector3(((px - box.left) / box.width) * 2 - 1, 1 - ((py - box.top) / box.height) * 2, 0.5).unproject(eye).sub(from);
  if (way.y > -0.0001) return null;
  const top = from.y / -way.y;
  if (rimOf(table.form ?? 'oval', (from.x + way.x * top) / table.x, (from.z + way.z * top) / table.z) < 1.01) return null;
  return from.addScaledVector(way, (from.y + drop) / -way.y).setY(-drop);
}

/** A finger on the ground, from the moment it comes down until it is lifted. `draw` gets every piece of its way. */
export class Finger {
  private last: Vector3 | null = null;
  private box: Frame | null = null;
  private eye: PerspectiveCamera | null = null;

  constructor(
    private readonly table: Oval,
    private readonly drop: number,
    private readonly draw: (from: Vector3, to: Vector3) => void,
  ) {}

  down(px: number, py: number, box: Frame, eye: PerspectiveCamera): void {
    this.last = null;
    [this.box, this.eye] = [box, eye];
    this.go(px, py);
    addEventListener('pointermove', this.move);
    addEventListener('pointerup', this.up);
    addEventListener('pointercancel', this.up);
  }

  private go(px: number, py: number): void {
    const at = footing(px, py, this.box!, this.eye!, this.table, this.drop);
    if (at) this.draw(this.last ?? at, at);
    this.last = at;
  }

  private readonly move = (e: PointerEvent): void => {
    // A click that was over before anybody was told of it.
    if (!e.buttons) this.up();
    else this.go(e.clientX, e.clientY);
  };

  readonly up = (): void => {
    removeEventListener('pointermove', this.move);
    removeEventListener('pointerup', this.up);
    removeEventListener('pointercancel', this.up);
    this.last = this.box = this.eye = null;
  };
}
