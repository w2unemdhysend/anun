import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { beam, LAMP, light } from './light';

/** Points a ribbon remembers. */
const LONG = 18;
/** Seconds until a point has faded. */
const LIFE = 0.3;

export interface Mover {
  p: Vector3;
  q: Quaternion;
  s: number;
  flight: object | null;
}

interface Ribbon {
  who: Mover | null;
  /** The flight it was tied to: a card that is thrown again gets a new ribbon. */
  flight: object | null;
  /** Points in use, newest first. */
  n: number;
  /** Middle, half-width vector and age of every point. */
  at: Float32Array;
  age: Float32Array;
  color: Color;
}

/** Silk behind flying cards. All ribbons are one mesh in one buffer that is only ever overwritten. */
export class Trails {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private pool: Ribbon[] = [];
  private readonly side = new Vector3();

  constructor() {
    this.mesh = new Mesh(
      new BufferGeometry(),
      new ShaderMaterial({
        ...beam,
        uniforms: { ...light },
        vertexShader: 'attribute vec4 aTone; attribute vec2 aWay; varying vec3 vC; varying float vA; varying vec2 vW; void main() { vC = aTone.rgb; vA = aTone.a; vW = aWay; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 vC; varying float vA; varying vec2 vW; uniform float uGlowK, uHdr, uCalm; ${LAMP}
          void main() {
            float e = abs(vW.x);
            // Two bright hems and a thin sheet between them.
            float hem = smoothstep(0.62, 0.9, e) * (1.0 - smoothstep(0.93, 1.0, e));
            float a = vA * vA * (hem * 1.1 + 0.15 * (1.0 - e * e));
            gl_FragColor = lamp(vC, a);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 19;
  }

  /** Room for this many ribbons at once. */
  setRoom(n: number): void {
    if (n === this.pool.length) return;
    this.pool = Array.from({ length: n }, () => ({ who: null, flight: null, n: 0, at: new Float32Array(LONG * 6), age: new Float32Array(LONG), color: new Color() }));
    this.mesh.geometry.dispose();
    const g = (this.mesh.geometry = new BufferGeometry());
    this.mesh.visible = false;
    if (!n) return;
    const verts = n * LONG * 2;
    g.setAttribute('position', new BufferAttribute(new Float32Array(verts * 3), 3).setUsage(DynamicDrawUsage));
    g.setAttribute('aTone', new BufferAttribute(new Float32Array(verts * 4), 4).setUsage(DynamicDrawUsage));
    g.setAttribute('aWay', new BufferAttribute(Float32Array.from({ length: verts * 2 }, (_, i) => (i % 4 === 0 ? -1 : i % 4 === 2 ? 1 : 0)), 2));
    const index: number[] = [];
    for (let r = 0; r < n; r++) {
      for (let i = 0; i < LONG - 1; i++) {
        const a = (r * LONG + i) * 2;
        index.push(a, a + 1, a + 3, a, a + 3, a + 2);
      }
    }
    g.setIndex(index);
  }

  /** Ties a ribbon to a card until it lands. With none to spare the card flies without. */
  follow(who: Mover, color: string | Color): void {
    const free = this.pool.find((r) => !r.who && !r.n);
    if (!free) return;
    free.who = who;
    free.flight = who.flight;
    free.color.set(color);
    this.mesh.visible = true;
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    const g = this.mesh.geometry;
    const pos = g.getAttribute('position') as BufferAttribute;
    const tone = g.getAttribute('aTone') as BufferAttribute;
    let busy = false;
    for (let r = 0; r < this.pool.length; r++) {
      const b = this.pool[r]!;
      const { at, age } = b;
      for (let i = 0; i < b.n; i++) age[i]! += dt;
      while (b.n && age[b.n - 1]! > LIFE) b.n--;
      if (b.who && b.who.flight !== b.flight) b.who = null;
      if (b.who) {
        const { p, q, s } = b.who;
        const step = b.n ? Math.hypot(p.x - at[0]!, p.y - at[1]!, p.z - at[2]!) : 1;
        // Waiting in the pile leaves no trail.
        if (step > 0.02) {
          at.copyWithin(6, 0, (LONG - 1) * 6);
          age.copyWithin(1, 0, LONG - 1);
          if (b.n < LONG) b.n++;
          this.side.set(0.4 * s, 0, 0).applyQuaternion(q);
          at[0] = p.x;
          at[1] = p.y;
          at[2] = p.z;
          at[3] = this.side.x;
          at[4] = this.side.y;
          at[5] = this.side.z;
          age[0] = 0;
        }
      }
      busy ||= b.n > 0 || b.who !== null;
      for (let i = 0; i < LONG; i++) {
        // Points not in use lie on the last one, so their faces have no area.
        const j = Math.min(i, Math.max(0, b.n - 1)) * 6;
        const v = (r * LONG + i) * 2;
        const fade = i < b.n ? 1 - age[i]! / LIFE : 0;
        const wide = 0.35 + 0.65 * fade;
        for (let k = 0; k < 2; k++) {
          const w = (k ? 1 : -1) * wide;
          pos.setXYZ(v + k, at[j]! + at[j + 3]! * w, at[j + 1]! + at[j + 4]! * w, at[j + 2]! + at[j + 5]! * w);
          tone.setXYZW(v + k, b.color.r, b.color.g, b.color.b, fade);
        }
      }
    }
    pos.needsUpdate = tone.needsUpdate = true;
    this.mesh.visible = busy;
  }
}
