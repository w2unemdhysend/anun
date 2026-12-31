import { AddEquation, CustomBlending, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, NoBlending, OneFactor, OrthographicCamera, PlaneGeometry, RGBAFormat, ShaderMaterial, Vector4, WebGLRenderTarget, type IUniform, type Texture, type WebGLRenderer } from 'three';

/** Marks of one frame. */
const MOST = 48;
const PRESS = 0;
const BLOW = 1;
const BURN = 2;
const COLD = 3;
const CUT = 4;

const OLD = /* glsl */ `
uniform sampler2D uWas, uTrod;
/** Metres of the place, seconds, whether somebody knows where feet are. */
uniform vec4 uSize, uTrodK;
varying vec2 vUv;
float feet(vec2 xz) {
  vec2 uv = (xz - uTrodK.xy) * uTrodK.z, e = min(uv, 1.0 - uv);
  return min(e.x, e.y) <= 0.0 ? 0.0 : textureLod(uTrod, uv, 0.0).g;
}
void main() {
  vec4 s = texture2D(uWas, vUv);
  float dt = uSize.z;
  s.xy /= max(1.0, length(s.xy));
  s.z = min(s.z, 1.0);
  s.w = clamp(s.w, -1.0, 1.0);
  // It rises slowly, the last bit slowest of all.
  s.xy *= exp(-dt * 0.42);
  if (uTrodK.z > 0.0) {
    vec2 xz = vUv * uSize.xy;
    float y = feet(xz);
    if (y > 0.02) {
      const float E = 0.3;
      vec2 away = vec2(feet(xz - vec2(E, 0.0)) - feet(xz + vec2(E, 0.0)), feet(xz - vec2(0.0, E)) - feet(xz + vec2(0.0, E)));
      vec2 to = away / (length(away) + 0.12) * min(1.0, y * 1.6);
      s.xy = mix(s.xy, to, min(1.0, dt * 11.0) * smoothstep(0.02, 0.4, y));
    }
  }
  // What has caught fire burns down, what has frozen thaws.
  if (s.z > 0.03) s.z = min(1.0, s.z + dt * (0.16 + 0.75 * s.z));
  else s.z = 0.0;
  if (s.w < 0.0) s.w = min(0.0, s.w + dt * 0.075);
  gl_FragColor = s;
}`;
const FLAT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }';
const STAMP = {
  vertex: /* glsl */ `
attribute vec4 iAt, iWhat;
uniform vec4 uSize;
varying vec2 vAt;
flat varying vec4 vWhat;
flat varying float vR;
void main() {
  vAt = position.xy * 2.0;
  vWhat = iWhat;
  vR = iAt.z;
  gl_Position = vec4((iAt.xy + vAt * (iAt.z + 0.3)) / uSize.xy * 2.0 - 1.0, 0.0, 1.0);
}`,
  fragment: /* glsl */ `
varying vec2 vAt;
flat varying vec4 vWhat;
flat varying float vR;
float die(vec2 p) { return fract(sin(dot(floor(p), vec2(12.99, 78.23))) * 43758.5); }
void main() {
  float r = length(vAt) * (vR + 0.3) / max(vR, 0.05), rough = die(vAt * vR * 3.0 + vR) * 0.35;
  int k = int(vWhat.w + 0.5);
  float a = smoothstep(1.0, 0.55, r) * vWhat.z;
  if (k == ${PRESS}) gl_FragColor = vec4(vWhat.xy * a, 0.0, 0.0);
  else if (k == ${BLOW}) gl_FragColor = vec4(normalize(vAt + 1e-4) * smoothstep(1.0, 0.2, r) * vWhat.z, 0.0, 0.0);
  else if (k == ${BURN}) gl_FragColor = vec4(0.0, 0.0, step(r + rough, 1.0) * vWhat.z * (0.6 + 0.8 * rough), 0.0);
  else if (k == ${COLD}) gl_FragColor = vec4(0.0, 0.0, 0.0, -a);
  else gl_FragColor = vec4(0.0, 0.0, 0.0, step(r + rough * 0.6, 1.0) * vWhat.z);
}`,
};

/** The grass remembers what has happened to it: one small picture of the whole place, drawn once a frame. */
export class Scars {
  /** `by` leads whoever has only the uniforms to the memory itself. */
  readonly uniforms: Record<string, IUniform> = { uScar: { value: null }, uScarK: { value: new Vector4(1, 1, 0, 0), by: this } as IUniform };
  private pair: [WebGLRenderTarget, WebGLRenderTarget] | null = null;
  private wide = 1;
  private deep = 1;
  private fresh = false;
  private count = 0;
  private readonly at = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
  private readonly what = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
  private readonly quad = new PlaneGeometry(1, 1);
  private readonly stamps: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly old: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly ages = new Float32Array(8).fill(9);

