import {
  Color,
  CustomBlending,
  DoubleSide,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SrcAlphaFactor,
  SRGBColorSpace,
  Texture,
  Vector3,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
  ZeroFactor,
} from 'three';
import { COVER, light as glow, UNFILM } from './light';
import { MIRROR_LAYER } from './surface';

/** win: hops for joy. pain: sobs. oops: shakes its head. */
export type Mood = 'win' | 'pain' | 'oops';

export const MOODS: Record<Mood, { glow: string; sparks: string[]; hold: number }> = {
  win: { glow: '#ffc93d', sparks: ['#ffe08a', '#ffffff', '#ffb01f'], hold: 1.3 },
  pain: { glow: '#4aa8ff', sparks: ['#bfe6ff', '#7cc4ff', '#ffffff'], hold: 1.35 },
  oops: { glow: '#ff7a4d', sparks: ['#ffd0a8', '#ff9a6b', '#ffffff'], hold: 1.25 },
};

/** Share of the picture below the point that touches the table (the soft shadow painted under every emoji). */
const FOOT = 0.17;
const HOP = 0.46;
const BOUNCES = [
  { at: HOP, dur: 0.34, high: 0.4 },
  { at: HOP + 0.34, dur: 0.21, high: 0.13 },
];
const SETTLED = HOP + 0.55;
const EXIT = 0.36;

const VERT = `varying vec2 vUv; uniform float uBias;
void main(){
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  // The picture faces the camera but sorts by the spot it stands on, so cards behind stay behind.
  vec4 foot = modelViewMatrix * vec4(0., 0., 0., 1.);
  foot.z += uBias;
  foot = projectionMatrix * foot;
  gl_Position.z = foot.z / foot.w * gl_Position.w;
}`;

const FACE = `varying vec2 vUv; uniform sampler2D uMap; uniform float uAlpha, uFilm; ${UNFILM}
void main(){
  gl_FragColor = texture2D(uMap, vUv);
  #ifndef TWIN
  if (uFilm > .5) gl_FragColor.rgb = unfilm(gl_FragColor.rgb);
  #endif
  gl_FragColor.a *= uAlpha;
  if (gl_FragColor.a < .004) discard;
  #include <colorspace_fragment>
}`;

const RAYS = `varying vec2 vUv; uniform vec3 uColor; uniform float uPower, uTime;
void main(){
  vec2 p = (vUv - .5) * 2.;
  float r = length(p), a = atan(p.y, p.x);
  float beams = pow(.5 + .5 * sin(a * 9. + uTime * .9), 3.) * .65 + pow(.5 + .5 * sin(a * 14. - uTime * .6 + 1.3), 4.) * .35;
  float light = (beams * (1. - smoothstep(.3, 1., r)) * .5 + exp(-r * r * 5.5) * .62) * (1. - smoothstep(.8, 1., r)) * uPower;
  // The table cuts this upright picture off at the foot, so the light fades out before it gets there.
  light *= smoothstep(-.25, .02, p.y);
  gl_FragColor = vec4(uColor * light, 0.);
  #include <colorspace_fragment>
}`;

const POOL_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const POOL = `varying vec2 vUv; uniform vec3 uColor; uniform float uPower, uRing, uShade, uFilm; ${COVER}
void main(){
  float r = length((vUv - .5) * 2.);
  float ring = (1. - smoothstep(0., .07, abs(r - uRing))) * (1. - smoothstep(.25, 1., uRing));
  float light = (exp(-r * r * 7.) * .55 + ring * .8) * uPower * (1. - smoothstep(.85, 1., r));
  float shade = exp(-r * r * 60.) * uShade;
  gl_FragColor = vec4(uColor * light, cover(shade));
  #include <colorspace_fragment>
}`;

