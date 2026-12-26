import { BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial, Vector3 } from 'three';
import { beam, light } from '../../../scene/light';
import { reach, type Form } from '../../../scene/outline';

export interface Railing {
  wide: number;
  high: number;
  form: Form;
}
interface Size {
  x: number;
  z: number;
}

const STEPS = 88;
/** Half the width of its light on the rail. The cord itself is much thinner. */
const HALF = 0.34;

/** Ways round the table measured in advance, so that the fire goes on at an even pace. */
const paths = new Map<string, Vector3[]>();
function pathOf(side: -1 | 1, { x, z }: Size, { wide, high, form }: Railing): Vector3[] {
  const key = [side, x, z, wide, high, form].join();
  let path = paths.get(key);
  if (path) return path;
  const fine = Array.from({ length: 721 }, (_, i) => {
    const a = -Math.PI / 2 + (i / 720) * Math.PI;
    const k = reach(form, a);
    // Straight out of an oval of that size is near enough for a rail this narrow.
    const [px, pz] = [Math.cos(a) * k * x, Math.sin(a) * k * z];
    const n = Math.hypot(px / (x * x), pz / (z * z));
    return new Vector3((px + (px / (x * x) / n) * wide * 0.5) * side, high + 0.035, pz + (pz / (z * z) / n) * wide * 0.5);
  });
  const far = [0];
  for (let i = 1; i < fine.length; i++) far.push(far[i - 1]! + fine[i]!.distanceTo(fine[i - 1]!));
  const all = far.at(-1)!;
  let k = 0;
  path = Array.from({ length: STEPS + 1 }, (_, i) => {
    const want = (all * i) / STEPS;
    while (k < far.length - 2 && far[k + 1]! < want) k++;
    return fine[k]!.clone().lerp(fine[k + 1]!, (want - far[k]!) / (far[k + 1]! - far[k]! || 1));
  });
  if (paths.size > 12) paths.clear();
  paths.set(key, path);
  return path;
}

/** A point of the fuse: 0 is on the far side of the table, 1 in front of the viewer. It runs round both sides at once. */
export function cordAt(s: number, side: -1 | 1, table: Size, rail: Railing, out = new Vector3()): Vector3 {
  const path = pathOf(side, table, rail);
  const at = Math.max(0, Math.min(1, s)) * STEPS;
  const i = Math.min(STEPS - 1, Math.floor(at));
  return out.lerpVectors(path[i]!, path[i + 1]!, at - i);
}

/** The time that is left, as a fuse on the rail: it burns down on both sides and goes out in front of the viewer. */
export class Cord {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private key = '';
  private table: Size = { x: 1, z: 1 };
  private rail: Railing = { wide: 0.5, high: 0.2, form: 'oval' };
  private shown = 0;
  private last = 0;
  /** Share of the time that is left, or null while nobody is in a hurry. */
  left: number | null = null;

