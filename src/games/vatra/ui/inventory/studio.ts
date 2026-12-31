import { BufferGeometry, ClampToEdgeWrapping, DataArrayTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, Object3D, PerspectiveCamera, RepeatWrapping, RGBAFormat, Scene, Vector2, Vector3, Vector4 } from 'three';
import { mainOf } from '../../art/gearMeshes';
import type { Hero } from '../../realm/types';
import { TONE } from '../../rendering/pbrMaterials';
import type { Extras } from '../../rendering/pipeline';
import { Cast, type Put } from '../../stage/cast';
import { Heroes } from '../../stage/heroes';
import type { Arm } from '../../stage/arms';
import type { Darkroom, Stage } from '../../stage/stage';
import { corners } from '../../view/batch';

/**
 * One hero on a pedestal, drawn in the place of the world while the page of the bag is open. It is the hero of the realm with everything
 * they wear, their own meshes and their own shaders: only the numbers every shader reads are other ones for the length of one picture.
 * So nothing has to be fetched or translated when the page opens, and one body costs less than the world it stands in for.
 */

/** Where the hero stands on the page, in shares of the picture: the middle, and how wide and high there is room. */
export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Sitter {
  h: Hero;
  level: number;
  loop: number;
}

/** Metres that have to fit in: from under the slab to over the longest staff, and to both sides. */
const [LOW, HIGH, WIDE] = [-0.6, 2.44, 1.9];
/** How far away the eye is. From nearer the feet are seen from above, from farther it is a stamp. */
const AWAY = 6.4;
const EYE = 1.32;
/** Where the horizon lies in the picture of the hall, from its foot. */
const HORIZON = 0.466;
/** The upper face of the slab, and how high it is by itself. */
const TOP = 0;
const SLAB = 0.42;
/** Radians in a second for a stick that is pushed all the way, and how fast a turn runs out. */
const SPIN = 3.2;
const TIRES = 5;
/** Lamps, by what they do: the one with the shadow, the edges left and right, what fills the dark, cold light through the broken vault. */
const LAMPS: readonly (readonly [x: number, y: number, z: number, reach: number, r: number, g: number, b: number])[] = [
  [-2.1, 4.3, 3.1, 14, 3.1, 2.72, 2.2],
  [2.5, 2.1, -1.9, 9, 7.2, 3.2, 1.05],
  [-2.7, 2.3, -1.7, 9, 3.6, 2.1, 1.1],
  [1.9, 1.2, 3.4, 9, 0.62, 0.7, 0.92],
  [0.2, 4.6, -1.7, 9, 2.1, 2.6, 3.5],
];

const BACK = {
  vertex: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.99999, 1.0); }',
  fragment: `${TONE}
uniform sampler2D uHall;
uniform vec4 uWhere, uHow;
uniform float uTime;
varying vec2 vAt;
float speck(vec2 p, float at) {
  vec2 i = floor(p), f = fract(p) - 0.5;
  vec3 d = fract(sin(vec3(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)), dot(i, vec2(419.2, 371.9)))) * 43758.5453);
  vec2 q = f - (d.xy - 0.5) * 0.7 - 0.12 * vec2(sin(at * (0.4 + d.z) + d.x * 6.3), cos(at * (0.3 + d.x) + d.y * 6.3));
  return smoothstep(0.055, 0.0, length(q)) * step(0.72, d.z) * (0.5 + 0.5 * sin(at * 0.7 + d.y * 40.0));
}
void main() {
  // The hall belongs to the hero: its middle and its horizon stand where they stand.
  vec2 q = vAt - uWhere.xy, uv = vec2(0.5, ${HORIZON}) + q * uWhere.zw;
  vec3 c = pow(texture2D(uHall, vec2(clamp(uv.x, 0.002, 0.998), 1.0 - clamp(uv.y, 0.002, 0.998))).rgb, vec3(2.2));
  float side = abs(uv.x - 0.5) * 2.0;
  c *= mix(0.5, 0.2, smoothstep(0.2, 1.0, side)) * smoothstep(1.5, 0.9, side);
  c *= mix(vec3(0.82, 0.9, 1.06), vec3(1.0), smoothstep(0.0, 0.6, dot(c, vec3(2.4))));
  c *= smoothstep(1.12, 0.62, uv.y) * smoothstep(-0.25, 0.3, uv.y);
  // The slab lies on the ground: around it is light, right under it there is none.
  vec2 g = (vAt - vec2(uWhere.x, uHow.x)) / uHow.yz;
  float r = length(g);
  c += vec3(0.105, 0.075, 0.046) * exp(-r * r * 0.55) * step(vAt.y, uWhere.y);
  c *= 1.0 - 0.7 * smoothstep(1.22, 0.7, r);
  vec2 m = q * vec2(uHow.w, 1.0);
  c += vec3(1.0, 0.62, 0.3) * (speck(m * 5.0 + vec2(0.0, -uTime * 0.05), uTime) * 0.16 + speck(m * 9.0 + vec2(3.7, -uTime * 0.035), uTime) * 0.07) * smoothstep(1.3, 0.2, length(m));
  #ifdef DIRECT
  gl_FragColor = vec4(tone(c), 1.0);
  #else
  gl_FragColor = vec4(c, 0.0);
  #endif
}`,
};

