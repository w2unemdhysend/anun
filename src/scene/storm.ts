import { CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type Texture } from 'three';
import { light } from './light';
import { OUTLINE } from './outline';
import { asVector, smooth, type Region } from './weave';

/** How hard the wind blows, 0 to 1. It comes in gusts and rests between them. */
export const gust = (t: number): number => smooth(0.42, 0.98, 0.5 + 0.27 * Math.sin(t * 0.37) + 0.2 * Math.sin(t * 0.83 + 1.7) + 0.12 * Math.sin(t * 0.131 + 4));

/** Where it blows to. */
const WIND = new Vector2(0.93, 0.36).normalize();
/** Puffs of snow in the air at once, and how long one takes to settle. */
const PUFFS = 180;
const SETTLE = 1.5;

const snowy = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;
/** How much light reaches a place on the ground, as in furniture.ts. */
const POOL = 'float lamp(vec2 at) { float away = max(rimOf(at / (uExtent + 0.7)) - 1.0, 0.0); return mix(0.16, 1.0, exp(-pow(away * 1.05, 1.5))); }';

function quads(many: number): InstancedBufferGeometry {
  const plane = new PlaneGeometry(1, 1);
  const g = new InstancedBufferGeometry();
  g.index = plane.index;
  g.setAttribute('position', plane.getAttribute('position'));
  g.instanceCount = many;
  return g;
}

/**
 * A very light snowstorm: a haze of loose snow that runs low over the ground in gusts, a few flakes in the air, and the
 * puffs that fly up where the snow is touched. All of it stays below the table or beside it.
 */
export class Storm {
  readonly meshes: Mesh[] = [];
  private readonly own: Record<string, { value: unknown }>;
  private readonly puffs: { mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; from: InstancedBufferAttribute; way: InstancedBufferAttribute; next: number; until: number } | null = null;
  private now = 0;
  private dice = 1;