  constructor() {
    const g = new BufferGeometry();
    const n = (STEPS + 1) * 4;
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2), 2));
    const index: number[] = [];
    for (let side = 0; side < 2; side++) for (let i = 0; i < STEPS; i++) {
      const a = side * (STEPS + 1) * 2 + i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(index);
    this.mesh = new Mesh(g, new ShaderMaterial({
      ...beam,
      uniforms: { uBurnt: { value: 0 }, uShow: { value: 0 }, uTime: { value: 0 }, uLong: { value: 10 }, uHurry: { value: 0 }, uFire: { value: new Color('#ff8a1f') }, ...light },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform float uBurnt, uShow, uTime, uLong, uHurry, uGlowK, uHdr, uCalm; uniform vec3 uFire;
        void main() {
          float side = vUv.y * ${HALF}, back = (uBurnt - vUv.x) * uLong;
          float body = 1.0 - smoothstep(0.048, 0.062, abs(side));
          float round = sqrt(max(0.0, 1.0 - side * side / 0.0039));
          // Two strands twisted into one: the light falls on each of them.
          float strand = 0.5 + 0.5 * sin(vUv.x * uLong * 34.0 + side * 58.0);
          vec3 cord = mix(vec3(0.36, 0.23, 0.12), vec3(0.86, 0.69, 0.43), 0.25 + 0.55 * strand) * (0.35 + 0.65 * round);
          vec3 ash = vec3(0.07, 0.055, 0.055) * (0.6 + 0.7 * strand);
          float burnt = smoothstep(-0.03, 0.03, back);
          // What has just burnt still glows, thinner and thinner.
          float ember = exp(-max(back, 0.0) * 2.6) * burnt * (0.72 + 0.28 * sin(uTime * 9.0 + vUv.x * 160.0) * (1.0 - uCalm));
          float r = length(vec2(back, side));
          float beat = 1.0 + 0.16 * sin(uTime * (7.0 + 9.0 * uHurry)) * (1.0 - uCalm);
          float head = exp(-r * r / 0.006) * 2.2 + exp(-r * r / (0.03 * beat)) * 0.8;
          float hdr = (0.35 + 0.65 * uGlowK) * (1.0 + 0.5 * (uHdr - 1.0) * uGlowK);
          vec3 paint = mix(cord, ash, burnt) * mix(1.0, 1.0 - 0.35 * burnt, body) + uFire * ember * 0.9 * hdr;
          vec3 fire = mix(uFire, vec3(1.0, 0.93, 0.74), clamp(head * 0.5, 0.0, 1.0)) * head * hdr;
          gl_FragColor = vec4(paint * body + fire, body) * uShow * (1.0 - smoothstep(0.82, 1.0, abs(vUv.y)));
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  /** Lays it anew on a table of another size or shape. */
  lay(table: Size, rail: Railing): void {
    const key = JSON.stringify([table, rail]);
    if (key === this.key) return;
    this.key = key;
    this.table = { ...table };
    this.rail = rail;
    const { position, uv } = this.mesh.geometry.attributes as Record<string, BufferAttribute>;
    const [p, q] = [new Vector3(), new Vector3()];
    let n = 0;
    let long = 0;
    for (const side of [-1, 1] as const) {
      const path = pathOf(side, table, rail);
      path.forEach((at, i) => {
        p.subVectors(path[Math.min(STEPS, i + 1)]!, path[Math.max(0, i - 1)]!).setY(0).normalize();
        q.set(-p.z, 0, p.x).multiplyScalar(HALF);
        position!.setXYZ(n, at.x - q.x, at.y, at.z - q.z);
        position!.setXYZ(n + 1, at.x + q.x, at.y, at.z + q.z);
        uv!.setXY(n, i / STEPS, -1);
        uv!.setXY(n + 1, i / STEPS, 1);
        n += 2;
        if (side > 0 && i) long += at.distanceTo(path[i - 1]!);
      });
    }
    this.mesh.material.uniforms.uLong!.value = long;
    position!.needsUpdate = uv!.needsUpdate = true;
  }

  /** Where it burns right now, on both sides. Empty while there is no fire. */
  heads(): Vector3[] {
    if (this.left === null || this.left <= 0 || this.shown < 0.5) return [];
    return ([-1, 1] as const).map((side) => cordAt(1 - this.left!, side, this.table, this.rail));
  }

  update(dt: number, time: number): void {
    const u = this.mesh.material.uniforms;
    const on = this.left !== null;
    // A fuse that is not needed any more goes away as it was, not whole again.
    if (on) this.last = 1 - this.left!;
    this.shown += ((on ? 1 : 0) - this.shown) * (1 - Math.exp(-dt * 7));
    u.uBurnt!.value = this.last;
    u.uHurry!.value = on && this.left! < 0.2 ? 1 : 0;
    u.uShow!.value = this.shown;
    u.uTime!.value = time;
    this.mesh.visible = this.shown > 0.01;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