const NOTHING = new Object3D();
const { cos, sin, PI, max, exp, atan } = Math;

/** What metal mirrors here: a dark hall with a tall soft window on one side, two fires and the cold gap in its vault. */
function mirrors(): { map: DataArrayTexture; levels: number } {
  const [w, h] = [64, 32];
  const data = new Uint16Array(w * h * 4);
  const spots: readonly (readonly [x: number, y: number, z: number, wide: number, r: number, g: number, b: number])[] = [
    [-0.62, 0.5, 0.75, 0.34, 2.6, 2.3, 1.9], [-0.95, 0.15, 0.35, 0.22, 1.1, 0.95, 0.8], [0.85, 0.18, -0.5, 0.2, 7, 3.1, 0.9], [-0.9, 0.2, -0.5, 0.16, 5, 2.3, 0.8], [0.1, 0.95, -0.4, 0.34, 1.6, 2.1, 2.9], [0.7, 0.05, 0.75, 0.3, 0.34, 0.4, 0.55],
  ];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [a, b] = [((x + 0.5) / w - 0.5) * 2 * PI, ((y + 0.5) / h - 0.5) * PI];
      const v = [cos(b) * cos(a), sin(b), cos(b) * sin(a)] as const;
      const up = v[1] * 0.5 + 0.5;
      const c = [0.05 + 0.05 * up, 0.046 + 0.055 * up, 0.045 + 0.07 * up];
      for (const [sx, sy, sz, wide, ...hue] of spots) {
        const n = Math.hypot(sx, sy, sz);
        const k = exp(((v[0] * sx + v[1] * sy + v[2] * sz) / n - 1) / (wide * wide));
        for (let i = 0; i < 3; i++) c[i]! += hue[i]! * k;
      }
      for (let i = 0; i < 4; i++) data[(y * w + x) * 4 + i] = DataUtils.toHalfFloat(i < 3 ? c[i]! : 1);
    }
  const map = new DataArrayTexture(data, w, h, 1);
  [map.type, map.format, map.minFilter, map.magFilter, map.generateMipmaps, map.wrapS, map.wrapT] = [HalfFloatType, RGBAFormat, LinearMipmapLinearFilter, LinearFilter, true, RepeatWrapping, ClampToEdgeWrapping];
  map.needsUpdate = true;
  return { map, levels: 5 };
}
/** No lamps of any place. */
function unlit(): DataArrayTexture {
  const map = new DataArrayTexture(new Uint16Array(4 * 3), 1, 1, 3);
  [map.type, map.format, map.minFilter, map.magFilter] = [HalfFloatType, RGBAFormat, NearestFilter, NearestFilter];
  map.needsUpdate = true;
  return map;
}

