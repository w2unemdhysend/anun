import { CustomBlending, DstAlphaFactor, HalfFloatType, OneFactor, ShaderMaterial, Vector2, WebGLRenderTarget, ZeroFactor, type Color, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FILM } from './light';

/** Light below this never blooms: white paper lies near 2, polished metal in the lamp near 1.5. */
const THRESHOLD = 1.35;

const UV = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/**
 * Bloom that knows what it looks at. Cards and emoji leave a low alpha behind (see cardMesh.ts): they never glow by
 * themselves, however white, and the glow of others covers them only faintly. So print stays sharp at any strength.
 */
class SelectiveBloom extends UnrealBloomPass {
  constructor() {
    super(new Vector2(256, 256), 1, 0.72, THRESHOLD);
    this.materialHighPassFilter.dispose();
    this.materialHighPassFilter = new ShaderMaterial({
      uniforms: this.highPassUniforms as Record<string, { value: unknown }>,
      vertexShader: UV,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float luminosityThreshold; varying vec2 vUv;
        void main() {
          vec4 t = texture2D(tDiffuse, vUv);
          vec3 c = clamp(t.rgb, 0.0, 9.0);
          float top = max(c.r, max(c.g, c.b));
          gl_FragColor = vec4(c * max(top - luminosityThreshold, 0.0) / max(top, 0.001) * smoothstep(0.5, 0.95, t.a), 1.0);
        }`,
    });
    const over = this.blendMaterial;
    over.blending = CustomBlending;
    over.blendSrc = DstAlphaFactor;
    over.blendDst = OneFactor;
    over.blendSrcAlpha = ZeroFactor;
    over.blendDstAlpha = OneFactor;
  }
}

let made = 0;

/** Post-processing for High and Ultra: high dynamic range, selective bloom, ACES, a light vignette, smooth edges. */
export class Film {
  readonly id = ++made;
  private readonly composer: EffectComposer;
  private readonly bloom = new SelectiveBloom();
  private readonly print: ShaderPass;

  constructor(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: PerspectiveCamera,
    /** Bloom at half the size of the picture's bloom on Ultra: a quarter of the work. */
    private readonly half: boolean,
    /** What lies behind everything. The arena may change it at any time. */
    back: Color,
    /** Edges are looked for in the finished picture, as an eye would see them, and smoothed. */
    smooth: boolean,
  ) {
    this.composer = new EffectComposer(renderer, new WebGLRenderTarget(16, 16, { type: HalfFloatType }));
    this.composer.setPixelRatio(1);
    this.composer.addPass(new RenderPass(scene, camera, null, back, 1));
    this.composer.addPass(this.bloom);
    this.print = new ShaderPass(
      new ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, uFade: { value: 0.55 } },
        vertexShader: UV,
        fragmentShader: `uniform sampler2D tDiffuse; uniform float uFade; varying vec2 vUv;
          ${FILM}
          void main() {
            vec4 t = texture2D(tDiffuse, vUv);
            vec2 d = vUv - 0.5;
            // The vignette leaves print alone, like the bloom does.
            vec3 c = film(t.rgb * (1.0 - uFade * smoothstep(0.12, 0.6, dot(d, d)) * smoothstep(0.3, 1.0, t.a)));
            gl_FragColor = vec4(c, 1.0);
            // Written for the screen here, whether or not another pass follows.
            gl_FragColor = sRGBTransferOETF(gl_FragColor);
            // One step of noise: dark gradients would show bands without it.
            gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
            // Black must not fall below nothing: the smoothing of edges that follows would turn it into magenta dots.
            gl_FragColor.rgb = max(gl_FragColor.rgb, 0.0);
          }`,
      }),
    );
    this.composer.addPass(this.print);
    if (smooth) this.composer.addPass(new SMAAPass());
  }

  /** What the scene is drawn into. */
  get target(): WebGLRenderTarget {
    return this.composer.renderTarget2;
  }

  /** In real pixels. */
  setSize(w: number, h: number): void {
    // The scene goes into the second target. The first one is never drawn into, so it never takes up memory.
    this.composer.renderTarget2.samples = w * h > 6e6 ? 2 : 4;
    this.composer.setSize(w, h);
    if (this.half) this.bloom.setSize(w / 2, h / 2);
  }

  /** Without strength the bloom is not computed at all. */
  render(strength: number, vignette: number): void {
    this.bloom.enabled = strength > 0.003;
    this.bloom.strength = strength;
    this.print.uniforms.uFade!.value = vignette;
    this.composer.render(0);
  }

  dispose(): void {
    for (const p of this.composer.passes) p.dispose();
    this.composer.dispose();
  }
}
