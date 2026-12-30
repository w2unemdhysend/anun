import { InstancedMesh, Matrix4, type Camera, type Object3D, type ShaderMaterial } from 'three';

const M = new Matrix4();
/** Metres by which shaders may push a corner out of its shape. */
const PUSH = 1.5;
/** The same upwards and downwards: for ground, whose heights are not in its matrix, and for what grows up to a vault. */
const TALL = 45;

/** Says for one camera at a time whether anything of a mesh made of many pieces can be seen. A mesh nobody sees costs no draw call. */
export class Sieve {
  /** Six sides: where each looks (inwards), and how far it is from the middle of the world. */
  private readonly sides = new Float64Array(24);

  /** The matrices of the camera have to be of this frame. */
  aim(camera: Camera): void {
    const e = M.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix).elements;
    for (let n = 0; n < 6; n++) {
      const [row, sign] = [n >> 1, n & 1 ? -1 : 1];
      const x = e[3]! + sign * e[row]!, y = e[7]! + sign * e[4 + row]!, z = e[11]! + sign * e[8 + row]!, w = e[15]! + sign * e[12 + row]!;
      const l = Math.hypot(x, y, z) || 1;
      this.sides[n * 4] = x / l;
      this.sides[n * 4 + 1] = y / l;
      this.sides[n * 4 + 2] = z / l;
      this.sides[n * 4 + 3] = w / l;
    }
  }

  keeps(o: Object3D): boolean {
    if (!(o instanceof InstancedMesh)) return true;
    const g = o.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const ball = g.boundingSphere!;
    const names = (o.material as ShaderMaterial).defines;
    const slack = names && (names.BANK || names.SKIRT || names.TALL) ? TALL : 0;
    // The middle of a shape may lie beside its foot: count from the foot, which is where the matrix says.
    const wide = ball.radius + ball.center.length();
    const m = o.instanceMatrix.array;
    const s = this.sides;
    const end = o.count * 16;
    for (let i = 0; i < end; i += 16) {
      const x = m[i + 12]!, y = m[i + 13]!, z = m[i + 14]!;
      // Pieces of ground use the first two columns for something else, and are never stretched.
      const k = names?.BANK ? 1 : Math.sqrt(Math.max(m[i]! * m[i]! + m[i + 1]! * m[i + 1]! + m[i + 2]! * m[i + 2]!, m[i + 4]! * m[i + 4]! + m[i + 5]! * m[i + 5]! + m[i + 6]! * m[i + 6]!, m[i + 8]! * m[i + 8]! + m[i + 9]! * m[i + 9]! + m[i + 10]! * m[i + 10]!));
      const r = wide * k + PUSH;
      let n = 0;
      while (n < 24 && s[n]! * x + s[n + 1]! * y + s[n + 2]! * z + s[n + 3]! + Math.abs(s[n + 1]!) * slack > -r) n += 4;
      if (n === 24) return true;
    }
    return false;
  }
}
