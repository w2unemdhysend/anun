import { BackSide, CustomBlending, FrontSide, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, ShaderMaterial, SrcAlphaFactor, SRGBColorSpace, Texture, Vector2, Vector3, ZeroFactor, type Scene, type WebGLRenderer } from 'three';
import type { Landing } from './landing';
import { COVER, light, UNFILM } from './light';

/**
 * Stickers that players throw at one another. A sticker is a piece of paper with a white edge: it sails over from the
 * portrait, rocks on the table, lies there to be read, and peels, rolls or hops away. There are only ever a few of them.
 */

/** Seconds in the air, on the table, and for the way out. */
export const FLY = 1.3;
export const REST = 5.6;
export const LEAVE = 1.5;
/** peel: a corner comes up and the paper is pulled off. roll: it winds itself up and rolls away. hop: a somersault, and it is gone. */
export const EXITS = ['peel', 'roll', 'hop'] as const;
export type Exit = (typeof EXITS)[number];

export interface Pose {
  /** Share of the way from the portrait to its place. */
  way: number;
  /** How far its middle is over the table, in sizes of the sticker. */
  high: number;
  /** Turned about its own upright line, about its level line, and on the table. In radians. */
  lean: number;
  tilt: number;
  turn: number;
  grow: number;
  /** How much of the paper has come off the table, 0..1. */
  curl: number;
  /** Moves away to the side, in sizes. */
  off: number;
  fade: number;
}

const TAU = Math.PI * 2;
const clamp = (x: number): number => Math.min(1, Math.max(0, x));
const soft = (x: number): number => clamp(x) ** 2 * (3 - 2 * clamp(x));
/** The lean with which it comes down. The rocking starts from there. */
const TOUCH = 0.42;
const ROCK = 0.68;
/** Its far edge stays up a little, so the picture faces whoever sits at the screen. */
const PROP = 0.17;

/** Where the paper is after `t` seconds, when it has to leave at `end`. */
export function pose(t: number, end: number, exit: Exit, calm: boolean): Pose {
  const k = calm ? 0.32 : 1;
  const p: Pose = { way: 1, high: 0, lean: 0, tilt: 0, turn: 0, grow: 1, curl: 0, off: 0, fade: 1 };
  if (t < FLY) {
    const u = t / FLY;
    p.way = 1 - (1 - u) ** 2.1;
    // Like a leaf: it swings from side to side, and the swings end exactly in the lean of the touch-down.
    const swing = Math.cos((1 - u) * TAU * 1.35) * (0.45 + 0.55 * u);
    p.lean = TOUCH * k * swing;
    p.tilt = PROP * soft(u) + 0.24 * k * Math.sin((1 - u) * TAU * 1.35) * (1 - u * 0.4);
    p.turn = (1 - soft(u)) * 0.7 * k;
    p.grow = 0.34 + 0.66 * soft(u * 1.25);
    p.high = Math.sin(Math.PI * u ** 0.8) * (calm ? 0.28 : 0.7);
    p.fade = soft(u * 6);
  } else {
    const s = t - FLY;
    const beat = Math.exp(-s * 1.55);
    p.lean = TOUCH * k * beat * Math.cos((s / ROCK) * TAU) + 0.055 * k * (1 - beat) * Math.sin((s / 2.3) * TAU);
    p.tilt = PROP - 0.2 * k * beat * Math.sin((s / ROCK) * TAU) + 0.03 * k * (1 - beat) * Math.sin((s / 3.1) * TAU);
  }
  const u = clamp((t - end) / LEAVE);
  if (u > 0) {
    const still = 1 - soft(u * 4);
    p.lean *= still;
    p.tilt *= still;
    if (calm) {
      p.curl = 0.34 * soft(u * 1.2);
      p.fade *= 1 - soft((u - 0.45) / 0.55);
    } else if (exit === 'peel') {
      // First only the corner, which hesitates, then all of it in one go.
      p.curl = 0.3 * soft(u / 0.3) + 0.7 * soft((u - 0.36) / 0.48);
      const go = soft((u - 0.5) / 0.5);
      p.high += go * 1.1;
      p.off = go * 0.9;
      p.turn = go * 0.8;
      p.grow = 1 - 0.55 * go;
      p.fade *= 1 - soft((u - 0.74) / 0.26);
    } else if (exit === 'roll') {
      p.curl = soft(u / 0.55);
      const go = clamp((u - 0.42) / 0.58) ** 2;
      p.off = go * 2.6;
      p.fade *= 1 - soft((u - 0.76) / 0.24);
    } else {
      // Down on its knees, up, once over, and nothing is left at the top.
      const up = clamp((u - 0.24) / 0.76);
      p.grow = 1 + 0.09 * Math.sin(clamp(u / 0.3) * Math.PI) - up ** 2.4;
      p.high += Math.sin((up * Math.PI) / 2) * 1.35;
      p.tilt += soft(up) * TAU;
      p.fade *= 1 - soft((up - 0.74) / 0.26);
    }
  }
  // It turns about its lower edge, not through the table.
  p.high += ((Math.abs(Math.sin(p.lean)) + Math.abs(Math.sin(p.tilt))) / 2) * Math.max(0, p.grow);
  return p;
}

