import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';

/**
 * Many stones in one mesh. Whoever makes them sets what they are made of (`ao`, `built`, `rock`, ...) and then their corners.
 * Every corner takes 24 bytes: where it is, its normal, what it is made of (aMix), and what is special about its stone (aHue).
 */
export class Mass {
  n = 0;
  m = 0;
  pos = new Float32Array(3 * 512);
  nor = new Int8Array(4 * 512);
  mix = new Uint8Array(4 * 512);
  hue = new Uint8Array(4 * 512);
  idx = new Uint32Array(3 * 1024);

  /* What the next corners are made of, 0 to 1. What is neither built nor rock is earth. */
  built = 1;
  rock = 0;
  moss = 0;
  /** How much more of it there is a metre further along x and z, counted from a point. */
  mossX = 0;
  mossZ = 0;
  fromX = 0;
  fromZ = 0;
  /** 0.5: as it is. */
  tint = 0.5;
  /** Every stone has its own piece of the picture. 0: it goes on into its neighbour. */
  seed = 0;
  wet = 0;

  constructor(
    readonly zone: 0 | 1,
    /** Seen only by who stands in the place, and not by who looks down on it. */
    /** A ceiling: seen from above it is not there. */
    readonly high: boolean,
  ) {}

  private more(): void {
    const grow = <T extends Float32Array | Int8Array | Uint8Array>(a: T): T => {
      const b = new (a.constructor as new (n: number) => T)(a.length * 2);
      b.set(a);
      return b;
    };
    this.pos = grow(this.pos);
    this.nor = grow(this.nor);
    this.mix = grow(this.mix);
    this.hue = grow(this.hue);
  }
  /** One corner, with a normal of length one. ao: how open it lies, worn: how much its edge has been rubbed. */
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, ao: number, worn = 0): number {
    const n = this.n;
    const o = n * 3;
    if (o + 3 > this.pos.length) this.more();
    const { pos, nor, mix, hue } = this;
    pos[o] = x;
    pos[o + 1] = y;
    pos[o + 2] = z;
    const q = n * 4;
    nor[q] = nx * 127;
    nor[q + 1] = ny * 127;
    nor[q + 2] = nz * 127;
    mix[q] = ao * 255;
    mix[q + 1] = this.built * 255;
    mix[q + 2] = this.rock * 255;
    const moss = this.moss + this.mossX * (x - this.fromX) + this.mossZ * (z - this.fromZ);
    mix[q + 3] = (moss < 0 ? 0 : moss > 1 ? 1 : moss) * 255;
    hue[q] = this.tint * 255;
    hue[q + 1] = this.seed * 255;
    hue[q + 2] = worn * 255;
    hue[q + 3] = this.wet * 255;
    this.n = n + 1;
    return n;
  }
  t(a: number, b: number, c: number): void {
    if (this.m + 3 > this.idx.length) {
      const old = this.idx;
      this.idx = new Uint32Array(old.length * 2);
      this.idx.set(old);
    }
    this.idx[this.m++] = a;
    this.idx[this.m++] = b;
    this.idx[this.m++] = c;
  }
  /** Four corners in a ring, seen with the ring going against the clock. */
  q(a: number, b: number, c: number, d: number): void {
    this.t(a, b, c);
    this.t(a, c, d);
  }

  /** The same four where they may lie either way round, as in a strip that folds at a tight corner: turned so that they look where their normals point. Else light would fall on their backs. */
  f(a: number, b: number, c: number, d: number): void {
    const { pos, nor } = this;
    for (const [i, j, k] of [[a, b, c], [a, c, d]] as const) {
      const [ux, uy, uz] = [pos[j * 3]! - pos[i * 3]!, pos[j * 3 + 1]! - pos[i * 3 + 1]!, pos[j * 3 + 2]! - pos[i * 3 + 2]!];
      const [vx, vy, vz] = [pos[k * 3]! - pos[i * 3]!, pos[k * 3 + 1]! - pos[i * 3 + 1]!, pos[k * 3 + 2]! - pos[i * 3 + 2]!];
      const to = (uy * vz - uz * vy) * nor[i * 4]! + (uz * vx - ux * vz) * nor[i * 4 + 1]! + (ux * vy - uy * vx) * nor[i * 4 + 2]!;
      if (to < 0) this.t(i, k, j);
      else this.t(i, j, k);
    }
  }

  /** The same four of soft ground, whose corners share their normals. Where it breaks off a side may stand across those: it gets corners of its own, or it would be lit as what lies above it. */
  g(a: number, b: number, c: number, d: number): void {
    for (const [i, j, k] of [[a, b, c], [a, c, d]] as const) {
      const { pos, nor } = this;
      const [ux, uy, uz] = [pos[j * 3]! - pos[i * 3]!, pos[j * 3 + 1]! - pos[i * 3 + 1]!, pos[j * 3 + 2]! - pos[i * 3 + 2]!];
      const [vx, vy, vz] = [pos[k * 3]! - pos[i * 3]!, pos[k * 3 + 1]! - pos[i * 3 + 1]!, pos[k * 3 + 2]! - pos[i * 3 + 2]!];
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      const across = (e: number): boolean => nx * nor[e * 4]! + ny * nor[e * 4 + 1]! + nz * nor[e * 4 + 2]! < 0.25 * 127 * l;
      if (across(i) || across(j) || across(k)) this.t(this.twin(i, nx / l, ny / l, nz / l), this.twin(j, nx / l, ny / l, nz / l), this.twin(k, nx / l, ny / l, nz / l));
      else this.t(i, j, k);
    }
  }
  /** The same corner once more, with another normal. */
  private twin(e: number, nx: number, ny: number, nz: number): number {
    const n = this.v(this.pos[e * 3]!, this.pos[e * 3 + 1]!, this.pos[e * 3 + 2]!, nx, ny, nz, 1);
    this.mix.copyWithin(n * 4, e * 4, e * 4 + 4);
    this.hue.copyWithin(n * 4, e * 4, e * 4 + 4);
    return n;
  }

  /** Takes over all stones of another one. */
  join(o: Mass): void {
    while (this.pos.length < (this.n + o.n) * 3) this.more();
    this.pos.set(o.pos.subarray(0, o.n * 3), this.n * 3);
    this.nor.set(o.nor.subarray(0, o.n * 4), this.n * 4);
    this.mix.set(o.mix.subarray(0, o.n * 4), this.n * 4);
    this.hue.set(o.hue.subarray(0, o.n * 4), this.n * 4);
    for (let i = 0; i < o.m; i += 3) this.t(o.idx[i]! + this.n, o.idx[i + 1]! + this.n, o.idx[i + 2]! + this.n);
    this.n += o.n;
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    const { n, m } = this;
    g.setAttribute('position', new BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('normal', new BufferAttribute(this.nor.slice(0, n * 4), 4, true));
    g.setAttribute('aMix', new BufferAttribute(this.mix.slice(0, n * 4), 4, true));
    g.setAttribute('aHue', new BufferAttribute(this.hue.slice(0, n * 4), 4, true));
    g.setIndex(new BufferAttribute(n > 65535 ? this.idx.slice(0, m) : Uint16Array.from(this.idx.subarray(0, m)), 1));
    const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (let i = 0; i < n * 3; i++) {
      const [v, a] = [this.pos[i]!, i % 3];
      if (v < lo[a]!) lo[a] = v;
      if (v > hi[a]!) hi[a] = v;
    }
    g.boundingSphere = new Sphere(new Vector3((lo[0]! + hi[0]!) / 2, (lo[1]! + hi[1]!) / 2, (lo[2]! + hi[2]!) / 2), Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) / 2 + 0.01);
    return g;
  }
}

