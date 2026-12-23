import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  ShadowMaterial,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { cardUniforms } from './cardMesh';
import { light } from './light';
import type { Mood, Theme } from './palette';
import type { Plan } from '../perf/tiers';

/** Objects on this layer are mirrored in the table. */
export const MIRROR_LAYER = 1;

const moodVectors = () => ({ edge: new Color(), mid: new Color(), hot: new Color(), line: new Color() });
type MoodColors = ReturnType<typeof moodVectors>;
const setMood = (to: MoodColors, m: Mood) => {
  to.edge.set(m.edge);
  to.mid.set(m.mid);
  to.hot.set(m.hot);
  to.line.set(m.line);
};

/** Triangulated floor. aFacet = per-triangle random, aBary = barycentric for edge glints. */
function facetGeometry(): BufferGeometry {
  const nx = 26;
  const nz = 22;
  const size = 1.75;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
  const grid: [number, number][][] = [];
  for (let j = 0; j <= nz; j++) {
    grid.push([]);
    for (let i = 0; i <= nx; i++) {
      grid[j]!.push([(i - nx / 2 + (j % 2) * 0.5 + (rnd() - 0.5) * 0.85) * size, (j - nz * 0.62 + (rnd() - 0.5) * 0.85) * size]);
    }
  }
  const pos: number[] = [];
  const facet: number[] = [];
  const bary: number[] = [];
  const tri = (...pts: [number, number][]) => {
    const f = [rnd(), rnd() * 2 - 1, rnd() * 2 - 1];
    pts.forEach(([x, z], k) => {
      pos.push(x, 0, z);
      facet.push(...f);
      bary.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0);
    });
  };
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const [a, b, c, d] = [grid[j]![i]!, grid[j]![i + 1]!, grid[j + 1]![i]!, grid[j + 1]![i + 1]!];
      if (j % 2) {
        tri(a, c, d);
        tri(a, d, b);
      } else {
        tri(a, c, b);
        tri(b, c, d);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('aFacet', new Float32BufferAttribute(facet, 3));
  g.setAttribute('aBary', new Float32BufferAttribute(bary, 3));
  return g;
}

const VERT = /* glsl */ `
attribute vec3 aFacet; attribute vec3 aBary;
uniform mat4 uTex;
varying vec3 vFacet; varying vec3 vBary; varying vec2 vP; varying vec4 vMir;
void main() {
  vFacet = aFacet; vBary = aBary; vP = position.xz;
  vMir = uTex * vec4(position, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/* DETAIL 2: everything. 1: no fine grain, half the orbit lines, and a painted sheen where the mirror was. 0: the shortest
   version that still shows the theme, the colour in play and whose turn it is. MIRROR: a reflection pass exists. */
const FRAG = /* glsl */ `
#ifdef MIRROR
uniform sampler2D uMir;
#endif
uniform float uMirror; uniform float uTime; uniform float uPattern;
uniform vec3 aEdge, aMid, aHot, aLine, bEdge, bMid, bHot, bLine;
uniform float uWave; uniform float uPower; uniform vec2 uOrigin; uniform vec2 uExtent;
uniform float uDanger; uniform float uPulse; uniform vec4 uSpot; uniform vec2 uRes;
uniform float uGlowK; uniform float uCalm;
varying vec3 vFacet; varying vec3 vBary; varying vec2 vP; varying vec4 vMir;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float line(float d, float w) { float a = fwidth(d) * 1.2; return 1.0 - smoothstep(w, w + a, abs(d)); }