/** The same kind of number with nothing in it. Pictures stay. */
function none(v: unknown): unknown {
  if (typeof v === 'number') return 0;
  if (Array.isArray(v)) return v.map(none);
  if (v instanceof Vector2 || v instanceof Vector3 || v instanceof Vector4) return v.clone().multiplyScalar(0);
  if (v instanceof Matrix4) return new Matrix4();
  return v;
}

export class Studio {
  /** Radians the hero is turned from looking at the eye. */
  yaw = 0.42;
  private spin = 0;
  private clock = 0;
  private readonly cast = new Cast();
  private readonly heroes = new Heroes();
  private readonly scene = new Scene();
  private readonly shades = new Scene();
  private readonly camera = new PerspectiveCamera(26, 1, 0.5, 40);
  private readonly lamp = new PerspectiveCamera(46, 1, 1.4, 9);
  private readonly own = new Map<string, unknown>();
  private readonly held = new Map<string, unknown>();
  private readonly back: Mesh<BufferGeometry>;
  private readonly where = new Vector4(0, 0, 0.5, 0.5);
  private readonly how = new Vector4(-0.7, 0.4, 0.1, 1);
  private readonly hall = { value: null as unknown };
  private readonly extras: Extras = { glow: 1, wound: 0, bends: null, air: 0, blow: 0, grain: 1, edges: 0.5 };
  private readonly asked = new Set<string>();
  private readonly made: { dispose(): void }[] = [];
  /** Whoever sits, as the figure is told: standing still, whatever they do in the realm. */
  private readonly model = new Map<number, Hero>();
  gone = false;
  /** Slab and hall are here and translated. */
  readonly ready: Promise<unknown>;

  constructor(readonly stage: Stage) {
    const { cast } = this;
    cast.has = (kind) => stage.joints(kind);
    cast.wear = (h) => (h.dress ? stage.wear(h.id, h.cls, h.dress) : 0);
    cast.wind = (_x, _z, out) => void ([out.x, out.z] = [sin(this.clock * 0.5) * 0.5, cos(this.clock * 0.37) * 0.4]);
    const mat = stage.paint.bare(BACK, { uHall: this.hall as never, uWhere: { value: this.where }, uHow: { value: this.how } }, { depthTest: false, depthWrite: false });
    this.back = new Mesh(corners(new BufferGeometry(), -1), mat);
    this.back.frustumCulled = false;
    this.back.renderOrder = -9;
    this.scene.add(this.back);
    this.made.push(this.back.geometry, { dispose: () => stage.paint.drop(mat) });
    this.numbers();
    this.ready = Promise.all([
      stage.ready(this.back, NOTHING),
      stage.store.once('sitting', () => stage.store.picture(`${import.meta.env.BASE_URL}vatra/bag/hall${stage.grade.small ? '-s' : ''}.webp`, false)).then((map) => (this.hall.value = map), () => {}),
      stage.need('pedestal', 20).catch(() => {}),
    ]);
  }

  /** Everything the shaders read, as it is here. What a place has more of than is written here is simply not there. */
  private numbers(): void {
    const { shared, grade } = this.stage;
    for (const [k, u] of Object.entries(shared)) if (!(u.value as { isTexture?: boolean } | null)?.isTexture && u.value !== null) this.own.set(k, none(u.value));
    const ways = unlit();
    this.made.push(ways);
    const v = (x: number, y: number, z: number) => [new Vector3(x, y, z), new Vector3(x, y, z)];
    const mine: Record<string, unknown> = {
      uWays: ways, uField: new Vector4(1, 1, 1, 1), uAir: new Vector4(90, 1, 0, 0), uSky: v(0.1, 0.12, 0.16), uEarth: v(0.055, 0.042, 0.032), uSide: v(0.062, 0.058, 0.06), uSunWay: v(0, 1, 0), uGlareWay: new Vector3(0, 1, 0), uWellWay: new Vector3(0, 1, 0), uSunAt: new Vector3(0, 1, 0),
      uShadeK: new Vector2(1, 0), uShadeS: new Vector2(0.0042, 0.0009), uShadeR: grade.fires ? 0.5 : 1, uExpose: 1.12, uGain: new Vector3(1, 1, 1), uColour: 1, uSeen: 0.3, uCrisp: shared.uCrisp!.value, uHatch: shared.uHatch!.value, uMistAt: new Vector2(0, 1), uBeams: new Vector3(1, 1, 1), uReliefK: new Vector4(1, 1, 0.5, 0), uSafe: new Vector4(0, 0, 9, 0),
    };
    if (grade.detail > 1) {
      const { map, levels } = mirrors();
      this.made.push(map);
      mine.uEnv = map;
      mine.uEnvK = new Vector4(0, 0, levels, 1);
    }
    for (const [k, q] of Object.entries(mine)) if (k in shared) this.own.set(k, q);
    const [at, hue] = [this.own.get('uLampAt'), this.own.get('uLampC')] as [Vector4[], Vector4[]];
    LAMPS.slice(0, at.length).forEach(([x, y, z, reach, r, g, b], i) => {
      at[i]!.set(x, y, z, reach);
      hue[i]!.set(r, g, b, 0);
    });
  }
  private read<T>(name: string): T {
    return this.own.get(name) as T;
  }