/** The pieces a place is cut into, so that what is not in the picture is not drawn. */
export const CHUNK = 20;
/** A mesh with fewer triangles than this costs more by being one than by what is in it. */
const FEW = 4000;
export class Masses {
  readonly all = new Map<number, Mass>();

  at(x: number, z: number, zone: 0 | 1, high = false): Mass {
    const key = ((Math.floor(x / CHUNK) + 64) * 256 + Math.floor(z / CHUNK) + 64) * 4 + zone * 2 + (high ? 1 : 0);
    let m = this.all.get(key);
    if (!m) this.all.set(key, (m = new Mass(zone, high)));
    return m;
  }
  /** The same stones in fewer meshes: small pieces go together with their neighbours, two by two. */
  joined(): Mass[] {
    const out: Mass[] = [];
    const wide = new Map<number, Mass>();
    for (const [key, m] of this.all) {
      if (!m.m) continue;
      if (m.m > FEW * 3) {
        out.push(m);
        continue;
      }
      const [x, z] = [key >> 10, (key >> 2) & 255];
      const to = ((x >> 1) * 256 + (z >> 1)) * 4 + (key & 3);
      let all = wide.get(to);
      if (!all) {
        wide.set(to, (all = new Mass(m.zone, m.high)));
        out.push(all);
      }
      all.join(m);
    }
    return out;
  }
}