const light = { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

export interface ReactionPlan {
  url: string;
  mood: Mood;
  /** Table points: the player's portrait and the free spot in front of the hand. */
  from: Vector3;
  to: Vector3;
  size: number;
  onTouch: (n: number) => void;
  onLeave: () => void;
}

/** One emoji at a time that hops out of a portrait, stands on the glossy table and acts out a mood. */
export class Reaction {
  private readonly face: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly twin: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly rays: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly pool: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly textures = new Map<string, Promise<Texture | null>>();
  private plan: ReactionPlan | null = null;
  private t = 0;
  private touched = 0;
  private left = false;
  private ticket = 0;
  /** Longest side of a picture on the GPU, and whether light may shine behind it. */
  private limit = Infinity;
  private rich = true;

  constructor(
    scene: Scene,
    private readonly renderer: WebGLRenderer,
  ) {
    const plane = new PlaneGeometry(1, 1);
    plane.translate(0, 0.5 - FOOT, 0);
    const uniforms = { uMap: { value: null }, uAlpha: { value: 1 }, uBias: { value: 0.3 }, uFilm: glow.uFilm };
    // On the picture an emoji is print: it leaves no alpha behind, so it never blooms (see film.ts). The mirror needs its alpha.
    const material = (twin: boolean): ShaderMaterial =>
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FACE,
        uniforms,
        defines: twin ? { TWIN: '' } : {},
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: CustomBlending,
        blendSrc: SrcAlphaFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendSrcAlpha: twin ? OneFactor : ZeroFactor,
        blendDstAlpha: OneMinusSrcAlphaFactor,
      });
    this.face = new Mesh(plane, material(false));
    this.face.renderOrder = 21;
    // The reflection is a second picture that faces the mirrored camera; only the mirror sees it.
    this.twin = new Mesh(plane, material(true));
    this.twin.layers.set(MIRROR_LAYER);
    this.rays = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ ...light, vertexShader: VERT, fragmentShader: RAYS, uniforms: { uColor: { value: new Color() }, uPower: { value: 0 }, uTime: { value: 0 }, uBias: { value: 0 } } }));
    this.rays.renderOrder = 20;
    const flat = new PlaneGeometry(1, 1);
    flat.rotateX(-Math.PI / 2);
    this.pool = new Mesh(flat, new ShaderMaterial({ ...light, vertexShader: POOL_VERT, fragmentShader: POOL, uniforms: { uColor: { value: new Color() }, uPower: { value: 0 }, uRing: { value: 2 }, uShade: { value: 0 }, uFilm: glow.uFilm } }));
    this.pool.renderOrder = -7;
    for (const m of [this.face, this.twin, this.rays, this.pool]) {
      m.frustumCulled = false;
      m.visible = false;
      scene.add(m);
    }
  }

  get busy(): boolean {
    return this.plan !== null;
  }

  /** Decodes and uploads a picture ahead of time, so the first reaction does not stutter. */
  load(url: string): Promise<Texture | null> {
    let ready = this.textures.get(url);
    if (!ready) {
      const img = new Image();
      img.src = url;
      ready = img.decode().then(
        () => {
          const tex = new Texture(this.fit(img));
          tex.colorSpace = SRGBColorSpace;
          tex.anisotropy = 4;
          tex.needsUpdate = true;
          this.renderer.initTexture(tex);
          return tex;
        },
        () => null,
      );
      this.textures.set(url, ready);
    }
    return ready;
  }

  private fit(img: HTMLImageElement): HTMLImageElement | HTMLCanvasElement {
    const k = this.limit / Math.max(img.naturalWidth, img.naturalHeight);
    if (k >= 1) return img;
    const small = document.createElement('canvas');
    small.width = Math.round(img.naturalWidth * k);
    small.height = Math.round(img.naturalHeight * k);
    small.getContext('2d')!.drawImage(img, 0, 0, small.width, small.height);
    return small;
  }

  /** A new size drops every loaded picture; the ones that are still needed load again at the new size. */
  setQuality(limit: number, rich: boolean): void {
    this.rich = rich;
    if (limit === this.limit) return;
    this.limit = limit;
    this.stop();
    this.face.material.uniforms.uMap!.value = null;
    const old = [...this.textures];
    this.textures.clear();
    for (const [url, ready] of old) {
      void ready.then((tex) => tex?.dispose());
      void this.load(url);
    }
  }

  async play(plan: ReactionPlan): Promise<void> {
    const ticket = ++this.ticket;
    const tex = await this.load(plan.url);
    if (!tex || ticket !== this.ticket) return;
    this.face.material.uniforms.uMap!.value = tex;
    this.rays.material.uniforms.uColor!.value = this.pool.material.uniforms.uColor!.value = new Color(MOODS[plan.mood].glow);
    this.plan = plan;
    this.t = 0;
    this.touched = 0;
    this.left = false;
  }

  stop(): void {
    this.ticket++;
    this.plan = null;
    for (const m of [this.face, this.twin, this.rays, this.pool]) m.visible = false;
  }

  update(dt: number, time: number, cam: PerspectiveCamera): void {
    const p = this.plan;
    if (!p) return;
    this.t += dt;
    const t = this.t;
    const hold = MOODS[p.mood].hold;
    const end = SETTLED + hold + EXIT;
    if (t >= end) return this.stop();

    let y = 0;
    let shift = 0;
    let roll = 0;
    let grow = 1;
    let squash = 0;
    let alpha = 1;
    let power = 1;
    let last = HOP;
    const at = new Vector3().copy(p.to);

    if (t < HOP) {
      const u = t / HOP;
      at.lerpVectors(p.from, p.to, 1 - (1 - u) ** 1.6);
      y = Math.sin(Math.PI * Math.min(1, u * 0.96 + 0.04)) * p.size * 0.95;
      grow = 0.12 + 0.88 * (1 - (1 - u) ** 2.4);
      roll = (1 - u) * (p.from.x < p.to.x ? 0.9 : -0.9);
      squash = -0.16 * Math.sin(Math.PI * u);
      power = 0;
    } else {
      for (const b of BOUNCES) {
        const u = (t - b.at) / b.dur;
        if (u >= 0 && u < 1) y = 4 * u * (1 - u) * b.high * p.size;
        if (t >= b.at) last = b.at;
      }
      if (t >= SETTLED) last = SETTLED;
      const calm = Math.min(1, Math.max(0, (t - SETTLED) / 0.2)) * Math.min(1, Math.max(0, (SETTLED + hold - t) / 0.15));
      const h = t - SETTLED;
      if (h > 0) {
        if (p.mood === 'win') {
          // Two springy jumps with a swagger.
          const beat = (h / 0.52) % 1;
          y = 4 * beat * (1 - beat) * 0.26 * p.size * calm;
          roll = Math.sin(h * Math.PI / 0.52) * 0.16 * calm;
          last = SETTLED + Math.floor(h / 0.52) * 0.52;
        } else if (p.mood === 'pain') {
          shift = Math.sin(h * 44) * 0.012 * p.size * calm;
          squash = (0.05 + 0.045 * Math.sin(h * 11)) * calm;
          roll = Math.sin(h * 5.5) * 0.045 * calm;
        } else {
          shift = Math.sin(h * 9.5) * 0.05 * p.size * Math.exp(-h * 0.9) * calm;
          roll = -Math.sin(h * 9.5 - 0.5) * 0.13 * Math.exp(-h * 0.9) * calm;
          squash = 0.03 * calm;
        }
      }
      const since = t - last;
      squash += 0.24 * Math.exp(-since * 10) * Math.cos(since * 24) * (last === HOP ? 1 : 0.5);
      power = Math.min(1, (t - HOP) / 0.16);
    }

    const out = (t - (SETTLED + hold)) / EXIT;
    if (out > 0) {
      // Crouch, then leap away and vanish at the top.
      const up = Math.max(0, (out - 0.32) / 0.68);
      squash += 0.2 * Math.sin(Math.min(1, out / 0.32) * Math.PI);
      y += up * p.size * 0.55;
      grow = 1 - up ** 2.2;
      alpha = 1 - up ** 4;
      power = 1 - Math.min(1, out * 1.3);
      if (!this.left && out > 0.72) {
        this.left = true;
        p.onLeave();
      }
    }
    const touches = t < HOP ? 0 : t < BOUNCES[1]!.at ? 1 : t < SETTLED ? 2 : 3;
    if (touches > this.touched) p.onTouch((this.touched = touches) - 1);

    const [sx, sy] = [p.size * grow * (1 + squash * 0.62), p.size * grow * (1 - squash)];
    const right = new Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    at.y = Math.max(0, y) + 0.004;
    at.addScaledVector(right, shift);
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll);
    this.face.position.copy(at);
    this.face.quaternion.copy(cam.quaternion).multiply(turn);
    this.face.scale.set(sx, sy, 1);
    this.twin.position.copy(at).setY(-0.004 + Math.max(0, y));
    this.twin.quaternion.copy(cam.quaternion).invert().multiply(turn);
    this.twin.scale.copy(this.face.scale);
    this.face.material.uniforms.uAlpha!.value = alpha;
    this.face.material.uniforms.uBias!.value = p.size * 0.3;

    const middle = new Vector3(0, 0.33 * sy, 0).applyQuaternion(cam.quaternion);
    this.rays.position.copy(at).add(middle);
    this.rays.quaternion.copy(cam.quaternion);
    this.rays.scale.setScalar(p.size * 2.5 * (0.7 + 0.3 * power));
    this.rays.material.uniforms.uPower!.value = power * (0.92 + 0.08 * Math.sin(time * 5)) * glow.uGlowK.value;
    this.rays.material.uniforms.uTime!.value = time;
    this.rays.material.uniforms.uBias!.value = p.size * 0.02;

    this.pool.position.set(p.to.x, 0.012, p.to.z);
    this.pool.scale.set(p.size * 3.2, 1, p.size * 3.2);
    this.pool.material.uniforms.uPower!.value = power * glow.uGlowK.value;
    this.pool.material.uniforms.uRing!.value = t < HOP ? 2 : (t - HOP) / 0.6;
    this.pool.material.uniforms.uShade!.value = t < HOP ? 0 : (0.42 * alpha * grow) / (1 + (Math.max(0, y) / p.size) * 3);
    for (const m of [this.face, this.twin, this.pool]) m.visible = true;
    this.rays.visible = this.rich;
  }
}
