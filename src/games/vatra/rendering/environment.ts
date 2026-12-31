import { GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, OrthographicCamera, RawShaderMaterial, RepeatWrapping, RGBAFormat, Scene, Vector3, Vector4, WebGLArrayRenderTarget, WebGLRenderTarget, type BufferGeometry, type WebGLRenderer } from 'three';
import { NOISE } from '../stage/glsl';
import { HEAVEN } from '../stage/glsl-land';
import { SCREEN } from '../stage/recipes';
import { LOOKS, sunWay } from '../stage/looks';
import type { BiomeId } from '../world/plan';
import { LIGHT } from './light';
import type { Uniforms } from './shared';
import type { Slices } from './slices';

/** How wide the picture of the surroundings of a land is. Half as high. */
const WIDE = 256;
/** How often it is there, each time half as wide and seen by something rougher. */
export const LEVELS = 6;
/** Lands that are kept: the two one is in, and the two that come next. */
const KEPT = 4;

const HEAD = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec2 vUv;
out vec4 oC;
uniform float uTime;
const float PI = 3.14159265;
vec3 wayOf(vec2 uv) { float a = (uv.x - 0.5) * 2.0 * PI, b = (uv.y - 0.5) * PI; return vec3(cos(a) * cos(b), sin(b), sin(a) * cos(b)); }
vec2 atOf(vec3 d) { return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); }
`;

/** What lies around: the same sky everybody sees, what stands at the horizon, the ground. Alpha: how much of the light of the lamps comes from there. */
const AROUND = /* glsl */ `
${HEAD}
${NOISE}
${HEAVEN}
uniform vec3 uUp, uSideC, uDown, uGround;
/** Whether it is a hall, how high the horizon stands, how large the sun is. */
uniform vec3 uWhat;
void main() {
  vec3 d = wayOf(vUv);
  float turn = atan(d.z, d.x), rough = noise(vec3(cos(turn) * 6.0, sin(turn) * 6.0, 3.0)) * 0.6 + noise(vec3(cos(turn) * 17.0, sin(turn) * 17.0, 9.0)) * 0.4;
  if (uWhat.x < 0.5) {
    vec3 c = heaven(d, 1.0);
    c += uSunC * smoothstep(cos(uWhat.z * 1.6 + 0.03), cos(uWhat.z), dot(d, uSunAt)) * step(0.001, uWhat.z) * 9.0;
    // Woods, cliffs, houses: dark against the sky, brighter towards their feet where the air is.
    float high = uWhat.y * (0.45 + 0.75 * rough), stand = smoothstep(0.035, -0.035, d.y - high);
    vec3 wall = mix(uSideC * 0.95, uSideC * 0.3, smoothstep(0.0, 0.5, d.y / max(high, 0.02))) * (0.55 + 0.9 * noise(vec3(d * 21.0)));
    c = mix(c, wall, stand);
    vec3 ground = uDown * (0.7 + 0.6 * noise(d * 9.0)) + uUp * 0.10;
    float below = smoothstep(0.02, -0.05, d.y);
    c = mix(c, ground, below);
    // Fires stand on the ground: they are mirrored near the horizon.
    float lamps = 0.55 * exp(-pow(d.y * 4.5, 2.0)) * (0.35 + 1.3 * smoothstep(0.45, 0.75, rough)) + 0.2 * below;
    oC = vec4(max(c, 0.0), lamps);
    return;
  }
  // A hall: pillars and the dark between them, a vault, somewhere a hole through which the cold day comes.
  // Patches run from floor to vault: what changes with the height would lie on a smooth floor as bars.
  vec3 round = vec3(cos(turn), sin(turn), d.y * 0.25);
  float patches = noise(round * 4.6), ribs = 0.5 + 0.5 * smoothstep(-0.2, 0.5, sin(turn * 7.0)), high = smoothstep(0.75, 0.1, d.y);
  vec3 c = mix(mix(uSideC, uUp, smoothstep(0.0, 0.9, d.y)), uDown, smoothstep(0.05, -0.4, d.y)) * (0.35 + 0.65 * ribs) * (0.62 + 0.76 * patches);
  c += uUp * 11.0 * smoothstep(0.945, 0.985, dot(d, normalize(vec3(0.42, 1.0, -0.3))));
  float fires = 0.0;
  for (int i = 0; i < 9; i++) {
    float a = float(i) * 0.7 + 0.4 * sin(float(i) * 2.7), lift = 0.1 + 0.2 * fract(float(i) * 0.618);
    vec3 l = normalize(vec3(cos(a), lift, sin(a)));
    float s = max(dot(d, l), 0.0);
    fires += smoothstep(0.9958, 0.9988, s) * 6.0 + pow(s, 160.0) * 0.8 + pow(s, 14.0) * 0.12;
  }
  float walls = (0.10 + 0.3 * ribs * noise(round * 7.3 + 3.0)) * high;
  float floors = 0.26 * smoothstep(0.0, -0.35, d.y) * (0.7 + 0.6 * patches);
  oC = vec4(max(c, 0.0), fires * smoothstep(-0.12, 0.02, d.y) + walls + floors);
}`;

/** The same, seen by something that is not smooth: every dot looks around a little, the more the rougher it is. */
const SOFT = /* glsl */ `
${HEAD}
uniform sampler2D uAround;
uniform float uRough;
void main() {
  vec3 N = wayOf(vUv);
  if (uRough < 0.02) { oC = textureLod(uAround, vUv, 0.0); return; }
  float a = uRough * uRough;
  vec3 T = normalize(abs(N.y) < 0.95 ? cross(vec3(0, 1, 0), N) : cross(vec3(1, 0, 0), N)), B = cross(N, T);
  vec4 sum = vec4(0.0);
  float all = 0.0;
  const int COUNT = 72;
  for (int i = 0; i < COUNT; i++) {
    float u = (float(i) + 0.5) / float(COUNT), v = fract(float(i) * 0.61803399);
    float c = sqrt((1.0 - u) / (1.0 + (a * a - 1.0) * u)), s = sqrt(max(1.0 - c * c, 0.0)), p = v * 2.0 * PI;
    vec3 H = T * (s * cos(p)) + B * (s * sin(p)) + N * c, L = 2.0 * dot(N, H) * H - N;
    float nl = dot(N, L);
    if (nl <= 0.0) continue;
    // Take a picture that is as coarse as the space between two looks.
    float t = c * c * (a * a - 1.0) + 1.0, pdf = a * a / (PI * t * t) * 0.25, each = 1.0 / (float(COUNT) * pdf + 1e-4), dotWide = 2.0 * PI * PI / float(${WIDE} * ${WIDE / 2});
    sum += textureLod(uAround, atOf(L), clamp(0.5 * log2(each / dotWide) + 0.7, 0.0, 7.0)) * nl;
    all += nl;
  }
  oC = sum / max(all, 1e-3);
}`;

/** What polished things mirror when no lamp is near: one small picture of its surroundings for every land, in several degrees of blur. */
export class Environment {
  private readonly out: WebGLArrayRenderTarget;
  private readonly layers: (BiomeId | null)[] = Array.from({ length: KEPT }, () => null);
  private readonly last: number[] = Array.from({ length: KEPT }, () => 0);
  private clock = 0;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly around: RawShaderMaterial;
  private readonly soft: RawShaderMaterial;
  private readonly sheet: Mesh<BufferGeometry, RawShaderMaterial>;

  constructor(
    private readonly renderer: WebGLRenderer,
    quad: BufferGeometry,
    shared: Uniforms,
  ) {
    const o = { type: HalfFloatType, format: RGBAFormat, depthBuffer: false } as const;
    this.out = new WebGLArrayRenderTarget(WIDE, WIDE / 2, KEPT, o);
    const t = this.out.texture;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.wrapS = RepeatWrapping;
    // Its smaller versions have to exist, but they are painted here and not by the card.
    t.generateMipmaps = true;
    renderer.initRenderTarget(this.out);
    t.generateMipmaps = false;
    const pass = (fragmentShader: string, uniforms: Uniforms) => new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: `precision highp float;\nin vec3 position;\n${SCREEN}`, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending });
    const v3 = () => ({ value: new Vector3() });
    this.around = pass(AROUND, { uTime: { value: 40 }, uGrain: shared.uGrain!, uZenith: v3(), uHorizon: v3(), uNadir: v3(), uClouds: { value: new Vector4() }, uHeaven: { value: new Vector4() }, uSunAt: v3(), uSunC: v3(), uCast: v3(), uUp: v3(), uSideC: v3(), uDown: v3(), uGround: v3(), uWhat: v3() });
    this.soft = pass(SOFT, { uAround: { value: null }, uRough: { value: 0 } });
    this.sheet = new Mesh(quad, this.around);
    this.sheet.frustumCulled = false;
    this.scene.add(this.sheet);
    shared.uEnv!.value = t;
  }
  /** Which layer a land has. */
  layer(land: BiomeId): number {
    return this.layers.indexOf(land);
  }
  /** Paints the surroundings of these lands. `keep`: whoever is on the screen now is not painted over. */
  *paint(lands: readonly BiomeId[], keep: readonly BiomeId[]): Slices {
    for (const land of lands) {
      let n = this.layers.indexOf(land);
      this.clock++;
      if (n >= 0) {
        this.last[n] = this.clock;
        continue;
      }
      n = -1;
      for (let i = 0; i < KEPT; i++) {
        const has = this.layers[i];
        if (has && (keep.includes(has) || lands.includes(has))) continue;
        if (n < 0 || this.last[i]! < this.last[n]!) n = i;
      }
      if (n < 0) return;
      this.last[n] = this.clock;
      this.tune(land);
      const from = new WebGLRenderTarget(WIDE, WIDE / 2, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping });
      this.run(this.around, from, 0, 0);
      this.soft.uniforms.uAround!.value = from.texture;
      for (let l = 0; WIDE >> (l + 1) >= 1; l++) {
        this.soft.uniforms.uRough!.value = Math.min(1, l / (LEVELS - 1));
        this.run(this.soft, this.out, n, l);
        if (l < LEVELS - 1) yield;
      }
      this.layers[n] = land;
      from.dispose();
      yield;
    }
  }
  private run(m: RawShaderMaterial, to: WebGLRenderTarget, layer: number, level: number): void {
    const r = this.renderer;
    const before = r.getRenderTarget();
    this.sheet.material = m;
    to.viewport.set(0, 0, Math.max(1, to.width >> level), Math.max(1, to.height >> level));
    r.setRenderTarget(to, layer, level);
    r.render(this.scene, this.camera);
    to.viewport.set(0, 0, to.width, to.height);
    r.setRenderTarget(before);
  }
  private tune(land: BiomeId): void {
    const [l, more] = [LOOKS[land], LIGHT[land]];
    const u = this.around.uniforms;
    const put = (n: string, c: readonly number[]) => (u[n]!.value as Vector3).set(c[0]!, c[1]!, c[2]!);
    const h = l.heaven;
    put('uZenith', h?.zenith ?? [0, 0, 0]);
    put('uHorizon', h?.horizon ?? [0, 0, 0]);
    put('uNadir', h?.nadir ?? [0, 0, 0]);
    (u.uClouds!.value as Vector4).set(...(h?.cloud ?? ([0, 0, 0] as const)), h?.clouds ?? 0);
    put('uSunAt', sunWay(l));
    put('uSunC', l.sun?.hue ?? [0, 0, 0]);
    put('uUp', l.sky);
    put('uSideC', more.side);
    put('uDown', l.earth);
    put('uWhat', [h ? 0 : 1, more.ring, l.sun?.disc ?? 0]);
  }
  dispose(): void {
    this.out.dispose();
    this.around.dispose();
    this.soft.dispose();
  }
}