  /** `feet` are the uniforms of stage/trod.ts, `air` those of stage/glsl-wind.ts. */
  constructor(feet: Record<string, IUniform>, private readonly air: Record<string, IUniform>) {
    const size = { value: new Vector4(1, 1, 0, 0) };
    this.old = new Mesh(this.quad, new ShaderMaterial({ vertexShader: FLAT, fragmentShader: OLD, uniforms: { uWas: { value: null }, uSize: size, uTrod: feet.uTrod!, uTrodK: feet.uTrodK! }, depthTest: false, depthWrite: false, blending: NoBlending }));
    const g = new InstancedBufferGeometry();
    g.index = this.quad.index;
    g.setAttribute('position', this.quad.getAttribute('position'));
    g.setAttribute('iAt', this.at);
    g.setAttribute('iWhat', this.what);
    this.stamps = new Mesh(g, new ShaderMaterial({ vertexShader: STAMP.vertex, fragmentShader: STAMP.fragment, uniforms: { uSize: size }, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor }));
    this.old.frustumCulled = this.stamps.frustumCulled = false;
  }

  /** A place with a meadow is on the screen now. `dot`: metres a dot of the picture is wide. */
  enter(wide: number, deep: number, dot: number): void {
    const [w, h] = [Math.ceil(wide / dot), Math.ceil(deep / dot)];
    if (!this.pair || this.pair[0].width !== w || this.pair[0].height !== h) {
      this.leave();
      const make = (): WebGLRenderTarget => new WebGLRenderTarget(w, h, { format: RGBAFormat, type: HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter });
      this.pair = [make(), make()];
    }
    [this.wide, this.deep, this.fresh, this.count] = [wide, deep, true, 0];
    (this.uniforms.uScarK!.value as Vector4).set(1 / wide, 1 / deep, dot, 1);
  }
  leave(): void {
    this.pair?.forEach((t) => t.dispose());
    this.pair = null;
    (this.uniforms.uScarK!.value as Vector4).w = 0;
  }
  private put(x: number, z: number, r: number, a: number, b: number, much: number, kind: number): void {
    if (!this.pair || this.count >= MOST) return;
    this.at.setXYZW(this.count, x, z, r, 0);
    this.what.setXYZW(this.count++, a, b, much, kind);
  }
  /** Something heavy lies or slides there; dx, dz: which way it pushes, 0 to 1. */
  press(x: number, z: number, r: number, dx: number, dz: number): void {
    this.put(x, z, r, dx, dz, 1, PRESS);
  }
  /** Everything lies down away from the middle. */
  blow(x: number, z: number, r: number, hard = 1): void {
    this.put(x, z, r, 0, 0, Math.min(1.4, hard), BLOW);
  }
  /** Fire passes over it. It stays short and black. */
  burn(x: number, z: number, r: number): void {
    this.put(x, z, r, 0, 0, 0.12, BURN);
  }
  freeze(x: number, z: number, r: number): void {
    this.put(x, z, r, 0, 0, 0.9, COLD);
  }
  mow(x: number, z: number, r: number): void {
    this.put(x, z, r, 0, 0, 0.8, CUT);
  }

  /** What it draws with, so that it can be translated before the first step into the grass. */
  get passes(): readonly Mesh[] {
    return [this.old, this.stamps];
  }
  before(r: WebGLRenderer, dt: number): void {
    if (!this.pair) return;
    // Every blast that the wind carries has also lain on the grass.
    const [blasts, ages] = [this.air.uBlast?.value as Vector4[] | undefined, this.air.uBlastK?.value as Vector4 | undefined];
    if (blasts && ages) for (let i = 0; i < Math.min(4, blasts.length); i++) {
      const age = ages.getComponent(i);
      if (blasts[i]!.w > 0 && age < this.ages[i]!) this.blow(blasts[i]!.x, blasts[i]!.z, 1.2 + 2.4 * blasts[i]!.w, 1.1);
      this.ages[i] = age;
    }
    const was = r.getRenderTarget();
    const [from, to] = this.pair;
    if (this.fresh) {
      this.fresh = false;
      for (const t of this.pair) {
        r.setRenderTarget(t);
        // The clear colour of the renderer is opaque black: here nothing at all is wanted.
        const a = r.getClearAlpha();
        r.setClearAlpha(0);
        r.clear(true, false, false);
        r.setClearAlpha(a);
      }
    }
    const u = this.old.material.uniforms;
    (u.uSize!.value as Vector4).set(this.wide, this.deep, Math.min(dt, 0.1), 0);
    u.uWas!.value = from.texture;
    r.setRenderTarget(to);
    r.render(this.old, this.camera);
    if (this.count) {
      this.at.needsUpdate = this.what.needsUpdate = true;
      this.stamps.geometry.instanceCount = this.count;
      r.render(this.stamps, this.camera);
      this.count = 0;
    }
    r.setRenderTarget(was);
    this.pair.reverse();
    this.uniforms.uScar!.value = to.texture as Texture;
  }
  dispose(): void {
    this.leave();
    this.quad.dispose();
    this.stamps.geometry.dispose();
    this.stamps.material.dispose();
    this.old.material.dispose();
  }
}
