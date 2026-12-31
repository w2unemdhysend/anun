import { ClampToEdgeWrapping, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, NoColorSpace, OrthographicCamera, RawShaderMaterial, RepeatWrapping, Scene, SRGBColorSpace, WebGLArrayRenderTarget, WebGLRenderTarget, type BufferGeometry, type Texture, type WebGLRenderer } from 'three';
import { SCREEN } from '../stage/recipes';

/**
 * A shader may read sixteen pictures and no more, so a surface has only two of them:
 *   uC  its colour (sRGB). Alpha: how high it is there, 0 at the bottom of the joints, 1 on top. For gold and iron: how much of it is metal.
 *   uN  slopes in x and y (0.5 is level; green is up, where v grows), how rough, how open to the light. No colours, so nothing of it is bent.
 * What comes as four or five files is put together here, once, on the card.
 */
const PACK = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 oC;
layout(location = 1) out vec4 oN;
uniform sampler2D uC, uSlopes, uR, uO, uM, uH;
uniform vec4 uHas;
uniform float uSize;
vec2 slope(vec2 uv) { vec3 n = texture(uSlopes, uv).xyz * 2.0 - 1.0; return n.xy / max(n.z, 0.3); }
void main() {
  float ao = uHas.x > 0.5 ? texture(uO, vUv).r : 1.0;
  // How high it is, from nothing but slopes: walk away in all directions and see whether it goes up or down.
  float h = 0.0;
  for (int i = 0; i < (uHas.y + uHas.z + uHas.w > 0.5 ? 0 : 12); i++) {
    float a = float(i) * 0.5236;
    vec2 way = vec2(cos(a), sin(a));
    float at = 0.0, sum = 0.0;
    for (int k = 1; k <= 12; k++) {
      float step = 1.0 + float(k) * 0.7;
      sum -= dot(slope(vUv + way * (at + step * 0.5) / 1024.0), way) * step;
      at += step;
      h -= sum / 144.0;
    }
  }
  // h is by how much it stands above what is around it.
  h = clamp(0.62 + h * 0.075, 0.0, 1.0) * mix(1.0, smoothstep(0.15, 0.95, ao), 0.55);
  vec4 c = texture(uC, vUv);
  oC = vec4(c.rgb, uHas.w > 0.5 ? c.a : uHas.y > 0.5 ? texture(uM, vUv).r : uHas.z > 0.5 ? texture(uH, vUv).r : h);
  vec3 n = texture(uSlopes, vUv).xyz;
  oN = vec4(n.xy, texture(uR, vUv).r, ao);
}`;

export class Packer {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: RawShaderMaterial;
  private readonly sheet: Mesh<BufferGeometry, RawShaderMaterial>;

  constructor(
    private readonly renderer: WebGLRenderer,
    quad: BufferGeometry,
    /** How sharp what is packed from now on stays at a flat angle. */
    public sharp: number,
  ) {
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader: `precision highp float;\nin vec3 position;\n${SCREEN}`, fragmentShader: PACK, depthTest: false, depthWrite: false, blending: NoBlending,
      uniforms: { uC: { value: null }, uSlopes: { value: null }, uR: { value: null }, uO: { value: null }, uM: { value: null }, uH: { value: null }, uHas: { value: [0, 0, 0, 0] }, uSize: { value: 1 } },
    });
    this.sheet = new Mesh(quad, this.material);
    this.sheet.frustumCulled = false;
    this.scene.add(this.sheet);
  }
  /** The single pictures are not needed afterwards. `once`: it does not repeat and need not be a square, and with `cut` its colours keep their own alpha. */
  pack(from: { uC: Texture; uN: Texture; uR: Texture; uO?: Texture | null; uM?: Texture | null; uH?: Texture | null }, size: number, once?: { high: number; cut: boolean }): WebGLRenderTarget {
    const own = new WebGLRenderTarget(size, once?.high ?? size, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: once ? ClampToEdgeWrapping : RepeatWrapping, wrapT: once ? ClampToEdgeWrapping : RepeatWrapping, anisotropy: this.sharp, colorSpace: SRGBColorSpace });
    own.textures[1]!.colorSpace = NoColorSpace;
    const u = this.material.uniforms;
    u.uC!.value = from.uC;
    u.uSlopes!.value = from.uN;
    u.uR!.value = from.uR;
    u.uO!.value = from.uO ?? null;
    u.uM!.value = from.uM ?? null;
    u.uHas!.value = [from.uO ? 1 : 0, from.uM ? 1 : 0, from.uH ? 1 : 0, once?.cut ? 1 : 0];
    u.uH!.value = from.uH ?? null;
    u.uSize!.value = size;
    const before = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(own);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(before);
    return own;
  }
  stack(maps: readonly Texture[], size: number): WebGLArrayRenderTarget {
    const own = new WebGLArrayRenderTarget(size, size, maps.length, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: this.sharp });
    const m = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: this.material.vertexShader, fragmentShader: 'precision highp float;\nin vec2 vUv;\nout vec4 c;\nuniform sampler2D uC;\nvoid main() { c = texture(uC, vUv); }', depthTest: false, depthWrite: false, blending: NoBlending, uniforms: { uC: { value: null } } });
    const before = this.renderer.getRenderTarget();
    this.sheet.material = m;
    maps.forEach((map, i) => {
      m.uniforms.uC!.value = map;
      this.renderer.setRenderTarget(own, i);
      this.renderer.render(this.scene, this.camera);
    });
    this.sheet.material = this.material;
    this.renderer.setRenderTarget(before);
    m.dispose();
    return own;
  }
  dispose(): void {
    this.material.dispose();
  }
}
