import {
  Color,
  CustomBlending,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type Texture,
} from 'three';
import { FULL_PARTICLES } from '../perf/tiers';
import { COVER, light, PACE } from './light';
import { OUTLINE } from './outline';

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
  /** Strength at its brightest, for sparks that should hardly be noticed. */
  faint?: number;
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
  private readonly most = new Float32Array(MAX);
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
    const { at, colors, sprite = 'dot', speed = 4, spread = 1, up = 0.5, gravity = 6, size = 0.12, life = 0.8, drag = 1.6, light = 1, faint = 1, radius = 0, rim = false } = b;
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
      this.most[i] = faint;
      this.c.set(colors[Math.floor(Math.random() * colors.length)]!);
      this.c.toArray(this.col, i * 4);
      this.col[i * 4 + 3] = faint;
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
      this.col[i * 4 + 3] = Math.min(1, u * 2.2) * this.most[i]!;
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
  private speed = PACE;
  private phase = 0;
  private gone = 0;
  private dir: 1 | -1 = 1;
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
  /** How far they have gone round in all, for everything else that turns with the game (see light.ts). */
  get turned(): number {
    return this.gone;
  }
  /** How they go right now: 1 is at full pace clockwise, -1 the other way, and anything between while they swing round. */
  get heading(): number {
    return Math.max(-1, Math.min(1, this.speed / PACE));
  }
  /** Which way the game goes. */
  get way(): 1 | -1 {
    return this.dir;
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
    this.speed += (this.dir * PACE - this.speed) * (1 - Math.exp(-dt * 3.4));
    this.phase = (this.phase + this.speed * dt) % (Math.PI * 2);
    this.gone = (this.gone + this.speed * dt) % (Math.PI * 2000);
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

/* =============================================================== contact shade */

/** Soft dark spots under piles and hands: the light that never gets in between a card and the table. */
export class ContactShade {
  readonly mesh: InstancedMesh;
  private n = 0;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();

  private readonly soft: InstancedBufferAttribute;

  /** `extent` is the oval of the table: past its edge there is nothing for a shadow to lie on. */
  constructor(extent: { value: unknown }, readonly capacity = 60) {
    const g = new PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    this.soft = new InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(DynamicDrawUsage);
    g.setAttribute('aSoft', this.soft);
    this.mesh = new InstancedMesh(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute float aSoft; varying vec2 vQ, vAt; varying float vSoft;
          void main(){ vQ = uv * 2.0 - 1.0; vSoft = aSoft; vec4 w = instanceMatrix * vec4(position, 1.0); vAt = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        uniforms: { uPower: { value: 0.5 }, uExtent: extent, ...light },
        // Something lying on the table has a firm shadow in its own shape, something up in the air a round and gentle one.
        fragmentShader: `varying vec2 vQ, vAt; varying float vSoft; uniform float uPower, uFilm; uniform vec2 uExtent; ${OUTLINE} ${COVER}
          void main(){
            vec2 k = 1.0 - smoothstep(0.3, 1.0, abs(vQ));
            float far = max(1.0 - dot(vQ, vQ), 0.0);
            float a = vSoft > 0.0 ? far * far * vSoft : k.x * k.y * uPower;
            gl_FragColor = vec4(0.0, 0.0, 0.0, cover(a * (1.0 - smoothstep(0.97, 1.0, rimOf(vAt / uExtent)))));
          }`,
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
  /** Centre on the table, size, and turn around the vertical axis. `soft` is the strength of the shadow of something in the air. */
  add(x: number, z: number, wide: number, deep: number, yaw: number, soft = 0): void {
    if (this.n >= this.capacity) return;
    this.soft.setX(this.n, soft);
    this.m.compose(this.p.set(x, 0.004, z), this.q.setFromAxisAngle(UP, yaw), this.s.set(wide, 1, deep));
    this.mesh.setMatrixAt(this.n++, this.m);
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.soft.needsUpdate = true;
  }
}
const UP = new Vector3(0, 1, 0);
