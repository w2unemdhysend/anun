import { DataTexture, FloatType, HalfFloatType, LinearFilter, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RGBAFormat, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget, type WebGLRenderer } from 'three';

/*
 * A sheet of water around the hero in which every step, drop and blast makes waves that run, meet and come back from walls.
 * The nine-point wave equation and the way high waves are flattened for the eye follow "Realistic water" of wobble-fx
 * (github.com/dxu/wobble-fx), MIT License, Copyright (c) 2026 dxu: permission is granted, free of charge, to use, copy, modify, merge,
 * publish, distribute, sublicense and sell copies of it, provided that this notice stays in them. It comes without warranty of any kind.
 */

/** Points to a side, and metres from one to the next. */
const SIDE = 256;
const GAP = 0.1;
/** Metres a second a wave travels, and seconds of one step. */
const SPEED = 2.5;
const STEP = 1 / 60;
/** Impulses that fit into one step. */
export const KICKS = 16;

const FLAT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** r: height, g: the height one step ago, b: air in the water, a: how much it is bent, which gathers light below. */
const RUN = /* glsl */ `
uniform sampler2D uWas, uLiquid;
uniform vec4 uLiquidK, uCorner, uKick[${KICKS}];
uniform vec2 uMoved;
uniform float uKicks;
ivec2 at;
float here, wet;
float edge(ivec2 q) { return textureLod(uLiquid, (uCorner.xy + (vec2(q) + 0.5) * uCorner.w - uLiquidK.xy) * uLiquidK.zw, 0.0).r; }
/** A wall sends back what comes to it. */
float high(ivec2 by) {
  ivec2 q = at + by;
  if (q.x < 0 || q.y < 0 || q.x >= ${SIDE} || q.y >= ${SIDE}) return 0.0;
  return edge(ivec2(gl_FragCoord.xy) + by) > 0.0 ? texelFetch(uWas, q, 0).r : here;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  at = p + ivec2(uMoved);
  if (at.x < 1 || at.y < 1 || at.x > ${SIDE - 2} || at.y > ${SIDE - 2} || edge(p) <= 0.0) { gl_FragColor = vec4(0.0); return; }
  vec4 was = texelFetch(uWas, at, 0);
  here = was.r;
  float sides = high(ivec2(-1, 0)) + high(ivec2(1, 0)) + high(ivec2(0, -1)) + high(ivec2(0, 1));
  float corners = high(ivec2(-1, -1)) + high(ivec2(1, -1)) + high(ivec2(-1, 1)) + high(ivec2(1, 1));
  float bend = (4.0 * sides + corners - 20.0 * here) / 6.0, go = here - was.g, air = was.b * 0.982;
  vec2 q = uCorner.xy + gl_FragCoord.xy * uCorner.w;
  for (int i = 0; i < int(uKicks); i++) {
    vec4 k = uKick[i];
    vec2 d = q - k.xy;
    float u = 1.0 - dot(d, d) / (k.z * k.z);
    if (u <= 0.0) continue;
    go -= u * u * k.w;
    air = min(1.0, air + u * abs(k.w) * 9.0);
  }
  // It runs out towards the edge of the sheet.
  vec2 e = min(gl_FragCoord.xy, float(${SIDE}) - gl_FragCoord.xy);
  float keep = 0.988 * smoothstep(0.0, 22.0, min(e.x, e.y));
  gl_FragColor = vec4(here + keep * (go + ${((SPEED * STEP) / GAP) ** 2} * bend), here, air, bend);
}`;
/** r: how much light it gathers, g: air, b and a: slope. */
const FEEL = /* glsl */ `
uniform sampler2D uWas;
float high(ivec2 q) { float h = texelFetch(uWas, clamp(q, ivec2(0), ivec2(${SIDE - 1})), 0).r; return h / (1.0 + abs(h) * 2.8); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 q = texelFetch(uWas, p, 0);
  gl_FragColor = vec4(clamp(1.0 / max(1.0 + q.a * 26.0, 0.32), 0.45, 3.0), q.b, (high(p + ivec2(1, 0)) - high(p - ivec2(1, 0))) / ${2 * GAP}, (high(p + ivec2(0, 1)) - high(p - ivec2(0, 1))) / ${2 * GAP});
}`;