  /** Turned by a hand that holds: radians, at once. */
  push(by: number): void {
    this.yaw += by;
    this.spin = 0;
  }
  /** Let go in a swing: radians in a second. It runs out by itself. */
  fling(speed: number): void {
    this.spin = speed;
  }
  /** A stick that is held, -1 to 1. */
  lean(x: number, dt: number): void {
    this.yaw += x * SPIN * dt;
    this.spin = 0;
  }
  hold(): void {
    this.spin = 0;
  }

  private still(o: Hero): Hero {
    let h = this.model.get(o.id);
    if (!h) {
      h = { ...o, m: { ...o.m, act: null, climb: null, plunge: null, finish: null, air: 0, roll: 0, dash: 0, slide: 0, flat: 0, dx: 0, dz: 0, kx: 0, kz: 0 }, weave: [], x: 0, y: TOP, z: 0, ox: 0, oy: TOP, oz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, grounded: true, thrown: 0, stun: 0, down: 0, gone: false, sprinting: false, gift: 0, shield: 0, swift: 0, hold: 0, ray: 0, raise: 0 };
      this.model.set(o.id, h);
    }
    [h.cls, h.dress, h.path, h.hp, h.max] = [o.cls, o.dress, o.path, 1, 1];
    return h;
  }
  private readonly put: Put = (kind, joints, x, y, z, turn, how, hue, size = 1, more, blow) => this.room!.bodies.put(this.read<Vector3>('uEye'), kind, joints, x, y, z, turn, how, hue, size, more, blow);
  private room: Darkroom | null = null;

  /** One picture. `slow`: Eye-Comfort, nothing moves but the breath. */
  draw(who: Sitter, at: Frame, dt: number, slow = false, wound = 0): void {
    this.clock += dt;
    if (this.spin) {
      this.yaw += this.spin * dt;
      this.spin *= exp(-TIRES * dt);
      if (Math.abs(this.spin) < 0.02) this.spin = 0;
    }
    const { stage, cast, camera } = this;
    const h = this.still(who.h);
    h.yaw = PI / 2 - this.yaw;
    h.aim = { x: cos(h.yaw) * 9, y: 1.4, z: sin(h.yaw) * 9 };
    const arm = mainOf(h.cls, h.dress, h.path, who.level, who.loop) as Arm;
    if (!this.asked.has(arm)) {
      this.asked.add(arm);
      stage.need(arm, h.cls === 'weaver' ? 8 : 4).catch(() => this.asked.delete(arm));
    }

    // The room on the page decides how near the eye is, and the picture is moved sideways so that the hero stands in its middle.
    const wide = stage.wide;
    const [half, mid] = [(HIGH - LOW) / 2, (HIGH + LOW) / 2];
    const t = max(half / AWAY / max(0.05, at.h), WIDE / 2 / AWAY / wide / max(0.05, at.w));
    camera.aspect = wide;
    camera.fov = (atan(t) * 360) / PI;
    camera.position.set(0, EYE, AWAY);
    camera.lookAt(0, mid, 0);
    camera.updateProjectionMatrix();
    const [cx, cy] = [at.x * 2 - 1, 1 - at.y * 2];
    camera.projectionMatrix.elements[8] = -cx;
    camera.projectionMatrix.elements[9] = -cy;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    const ndc = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).project(camera);
    const horizon = ndc(0, EYE, -400).y;
    const [near, far, rim] = [ndc(0, TOP - 0.63, 1.5), ndc(0, TOP - 0.63, -1.5), ndc(1.5, TOP - 0.63, 0)];
    // The hall is as large as fits, however near the hero is.
    this.where.set(cx, horizon, 0.47 * Math.min(1, wide / 1.78), 0.47);
    this.how.set((near.y + far.y) / 2, max(0.02, rim.x - cx), max(0.01, (far.y - near.y) / 2), wide);