void main() {
  vec2 p = vP;
  float r = length(p / uExtent);
  float ang = atan(p.y, p.x);

  // The new colour rides outwards on a wavefront; everything it has passed is already repainted.
  float wd = length(p - uOrigin) + (vFacet.x - 0.5) * 0.9 * step(uPattern, 0.5);
  float w = 1.0 - smoothstep(uWave - 0.35, uWave + 0.02, wd);
  // Eye-Comfort: the whole table changes colour together instead.
  w = mix(w, smoothstep(0.0, 9.0, uWave), uCalm);
  vec3 edge = mix(aEdge, bEdge, w), mid = mix(aMid, bMid, w), hot = mix(aHot, bHot, w), lin = mix(aLine, bLine, w);

  // Without glow the centre is only a lighter patch of felt, not a lamp.
  hot = mix(mix(mid, hot, 0.4), hot, uGlowK);
  float flashy = uGlowK * (1.0 - uCalm);

  vec3 col = mix(hot, mid, smoothstep(0.06, 0.68, r));
  col = mix(col, edge, smoothstep(0.55, 1.55, r));

  // Every facet has its own tilt and catches a slowly travelling light.
  vec2 sweep = vec2(cos(uTime * 0.21), sin(uTime * 0.17));
  float lit = dot(vFacet.yz, sweep) * 0.5 + vFacet.x * 0.5;
  float eb = min(vBary.x, min(vBary.y, vBary.z));
  float seam = 1.0 - smoothstep(0.0, fwidth(eb) * 1.6, eb);

  if (uPattern < 0.5) {
    float near = 1.0 - smoothstep(0.1, 1.5, r);
    col *= 0.86 + lit * (0.26 + 0.42 * near);
    float bright = smoothstep(0.42, 0.95, vFacet.x) * smoothstep(-0.2, 0.9, dot(vFacet.yz, sweep));
    col += hot * bright * 0.55 * near * uGlowK;
    col += (hot + 0.15) * seam * 0.055 * near;
  } else if (uPattern < 1.5) {
    vec2 g = p * 0.95;
    float hx = max(line(fract(g.x + 0.5) - 0.5, 0.012), line(fract(g.y + 0.5) - 0.5, 0.012));
    float pulse = 0.5 + 0.5 * sin(uTime * 1.6 - r * 9.0) * (1.0 - uCalm);
    #if DETAIL > 1
    col *= 0.9 + 0.2 * noise(p * 1.7 + uTime * 0.05);
    #endif
    col += lin * hx * mix(0.17, 0.12 + 0.34 * pulse, uGlowK) * exp(-r * 1.35);
    col += hot * 0.6 * exp(-r * r * 5.0) * uGlowK;
    col += lin * smoothstep(0.86, 1.0, hash(floor(g + 0.5))) * 0.12 * pulse * exp(-r * 1.2) * uGlowK;
  } else if (uPattern < 2.5) {
    #if DETAIL > 1
    float weave = noise(p * vec2(60.0, 9.0)) * 0.5 + noise(p * vec2(9.0, 60.0)) * 0.5;
    col *= 0.88 + 0.2 * weave;
    #endif
    float petals = r * (1.0 + 0.045 * cos(ang * 24.0));
    float inlay = max(line(petals - 0.93, 0.004), line(r - 1.0, 0.007));
    float dia = max(line(abs(fract((ang / 6.2832) * 48.0 + r * 9.0) - 0.5) - 0.25, 0.02), line(abs(fract((ang / 6.2832) * 48.0 - r * 9.0) - 0.5) - 0.25, 0.02));
    float band = smoothstep(1.02, 1.05, r) * (1.0 - smoothstep(1.2, 1.23, r));
    col += lin * (inlay * 0.75 + dia * band * 0.34) * (0.7 + 0.3 * uGlowK);
  } else {
    col *= 0.93 + lit * 0.14;
    col += seam * 0.16 * (1.0 - smoothstep(0.2, 1.6, r));
    #if DETAIL > 1
    col += noise(p * 5.0) * noise(p * 21.0) * 0.07;
    #endif
  }

  // Light well under the pile and thin orbit lines around the arena.
  col += hot * exp(-r * r * 7.0) * (uPattern > 2.5 ? 0.12 : 0.42) * uGlowK;
  float orbit = 0.0;
  #if DETAIL > 1
  const int LINES = 4;
  #else
  const int LINES = 2;
  #endif
  for (int i = 0; i < LINES; i++) {
    float f = float(i);
    float rr = 1.0 + f * 0.05 + 0.02 * sin(ang * 2.0 + f * 1.7 + uTime * (0.08 + f * 0.03));
    float fade = 0.35 + 0.65 * smoothstep(-0.3, 1.0, sin(ang * 1.0 + f * 2.1 - uTime * 0.22));
    float d = abs(r - rr);
    orbit += (exp(-d * 260.0) * (0.36 + 0.54 * uGlowK) + exp(-d * 34.0) * 0.16 * uGlowK) * fade * (1.0 - f * 0.17);
  }
  col += lin * orbit * (uPattern > 1.5 ? 0.35 : 0.85);

  // Spotlight that glides to whoever is on turn.
  float sp = exp(-dot(p - uSpot.xy, p - uSpot.xy) / max(uSpot.z, 0.01));
  col += (hot * 0.6 + lin * 0.4) * sp * uSpot.w * uGlowK;

  // Wavefront.
  float front = exp(-abs(wd - uWave) * (uPower > 0.6 ? 1.7 : 3.4)) * uPower * (1.0 - smoothstep(9.0, 17.0, uWave));
  col += (bHot * 0.85 + bLine * 0.7) * front * flashy;
  #if DETAIL > 0
  col += bLine * exp(-abs(wd - uWave * 0.72) * 5.0) * uPower * 0.35 * (1.0 - smoothstep(6.0, 14.0, uWave)) * flashy;
  #endif

  // A growing penalty stack reddens the arena. The light is steady on purpose: a pulse here covers the whole screen.
  float alarm = uDanger * uGlowK;
  col = mix(col, col * vec3(1.0, 0.3, 0.22) + vec3(0.55, 0.02, 0.0) * smoothstep(0.3, 1.4, r), alarm * 0.42);
  col *= 1.0 + uPulse * 0.5 * exp(-r * 2.0) * flashy;

  #ifdef MIRROR
  // Mirror image, premultiplied by its own fade.
  vec4 m = texture2DProj(uMir, vMir);
  float fres = uMirror * (0.92 + 0.12 * lit) * uGlowK;
  col = col * (1.0 - m.a * fres) + m.rgb * fres;
  #elif DETAIL > 0
  // No reflection pass: a lamp painted into the lacquer keeps the table glossy for free.
  vec2 lamp = (p - vec2(-0.32, -0.5) * uExtent) / (uExtent * vec2(0.62, 0.3));
  col += (hot * 0.6 + lin * 0.25) * exp(-dot(lamp, lamp) * 1.4) * (0.62 + 0.5 * lit) * 0.42 * uMirror * uGlowK;
  #endif

  vec2 sc = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - dot(sc, sc) * (uPattern > 2.5 ? 0.35 : 0.95);

  // Eye-Comfort: dimmer, a little greyer, and the brighter a spot is the more it gives up.
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  vec3 soft = mix(vec3(lum), col, 0.86) * 0.78 / (1.0 + 0.95 * max(lum - 0.12, 0.0));
  col = mix(col, soft, uCalm);
  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <colorspace_fragment>
}`;

export class TableSurface {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  readonly shadow: Mesh<PlaneGeometry, ShadowMaterial>;
  private readonly rt: WebGLRenderTarget;
  private readonly mirrorCam = new PerspectiveCamera();
  private readonly from = moodVectors();
  private readonly to = moodVectors();
  private readonly tex = new Matrix4();
  private theme: Theme | null = null;
  private mirror: Plan['mirror'] = 'off';
  private size = { w: 16, h: 16 };
  private odd = false;
  private current = -2;
  private speed = 9;

  constructor() {
    this.rt = new WebGLRenderTarget(16, 16, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
    this.mirrorCam.matrixAutoUpdate = true;
    this.mirrorCam.layers.set(MIRROR_LAYER);
    const { from: a, to: b } = this;
    this.mesh = new Mesh(
      facetGeometry(),
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        defines: { DETAIL: 2 },
        uniforms: {
          uMir: { value: this.rt.texture },
          uTex: { value: this.tex },
          uMirror: { value: 0.6 },
          uTime: { value: 0 },
          uPattern: { value: 0 },
          aEdge: { value: a.edge },
          aMid: { value: a.mid },
          aHot: { value: a.hot },
          aLine: { value: a.line },
          bEdge: { value: b.edge },
          bMid: { value: b.mid },
          bHot: { value: b.hot },
          bLine: { value: b.line },
          uWave: { value: 40 },
          uPower: { value: 0 },
          uOrigin: { value: new Vector3() },
          uExtent: { value: { x: 6, y: 4 } },
          uDanger: { value: 0 },
          uPulse: { value: 0 },
          uSpot: { value: new Vector4(0, 0, 2, 0) },
          uRes: { value: { x: 1, y: 1 } },
          ...light,
        },
      }),
    );
    this.mesh.frustumCulled = false;
    // Drawn after the cards: whatever they hide is never shaded.
    this.mesh.renderOrder = 1;
    const plane = new PlaneGeometry(60, 50);
    plane.rotateX(-Math.PI / 2);
    this.shadow = new Mesh(plane, new ShadowMaterial({ opacity: 0.34, depthWrite: false }));
    this.shadow.position.y = 0.003;
    this.shadow.receiveShadow = true;
    this.shadow.renderOrder = -9;
  }

  get uniforms() {
    return this.mesh.material.uniforms as Record<string, { value: any }>;
  }

  resize(w: number, h: number): void {
    this.size = { w, h };
    this.uniforms.uRes!.value = { x: w, y: h };
    if (this.mirror === 'off') return;
    const share = this.mirror === 'full' ? 0.75 : 0.4;
    this.rt.setSize(Math.max(8, Math.round(w * share)), Math.max(8, Math.round(h * share)));
  }

  /** Rebuilds the shader only when a level really changes. Switching the mirror off also gives its memory back. */
  setQuality(mirror: Plan['mirror'], detail: Plan['detail']): void {
    const { defines } = this.mesh.material;
    if (detail !== defines.DETAIL || (mirror === 'off') !== (this.mirror === 'off')) {
      defines.DETAIL = detail;
      if (mirror === 'off') delete defines.MIRROR;
      else defines.MIRROR = '';
      this.mesh.material.needsUpdate = true;
    }
    if (mirror === this.mirror) return;
    this.mirror = mirror;
    this.odd = false;
    this.rt.dispose();
    this.rt.samples = mirror === 'full' ? 4 : 0;
    this.resize(this.size.w, this.size.h);
  }

  setExtent(x: number, z: number): void {
    this.uniforms.uExtent!.value = { x, y: z };
  }

  setTheme(theme: Theme): void {
    this.theme = theme;
    this.uniforms.uPattern!.value = theme.pattern;
    this.uniforms.uMirror!.value = theme.mirror;
    this.shadow.material.opacity = theme.pattern === 3 ? 0.2 : 0.36;
    const mood = this.current < 0 ? theme.idle : theme.suits[this.current]!;
    setMood(this.from, mood);
    setMood(this.to, mood);
    this.uniforms.uWave!.value = 40;
  }

  /** suit -1 returns to the idle mood. power 0..1 scales the visible shockwave. */
  recolor(suit: number, power: number, origin: Vector3): void {
    if (!this.theme || suit === this.current) return;
    this.current = suit;
    for (const key of ['edge', 'mid', 'hot', 'line'] as const) this.from[key].copy(this.to[key]);
    setMood(this.to, suit < 0 ? this.theme.idle : this.theme.suits[suit]!);
    this.uniforms.uOrigin!.value = { x: origin.x, y: origin.z };
    this.uniforms.uWave!.value = 0;
    this.uniforms.uPower!.value = power;
    this.speed = power > 0.6 ? 11 : 15;
  }

  get lineColor(): Color {
    return this.to.line;
  }
  get hotColor(): Color {
    return this.to.hot;
  }

  update(dt: number, time: number): void {
    const u = this.uniforms;
    u.uTime!.value = time;
    if (u.uWave!.value < 40) u.uWave!.value += dt * (this.speed + u.uWave!.value * 0.9);
    u.uPulse!.value *= Math.exp(-dt * 5);
  }

  /**
   * Renders the mirrored world before the main pass. The simple mirror skips every other frame: its last image keeps the
   * camera it was taken with, so it stays in place on the table.
   */
  renderMirror(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    if (this.mirror === 'off' || light.uGlowK.value < 0.004) return;
    if (this.mirror === 'simple' && (this.odd = !this.odd) === false) return;
    const cam = this.mirrorCam;
    const pos = new Vector3().setFromMatrixPosition(camera.matrixWorld);
    const dir = new Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
    const up = new Vector3(0, 1, 0).transformDirection(camera.matrixWorld);
    pos.y *= -1;
    dir.y *= -1;
    up.y *= -1;
    cam.position.copy(pos);
    cam.up.copy(up);
    cam.lookAt(pos.clone().add(dir));
    cam.updateMatrixWorld(true);
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.tex
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix)
      .multiply(cam.matrixWorldInverse);

    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    cardUniforms.uMirror.value = 1;
    renderer.setRenderTarget(this.rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    cardUniforms.uMirror.value = 0;
    renderer.shadowMap.autoUpdate = auto;
  }
}
