import { Camera, HalfFloatType, LinearFilter, Mesh, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget, type Texture, type Vector3, type WebGLRenderer } from 'three';
import { light } from './light';
import { OUTLINE } from './outline';
import { asVector, type Region } from './weave';

/** Seconds until fresh snow has filled the deepest mark. */
export const REST = 38;
/** Seconds between two steps: the snow fills so slowly that more cannot be seen. */
const BEAT = 1 / 15;
/** Pieces of a finger's way that one step can take. */
const MOST = 6;
/** Half as wide as the trail of a finger, in table units. */
export const FINGER = 0.36;
/** How long and how far a blast from the table runs over the ground. */
const BLAST = { time: 0.6, far: 3.6 };

/**
 * What was done to the snow: a map of the ground with how deep it is pressed down (r), how much of it was pushed up
 * beside that (g), and how both lean (ba). It is worked out on the graphics card, and only while there is a mark in it.
 */
export class Tread {
  readonly map: { value: Texture | null } = { value: null };
  readonly uniforms: Record<string, { value: unknown }>;
  private readonly scene = new Scene();
  private readonly camera = new Camera();
  private readonly sheets: [WebGLRenderTarget, WebGLRenderTarget];
  private readonly pass: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly ways: Vector4[] = [];
  private awake = 0;
  private owed = 0;
  private blast = 1;
  /** Its shader is ordered with the first picture, so that the first finger does not have to wait for it. */
  private ready: boolean | null = null;
  private power = 0;

  /** `size` is the longest side of the map, `extent` the size of the table as a uniform. */
  constructor(
    private readonly region: Region,
    size: number,
    extent: { value: unknown },
    noise: Texture | null = null,
  ) {
    const wide = Math.max(region.w, region.d);
    const [w, h] = [Math.round((size * region.w) / wide), Math.round((size * region.d) / wide)];
    const sheet = (): WebGLRenderTarget => new WebGLRenderTarget(w, h, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.sheets = [sheet(), sheet()];
    this.map.value = this.sheets[0].texture;
    this.uniforms = {
      tOld: { value: null },
      tWeave: { value: noise },
      uGrid: { value: new Vector2(1 / w, 1 / h) },
      uBed: { value: asVector(region) },
      uWays: { value: Array.from({ length: MOST }, () => new Vector4()) },
      uMany: { value: 0 },
      uGone: { value: 0 },
      uBlast: { value: new Vector2() },
      uExtent: extent,
      uForm: light.uForm,
    };
    this.pass = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: this.uniforms,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: /* glsl */ `
          varying vec2 vUv; uniform sampler2D tOld, tWeave; uniform vec2 uGrid, uBlast, uExtent; uniform vec4 uBed, uWays[${MOST}]; uniform float uMany, uGone; ${OUTLINE}
          float high(vec2 m) { return m.g * 0.5 - m.r; }
          void main() {
            vec2 p = uBed.xy + (vUv * 2.0 - 1.0) * uBed.zw, now = texture2D(tOld, vUv).rg;
            vec2 e = texture2D(tOld, vUv + vec2(uGrid.x, 0.0)).rg, w = texture2D(tOld, vUv - vec2(uGrid.x, 0.0)).rg, n = texture2D(tOld, vUv + vec2(0.0, uGrid.y)).rg, s = texture2D(tOld, vUv - vec2(0.0, uGrid.y)).rg;
            // Edges crumble a little, and new snow falls into it.
            now = max(mix(now, (e + w + n + s) * 0.25, min(uGone * 0.5, 0.5)) - uGone * ${(1.05 / REST).toFixed(4)}, 0.0);
            float rough = texture2D(tWeave, p * 0.7).b - 0.45;
            for (int i = 0; i < ${MOST}; i++) {
              if (float(i) >= uMany) break;
              vec2 way = uWays[i].zw - uWays[i].xy, off = p - uWays[i].xy;
              float d = length(off - way * clamp(dot(off, way) / max(dot(way, way), 0.00001), 0.0, 1.0)) / ${FINGER.toFixed(2)} + rough * 0.5;
              float dent = 1.0 - smoothstep(0.45, 1.0, d);
              now = vec2(max(now.r, dent), max(now.g * (1.0 - dent), exp(-pow((d - 1.18) * 4.5, 2.0)) * (1.0 - now.r)));
            }
            // A blast from the table takes the loose snow with it and drops it farther out.
            float r = (rimOf(p / (uExtent + 0.6)) - 1.0) * min(uExtent.x, uExtent.y), ring = exp(-pow((r - uBlast.x) * 1.8, 2.0)) * uBlast.y;
            now.r = max(now.r, ring * clamp(0.55 + rough * 1.6, 0.0, 1.0) * 0.75);
            gl_FragColor = vec4(now, high(e) - high(w), high(n) - high(s));
          }`,
      }),
    );
    this.pass.frustumCulled = false;
    this.scene.add(this.pass);
  }

  /** A finger went from one place to another. */
  press(from: Vector3, to: Vector3): void {
    const { x, z, w, d } = this.region;
    if (Math.abs(to.x - x) > w || Math.abs(to.z - z) > d) return;
    this.ways.push(new Vector4(from.x, from.z, to.x, to.z));
  }

  /** The table was hit, 0..1. */
  blow(power: number): void {
    [this.blast, this.power] = [0, power];
  }

  update(dt: number): void {
    this.owed += dt;
  }

  /** Works out what has happened since the last time. */
  flow(renderer: WebGLRenderer): void {
    if (!this.ready) {
      if (this.ready === null) {
        this.ready = false;
        renderer.setRenderTarget(this.sheets[0]);
        void renderer.compileAsync(this.scene, this.camera).then(() => (this.ready = true));
        renderer.setRenderTarget(null);
      }
      return;
    }
    const busy = this.ways.length > 0 || this.blast < 1;
    if (!busy && !this.awake) {
      this.owed = 0;
      return;
    }
    if (this.owed < BEAT && !this.ways.length) return;
    if (busy) this.awake = REST;
    const u = this.uniforms;
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    do {
      const some = this.ways.splice(0, MOST);
      some.forEach((way, i) => (u.uWays!.value as Vector4[])[i]!.copy(way));
      u.uMany!.value = some.length;
      u.uGone!.value = Math.min(this.owed, 0.5);
      this.blast = Math.min(1, this.blast + this.owed / BLAST.time);
      (u.uBlast!.value as Vector2).set(0.4 + BLAST.far * this.blast, this.blast < 1 ? this.power * (1 - this.blast) : 0);
      this.awake = Math.max(0, this.awake - this.owed);
      this.owed = 0;
      u.tOld!.value = this.sheets[0].texture;
      renderer.setRenderTarget(this.sheets[1]);
      renderer.render(this.scene, this.camera);
      this.sheets.reverse();
    } while (this.ways.length);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = shadows;
    this.map.value = this.sheets[0].texture;
  }

  dispose(): void {
    for (const s of this.sheets) s.dispose();
    this.pass.geometry.dispose();
    this.pass.material.dispose();
  }
}