/* ---------------------------------------------------------------- paper */

/** The paper bends round a roller that lies across it at `uCrease` and moves on: what it has passed is wound up or folded back. */
const BEND = /* glsl */ `
uniform vec2 uDir; uniform float uCrease, uRadius, uWind;
vec3 bend(vec2 at, out vec3 n) {
  vec3 p = vec3(at, 0.0);
  n = vec3(0.0, 0.0, 1.0);
  float s = dot(at, uDir), over = uCrease - s;
  if (over > 0.0) {
    float a = min(over / uRadius, uWind), rest = over - a * uRadius;
    p.xy += uDir * (uCrease - sin(a) * uRadius - cos(a) * rest - s);
    p.z = (1.0 - cos(a)) * uRadius + sin(a) * rest;
    n = vec3(uDir * sin(a), cos(a));
  }
  return p;
}`;
const VERT = /* glsl */ `varying vec2 vUv; varying vec3 vN, vAt; ${BEND}
void main() {
  vUv = uv;
  vec3 n, p = bend(position.xy, n);
  vec4 at = modelMatrix * vec4(p, 1.0);
  vAt = at.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
/** Print in front, plain paper behind. A little sheen runs over it whenever it tips. */
const FRAG = /* glsl */ `varying vec2 vUv; varying vec3 vN, vAt; uniform sampler2D uMap; uniform float uFade, uFilm; ${UNFILM}
void main() {
  gl_FragColor = texture2D(uMap, vUv);
  vec3 n = normalize(vN);
  #ifdef BACK
  n = -n;
  gl_FragColor.rgb = vec3(0.83, 0.79, 0.72);
  #endif
  float day = clamp(0.5 + 0.56 * dot(n, normalize(vec3(-0.3, 1.0, 0.25))), 0.42, 1.0);
  vec3 look = normalize(cameraPosition - vAt);
  float sheen = pow(max(dot(n, normalize(look + normalize(vec3(0.5, 0.75, -0.5)))), 0.0), 70.0);
  gl_FragColor.rgb = min(gl_FragColor.rgb * day + sheen * 0.11, 1.0);
  if (uFilm > 0.5) gl_FragColor.rgb = unfilm(gl_FragColor.rgb);
  gl_FragColor.a *= uFade;
  if (gl_FragColor.a < 0.004) discard;
  #include <colorspace_fragment>
}`;
const SHADE_VERT = /* glsl */ `varying vec2 vUv, vP; void main() { vUv = uv; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
/** Its shadow is the picture itself, out of focus: the higher the paper, the softer. */
const SHADE = /* glsl */ `varying vec2 vUv, vP; uniform sampler2D uMap; uniform vec2 uDir; uniform float uCrease, uBlur, uPower, uFilm; ${COVER}
void main() {
  float a = texture2D(uMap, vUv, uBlur).a * smoothstep(uCrease - 0.12, uCrease + 0.03, dot(vP, uDir));
  // Out of focus it reaches past the sheet: let it run out before the rim.
  vec2 rim = min(vUv, 1.0 - vUv);
  a *= smoothstep(0.0, 0.14, min(rim.x, rim.y));
  gl_FragColor = vec4(0.0, 0.0, 0.0, cover(a * uPower));
}`;

/** Paper around the picture, in shares of its size. */
const EDGE = 0.05;
/** Room around the picture for the edge, and for the shadow to fade out in. */
const PAD = 0.1;

const canvas = (side: number, read = false): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const el = document.createElement('canvas');
  el.width = el.height = side;
  return [el, el.getContext('2d', { willReadFrequently: read })!];
};
/** Where the paper goes: so many copies of the picture, moved this far in all directions. Whole discs, so a tear or a crumb gets paper, too. */
const STAMPS = [[1, 28], [0.6, 14]].flatMap(([far, n]) => Array.from({ length: n! }, (_, i) => [Math.cos((i / n!) * TAU) * far!, Math.sin((i / n!) * TAU) * far!] as const));
/** Side of the small copy in which the outline is looked for. */
const GLANCE = 96;
/** Side of the sheet the paper is cut from. */
const PAPER = 144;