    stage.instead((room) => {
      this.room = room;
      this.read<Vector3>('uEye').copy(camera.position);
      this.read<Vector3>('uRight').setFromMatrixColumn(camera.matrixWorld, 0);
      this.read<Vector3>('uUp').setFromMatrixColumn(camera.matrixWorld, 1);
      this.own.set('uTime', this.clock);
      this.own.set('uWorld', this.clock);
      this.own.set('uHatch', stage.shared.uHatch!.value);
      cast.calm = slow;
      [cast.eye.x, cast.eye.y, cast.eye.z] = [0, 0, 0];
      cast.begin(slow ? dt * 0.6 : dt, null, 0);
      room.bodies.hides = 0;
      cast.hero(h, 1, slow ? dt * 0.6 : dt, this.put, false, this.heroes.dress(h), arm);
      cast.end();
      const eye = camera.position;
      room.bodies.put(eye, 'pedestal', {}, 0, TOP - SLAB * 1.5, 0, 0.2, FLAT, STONE, 1.5);
      room.bodies.end();

      const { shared } = stage;
      for (const [k, v] of this.own) {
        this.held.set(k, shared[k]!.value);
        shared[k]!.value = v;
      }
      try {
        this.dark(room);
        const x = this.extras;
        [x.glow, x.wound, x.grain, x.edges] = [stage.glow * 0.8, wound, stage.grade.grain * (slow ? 0.6 : 1.4), 0.35];
        this.borrow(this.scene, room.bodies.root);
        room.pipeline.render(this.scene, camera, x);
      } finally {
        for (const [k, v] of this.held) shared[k]!.value = v;
        this.held.clear();
      }
    });
  }
  /** It hangs in the scene of the world, and there it stays: this one only looks at it, too. */
  private borrow(scene: Scene, what: Object3D): void {
    if (!scene.children.includes(what)) scene.children.push(what);
  }
  /** The shadow the hero throws on the slab and on themselves. */
  private dark({ shadows, bodies }: Darkroom): void {
    const { map } = shadows;
    if (!map) return;
    const { renderer: r, grade } = this.stage;
    const l = this.lamp;
    const [x, y, z] = LAMPS[0]!;
    l.position.set(x, y, z);
    l.up.set(0, 1, 0);
    l.lookAt(0, 0.95, 0);
    l.updateMatrixWorld();
    this.read<Matrix4>('uShadeM').set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(l.projectionMatrix).multiply(l.matrixWorldInverse);
    this.borrow(this.shades, bodies.shades);
    const n = grade.fires ? grade.shadow / 2 : grade.shadow;
    map.viewport.set(0, 0, n, n);
    map.scissor.set(0, 0, n, n);
    map.scissorTest = grade.fires;
    r.setRenderTarget(map);
    r.clear();
    l.layers.enableAll();
    r.render(this.shades, l);
    shadows.again();
  }

  /** Forgets who stood here: the next time nobody comes flying from somewhere else. */
  leave(): void {
    this.spin = 0;
    this.model.clear();
    this.cast.empty();
  }
  dispose(): void {
    this.gone = true;
    this.made.forEach((q) => q.dispose());
  }
}
const FLAT = [0, 0, 0, 0] as const;
/** Darker than in the hall: it is there for whoever stands on it. */
const STONE = [0.72, 0.72, 0.74, 1] as const;
