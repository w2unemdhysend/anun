import {
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Path,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Shape,
  Vector3,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import { FULL_PARTICLES, FULL_SHARDS } from '../perf/tiers';
import { COVER, light } from './light';
import { MIRROR_LAYER } from './surface';
import { SUITS } from './palette';

/* =============================================================== particles */

export type Sprite = 'dot' | 'shard' | 'streak' | 'ring' | 'star' | 'paper';
const SPRITES: Sprite[] = ['dot', 'shard', 'streak', 'ring', 'star', 'paper'];

export interface Burst {
  at: Vector3;
  count: number;
  colors: readonly string[];
  sprite?: Sprite;
  speed?: number;
  spread?: number;
  up?: number;
  gravity?: number;
  size?: number;
  life?: number;
  drag?: number;
  /** 0 = normal alpha, 1 = additive light. */
  light?: number;
  radius?: number;
  /** Start on the edge of the radius instead of anywhere inside it. */
  rim?: boolean;
}

const MAX = FULL_PARTICLES;

/** Single instanced draw call; premultiplied blending lets light and solid particles share it. */
export class Particles {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly pos = new Float32Array(MAX * 3);
  private readonly col = new Float32Array(MAX * 4);
  private readonly inf = new Float32Array(MAX * 4);
  private readonly v = new Float32Array(MAX * 3);
  private readonly life = new Float32Array(MAX);
  private readonly full = new Float32Array(MAX);
  private readonly size = new Float32Array(MAX);
  private readonly turn = new Float32Array(MAX);
  private readonly grav = new Float32Array(MAX);
  private readonly drag = new Float32Array(MAX);
  private head = 0;
  private alive = false;
  /** How much of the pool may be used. Bursts shrink with it, so a small pool still shows whole bursts. */
  private room = MAX;
  /** Eye-Comfort: big bursts are skipped and small ones shrink to a few slow specks. */
  calm = false;
  private readonly attrs: InstancedBufferAttribute[];
  private readonly c = new Color();

  constructor() {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = [new InstancedBufferAttribute(this.pos, 3), new InstancedBufferAttribute(this.col, 4), new InstancedBufferAttribute(this.inf, 4)];
    this.attrs.forEach((a) => a.setUsage(DynamicDrawUsage));
    g.setAttribute('iPos', this.attrs[0]!);
    g.setAttribute('iCol', this.attrs[1]!);
    g.setAttribute('iInf', this.attrs[2]!);
    g.instanceCount = MAX;
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: { uSpark: { value: null }, ...light },
        vertexShader: `
          attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iInf;
          varying vec2 vQ; varying vec4 vC; varying float vK; varying float vL;
          void main() {
            vQ = position.xy; vC = iCol; vK = iInf.z; vL = iInf.w;
            float s = sin(iInf.y), c = cos(iInf.y);
            vec2 q = position.xy;
            if (vK > 4.5) q.x *= cos(iInf.y * 2.3);
            if (vK > 1.5 && vK < 2.5) q *= vec2(0.16, 1.5);
            vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
            mv.xy += mat2(c, s, -s, c) * q * iInf.x;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          varying vec2 vQ; varying vec4 vC; varying float vK; varying float vL; uniform float uGlowK, uHdr;
          #ifdef SPARK
          uniform sampler2D uSpark;
          #endif
          void main() {
            float r = length(vQ); float a;
            #ifdef SPARK
            if (vK < 0.5) a = texture2D(uSpark, vQ * 0.5 + 0.5).r;
            #else
            if (vK < 0.5) a = pow(max(0.0, 1.0 - r), 1.7);
            #endif
            else if (vK < 1.5) a = step(abs(vQ.x) * 1.2 + vQ.y * 0.75, 0.62) * step(-0.72, vQ.y);
            else if (vK < 2.5) a = (1.0 - abs(vQ.x)) * (1.0 - vQ.y * vQ.y);
            else if (vK < 3.5) a = smoothstep(0.66, 0.8, r) * (1.0 - smoothstep(0.86, 1.0, r));
            else if (vK < 4.5) { float t = atan(vQ.y, vQ.x); a = 1.0 - smoothstep(0.0, 0.08, r - (0.42 + 0.42 * pow(abs(cos(t * 2.0)), 6.0))); }
            else a = step(abs(vQ.x), 0.92) * step(abs(vQ.y), 0.55);
            a *= vC.a;
            if (a < 0.004) discard;
            // Light is brighter than white in film, and white-hot while it is young.
            vec3 c = mix(vC.rgb, vec3(1.0), 0.25 * vL * a * vC.a);
            gl_FragColor = vec4(c * a * mix(1.0, (1.7 + 0.2 * (uHdr - 1.0)) * uGlowK, vL), a * (1.0 - vL));
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 20;
  }

  /** The picture of a spark; without one it is drawn. */
  setSpark(map: Texture | null): void {
    const m = this.mesh.material;
    if (m.uniforms.uSpark!.value === map) return;
    m.uniforms.uSpark!.value = map;
    m.defines = map ? { SPARK: '' } : {};
    m.needsUpdate = true;
  }

  setRoom(n: number): void {
    this.room = n;
    this.head = 0;
    this.mesh.geometry.instanceCount = n;
    this.life.fill(0, n);
    for (let i = n; i < MAX; i++) this.inf[i * 4] = 0;
    if (!n) this.alive = this.mesh.visible = false;
  }

  emit(b: Burst): void {
    if (!this.room || (this.calm && b.count > 24)) return;
    const count = Math.ceil(b.count * (this.calm ? 0.3 : 1) * Math.sqrt(this.room / MAX));
    const pace = this.calm ? 0.55 : 1;
    const { at, colors, sprite = 'dot', speed = 4, spread = 1, up = 0.5, gravity = 6, size = 0.12, life = 0.8, drag = 1.6, light = 1, radius = 0, rim = false } = b;
    const kind = SPRITES.indexOf(sprite);
    for (let k = 0; k < count; k++) {
      const i = this.head;
      this.head = (this.head + 1) % this.room;
      const a = Math.random() * Math.PI * 2;
      const rad = rim ? 1 : Math.sqrt(Math.random());
      const sp = speed * pace * (0.35 + Math.random() * 0.85);
      this.pos[i * 3] = at.x + Math.cos(a) * rad * radius;
      this.pos[i * 3 + 1] = at.y + Math.random() * 0.05;
      this.pos[i * 3 + 2] = at.z + Math.sin(a) * rad * radius;
      this.v[i * 3] = Math.cos(a) * sp * spread;
      this.v[i * 3 + 1] = sp * up * (0.5 + Math.random());
      this.v[i * 3 + 2] = Math.sin(a) * sp * spread;
      this.life[i] = this.full[i] = life * (0.6 + Math.random() * 0.8);
      this.size[i] = size * (0.55 + Math.random() * 0.9);
      this.turn[i] = (Math.random() - 0.5) * 12;
      this.grav[i] = gravity;
      this.drag[i] = drag;
      this.c.set(colors[Math.floor(Math.random() * colors.length)]!);
      this.c.toArray(this.col, i * 4);
      this.col[i * 4 + 3] = 1;
      this.inf[i * 4] = this.size[i]!;
      this.inf[i * 4 + 1] = sprite === 'streak' ? a + Math.PI / 2 : Math.random() * 6;
      this.inf[i * 4 + 2] = kind;
      this.inf[i * 4 + 3] = light;
    }
    this.alive = this.mesh.visible = true;
  }

  update(dt: number): void {
    if (!this.alive) return;
    let any = false;
    for (let i = 0; i < this.room; i++) {
      if (this.life[i]! <= 0) {
        this.inf[i * 4] = 0;
        continue;
      }
      any = true;
      this.life[i]! -= dt;
      const f = Math.exp(-this.drag[i]! * dt);
      const j = i * 3;
      this.v[j]! *= f;
      this.v[j + 2]! *= f;
      this.v[j + 1] = this.v[j + 1]! * f - this.grav[i]! * dt;
      this.pos[j]! += this.v[j]! * dt;
      this.pos[j + 1]! += this.v[j + 1]! * dt;
      this.pos[j + 2]! += this.v[j + 2]! * dt;
      if (this.pos[j + 1]! < 0.02) {
        this.pos[j + 1] = 0.02;
        this.v[j + 1]! *= -0.35;
      }
      const u = Math.max(0, this.life[i]! / this.full[i]!);
      this.col[i * 4 + 3] = Math.min(1, u * 2.2);
      this.inf[i * 4] = this.size[i]! * (0.5 + 0.5 * u);
      if (this.inf[i * 4 + 2] !== 2) this.inf[i * 4 + 1]! += this.turn[i]! * dt;
    }
    this.alive = this.mesh.visible = any;
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.room * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

/* =============================================================== turn ring */

/** Two comet-shaped arrows chasing each other around the pile. */
export class TurnRing {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private speed = 0.55;
  private phase = 0;
  private dir = 1;
  private mix = 1;
  private burst = 0;
  private show = 0;
  private target = 0;
  calm = false;

  constructor() {
    const g = new PlaneGeometry(8, 8);
    g.rotateX(-Math.PI / 2);
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: {
          uR: { value: 2.15 },
          uPhase: { value: 0 },
          uMix: { value: 1 },
          uBurst: { value: 0 },
          uShow: { value: 0 },
          uColor: { value: new Color('#ffb03a') },
          uTime: { value: 0 },
          uPale: { value: 0 },
          ...light,
        },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `
          varying vec2 vP; uniform float uR, uPhase, uMix, uBurst, uShow, uTime, uGlowK, uCalm, uPale, uHdr; uniform vec3 uColor;
          const float PI = 3.14159265;
          // Signed distance to the arrowhead. p.x runs back from the tip, p.y sideways from the ring line.
          float head(vec2 p, vec2 e) {
            vec2 side = p - e * clamp(dot(p, e) / dot(e, e), 0.0, 1.0);
            vec2 base = p - vec2(e.x, clamp(p.y, 0.0, e.y));
            float d = min(length(side), length(base));
            return p.x < e.x && p.y * e.x < e.y * p.x ? -d : d;
          }
          vec2 arrows(float a, float r, float d) {
            float t = mod(a * d - uPhase * d, PI) / PI;
            float dr = abs(r - uR);
            float arc = PI * uR;
            float s = smoothstep(0.06, 0.80, t);
            float wide = mix(0.012, 0.125, s * s);
            float body = (1.0 - smoothstep(wide - 0.018, wide + 0.012, dr)) * smoothstep(0.05, 0.3, t);
            body *= 0.62 + 0.38 * smoothstep(0.1, 0.35, fract(t * 15.0 + dr * 2.2));
            // Both lights follow the real outline, so they wrap around the barbs and the tip without a seam.
            float past = max(t - 0.80, 0.0) * arc;
            body *= 1.0 - smoothstep(0.0, 0.015, past);
            float tail = exp(-length(vec2(max(dr - wide, 0.0), past)) * 6.5) * s;
            // Just past the seam the nearest head is the one of the arrow in front.
            float h = head(vec2((0.93 - (t < 0.4 ? t + 1.0 : t)) * arc, dr), vec2(0.13 * arc, 0.36));
            float tip = exp(-max(h, 0.0) * 6.5);
            return vec2(max(body, 1.0 - smoothstep(-0.014, 0.012, h)), 1.0 - (1.0 - tail) * (1.0 - tip));
          }
          void main() {
            float r = length(vP); float a = atan(vP.y, vP.x);
            vec2 f = arrows(a, r, 1.0) * uMix + arrows(a, r, -1.0) * (1.0 - uMix);
            // The arrows are paint and always stay; the light around them is what the slider turns down.
            float track = exp(-abs(r - uR) * 42.0) * (0.12 + 0.16 * uGlowK);
            vec3 white = vec3(1.0, 0.95, 0.84);
            float body = clamp(f.x, 0.0, 1.0);
            vec3 paint = mix(uColor, white, 0.62 - 0.22 * uCalm) * (0.95 - 0.2 * uCalm);
            float aura = f.y * 0.5 * uGlowK + track;
            float flash = uBurst * exp(-abs(r - uR - (1.0 - uBurst) * 1.5) * 4.0) * 1.5 * uGlowK;
            float hdr = 1.0 + 0.3 * (uHdr - 1.0) * uGlowK;
            vec3 c = paint * body * hdr + uColor * aura * hdr + mix(uColor, white, 0.5) * flash * hdr;
            c *= uShow * (1.0 + uBurst * uGlowK);
            // With less light to lift them, the arrows cover what is underneath.
            vec4 lit = vec4(c, body * uShow * 0.85 * (1.0 - uGlowK));
            // A pale table swallows added light: there the arrows are dark ink and their glow is a coloured stain.
            float stain = min(aura * 1.5 + flash * 0.5, 0.9);
            vec4 inked = vec4(mix(uColor * stain, uColor * uColor * 0.16, body), max(stain, body)) * uShow;
            gl_FragColor = mix(lit, inked, uPale);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.position.y = 0.006;
    this.mesh.renderOrder = -5;
  }

  /** Tables too bright for light effects. */
  set pale(on: boolean) {
    this.mesh.material.uniforms.uPale!.value = on ? 1 : 0;
  }
  set radius(r: number) {
    this.mesh.material.uniforms.uR!.value = r;
  }
  visible(on: boolean): void {
    this.target = on ? 1 : 0;
  }
  /** Where the arrows are right now, for tables with a ring of their own. */
  get angle(): number {
    return this.phase;
  }
  setDir(dir: 1 | -1, whip: boolean): void {
    if (dir === this.dir) return;
    this.dir = dir;
    if (whip && !this.calm) {
      this.burst = 1;
      // Overshoot first, then settle: reads as a whip crack.
      this.speed = dir * 13;
    }
  }
  tint(c: Color, dt: number): void {
    (this.mesh.material.uniforms.uColor!.value as Color).lerp(c, 1 - Math.exp(-dt * 5));
  }
  update(dt: number, time: number): void {
    const u = this.mesh.material.uniforms;
    this.speed += (this.dir * 0.55 - this.speed) * (1 - Math.exp(-dt * 3.4));
    this.phase = (this.phase + this.speed * dt) % (Math.PI * 2);
    this.mix += ((this.dir > 0 ? 1 : 0) - this.mix) * (1 - Math.exp(-dt * 11));
    this.burst *= Math.exp(-dt * 3.2);
    this.show += (this.target - this.show) * (1 - Math.exp(-dt * 4));
    u.uPhase!.value = this.phase;
    u.uMix!.value = this.mix;
    u.uBurst!.value = this.burst;
    u.uShow!.value = this.show;
    u.uTime!.value = time;
    this.mesh.visible = this.show > 0.01;
  }
}

/* =============================================================== drifting shards */

const M = new Matrix4();
const Q = new Quaternion();
const P = new Vector3();
const S = new Vector3();

export class Shards {
  readonly mesh: InstancedMesh;
  private readonly seeds: { p: Vector3; axis: Vector3; s: number; v: number }[] = [];

  /** Most shards the current preset allows. */
  limit = FULL_SHARDS;

  constructor(readonly count = FULL_SHARDS) {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([-0.5, -0.4, 0, 0.6, -0.25, 0.06, 0.1, 0.6, -0.05, 0.6, -0.25, 0.06, 0.9, 0.5, 0.0, 0.1, 0.6, -0.05], 3));
    g.computeVertexNormals();
    this.mesh = new InstancedMesh(g, new MeshStandardMaterial({ roughness: 0.45, metalness: 0, envMapIntensity: 0.15, side: DoubleSide, transparent: true, opacity: 0.85, fog: false }), count);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 6 + Math.random() * 7;
      this.seeds.push({
        p: new Vector3(Math.cos(a) * r * 1.25, 0.4 + Math.random() * 4.6, Math.sin(a) * r * 0.75 - 2.5),
        axis: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        s: 0.06 + Math.random() ** 2 * 0.34,
        v: 0.2 + Math.random() * 0.7,
      });
    }
  }

  tint(c: Color, dt: number, amount: number): void {
    const m = this.mesh.material as MeshStandardMaterial;
    m.color.lerp(c, 1 - Math.exp(-dt * 4));
    m.emissive.copy(m.color).multiplyScalar(0.4 * light.uGlowK.value);
    m.opacity = 0.85 * amount;
    this.mesh.count = amount ? Math.round(this.limit * Math.min(1, 0.3 + amount * 0.7)) : 0;
    this.mesh.visible = this.mesh.count > 0;
  }

  update(time: number): void {
    if (!this.mesh.visible) return;
    for (let i = 0; i < this.mesh.count; i++) {
      const d = this.seeds[i]!;
      P.copy(d.p);
      P.y += Math.sin(time * 0.25 * d.v + i) * 0.45;
      P.x += Math.sin(time * 0.11 * d.v + i * 2.1) * 0.6;
      this.mesh.setMatrixAt(i, M.compose(P, Q.setFromAxisAngle(d.axis, time * 0.35 * d.v + i), S.setScalar(d.s)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* =============================================================== contact shade */

/** Soft dark spots under piles and hands: the light that never gets in between a card and the table. */
export class ContactShade {
  readonly mesh: InstancedMesh;
  private n = 0;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();

  constructor(readonly capacity = 16) {
    const g = new PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    this.mesh = new InstancedMesh(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: 'varying vec2 vQ; void main(){ vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
        uniforms: { uPower: { value: 0.5 }, ...light },
        fragmentShader: `varying vec2 vQ; uniform float uPower, uFilm; ${COVER}
          void main(){ vec2 k = 1.0 - smoothstep(0.3, 1.0, abs(vQ)); gl_FragColor = vec4(0.0, 0.0, 0.0, cover(k.x * k.y * uPower)); }`,
      }),
      capacity,
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -9;
    this.mesh.count = 0;
  }

  /** Lighter where a lamp throws real shadows as well. */
  set power(k: number) {
    (this.mesh.material as ShaderMaterial).uniforms.uPower!.value = k;
  }
  begin(): void {
    this.n = 0;
  }
  /** Centre on the table, size, and turn around the vertical axis. */
  add(x: number, z: number, wide: number, deep: number, yaw: number): void {
    if (this.n >= this.capacity) return;
    this.m.compose(this.p.set(x, 0.004, z), this.q.setFromAxisAngle(UP, yaw), this.s.set(wide, 1, deep));
    this.mesh.setMatrixAt(this.n++, this.m);
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const UP = new Vector3(0, 1, 0);

/* =============================================================== 3D callout */

/** Letter outlines in a unit box; the SVG wordmark in the UI is built from the same numbers. */
function letterShapes(): Shape[] {
  const path = (pts: number[][]) => {
    const s = new Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x!, y!) : s.moveTo(x!, y!)));
    s.closePath();
    return s;
  };
  const A = path([[0, 0], [0.29, 0], [0.35, 0.18], [0.65, 0.18], [0.71, 0], [1, 0], [0.67, 1], [0.33, 1]]);
  const hole = new Path();
  hole.moveTo(0.42, 0.4);
  hole.lineTo(0.5, 0.7);
  hole.lineTo(0.58, 0.4);
  hole.closePath();
  A.holes.push(hole);
  const N = path([[0, 0], [0.28, 0], [0.28, 0.52], [0.7, 0], [1, 0], [1, 1], [0.72, 1], [0.72, 0.48], [0.3, 1], [0, 1]]);
  const U = new Shape();
  U.moveTo(0, 1);
  U.lineTo(0, 0.42);
  U.bezierCurveTo(0, 0.12, 0.2, 0, 0.5, 0);
  U.bezierCurveTo(0.8, 0, 1, 0.12, 1, 0.42);
  U.lineTo(1, 1);
  U.lineTo(0.71, 1);
  U.lineTo(0.71, 0.45);
  U.bezierCurveTo(0.71, 0.3, 0.64, 0.24, 0.5, 0.24);
  U.bezierCurveTo(0.36, 0.24, 0.29, 0.3, 0.29, 0.45);
  U.lineTo(0.29, 1);
  U.closePath();
  const bar = path([[0, 1.04], [0.34, 1.04], [0.27, 0.33], [0.07, 0.33]]);
  const dot = path([[0.03, -0.01], [0.31, -0.01], [0.31, 0.23], [0.03, 0.23]]);
  return [A, N, U, N, bar, dot];
}

const back = (u: number): number => {
  const c = 2.2;
  return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2;
};
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/** The big ANUN! that punches out of the middle of the screen. Four letters, four suits. */
export class Callout {
  readonly group = new Group();
  private readonly letters: Group[] = [];
  private readonly rays: Mesh[] = [];
  private readonly lit: { m: MeshStandardMaterial; power: number }[] = [];
  private t = 99;
  private readonly dur = 1.75;

  constructor() {
    const shapes = letterShapes();
    const xs = [0, 1.06, 2.14, 3.22, 4.3, 4.3];
    const suits = [0, 3, 2, 1, -1, -1];
    const paper = new MeshStandardMaterial({ color: '#fffaf0', roughness: 0.35, emissive: '#fffaf0', emissiveIntensity: 0.35 });
    shapes.forEach((shape, i) => {
      const suit = suits[i]!;
      const tone = suit < 0 ? { base: '#fffaf0', deep: '#2b1216' } : SUITS[suit]!;
      const face = new MeshStandardMaterial({ color: tone.base, roughness: 0.28, emissive: tone.base, emissiveIntensity: 0.42 });
      const side = new MeshStandardMaterial({ color: tone.deep, roughness: 0.5, emissive: tone.deep, emissiveIntensity: 0.3 });
      const g = new Group();
      const outline = new Mesh(new ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.085, bevelSegments: 2, curveSegments: 10 }), suit < 0 ? side : paper);
      const under = new Mesh(new ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.105, bevelSegments: 2, curveSegments: 10 }), side);
      under.position.set(0.03, -0.05, -0.38);
      const front = new Mesh(new ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.02, bevelSegments: 3, curveSegments: 10 }), [face, face]);
      front.position.z = 0.12;
      g.add(under, outline, front);
      g.children.forEach((c) => (c.position.x -= i > 3 ? 0.17 : 0.5));
      g.children.forEach((c) => (c.position.y -= 0.5));
      g.userData.x = xs[i]! + (i > 3 ? 0.17 : 0.5) - 2.34;
      this.letters.push(g);
      this.group.add(g);
    });
    // Jagged burst behind the word.
    const burst = (n: number, r0: number, r1: number, color: string, z: number) => {
      const s = new Shape();
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2;
        const r = i % 2 ? r0 : r1 * (0.82 + ((i * 7) % 5) * 0.07);
        const [x, y] = [Math.cos(a) * r * 1.65, Math.sin(a) * r];
        if (i) s.lineTo(x, y);
        else s.moveTo(x, y);
      }
      s.closePath();
      const m = new Mesh(new ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.6 }));
      m.position.z = z;
      this.rays.push(m);
      this.group.add(m);
    };
    burst(9, 0.95, 2.1, '#2b1216', -0.75);
    burst(8, 0.9, 1.72, '#ffe15a', -0.62);
    this.group.visible = false;
    this.group.traverse((o) => {
      o.layers.enable(MIRROR_LAYER);
      for (const m of [(o as Mesh).material ?? []].flat() as MeshStandardMaterial[]) if (!this.lit.some((x) => x.m === m)) this.lit.push({ m, power: m.emissiveIntensity });
      for (const { m } of this.lit) m.fog = false;
    });
  }

  play(): void {
    this.t = 0;
  }

  /** Keeps the word floating in front of the camera at a readable size. */
  update(dt: number, cam: PerspectiveCamera, W: number, H: number, pxWidth: number, yFrac: number): void {
    if (this.t > this.dur) {
      this.group.visible = false;
      return;
    }
    this.t += dt;
    const t = this.t;
    this.group.visible = true;
    for (const { m, power } of this.lit) m.emissiveIntensity = power * light.uGlowK.value;
    const depth = cam.near * 4.2;
    const perPx = (2 * depth * Math.tan((cam.fov * Math.PI) / 360)) / H;
    const s = (pxWidth * perPx) / 4.9;
    this.group.position.set(0, (0.5 - yFrac) * H * perPx, -depth).applyMatrix4(cam.matrixWorld);
    this.group.quaternion.copy(cam.quaternion);
    const out = clamp01((t - (this.dur - 0.3)) / 0.3);
    this.group.scale.setScalar(Math.max(0.0001, s * (1 + out * 0.5) * (1 - out)));
    this.letters.forEach((g, i) => {
      const u = clamp01((t - Math.min(i, 4) * 0.055) / 0.34);
      const e = back(u);
      g.position.set(g.userData.x as number, Math.sin(t * 9 - i * 0.7) * 0.05 * u + (1 - u) * -0.8, 0);
      g.scale.setScalar(Math.max(0.0001, e));
      g.rotation.set((1 - u) * -1.4, Math.sin(t * 5 + i) * 0.14, (1 - u) * (i % 2 ? 1 : -1) + (i - 2) * -0.035);
    });
    this.rays.forEach((r, i) => {
      const u = clamp01((t - 0.02 - i * 0.03) / 0.28);
      r.scale.setScalar(Math.max(0.0001, back(u) * (1 + Math.sin(t * 14 + i) * 0.03)));
      r.rotation.z = (i ? -1 : 1) * t * 0.35;
    });
    void W;
  }
}