/** Cuts a picture out along its outline and leaves a white edge, as a real sticker has. Every one fills its sheet, whatever its own margins are. */
export function cut(img: HTMLImageElement, side: number): HTMLCanvasElement {
  const long = Math.max(img.naturalWidth, img.naturalHeight);
  const [w, h] = [img.naturalWidth / long, img.naturalHeight / long];
  const [, g] = canvas(GLANCE, true);
  g.drawImage(img, 0, 0, w * GLANCE, h * GLANCE);
  const glance = g.getImageData(0, 0, GLANCE, GLANCE);
  const solid = harden(glance.data);
  const box = boxOf(glance.data, GLANCE);
  const share = Math.max(box.w, box.h) / GLANCE;
  /** The whole picture, moved and scaled so that what is solid fills a sheet of this size. */
  const fit = (to: number): [number, number, number, number] => {
    const k = (to * (1 - 2 * PAD)) / share;
    return [to / 2 - ((box.x + box.w / 2) / GLANCE) * k, to / 2 - ((box.y + box.h / 2) / GLANCE) * k, w * k, h * k];
  };

  // The paper has no detail, so it is cut small and laid out large.
  const [firm, f] = canvas(PAPER, true);
  f.drawImage(img, ...fit(PAPER));
  if (solid) {
    const px = f.getImageData(0, 0, PAPER, PAPER);
    harden(px.data);
    f.putImageData(px, 0, 0);
  }
  const [paper, p] = canvas(PAPER, true);
  for (const [x, y] of STAMPS) p.drawImage(firm, x * EDGE * PAPER, y * EDGE * PAPER);
  p.drawImage(firm, 0, 0);
  // Thin tears and whiskers leave lace behind: paper has a clean edge.
  const px = p.getImageData(0, 0, PAPER, PAPER);
  for (let i = 0; i < px.data.length; i += 4) {
    px.data[i] = 255;
    px.data[i + 1] = 253;
    px.data[i + 2] = 248;
    px.data[i + 3] = (px.data[i + 3]! - 50) * 2.6;
  }
  p.putImageData(px, 0, 0);

  const [out, c] = canvas(side);
  c.imageSmoothingQuality = 'high';
  c.drawImage(paper, 0, 0, side, side);
  c.globalCompositeOperation = 'source-atop';
  c.drawImage(img, ...fit(side));
  return out;
}

/** The smallest box around everything that can be seen in a square picture. */
export function boxOf(rgba: Uint8ClampedArray, side: number): { x: number; y: number; w: number; h: number } {
  let [x0, y0, x1, y1] = [side, side, -1, -1];
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      if (rgba[(y * side + x) * 4 + 3]! < 40) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  return x1 < 0 ? { x: 0, y: 0, w: side, h: side } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Leaves only what is solid: the soft shadow painted under every Bluemoji is not part of the outline.
 * False, and nothing is changed, for a picture that is see-through for the most part.
 */
export function harden(rgba: Uint8ClampedArray): boolean {
  let seen = 0;
  let solid = 0;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i]! > 24) seen++;
    if (rgba[i]! > 190) solid++;
  }
  if (solid < seen * 0.45) return false;
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = (rgba[i]! - 150) * 3.2;
  return true;
}