export class Ripples {
  readonly uniforms = { uFelt: { value: null as WebGLRenderTarget['texture'] | null }, uFeltK: { value: new Vector4(0, 0, 0, 0) } };
  private readonly kicks = Array.from({ length: KICKS }, () => new Vector4(0, 0, 0, 0));
  private readonly corner = new Vector4(NaN, NaN, 0, GAP);
  private readonly moved = new Vector2();
  private count = 0;
  private owed = 0;
  /** Seconds until all of it lies still again: then nothing has to be done. */
  private alive = 0;
  private targets: WebGLRenderTarget[] = [];
  private felt: WebGLRenderTarget | null = null;
  private readonly mesh = new Mesh(new PlaneGeometry(2, 2));
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly run: ShaderMaterial;
  private readonly feel: ShaderMaterial;

  constructor(liquid: { value: DataTexture | null }, place: { value: Vector4 }) {
    const more = { depthTest: false, depthWrite: false, vertexShader: FLAT } as const;
    this.run = new ShaderMaterial({ ...more, fragmentShader: RUN, uniforms: { uWas: { value: null }, uLiquid: liquid, uLiquidK: place, uCorner: { value: this.corner }, uKick: { value: this.kicks }, uKicks: { value: 0 }, uMoved: { value: this.moved } } });
    this.feel = new ShaderMaterial({ ...more, fragmentShader: FEEL, uniforms: { uWas: { value: null } } });
    this.mesh.frustumCulled = false;
  }

  /** Something falls into the water, or pushes it. `hard`: 1 is a leap into it. */
  stir(x: number, z: number, r: number, hard: number): void {
    const half = (SIDE * GAP) / 2;
    if (this.count >= KICKS || Math.abs(x - this.corner.x - half) > half || Math.abs(z - this.corner.y - half) > half) return;
    this.kicks[this.count++]!.set(x, z, Math.max(GAP * 1.8, r), hard * 0.045);
    this.alive = 9;
  }
  /** Before the world is drawn. */
  before(renderer: WebGLRenderer, dt: number, x: number, z: number): void {
    if (!this.felt) this.make();
    const half = (SIDE * GAP) / 2;
    const [cx, cz] = [Math.round((x - half) / GAP) * GAP, Math.round((z - half) / GAP) * GAP];
    const first = this.corner.x !== this.corner.x;
    // It goes along by whole points, and only when there is a reason to.
    if (first || Math.hypot(cx - this.corner.x, cz - this.corner.y) > 1.6) {
      if (!first) this.moved.set(Math.round((cx - this.corner.x) / GAP), Math.round((cz - this.corner.y) / GAP));
      this.corner.x = cx;
      this.corner.y = cz;
    }
    this.alive -= dt;
    const still = this.alive <= 0 && !this.count;
    this.uniforms.uFeltK.value.set(this.corner.x, this.corner.y, still ? 0 : 1 / (SIDE * GAP), 0);
    if (still) {
      this.owed = 0;
      this.moved.set(0, 0);
      return;
    }
    this.owed = Math.min(this.owed + dt, STEP * 3);
    if (this.owed < STEP && !this.moved.lengthSq()) return;
    const before = renderer.getRenderTarget();
    do {
      const [from, to] = [this.targets[0]!, this.targets[1]!];
      this.run.uniforms.uWas!.value = from.texture;
      this.run.uniforms.uKicks!.value = this.count;
      this.draw(renderer, this.run, to);
      this.targets = [to, from];
      this.count = 0;
      this.moved.set(0, 0);
      this.owed -= STEP;
    } while (this.owed >= STEP);
    this.feel.uniforms.uWas!.value = this.targets[0]!.texture;
    this.draw(renderer, this.feel, this.felt!);
    renderer.setRenderTarget(before);
  }
  empty(): void {
    this.alive = this.count = 0;
    this.corner.x = this.corner.y = NaN;
  }
  private draw(r: WebGLRenderer, m: ShaderMaterial, to: WebGLRenderTarget): void {
    this.mesh.material = m;
    r.setRenderTarget(to);
    r.render(this.mesh, this.camera);
  }
  private make(): void {
    const plain = { format: RGBAFormat, depthBuffer: false, generateMipmaps: false } as const;
    this.targets = [0, 1].map(() => new WebGLRenderTarget(SIDE, SIDE, { ...plain, type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter }));
    this.felt = new WebGLRenderTarget(SIDE, SIDE, { ...plain, type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
    this.uniforms.uFelt.value = this.felt.texture;
  }
  dispose(): void {
    for (const t of [...this.targets, this.felt]) t?.dispose();
    this.run.dispose();
    this.feel.dispose();
    this.mesh.geometry.dispose();
  }
}
