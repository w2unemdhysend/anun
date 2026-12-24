import { Camera, CustomBlending, HalfFloatType, LinearFilter, Mesh, OneFactor, PlaneGeometry, Points, RGFormat, Scene, ShaderMaterial, Vector2, WebGLRenderTarget, type BufferGeometry, type WebGLRenderer } from 'three';
import { light } from './light';
import { OUTLINE } from './outline';
import { FALL, wet } from './wet';

/** How fast a ring runs, in table units per second, and how much of that one step on the grid covers. Above 0.7 it would explode. */
const SPEED = 2.2;
const STEP = 0.55;
/** More steps than this in one picture are not caught up with: then the waves just run slower. */
const MOST = 5;

/**
 * The puddles as real water: a grid of heights on the graphics card. Each step passes every point's height on to its
 * neighbours, so rings spread, cross and die away by themselves. Drops push it down exactly where and when they land.
 */
export class Water {
  private readonly scene = new Scene();
  private readonly camera = new Camera();
  private readonly sheets: [WebGLRenderTarget, WebGLRenderTarget];
  private readonly hits: Points<BufferGeometry, ShaderMaterial>;
  private readonly flow: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly beat: number;
  private time = 0;
  private owed = 0;
  private kick = 0;

  /** `drops` carries the seeds of the rain. `size` is the longest side of the grid. */
  constructor(size: number, drops: BufferGeometry, extent: { value: unknown }) {
    const pool = wet.uPool.value;
    const wide = Math.max(pool.z, pool.w);
    const [w, h] = [Math.round((size * pool.z) / wide), Math.round((size * pool.w) / wide)];
    const sheet = (): WebGLRenderTarget => new WebGLRenderTarget(w, h, { type: HalfFloatType, format: RGFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.sheets = [sheet(), sheet()];
    const cell = (2 * pool.z) / w;
    this.beat = (STEP * cell) / SPEED;
    wet.uGrid.value.set(1 / w, 1 / h);

    this.flow = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { tOld: { value: null }, uGrid: wet.uGrid, uFade: { value: Math.exp(-6 * this.beat) }, uKick: { value: 0 }, uPool: wet.uPool, uForm: light.uForm, uExtent: extent as { value: Vector2 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: /* glsl */ `
          varying vec2 vUv; uniform sampler2D tOld; uniform vec2 uGrid, uExtent; uniform vec4 uPool; uniform float uFade, uKick; ${OUTLINE}
          float at(float x, float y) { return texture2D(tOld, vUv + uGrid * vec2(x, y)).r; }
          void main() {
            vec2 now = texture2D(tOld, vUv).rg;
            float sides = at(1.0, 0.0) + at(-1.0, 0.0) + at(0.0, 1.0) + at(0.0, -1.0), corners = at(1.0, 1.0) + at(-1.0, 1.0) + at(1.0, -1.0) + at(-1.0, -1.0);
            float h = now.r + (now.r - now.g) * uFade + ${(STEP * STEP).toFixed(4)} * (4.0 * sides + corners - 20.0 * now.r) / 6.0;
            // The table was hit: water jumps along its outline.
            float r = rimOf(((vUv * 2.0 - 1.0) * uPool.zw + uPool.xy) / (uExtent + 0.6));
            h += uKick * exp(-pow((r - 1.06) * 22.0, 2.0));
            // Nothing comes back from the edge of the grid.
            vec2 e = min(vUv, 1.0 - vUv); h *= 0.9985 * smoothstep(0.0, 0.02, min(e.x, e.y));
            gl_FragColor = vec4(clamp(h, -1.0, 1.0), now.r, 0.0, 1.0);
          }`,
      }),
    );
    this.hits = new Points(
      drops,
      new ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        uniforms: { ...wet, uForm: light.uForm, uExtent: extent as { value: Vector2 }, uSince: { value: 0 }, uCell: { value: cell } },
        vertexShader: `${FALL}
          uniform float uSince, uCell; varying float vA;
          void main() {
            float b = beat(), since = fract(b) * gap(); vec4 d = landing(floor(b));
            bool here = since < uSince && d.w > 0.0 && d.y < -0.5;
            float wide = 0.07 + 0.09 * d.w;
            vA = -0.035 * d.w;
            gl_PointSize = 2.0 * max(wide / uCell, 1.6);
            gl_Position = here ? vec4((d.xz - uPool.xy) / uPool.zw, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
          }`,
        // A dent with a wall around it: as much water goes up as goes down.
        fragmentShader: 'varying float vA; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float x = dot(p, p); if (x > 1.0) discard; float f = vA * (1.0 - x) * (1.0 - x) * (1.0 - 4.0 * x); gl_FragColor = vec4(f, f, 0.0, 0.0); }',
      }),
    );
    this.flow.frustumCulled = this.hits.frustumCulled = false;
    this.hits.renderOrder = 1;
    this.scene.add(this.flow, this.hits);
    wet.tWave.value = this.sheets[0].texture;
  }

  /** The table was hit, 0..1. */
  thump(power: number): void {
    this.kick = Math.max(this.kick, power);
  }

  /** Lets time pass in the puddles. `dt` is what has passed since the last picture. */
  run(renderer: WebGLRenderer, dt: number): void {
    this.time += dt;
    this.owed += dt;
    const steps = Math.min(MOST, Math.floor(this.time / this.beat));
    if (!steps) return;
    this.time = Math.min(this.time - steps * this.beat, this.beat);
    this.hits.material.uniforms.uSince!.value = this.owed;
    this.owed = 0;
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    for (let i = 0; i < steps; i++) {
      const u = this.flow.material.uniforms;
      this.hits.visible = i === 0;
      u.uKick!.value = i === 0 ? this.kick * 0.05 : 0;
      u.tOld!.value = this.sheets[0].texture;
      renderer.setRenderTarget(this.sheets[1]);
      renderer.render(this.scene, this.camera);
      this.sheets.reverse();
    }
    this.kick = 0;
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = shadows;
    wet.tWave.value = this.sheets[0].texture;
  }

  dispose(): void {
    for (const s of this.sheets) s.dispose();
    this.flow.geometry.dispose();
    this.flow.material.dispose();
    this.hits.material.dispose();
    wet.tWave.value = null;
  }
}