export interface Throw {
  seat: number;
  url: string;
  from: Vector3;
  to: Vector3;
  /** Its width on the table, and the place it takes on the screen. */
  size: number;
  spot: Landing;
  /** Nothing stands on this ground, but it is not even: the sticker lies over whatever is there. */
  over: boolean;
  onLand?: () => void;
  onLeave?: () => void;
}
interface Item {
  plan: Throw;
  t: number;
  end: number;
  exit: Exit;
  landed: boolean;
  left: boolean;
  /** Told to go, if only as soon as it has come down: its place is free. */
  sent: boolean;
  /** Turned a little, as nobody puts a sticker down straight. */
  skew: number;
  parts: Mesh<PlaneGeometry, ShaderMaterial>[];
  uniforms: Record<string, { value: unknown }>;
}

const [X, Y] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0)];
const FLAT = new Quaternion().setFromAxisAngle(X, -Math.PI / 2);
/** Pictures that stay on the GPU for the next throw. */
const KEEP = 16;

export class Stickers {
  calm = false;
  private readonly sheet = new PlaneGeometry(1, 1, 22, 22);
  private readonly items: Item[] = [];
  private readonly textures = new Map<string, Promise<Texture | null>>();
  private most = 6;
  private side = 256;
  private count = 0;
  private ticket = 0;

  constructor(
    private readonly scene: Scene,
    private readonly renderer: WebGLRenderer,
  ) {}

  /** Those that are to stay for now. */
  private get here(): Item[] {
    return this.items.filter((i) => !i.sent && i.t < i.end);
  }
  /** The places that are taken at the moment. */
  get lying(): Landing[] {
    return this.here.map((i) => i.plan.spot);
  }

  /** How many may lie on the table at once, and how sharp they are. */
  setRoom(most: number, side: number): void {
    this.most = most;
    while (this.here.length > most) this.dismiss();
    if (side === this.side) return;
    this.side = side;
    for (const url of [...this.textures.keys()]) this.forget(url);
  }

  /** Sends one away before its time: the one of this seat, or the oldest. False when there is none. */
  dismiss(seat?: number): boolean {
    const item = this.here.find((i) => seat === undefined || i.plan.seat === seat);
    if (!item) return false;
    item.sent = true;
    item.end = Math.max(item.t, FLY + 0.05);
    return true;
  }

