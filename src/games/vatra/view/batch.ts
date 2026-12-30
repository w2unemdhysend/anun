import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute } from 'three';

/** Many small pictures in one call: four numbers for each name, written anew for every frame. */
export class Batch {
  readonly geometry = new InstancedBufferGeometry();
  readonly data: Float32Array;
  private readonly buffer: InstancedInterleavedBuffer;
  private readonly stride: number;
  count = 0;

  constructor(
    names: readonly string[],
    readonly most: number,
    /** The corners go from here to 1. */
    from: 0 | -1 = 0,
  ) {
    this.stride = names.length * 4;
    this.data = new Float32Array(most * this.stride);
    this.buffer = new InstancedInterleavedBuffer(this.data, this.stride, 1).setUsage(DynamicDrawUsage) as InstancedInterleavedBuffer;
    corners(this.geometry, from);
    names.forEach((name, i) => this.geometry.setAttribute(name, new InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    this.geometry.instanceCount = 0;
  }

  clear(): void {
    this.count = 0;
  }
  /** Where the next one may write its numbers, or -1 when there is no room. */
  next(): number {
    return this.count < this.most ? this.count++ * this.stride : -1;
  }
  flush(): void {
    this.geometry.instanceCount = this.count;
    if (!this.count) return;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.count * this.stride);
    this.buffer.needsUpdate = true;
  }
  dispose(): void {
    this.geometry.dispose();
  }
}

export function corners(geometry: BufferGeometry, from: 0 | -1): BufferGeometry {
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([from, from, 0, 1, from, 0, from, 1, 0, 1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return geometry;
}
