import { CustomBlending, LinearFilter, MaxEquation, Mesh, Object3D, OneFactor, OrthographicCamera, RGFormat, ShaderMaterial, UnsignedByteType, Vector4, WebGLRenderTarget, type BufferGeometry, type WebGLRenderer } from 'three';
import { MARK } from './glsl-fx';

/** Points to a side, and metres around the hero that are known. */
const SIDE = 192;
const WIDE = 48;

/**
 * Where grass has to stay low: under every sign on the ground, or nobody would see it, and under the feet of those who stand there.
 * `pressed(xz)`: x is 1 where a sign lies, y is 1 where somebody stands. One texture read, meant for the vertex shader. 0 beyond 24 m.
 */
export const PRESSED = /* glsl */ `
uniform sampler2D uTrod;
/** The corner of the picture, and one over its width. */
uniform vec4 uTrodK;
vec2 pressed(vec2 xz) {
  vec2 uv = (xz - uTrodK.xy) * uTrodK.z, e = min(uv, 1.0 - uv);
  return min(e.x, e.y) <= 0.0 ? vec2(0.0) : textureLod(uTrod, uv, 0.0).rg;
}
`;

const VERTEX = /* glsl */ `
attribute vec4 iAt, iForm, iHue, iMore;
uniform vec4 uTrodK;
varying vec2 vAt;
flat varying vec4 vForm;
flat varying float vA;
void main() {
  // A little wider than the sign, so that no blade leans over its edge.
  vAt = position.xy * (1.0 + 0.3 / max(iAt.w, 0.3));
  vForm = iForm;
  vA = iHue.w;
  float c = cos(iForm.x), s = sin(iForm.x);
  vec2 q = vAt * vec2(1.0, iMore.x) * iAt.w, w = iAt.xz + vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  gl_Position = vec4((w - uTrodK.xy) * uTrodK.z * 2.0 - 1.0, 0.0, 1.0);
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vAt;
flat varying vec4 vForm;
flat varying float vA;
void main() {
  int k = int(vForm.y + 0.5);
  if (k == ${MARK.light} || k == ${MARK.own} || k == ${MARK.aura} || k == ${MARK.affix} || k == ${MARK.slash}) discard;
  float r = length(vAt), a = smoothstep(1.35, 1.0, r);
  if (k == ${MARK.blob}) { gl_FragColor = vec4(0.0, smoothstep(1.2, 0.3, r) * min(1.0, vA * 2.5), 0.0, 1.0); return; }
  if (k == ${MARK.arc}) a *= smoothstep(vForm.z + 0.25, vForm.z, abs(atan(vAt.y, vAt.x)));
  else if (k == ${MARK.lane}) a = 1.0;
  gl_FragColor = vec4(a * smoothstep(0.0, 0.35, vA), 0.0, 0.0, 1.0);
}`;

/** One small picture from above of all signs near the hero, drawn from the same numbers as the signs themselves: one call for the small ones, one for the large ones. */
export class Trod {
  readonly uniforms = { uTrod: { value: null as WebGLRenderTarget['texture'] | null }, uTrodK: { value: new Vector4(0, 0, 0, 0), want: (): void => void (this.wanted = true) } };
  /** Nobody reads it unless something grows here: then this is set. */
  wanted = false;
  private target: WebGLRenderTarget | null = null;
  private readonly root = new Object3D();
  private readonly paint: ShaderMaterial;
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(marks: readonly BufferGeometry[]) {
    this.paint = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uTrodK: this.uniforms.uTrodK }, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor });
    for (const g of marks) {
      const m = new Mesh(g, this.paint);
      m.frustumCulled = false;
      this.root.add(m);
    }
  }
  before(r: WebGLRenderer, x: number, z: number): void {
    if (!this.wanted) return;
    if (!this.target) {
      this.target = new WebGLRenderTarget(SIDE, SIDE, { format: RGFormat, type: UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter });
      this.uniforms.uTrod.value = this.target.texture;
    }
    const gap = WIDE / SIDE;
    this.uniforms.uTrodK.value.set(Math.round((x - WIDE / 2) / gap) * gap, Math.round((z - WIDE / 2) / gap) * gap, 1 / WIDE, 0);
    const was = r.getRenderTarget();
    r.setRenderTarget(this.target);
    r.clear();
    r.render(this.root, this.camera);
    r.setRenderTarget(was);
  }
  dispose(): void {
    this.target?.dispose();
    this.paint.dispose();
  }
}