  put(plan: Throw): void {
    this.dismiss(plan.seat);
    while (this.here.length >= this.most && this.dismiss());
    const uniforms = { uMap: { value: null as Texture | null }, uFade: { value: 1 }, uFilm: light.uFilm, uDir: { value: new Vector2(1, 0) }, uCrease: { value: -9 }, uRadius: { value: 0.2 }, uWind: { value: Math.PI }, uBlur: { value: 3 }, uPower: { value: 0 } };
    const face = (back: boolean): ShaderMaterial =>
      new ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, uniforms, defines: back ? { BACK: '' } : {}, side: back ? BackSide : FrontSide,
        // Print leaves no alpha behind on the picture, so it never glows (see film.ts).
        transparent: true, depthWrite: false, depthTest: !plan.over, blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
      });
    const shade = new ShaderMaterial({ vertexShader: SHADE_VERT, fragmentShader: SHADE, uniforms, transparent: true, depthWrite: false, depthTest: !plan.over, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
    const parts = [shade, face(false), face(true)].map((material, i) => {
      const mesh = new Mesh(this.sheet, material);
      mesh.renderOrder = 12 + i;
      mesh.frustumCulled = false;
      mesh.visible = false;
      return mesh;
    });
    const n = this.count++;
    const item: Item = { plan, t: 0, end: FLY + REST, exit: EXITS[n % EXITS.length]!, landed: false, left: false, sent: false, skew: (n % 2 ? 1 : -1) * (0.08 + 0.1 * Math.random()), parts, uniforms };
    this.items.push(item);
    const ticket = this.ticket;
    void this.load(plan.url).then((tex) => {
      if (ticket !== this.ticket) return;
      if (!tex) return this.drop(item);
      uniforms.uMap.value = tex;
      this.scene.add(...parts);
    });
  }

  private load(url: string): Promise<Texture | null> {
    let ready = this.textures.get(url);
    if (ready) this.textures.delete(url);
    else {
      const img = new Image();
      img.src = url;
      ready = img.decode().then(
        () => {
          const tex = new Texture(cut(img, this.side));
          tex.colorSpace = SRGBColorSpace;
          tex.anisotropy = 4;
          tex.needsUpdate = true;
          this.renderer.initTexture(tex);
          return tex;
        },
        () => null,
      );
    }
    // The one used last is at the end; the first ones go when there are too many.
    this.textures.set(url, ready);
    for (const old of [...this.textures.keys()].slice(0, -KEEP)) if (!this.items.some((i) => i.plan.url === old)) this.forget(old);
    return ready;
  }
  private forget(url: string): void {
    const gone = this.textures.get(url);
    this.textures.delete(url);
    void gone?.then((tex) => tex?.dispose());
  }

  private drop(item: Item): void {
    const i = this.items.indexOf(item);
    if (i >= 0) this.items.splice(i, 1);
    for (const m of item.parts) {
      m.removeFromParent();
      m.material.dispose();
    }
  }

  clear(): void {
    this.ticket++;
    for (const item of [...this.items]) this.drop(item);
  }

  update(dt: number): void {
    for (const item of [...this.items]) {
      const { plan, uniforms: u, parts } = item;
      if (!u.uMap!.value) continue;
      item.t += dt;
      if (item.t >= item.end + LEAVE) {
        this.drop(item);
        continue;
      }
      if (!item.landed && item.t >= FLY) {
        item.landed = true;
        plan.onLand?.();
      }
      if (!item.left && item.t >= item.end) {
        item.left = true;
        plan.onLeave?.();
      }
      const p = pose(item.t, item.end, item.exit, this.calm);
      const away = plan.from.x <= plan.to.x ? 1 : -1;
      const at = new Vector3().lerpVectors(plan.from, plan.to, p.way);
      at.x += away * p.off * plan.size;
      const turn = new Quaternion().setFromAxisAngle(Y, item.skew + p.turn * away);
      const size = plan.size * Math.max(0.001, p.grow);
      const roll = item.exit === 'roll' && !this.calm;
      (u.uDir!.value as Vector2).set(roll ? away : 0.74 * away, roll ? 0 : 0.67);
      // From just outside the picture to just past its other end.
      u.uCrease!.value = p.curl > 0 ? -0.62 + p.curl * (roll ? 1.0 : 1.24) : -9;
      u.uRadius!.value = roll ? 0.085 : 0.17;
      u.uWind!.value = roll ? 40 : Math.PI * 0.94;
      u.uFade!.value = p.fade;
      u.uBlur!.value = 2.2 + Math.min(3, p.high * 3.2);
      u.uPower!.value = (0.5 * p.fade) / (1 + p.high * 1.7);
      const [shade, ...faces] = parts;
      shade!.position.set(at.x + p.high * plan.size * 0.16, 0.012, at.z + (0.025 + p.high * 0.2) * plan.size);
      shade!.quaternion.copy(turn).multiply(FLAT);
      shade!.scale.setScalar(size * 1.05);
      for (const m of faces) {
        m.position.copy(at).setY(0.02 + p.high * plan.size);
        m.quaternion.copy(turn).multiply(FLAT).multiply(SWAY.setFromAxisAngle(Y, p.lean)).multiply(SWAY.setFromAxisAngle(X, p.tilt));
        m.scale.setScalar(size);
      }
      for (const m of parts) m.visible = true;
    }
  }
}
const SWAY = new Quaternion();