  /** `sheets` of haze lie above each other, `square` flakes are those of the pixel world. */
  constructor(region: Region, drop: number, { sheets, flakes, puffs, square }: { sheets: number; flakes: number; puffs: boolean; square: boolean }, noise: Texture, extent: { value: unknown }) {
    this.own = {
      tWeave: { value: noise },
      uBed: { value: asVector(region) },
      uWind: { value: WIND },
      uBlown: { value: 0 },
      uGust: { value: 0 },
      uNow: { value: 0 },
      uDrop: { value: drop },
      uExtent: extent,
      uForm: light.uForm,
      uGlowK: light.uGlowK,
    };
    for (let i = 0; i < sheets; i++) this.meshes.push(this.haze(region, 0.16 + i * 0.42 - drop, i));
    const dot = square ? 'if (max(abs(q.x), abs(q.y)) > 0.8) discard; float a = 0.95;' : 'float a = smoothstep(1.0, 0.25, length(q));';
    if (flakes) this.meshes.push(this.falling(flakes, square, dot));
    if (puffs) {
      const g = quads(PUFFS);
      const [from, way] = [new InstancedBufferAttribute(new Float32Array(PUFFS * 4).fill(-99), 4), new InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4)];
      g.setAttribute('iFrom', from);
      g.setAttribute('iWay', way);
      const mesh = new Mesh(g, this.flake(
        `attribute vec4 iFrom, iWay; void main() { float t = (uNow - iFrom.w) / ${SETTLE.toFixed(1)}; vA = step(0.0, t) * smoothstep(1.0, 0.45, t);
          // The air stops it soon, then it sinks and the wind takes it along.
          float slow = (1.0 - exp(-t * 3.2)) / 3.2 * ${SETTLE.toFixed(1)}; vec3 at = iFrom.xyz + iWay.xyz * slow; at.y = max(at.y - 0.9 * t * t, 0.02 - uDrop); at.xz += uWind * t * t * (0.25 + 0.9 * uGust);`,
        'iWay.w * (0.7 + 0.6 * t) * step(0.001, vA)',
        dot,
        square,
      ));
      mesh.visible = false;
      this.puffs = { mesh, from, way, next: 0, until: 0 };
      this.meshes.push(mesh);
    }
    for (const m of this.meshes) m.frustumCulled = false;
  }

  private haze(region: Region, y: number, i: number): Mesh {
    const g = new PlaneGeometry(region.w * 2, region.d * 2).rotateX(-Math.PI / 2).translate(region.x, 0, region.z);
    const m = new ShaderMaterial({
      ...snowy,
      uniforms: this.own,
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vAt; uniform sampler2D tWeave; uniform vec2 uWind, uExtent; uniform vec4 uBed; uniform float uBlown, uGust; ${OUTLINE} ${POOL}
        void main() {
          vec2 w = vec2(dot(vAt, uWind), dot(vAt, vec2(-uWind.y, uWind.x)) + ${(i * 5.3).toFixed(1)});
          // Long streaks that bend, and thinner ones that overtake them.
          vec2 bend = texture2D(tWeave, w * vec2(0.035, 0.05) - vec2(uBlown * 0.03, 0.0)).rg - 0.5;
          float slow = texture2D(tWeave, vec2(w.x - uBlown, w.y * 3.2) * 0.05 + bend * 0.1).b, fast = texture2D(tWeave, vec2(w.x - uBlown * 1.7, w.y * 4.4) * 0.12 + bend * 0.16 + 0.4).b;
          float front = texture2D(tWeave, vec2(w.x - uBlown * 1.2, w.y * 0.7) * 0.021 + 0.2).b;
          float veil = smoothstep(0.42, 0.8, slow * 0.55 + fast * 0.45) * smoothstep(0.62, 0.25, 1.0 - front - uGust * 0.3 + 0.1);
          vec2 edge = 1.0 - abs((vAt - uBed.xy) / uBed.zw);
          float a = veil * (0.12 + 0.24 * uGust) * ${(i ? 0.6 : 1).toFixed(1)} * smoothstep(0.0, 0.25, min(edge.x, edge.y));
          gl_FragColor = vec4(vec3(0.46, 0.58, 0.74) * lamp(vAt) * a, a * 0.8);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new Mesh(g, m);
    mesh.position.y = y;
    mesh.renderOrder = 4 + i;
    return mesh;
  }

  /** A shader for flakes that face the camera. `move` begins main() and leaves the place in \`at\`, `size` is GLSL too. */
  private flake(move: string, size: string, dot: string, square: boolean): ShaderMaterial {
    return new ShaderMaterial({
      ...snowy,
      uniforms: this.own,
      vertexShader: `varying vec2 q; varying float vA, vLamp; uniform vec2 uWind, uExtent; uniform float uNow, uBlown, uGust, uDrop; ${OUTLINE} ${POOL}
        ${move}
          q = position.xy * 2.0; vLamp = lamp(at.xz); vec4 mv = viewMatrix * vec4(at, 1.0); mv.xy += position.xy * (${size}); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 q; varying float vA, vLamp; void main() { ${dot} a *= vA${square ? ' > 0.35 ? 1.0 : 0.0' : ''}; if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.86, 0.93, 1.0) * (0.35 + 0.65 * vLamp) * a, a);
        #include <colorspace_fragment>
      }`,
    });
  }

  private falling(many: number, square: boolean, dot: string): Mesh {
    const g = quads(many);
    g.setAttribute('iSeed', new InstancedBufferAttribute(Float32Array.from({ length: many * 4 }, () => this.roll()), 4));
    const mesh = new Mesh(g, this.flake(
      `attribute vec4 iSeed; void main() { vec4 s = iSeed;
        float life = fract(uNow * (0.045 + s.w * 0.035) + s.z); vec2 way = uWind * (uBlown * (0.5 + 0.35 * s.w) + life * 2.0);
        vec3 at = vec3(mod(s.x * 30.0 + way.x, 30.0) - 15.0 + sin(uNow * 0.8 + s.w * 40.0) * 0.35, mix(3.4, 0.05 - uDrop, life), mod(s.y * 19.0 + way.y, 19.0) - 13.0 + cos(uNow * 0.6 + s.x * 30.0) * 0.3);
        // None of them is ever seen over the table: what counts is where the eye meets the table's plane behind it.
        vec2 behind = cameraPosition.xz + (at.xz - cameraPosition.xz) * cameraPosition.y / max(cameraPosition.y - at.y, 0.1);
        vA = smoothstep(0.0, 0.12, life) * smoothstep(1.0, 0.94, life) * smoothstep(1.02, 1.14, rimOf(behind / (uExtent + 0.7))) * 0.85;`,
      `(${square ? '0.075 + 0.045 * step(0.5, s.w)' : '0.045 + s.w * 0.06'}) * step(0.01, vA)`,
      dot,
      square,
    ));
    mesh.renderOrder = 7;
    return mesh;
  }

  private roll(): number {
    this.dice = (this.dice * 16807) % 2147483647;
    return this.dice / 2147483647;
  }

  /** Throws flakes up at a place, `out` is where they are pushed to. */
  puff(at: Pick<Vector3, 'x' | 'y' | 'z'>, many: number, out: { x: number; z: number } = { x: 0, z: 0 }, hard = 1): void {
    const p = this.puffs;
    if (!p) return;
    for (let i = 0; i < many; i++) {
      const [a, r] = [this.roll() * Math.PI * 2, 0.5 + this.roll()];
      p.from.setXYZW(p.next, at.x + Math.cos(a) * 0.2 * r, at.y + 0.04, at.z + Math.sin(a) * 0.2 * r, this.now + this.roll() * 0.08);
      p.way.setXYZW(p.next, Math.cos(a) * 1.1 * r * hard + out.x, (1.2 + 1.9 * this.roll()) * hard, Math.sin(a) * 1.1 * r * hard + out.z, 0.05 + 0.07 * this.roll());
      p.next = (p.next + 1) % PUFFS;
    }
    p.from.needsUpdate = p.way.needsUpdate = true;
    p.until = this.now + SETTLE + 0.1;
    p.mesh.visible = true;
  }

  /** `calm` is Eye-Comfort: less wind. */
  update(dt: number, calm: boolean): void {
    this.now += dt;
    const blows = gust(this.now) * (calm ? 0.45 : 1);
    this.own.uNow!.value = this.now;
    this.own.uGust!.value = blows;
    // The way the wind has gone, not its speed times the time: so nothing jumps when it changes.
    this.own.uBlown!.value = (this.own.uBlown!.value as number) + dt * (0.55 + 2.6 * blows) * (calm ? 0.6 : 1);
    if (this.puffs && this.now > this.puffs.until) this.puffs.mesh.visible = false;
  }
}
