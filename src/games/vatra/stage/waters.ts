import { DataTexture, FloatType, RGBAFormat, Vector4, type WebGLRenderer } from 'three';
import { RINGS, ripples } from './glsl-liquid';
import { liquidAt, type Liquids } from './liquid';
import { Ripples } from './ripples';

/** What everybody has to know about the lava and the water of the place on the screen, and all that moves on it. */
export class Waters {
  private readonly none = dryMap();
  private readonly map = { value: this.none as DataTexture };
  private readonly place = { value: new Vector4(0, 0, 1, 1) };
  private readonly rings = Array.from({ length: RINGS }, () => new Vector4(0, 0, 0, 0));
  private readonly lace = ripples();
  /** Only for those devices that can do anything. */
  readonly sheet: Ripples | null;
  readonly uniforms;
  private now: Liquids | null = null;
  private next = 0;

  constructor(best: boolean) {
    this.sheet = best ? new Ripples(this.map, this.place) : null;
    this.uniforms = { uLiquid: Object.assign(this.map, { enter: (q: Liquids | null, map: DataTexture | null) => this.enter(q, map) }), uLiquidK: this.place, uRings: { value: this.rings }, uRipple: { value: this.lace }, uFelt: this.sheet?.uniforms.uFelt ?? { value: null }, uFeltK: this.sheet?.uniforms.uFeltK ?? { value: new Vector4() } };
  }

  /** Another place is on the screen from now on. */
  enter(q: Liquids | null, map: DataTexture | null): void {
    if (this.map.value === (map ?? this.none)) return;
    this.map.value = map ?? this.none;
    this.now = q;
    if (q) this.place.value.set(q.x, q.z, 1 / (q.w * q.step), 1 / (q.d * q.step));
  }
  /** Metres to the edge, the height of the surface, and what it is. Below zero: no water there. */
  at(x: number, z: number): ReturnType<typeof liquidAt> | null {
    return this.now && liquidAt(this.now, x, z);
  }
  /** Something touches the ground at a point. If there is water, it makes a ring and says so. `hard`: 0.15 a step, 0.4 a drop of something heavy, 1 a blast. */
  stir(x: number, y: number, z: number, hard: number, r = 0.25): boolean {
    const q = this.now && liquidAt(this.now, x, z);
    if (!q || q.edge < 0 || q.kind <= 0 || Math.abs(y - q.y) > 0.9 + hard) return false;
    if (this.sheet) this.sheet.stir(x, z, r + hard * 0.7, hard);
    else {
      // The weakest one makes room.
      let n = this.next;
      for (let i = 0; i < RINGS; i++) if (this.rings[i]!.w <= 0) n = i;
      this.rings[n]!.set(x, z, 0, Math.min(1, hard));
      this.next = (n + 1) % RINGS;
    }
    return true;
  }
  move(dt: number): void {
    for (const r of this.rings) {
      if (r.w <= 0) continue;
      r.z += dt;
      if (r.z > 3) r.w = 0;
    }
  }
  /** Once before every picture. */
  before(renderer: WebGLRenderer, dt: number, x: number, z: number): void {
    if (this.sheet && this.now && (this.now.tiles.still.length || this.now.tiles.sea.length)) this.sheet.before(renderer, dt, x, z);
  }
  empty(): void {
    for (const r of this.rings) r.w = 0;
    this.sheet?.empty();
  }
  dispose(): void {
    this.none.dispose();
    this.lace.dispose();
    this.sheet?.dispose();
  }
}

function dryMap(): DataTexture {
  const m = new DataTexture(new Float32Array([-24, 0, -24, 0]), 1, 1, RGBAFormat, FloatType);
  m.needsUpdate = true;
  return m;
}
