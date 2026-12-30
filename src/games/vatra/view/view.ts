import {
  AddEquation, BufferGeometry, CustomBlending, DoubleSide, GreaterDepth, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, NoColorSpace, NormalBlending, OneFactor, OneMinusSrcAlphaFactor, OneMinusSrcColorFactor,
  OrthographicCamera, RepeatWrapping, Scene, ShaderMaterial, SRGBColorSpace, Texture, Vector3, Vector4, WebGLRenderer, type IUniform,
} from 'three';
import type { Tier } from '../../../perf/tiers';
import { FOE, KINDLE } from '../sim/data';
import { FOES, HALL, type ClassId, type Deed, type Foe, type FoeId, type Hero, type Sight, type Zone } from '../types';
import { Batch, corners } from './batch';
import { boxOf, COS, foeStep, heroStep, SHEETS, shine, sideOf, SIN, spanOf, strideOf, THINGS, type Kind } from './frames';
import { FIGURES, FLAMES, FLOOR, FRAME, MARKS, SHADES, SPARKS } from './shaders';
import { signs } from './signs';

/** The picture of the night. It only shows what it is told: no rules in here. */

interface Grade {
  lamps: number;
  /** Pictures at half the size. */
  half: boolean;
  /** Figures throw long shadows, their edges are soft, mist lies in the dark. */
  shades: boolean;
  fringe: boolean;
  mist: boolean;
  /** Sparks in the air at once, numbers over the dead, small flames. */
  sparks: number;
  numbers: number;
  licks: number;
}
const GRADES: Record<Tier, Grade> = {
  lite: { lamps: 4, half: true, shades: false, fringe: false, mist: false, sparks: 90, numbers: 12, licks: 70 },
  low: { lamps: 6, half: true, shades: true, fringe: true, mist: false, sparks: 220, numbers: 24, licks: 120 },
  balanced: { lamps: 8, half: false, shades: true, fringe: true, mist: true, sparks: 420, numbers: 36, licks: 170 },
  high: { lamps: 12, half: false, shades: true, fringe: true, mist: true, sparks: 700, numbers: 48, licks: 240 },
  ultra: { lamps: 14, half: false, shades: true, fringe: true, mist: true, sparks: 1000, numbers: 60, licks: 300 },
};

type Rgb = readonly [number, number, number];
const FIRE: Rgb = [1, 0.46, 0.14];
const GOLD: Rgb = [1, 0.57, 0.2];
const COLD: Rgb = [0.3, 0.68, 1];
const EMBER: Rgb = [1, 0.42, 0.08];
const BLOOD: Rgb = [1, 0.16, 0.05];
const BONE: Rgb = [0.62, 0.54, 0.4];
const SOUL: Rgb = [0.42, 0.74, 1];

/** Every rank wears its bones differently, and its eyes burn in another colour. */
const RANKS: readonly { body: Rgb; eyes: Rgb }[] = [
  { body: [1, 1, 1], eyes: [0.3, 0.75, 1] },
  { body: [1.02, 0.78, 0.6], eyes: [0.55, 1, 0.5] },
  { body: [0.62, 0.72, 0.92], eyes: [0.85, 0.4, 1] },
  { body: [0.62, 0.36, 0.32], eyes: [1, 0.22, 0.08] },
];
const MARK = { blob: 0, sweep: 1, slam: 2, burn: 3, bless: 4, bell: 5, burst: 6, warn: 7, dark: 8, aura: 9, ring: 10, glow: 11 } as const;
const SPARK = { dot: 0, streak: 1, soul: 2, heart: 3, dark: 4, digit: 5 } as const;

/** What the picture remembers of somebody between two frames. */
interface Memo {
  x: number;
  z: number;
  phase: number;
  line: number;
  flip: boolean;
  still: number;
  seen: number;
}
interface Fallen {
  kind: FoeId;
  x: number;
  z: number;
  line: number;
  flip: boolean;
  step: number;
  size: number;
  rank: number;
  age: number;
}
interface Mote {
  kind: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Pulled down, or up when it is below zero. */
  fall: number;
  drag: number;
  size: number;
  long: number;
  age: number;
  life: number;
  hue: Rgb;
}
interface Count {
  text: string;
  x: number;
  z: number;
  age: number;
  crit: boolean;
}

/** Pictures of one kind of figure, and the three ways they are drawn. */
class Crew {
  readonly batch: Batch;
  readonly meshes: Mesh[] = [];
  ready = false;
  constructor(
    readonly kind: Kind,
    most: number,
  ) {
    this.batch = new Batch(['iPlace', 'iBox', 'iPart', 'iTint', 'iState', 'iShade'], most);
  }
}

const base = `${import.meta.env.BASE_URL}vatra/`;
const hashed = (n: number): number => {
  const k = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return k - Math.floor(k);
};
const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));

export class View {
  private readonly grade: Grade;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly shared: Record<string, IUniform>;
  private readonly hall = new Vector3(HALL, 0, 0);
  private readonly frame = new Vector4(0.5, 0.04, 0.02, 0);
  private readonly crews = new Map<Kind, Crew>();
  private readonly marks = new Batch(['iPlace', 'iForm', 'iHue'], 700, -1);
  private readonly blaze = new Batch(['iPlace', 'iForm'], 24);
  private readonly licks: Batch;
  private readonly sparks: Batch;
  private readonly jobs = new Map<string, Promise<void>>();
  private readonly made: { dispose(): void }[] = [];

  private width = 1;
  private height = 1;
  private span = spanOf(16, 9);
  /** The middle of the picture, on the ground. */
  readonly at = { x: 0, z: 0 };
  /** The first frame of a night does not fly there from the last one. */
  private jump = true;
  /** How many metres the view behind the menu is high right now. */
  private high = 0;
  private resting = false;
  private readonly own = { x: 0, z: 0 };
  private clock = 0;
  private tick = 0;
  private calm = false;
  private shaking = true;
  private quake = 0;
  private seal = 0;
  private wound = 0;
  private lamps: { x: number; y: number; z: number; r: number; hue: Rgb; power: number }[] = [];
  private lit = 0;
  private readonly memos = new Map<number, Memo>();
  private readonly known = new Map<number, number>();
  private fallen: Fallen[] = [];
  private motes: Mote[] = [];
  private counts: Count[] = [];
  private gone = false;
  private readonly classes = new Set<ClassId>();
  /** The graphics card has forgotten everything: all pictures come once more. */
  private readonly again = (): void => {
    this.jobs.clear();
    void this.load([...this.classes]).catch(() => {});
  };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    tier: Tier,
  ) {
    const grade = (this.grade = GRADES[tier]);
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x020304, 1);
    this.renderer.info.autoReset = true;
    this.licks = new Batch(['iPlace', 'iForm'], grade.licks);
    this.sparks = new Batch(['iPlace', 'iForm', 'iHue'], grade.sparks + 420 + grade.numbers * 5);
    this.shared = {
      uView: { value: new Vector4(0, 0, 0.1, 0.1) },
      uTime: { value: 0 },
      uLamp: { value: Array.from({ length: grade.lamps }, () => new Vector4()) },
      uHue: { value: Array.from({ length: grade.lamps }, () => new Vector3()) },
      uSigns: { value: signs() },
      uHall: { value: this.hall },
    };
    this.made.push(this.shared.uSigns!.value as Texture);

    const flat = corners(new BufferGeometry(), -1);
    this.made.push(flat);
    this.add('floor', flat, 0, FLOOR, { uStone: { value: null }, uShape: { value: null } }, { blending: NoBlending }, grade.mist ? { MIST: 1 } : {});
    const over = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;
    this.add('marks', this.marks.geometry, 1, MARKS, {}, over);
    const screen = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcColorFactor, depthTest: true } as const;
    this.add('blaze', this.blaze.geometry, 6, FLAMES, { uMap: { value: null }, uCell: { value: new Vector4(2.7, 3.6, 1.7, 4) } }, screen);
    this.add('lick', this.licks.geometry, 6, FLAMES, { uMap: { value: null }, uCell: { value: new Vector4(0.66, 1.1, 0.8, 2) } }, screen);
    this.add('sparks', this.sparks.geometry, 7, SPARKS, {}, { ...over, depthTest: true });
    this.add('frame', flat, 9, FRAME, { uFrame: { value: this.frame } }, over);
    this.need('props', THINGS.length);
    canvas.addEventListener('webglcontextrestored', this.again);
  }

  /* ------------------------------------------------------------ building */

  private add(name: string, geometry: BufferGeometry, order: number, code: { vertex: string; fragment: string }, uniforms: Record<string, IUniform>, more: Partial<ShaderMaterial>, defines: Record<string, number> = {}): Mesh {
    const material = new ShaderMaterial({
      vertexShader: code.vertex,
      fragmentShader: code.fragment,
      uniforms: { ...this.shared, ...uniforms },
      defines: { LAMPS: this.grade.lamps, ...defines },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: DoubleSide,
    });
    Object.assign(material, more);
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    // Without its picture there is nothing to see yet.
    mesh.visible = !('uMap' in uniforms || 'uStone' in uniforms);
    this.scene.add(mesh);
    this.made.push(material);
    return mesh;
  }

  private need(kind: Kind, most: number): Crew {
    const known = this.crews.get(kind);
    if (known) return known;
    const crew = new Crew(kind, most);
    this.crews.set(kind, crew);
    this.made.push(crew.batch);
    const hero = kind === 'warrior' || kind === 'warlock' || kind === 'ranger' || kind === 'cleric' || kind === 'props';
    const uniforms = {
      uMap: { value: null },
      uShape: { value: null },
      uGlow: { value: new Vector3(...(hero ? EMBER : COLD)) },
      uRim: { value: new Vector3(...(hero ? GOLD : COLD)) },
    };
    const { geometry } = crew.batch;
    // Things stand in front of whoever is behind them, and let one see through.
    const order = kind === 'props' ? 5 : 3;
    if (this.grade.shades) crew.meshes.push(this.add(kind, geometry, 2, SHADES, uniforms, { blending: NormalBlending }));
    crew.meshes.push(this.add(kind, geometry, order, FIGURES, uniforms, { blending: NormalBlending, depthTest: true, depthWrite: true }));
    // Nobody loses a hero in the crowd.
    if (hero && kind !== 'props') crew.meshes.push(this.add(kind, geometry, 5.8, FIGURES, uniforms, { blending: NormalBlending, depthTest: true, depthFunc: GreaterDepth }, { GHOST: 1 }));
    if (this.grade.fringe) crew.meshes.push(this.add(kind, geometry, order + 0.5, FIGURES, uniforms, { blending: NormalBlending, depthTest: true }, { FRINGE: 1 }));
    return crew;
  }

  private async picture(name: string, colour: boolean, wrap = false): Promise<Texture> {
    const reply = await fetch(`${base}${name}${this.grade.half ? '-s' : ''}.webp`);
    if (!reply.ok) throw new Error(`${name}: ${reply.status}`);
    const image = await createImageBitmap(await reply.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const map = new Texture(image);
    map.flipY = false;
    map.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
    map.minFilter = LinearMipmapLinearFilter;
    map.magFilter = LinearFilter;
    map.anisotropy = wrap ? Math.min(4, this.renderer.capabilities.getMaxAnisotropy()) : 1;
    if (wrap) map.wrapS = map.wrapT = RepeatWrapping;
    map.needsUpdate = true;
    if (this.gone) return map;
    this.renderer.initTexture(map);
    // It is in the graphics card now.
    image.close();
    this.made.push(map);
    return map;
  }

  /** Every picture comes once. One that failed is asked for again the next time. */
  private once(name: string, job: () => Promise<void>): Promise<void> {
    let run = this.jobs.get(name);
    if (!run) {
      run = job();
      this.jobs.set(name, run);
      run.catch(() => this.jobs.delete(name));
    }
    return run;
  }

  private figure(kind: Kind): Promise<void> {
    return this.once(kind, async () => {
      const [map, shape] = await Promise.all([this.picture(kind, true), this.picture(`${kind}-n`, false)]);
      const crew = this.need(kind, kind === 'props' ? THINGS.length : kind === 'bones' ? 460 : kind === 'knight' ? 90 : kind === 'morok' ? 4 : (FOES as readonly string[]).includes(kind) ? 300 : 5);
      for (const { material } of crew.meshes) Object.assign((material as ShaderMaterial).uniforms, { uMap: { value: map }, uShape: { value: shape } });
      for (const mesh of crew.meshes) mesh.visible = true;
      crew.ready = true;
    });
  }

  private set(mesh: string, uniform: string, map: Texture): void {
    const found = this.scene.getObjectByName(mesh) as Mesh<BufferGeometry, ShaderMaterial>;
    found.material.uniforms[uniform] = { value: map };
    found.visible = true;
  }

  async load(classes: readonly ClassId[], progress?: (share: number) => void): Promise<void> {
    for (const cls of classes) this.classes.add(cls);
    const jobs = [
      this.once('floor', async () => {
        const [stone, shape] = await Promise.all([this.picture('floor', true, true), this.picture('floor-n', false, true)]);
        this.set('floor', 'uStone', stone);
        this.set('floor', 'uShape', shape);
      }),
      ...['blaze', 'lick'].map((name) => this.once(name, async () => this.set(name, 'uMap', await this.picture(name, false)))),
      ...(['props', ...classes, ...FOES] as const).map((kind) => this.figure(kind)),
    ];
    let done = 0;
    progress?.(0);
    await Promise.all(jobs.map((job) => job.then(() => progress?.(++done / jobs.length))));
    if (!this.gone) await this.renderer.compileAsync(this.scene, this.camera).catch(() => {});
  }

  resize(width: number, height: number, ratio: number): void {
    if (width === this.width && height === this.height && ratio === this.renderer.getPixelRatio()) return;
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.span = spanOf(width, height);
  }

  comfort(calm: boolean, shake: boolean): void {
    this.calm = calm;
    this.shaking = shake && !calm;
  }

  /** The angle from the own hero to a place on the screen. */
  aim(clientX: number, clientY: number): number | null {
    const box = this.canvas.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    const u = ((clientX - box.left) / box.width) * 2 - 1;
    const v = 1 - ((clientY - box.top) / box.height) * 2;
    const x = this.at.x + u * this.span.w;
    // One points at the chest of somebody, not at the feet.
    const z = this.at.z + (0.8 * COS - v * this.span.h) / SIN;
    const [dx, dz] = [x - this.own.x, z - this.own.z];
    return Math.hypot(dx, dz) < 0.15 ? null : Math.atan2(dz, dx);
  }

  /* ------------------------------------------------------------ one frame */

  draw(s: Sight, seat: number, dt: number, deeds: readonly Deed[]): void {
    this.begin(dt);
    if (this.resting) {
      this.resting = false;
      this.jump = true;
      this.high = 0;
    }
    const me = s.heroes.find((h) => h.id === seat && !h.gone) ?? s.heroes.find((h) => !h.gone && !h.down) ?? s.heroes[0];
    if (me) this.follow(me, s, dt);
    for (const deed of deeds) this.hear(deed, s, seat);

    this.flame(0, 0, 0.42 + 0.95 * s.fire, s.fire, dt);
    this.lamp(0, 1.5 + s.fire, 0.3, s.fireR, FIRE, 1.05 + 0.6 * s.fire);
    for (const [i, b] of s.braziers.entries()) this.brazier(b, i, dt);
    for (const h of s.heroes) if (!h.gone) this.hero(h, h.id === seat, s.heroes.length > 1, dt);
    for (const zone of s.zones) this.zone(zone);
    for (const shot of s.shots) this.shot(shot, dt);
    for (const drop of s.drops) this.drop(drop);
    for (const soul of s.souls) this.soul(soul);
    this.shine();
    this.things(s.heroes, s.fire, s.braziers);
    for (const f of s.foes) this.foe(f, dt);
    for (const h of s.heroes) if (!h.gone && !h.down) this.body(h, h.id === seat, dt);
    this.wound += (((me && !me.down ? clamp(1 - me.hp / me.maxHp / 0.35) * 0.6 : 0) + (me && me.hurt < 0.25 ? 0.35 : 0)) - this.wound) * Math.min(1, dt * 6);
    this.end(dt);
  }

  /** The place behind the menu: the fire, the hero that was chosen, and eyes in the dark. `close` looks at the hero. */
  rest(cls: ClassId | null, dt: number, close = false): void {
    this.begin(dt);
    const wide = this.width / Math.max(1, this.height);
    // The menu stands on the left, or above and below on a phone. What one reads about a hero is on the other side.
    const high = close ? (wide > 1 ? 6.4 : 9.5) : wide > 1 ? 8.2 : 11;
    const x = wide > 1 ? (close ? (this.height < 520 ? 0.16 : 0.09) : -0.17) * high * wide + 0.75 : close ? 1 : 0.35;
    const z = close ? (wide > 1 ? 0.35 : 1.6) : wide > 1 ? -0.55 : 0.4;
    const k = this.jump || !this.high ? 1 : 1 - Math.exp(-dt * 4);
    this.high += (high - this.high) * k;
    this.at.x += (x - this.at.x) * k;
    this.at.z += (z - this.at.z) * k;
    this.jump = false;
    this.span = { w: (this.high * wide) / 2, h: this.high / 2 };
    this.flame(0, 0, 1.12, 0.8, dt);
    this.lamp(0, 2, 0.3, 9, FIRE, 1.35);
    this.lamp(1.6, 2.2, 2.4, 3.4, GOLD, 0.5);
    this.shine();
    this.things([], 0.7, []);
    for (let i = 0; i < 26; i++) {
      const a = 2.7 + (i / 26) * 4.4;
      const r = 6.4 + hashed(i) * 3.2;
      const kind: FoeId = hashed(i + 40) < 0.72 ? 'bones' : hashed(i + 41) < 0.5 ? 'archer' : 'crawler';
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r * 0.9];
      const side = sideOf(Math.atan2(-z, -x), 5);
      this.stand(kind, kind === 'archer' ? 8 : Math.floor(hashed(i + 7) * 8), side.line, side.flip, x, 0, z, 1, [0.8, 0.85, 0.95], 0, 0, 0.75 + 0.25 * Math.sin(this.clock * 1.3 + i * 2.1), 0, 1);
    }
    if (cls && this.crews.get(cls)?.ready) {
      const step = heroStep({ cls, moving: false, phase: 0, swing: 99, cast: 99 });
      const [x, z] = [1.95, 0.72];
      this.mark(MARK.blob, x, z, 0.62);
      this.stand(cls, step, sideOf(1.9, 8).line, false, x, 0, z, 1.12, [1, 1, 1], 0, 0, 1, 0.25, 1);
    }
    this.wound = 0;
    this.end(dt);
    this.span = spanOf(this.width, this.height);
    this.resting = true;
  }

  private begin(dt: number): void {
    this.clock += dt;
    this.tick++;
    this.lit = 0;
    this.marks.clear();
    this.blaze.clear();
    this.licks.clear();
    this.sparks.clear();
    for (const crew of this.crews.values()) crew.batch.clear();
  }

  private end(dt: number): void {
    this.lay(dt);
    this.float(dt);
    this.count(dt);
    for (const batch of [this.marks, this.blaze, this.licks, this.sparks]) batch.flush();
    for (const crew of this.crews.values()) crew.batch.flush();
    if (this.tick % 120 === 0) {
      for (const [id, memo] of this.memos) if (this.tick - memo.seen > 60) this.memos.delete(id);
      for (const [id, seen] of this.known) if (this.tick - seen > 60) this.known.delete(id);
    }
    this.seal *= Math.exp(-dt * 1.4);
    this.hall.y = this.seal * 1.3;
    this.frame.w = this.wound;
    this.quake *= Math.exp(-dt * 7);
    const [w, h] = [this.span.w, this.span.h];
    const k = this.shaking ? Math.min(0.32, this.quake) : 0;
    const view = this.shared.uView!.value as Vector4;
    view.set(this.at.x + k * Math.sin(this.clock * 61), this.at.z + k * Math.cos(this.clock * 53), 1 / w, 1 / h);
    // Noise far from the start of time would tear.
    this.shared.uTime!.value = this.clock % 3600;
    this.renderer.render(this.scene, this.camera);
  }

  private follow(me: Hero, s: Sight, dt: number): void {
    const home = s.phase === 'over' ? 0.35 : 1;
    // A little ahead of where one walks.
    const ahead = me.moving && s.phase === 'play' ? 0.7 : 0;
    let x = (me.x + Math.cos(me.face) * ahead) * home;
    let z = (me.z + Math.sin(me.face) * ahead) * home - 0.35;
    // Close to the end of the hall the picture stays with the hall: there is nothing else to see.
    const far = Math.hypot(x, z);
    const most = HALL - 0.5 / Math.hypot(x / far / this.span.w, ((z / far) * SIN) / this.span.h);
    if (far > most) {
      x *= most / far;
      z *= most / far;
    }
    const k = this.jump || Math.hypot(x - this.at.x, z - this.at.z) > 14 ? 1 : 1 - Math.exp(-dt * (s.phase === 'over' ? 1.2 : 5.5));
    this.at.x += (x - this.at.x) * k;
    this.at.z += (z - this.at.z) * k;
    this.own.x = me.x;
    this.own.z = me.z;
    this.jump = false;
  }

  private sees(x: number, z: number, more: number): boolean {
    return Math.abs(x - this.at.x) < this.span.w + more && Math.abs((z - this.at.z) * SIN) < this.span.h + more;
  }

  /* ------------------------------------------------------------ light */

  private lamp(x: number, y: number, z: number, r: number, hue: Rgb, power: number): void {
    if (!(r > 0) || !(power > 0) || !this.sees(x, z, r * 1.15)) return;
    (this.lamps[this.lit] ??= { x: 0, y: 0, z: 0, r: 0, hue, power: 0 }).x = x;
    Object.assign(this.lamps[this.lit++]!, { y, z, r, hue, power });
  }

  /** The strongest lights are drawn, however many there are. */
  private shine(): void {
    const all = this.lamps.slice(0, this.lit).sort((a, b) => b.power * b.r - a.power * a.r);
    const places = this.shared.uLamp!.value as Vector4[];
    const hues = this.shared.uHue!.value as Vector3[];
    places.forEach((place, i) => {
      const l = all[i];
      if (!l) return void place.set(0, 0, 0, 0);
      place.set(l.x, l.y, l.z, l.r);
      // Every fire breathes, each in its own time.
      const breath = this.calm ? 1 : 1 + 0.045 * Math.sin(this.clock * 9.1 + i * 2) + 0.035 * Math.sin(this.clock * 14.7 + i * 5);
      hues[i]!.set(...l.hue).multiplyScalar(l.power * breath);
    });
    this.lamps = all;
    this.lit = Math.min(all.length, places.length);
  }

  /** Which way a shadow falls: away from the light that is strongest here. Returned as x, z and how dark. */
  private readonly shade = { x: 0, z: 0, dark: 0 };
  private shadow(x: number, z: number): void {
    const { shade } = this;
    shade.dark = 0;
    if (!this.grade.shades) return;
    for (let i = 0; i < this.lit; i++) {
      const l = this.lamps[i]!;
      const [dx, dz] = [x - l.x, z - l.z];
      const far = Math.hypot(dx, dz);
      const k = shine(far, l.r) * l.power;
      if (k <= shade.dark || far < 0.9) continue;
      const long = clamp((far / l.y) * 0.62, 0.35, 1.5);
      shade.x = (dx / far) * long;
      shade.z = (dz / far) * long;
      shade.dark = k;
    }
    shade.dark = Math.min(0.62, shade.dark * 1.1);
  }

  /* ------------------------------------------------------------ writing into the batches */

  private stand(kind: Kind, step: number, line: number, flip: boolean, x: number, y: number, z: number, size: number, tint: Rgb, flash: number, burn: number, glow: number, rim: number, alpha: number): void {
    const crew = this.crews.get(kind);
    if (!crew?.ready || !this.sees(x, z, 5)) return;
    const o = crew.batch.next();
    if (o < 0) return;
    const { data } = crew.batch;
    const [u, v, w, h, left, top] = boxOf(kind, step, line) as [number, number, number, number, number, number];
    const { size: whole, dense } = SHEETS[kind];
    const [iw, ih, wide] = [1 / whole[0]!, 1 / whole[1]!, w / dense];
    data[o] = x;
    data[o + 1] = y;
    data[o + 2] = z;
    data[o + 3] = size;
    data[o + 4] = flip ? -(left + wide) : left;
    data[o + 5] = top;
    data[o + 6] = wide;
    data[o + 7] = h / dense;
    data[o + 8] = (flip ? u + w : u) * iw;
    data[o + 9] = v * ih;
    data[o + 10] = (flip ? u : u + w) * iw;
    data[o + 11] = (v + h) * ih;
    data[o + 12] = tint[0];
    data[o + 13] = tint[1];
    data[o + 14] = tint[2];
    data[o + 15] = flash;
    data[o + 16] = burn;
    data[o + 17] = glow;
    data[o + 18] = rim;
    data[o + 19] = alpha;
    this.shadow(x, z);
    data[o + 20] = this.shade.x;
    data[o + 21] = this.shade.z;
    data[o + 22] = this.shade.dark * alpha;
    data[o + 23] = 0;
  }

  private mark(kind: number, x: number, z: number, r: number, hue: Rgb = FIRE, alpha = 1, face = 0, wide = 0, t = 0, seed = 0): void {
    if (!this.sees(x, z, r)) return;
    const o = this.marks.next();
    if (o < 0) return;
    this.marks.data.set([x, z, r, kind, face, wide, t, seed, hue[0], hue[1], hue[2], alpha], o);
  }

  private lick(x: number, y: number, z: number, size: number, phase: number, alpha = 1, cold = 0, tall = 1, batch = this.licks): void {
    if (!this.sees(x, z, 2)) return;
    const o = batch.next();
    if (o >= 0) batch.data.set([x, y, z, size, phase, tall, alpha, cold], o);
  }

  private spark(kind: number, x: number, y: number, z: number, size: number, hue: Rgb, alpha: number, turn = 0, long = 1, extra = 0): void {
    const o = this.sparks.next();
    if (o >= 0) this.sparks.data.set([x, y, z, size, kind, turn, long, extra, hue[0], hue[1], hue[2], alpha], o);
  }

  private mote(m: Partial<Mote> & { x: number; z: number; life: number; hue: Rgb }): void {
    if (this.motes.length >= this.grade.sparks || !this.sees(m.x, m.z, 2)) return;
    this.motes.push({ kind: SPARK.dot, y: 0.1, vx: 0, vy: 0, vz: 0, fall: 0, drag: 0, size: 0.05, long: 1, age: 0, ...m });
  }

  /** A handful of sparks from one place. */
  private burst(x: number, y: number, z: number, n: number, speed: number, hue: Rgb, more: Partial<Mote> = {}): void {
    const share = this.grade.sparks < 200 ? 0.5 : 1;
    for (let i = 0; i < n * share; i++) {
      const a = Math.random() * 6.283;
      const v = speed * (0.35 + Math.random() * 0.8);
      this.mote({ x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: speed * (0.3 + Math.random() * 0.7), fall: 7, drag: 1.6, size: 0.035 + Math.random() * 0.04, life: 0.35 + Math.random() * 0.4, hue, ...more });
    }
  }

  /* ------------------------------------------------------------ what there is to see */

  private flame(x: number, z: number, size: number, heat: number, dt: number): void {
    this.lick(x, 0.12, z, size, 0, clamp(0.55 + heat), 0, 0.85 + 0.3 * heat, this.blaze);
    // A second, smaller one behind it gives it depth.
    this.lick(x + 0.16 * size, 0.1, z - 0.12, size * 0.72, 0.43, 0.7, 0, 1.15, this.blaze);
    this.mark(MARK.glow, x, z, 2.4 * size + 0.6, FIRE, 0.42 * (0.4 + heat));
    this.spark(SPARK.dot, x, 1.0 * size, z - 0.3, 2.9 * size, FIRE, 0.2);
    if (Math.random() < dt * 16 * (0.3 + heat)) this.ember(x, z, 0.5 * size, 0.6 * size);
  }

  private ember(x: number, z: number, wide: number, y: number): void {
    const a = Math.random() * 6.283;
    const r = Math.random() * wide;
    this.mote({ x: x + Math.cos(a) * r, y, z: z + Math.sin(a) * r, vx: Math.cos(a) * 0.35, vz: Math.sin(a) * 0.35, vy: 1.1 + Math.random() * 1.3, fall: -0.4, drag: 0.35, size: 0.022 + Math.random() * 0.03, life: 1.4 + Math.random() * 1.8, hue: Math.random() < 0.6 ? EMBER : GOLD });
  }

  private brazier(b: { x: number; z: number; lit: number }, i: number, dt: number): void {
    const full = b.lit >= 1;
    if (!this.sees(b.x, b.z, 8)) return;
    if (b.lit > 0.02) {
      this.lick(b.x, 0.88, b.z, 0.14 + 0.3 * b.lit, i * 0.27, clamp(0.3 + b.lit), 0, 1.1, this.blaze);
      this.lamp(b.x, 1.9, b.z + 0.2, KINDLE.light * (0.35 + 0.65 * b.lit), FIRE, 0.45 + 0.95 * b.lit);
      this.spark(SPARK.dot, b.x, 1.3, b.z, 1.2 * b.lit + 0.2, FIRE, 0.2);
      if (Math.random() < dt * 5 * b.lit) this.ember(b.x, b.z, 0.25, 1.1);
    } else this.mark(MARK.ring, b.x, b.z, 0.95, COLD, 0.22 + 0.08 * Math.sin(this.clock * 2), 0, 1);
    if (!full && b.lit > 0) this.mark(MARK.ring, b.x, b.z, KINDLE.near, GOLD, 0.9, 0, b.lit);
  }

  private things(heroes: readonly Hero[], fire: number, braziers: readonly { x: number; z: number; lit: number }[]): void {
    for (const t of THINGS) {
      const [, , w, h] = SHEETS.props.boxes[t.box]!;
      const [wide, high] = [w! / SHEETS.props.dense / 2, h! / SHEETS.props.dense];
      // One can see through a column when somebody is behind it.
      const hidden = high > 2.4 && heroes.some((o) => !o.gone && Math.abs(o.x - t.x) < wide + 0.1 && o.z < t.z - 0.2 && t.z - o.z < high / SIN - 1);
      // Coals glow as much as the fire over them burns.
      const coals = t.name === 'pyre' ? 0.08 + 0.14 * fire : t.name === 'brazier' ? 0.24 * (braziers.find((b) => b.x === t.x && b.z === t.z)?.lit ?? 0) : 1;
      if (t.name !== 'brazier') this.mark(MARK.blob, t.x, t.z, wide * 1.32);
      this.stand('props', t.box, 0, false, t.x, 0, t.z, 1, t.name === 'pyre' ? [0.62, 0.5, 0.44] : coals < 0.1 ? [0.42, 0.5, 0.62] : [1, 1, 1], 0, 0, coals, 0, hidden ? 0.42 : 1);
    }
  }

  private memo(id: number, x: number, z: number, face: number, sides: number, stride: number, dt: number): Memo {
    let m = this.memos.get(id);
    if (!m) {
      m = { x, z, phase: hashed(id), still: 0, seen: 0, ...sideOf(face, sides) };
      this.memos.set(id, m);
    }
    const way = Math.hypot(x - m.x, z - m.z);
    if (way < 2) m.phase += way / stride;
    m.still = way > 0.2 * dt ? 0 : m.still + dt;
    m.x = x;
    m.z = z;
    m.seen = this.tick;
    // Whoever looks right between two sides stays with the one it had.
    const next = sideOf(face, sides);
    if (next.line !== m.line || next.flip !== m.flip) {
      const [a, b] = [sideOf(face - 0.1, sides), sideOf(face + 0.1, sides)];
      const held = (a.line === m.line && a.flip === m.flip) || (b.line === m.line && b.flip === m.flip);
      if (!held) Object.assign(m, next);
    }
    return m;
  }

  private sizeOf(f: { kind: FoeId; elite: boolean; rank: number }): number {
    return (f.kind === 'morok' ? 1.35 : f.elite && f.kind !== 'knight' ? 1.4 : 1) * (1 + 0.035 * f.rank);
  }

  private foe(f: Foe, dt: number): void {
    const memo = this.memo(f.id, f.x, f.z, f.face, 5, strideOf(f.kind), dt);
    if (!this.sees(f.x, f.z, 5)) return;
    const size = this.sizeOf(f);
    const rank = RANKS[clamp(f.rank, 0, 3)]!;
    if (f.kind === 'mara' || f.kind === 'morok') memo.phase += dt * 0.35;
    const step = foeStep(f.kind, { phase: memo.phase, swing: f.swing, lift: FOE[f.kind].lift, still: memo.still > 0.15 });
    const flash = f.hurt < 0.09 ? (this.calm ? 0.35 : 0.85) * (1 - f.hurt / 0.09) : 0;
    let tint: Rgb = f.kind === 'morok' ? [1, 1, 1] : rank.body;
    if (f.slowed) tint = [tint[0] * 0.6, tint[1] * 0.85, tint[2] * 1.25];
    if (f.burning) tint = [tint[0] * 1.25, tint[1] * 0.8, tint[2] * 0.55];
    const hop = f.kind === 'mara' ? 0.12 + 0.08 * Math.sin(this.clock * 2.4 + f.id) : 0;
    this.mark(MARK.blob, f.x, f.z, FOE[f.kind].r * size * (f.kind === 'crawler' ? 1.9 : 1.55));
    if (f.elite) this.mark(MARK.glow, f.x, f.z, FOE[f.kind].r * size * 2.6, rank.eyes, 0.2);
    this.stand(f.kind, step, memo.line, memo.flip, f.x + (f.stun > 0 ? 0.03 * Math.sin(this.clock * 40 + f.id) : 0), hop, f.z, size, tint, flash, 0, f.stun > 0 ? 0.25 : 1, f.elite || f.kind === 'morok' ? 0.8 : f.kind === 'knight' ? 0.4 : 0, 1);
    if (f.burning) this.lick(f.x + 0.1, 0.55 * size, f.z, 0.75 * size, hashed(f.id), 0.85);
    if (f.kind === 'morok') {
      this.lamp(f.x, 2, f.z + 1, 5.5, COLD, 0.45);
      if (Math.random() < dt * 14) this.mote({ x: f.x + (Math.random() - 0.5) * 2.4, y: Math.random() * 3, z: f.z, vy: 0.7, fall: -0.3, life: 1.3, size: 0.05, hue: COLD });
    }
  }

  /** What a hero has around: light, orbs, an aura, or only a spark when he has fallen. */
  private hero(h: Hero, own: boolean, party: boolean, dt: number): void {
    if (h.down) {
      this.lick(h.x, 0.25 + 0.06 * Math.sin(this.clock * 2.2), h.z, 0.95, h.id * 0.3, 1);
      this.spark(SPARK.dot, h.x, 0.55, h.z, 0.9, GOLD, 0.35);
      this.mark(MARK.ring, h.x, h.z, 1.1, GOLD, 1, 0, h.revive);
      this.lamp(h.x, 1.4, h.z + 0.4, 2.6, GOLD, 0.8);
      if (Math.random() < dt * 4) this.ember(h.x, h.z, 0.2, 0.5);
      return;
    }
    const holy = h.cls === 'cleric';
    this.lamp(h.x, 2.3, h.z + 0.9, h.light, holy ? [1, 0.7, 0.36] : h.cls === 'ranger' ? [0.95, 0.7, 0.42] : GOLD, holy ? 0.7 : 0.58);
    if (own) this.mark(MARK.ring, h.x, h.z, 0.62, FIRE, party ? 0.75 : 0.4, 0, 1);
    if (h.aura > 0) this.mark(MARK.aura, h.x, h.z, h.aura, GOLD, h.swing < 0.3 ? 1 - h.swing : 0.7);
    if (h.shield > 0) this.mark(MARK.ring, h.x, h.z, 0.8, [0.6, 0.8, 1], 0.7, 0, clamp(h.shield / h.maxHp, 0.05, 1));
    for (let i = 0; i < h.orbs; i++) {
      const a = h.orbit + (i / h.orbs) * 6.2831853;
      const [x, z] = [h.x + Math.cos(a) * h.orbitR, h.z + Math.sin(a) * h.orbitR];
      this.lick(x, 0.62, z, 0.62, i * 0.37, 1);
      this.spark(SPARK.dot, x, 0.85, z, 0.5, FIRE, 0.45);
      this.mark(MARK.glow, x, z, 0.9, FIRE, 0.4);
      if (Math.random() < dt * 9) this.mote({ x, y: 0.8, z, vy: 0.5, life: 0.45, size: 0.045, hue: EMBER });
    }
  }

  private body(h: Hero, own: boolean, dt: number): void {
    const memo = this.memo(-1 - h.id, h.x, h.z, h.face, 8, strideOf('hero'), dt);
    const step = heroStep({ cls: h.cls, moving: h.moving, phase: memo.phase, swing: h.swing, cast: h.cast });
    const hurt = h.hurt < 0.16 ? 1 - h.hurt / 0.16 : 0;
    const tint: Rgb = [1 + hurt * 0.6, 1 - hurt * 0.55, 1 - hurt * 0.6];
    this.mark(MARK.blob, h.x, h.z, 0.68);
    // Heroes are a little brighter than the rest, or one would lose them in the crowd.
    this.stand(h.cls, step, memo.line, memo.flip, h.x, 0, h.z, 1.06, tint, 0, 0, h.cast < 0.4 ? 1.8 : 1, own ? 0.32 : 0.18, 1);
  }

  private zone(z: Zone): void {
    const t = z.life > 0 && Number.isFinite(z.life) ? clamp(z.age / z.life) : 0;
    const seed = hashed(z.id);
    const fresh = !this.known.has(z.id);
    this.known.set(z.id, this.tick);
    const left = Math.min(1, (z.life - z.age) * 2.5);
    switch (z.kind) {
      case 'sweep':
        return this.mark(MARK.sweep, z.x, z.z, z.r, FIRE, 1, z.face, z.wide, t);
      case 'slam':
        if (fresh) {
          this.shake(z.r > 3 ? 0.22 : 0.06);
          this.burst(z.x, 0.1, z.z, z.r > 3 ? 26 : 9, z.r * 1.3, BONE, { size: 0.06 });
        }
        this.lamp(z.x, 0.9, z.z, z.r * 1.2, FIRE, 1.4 * (1 - t));
        return this.mark(MARK.slam, z.x, z.z, z.r, FIRE, 1, 0, 0, t, seed);
      case 'ring': {
        this.mark(MARK.burn, z.x, z.z, z.r, FIRE, 0.75 * left, 0, 0, t, seed);
        this.lamp(z.x, 1.2, z.z, z.r * 1.25, FIRE, 0.95 * left);
        const n = Math.min(this.grade.licks * 0.3, Math.round(z.r * 7));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.2831853 + seed;
          const r = z.r * (0.95 + 0.06 * hashed(i));
          this.lick(z.x + Math.cos(a) * r, 0, z.z + Math.sin(a) * r, 0.95 + 0.5 * hashed(i + 9), hashed(i + 3), left);
        }
        return;
      }
      case 'burn': {
        this.mark(MARK.burn, z.x, z.z, z.r, FIRE, left, 0, 0, t, seed);
        const n = Math.min(this.grade.licks < 100 ? 2 : 7, Math.max(1, Math.round(z.r * 1.7)));
        for (let i = 0; i < n; i++) {
          const a = hashed(i + seed * 50) * 6.283;
          const r = Math.sqrt(hashed(i + 20 + seed * 50)) * z.r * 0.8;
          this.lick(z.x + Math.cos(a) * r, 0, z.z + Math.sin(a) * r, 0.45 + 1.05 * hashed(i * 7 + seed * 90) ** 2, hashed(i + seed * 31), 0.85 * left, 0, 0.8 + 0.6 * hashed(i + seed * 57));
        }
        return;
      }
      case 'rain': {
        this.mark(MARK.ring, z.x, z.z, z.r, GOLD, 0.5 * left, 0, 1);
        for (let i = 0; i < 16; i++) {
          const k = this.clock * 2.6 + hashed(i);
          const n = Math.floor(k);
          const a = hashed(n * 17 + i) * 6.283;
          const r = Math.sqrt(hashed(n * 31 + i)) * z.r;
          this.spark(SPARK.streak, z.x + Math.cos(a) * r + (1 - (k - n)) * 1.2, (1 - (k - n)) * 6.5 + 0.3, z.z + Math.sin(a) * r, 0.05, GOLD, 0.9 * left, -1.95, 9);
        }
        return;
      }
      case 'bless':
        if (fresh) this.burst(z.x, 0.3, z.z, 24, z.r * 0.8, GOLD, { fall: -1.2, life: 1.1 });
        this.lamp(z.x, 2.6, z.z, z.r * 1.2, GOLD, 1.5 * (1 - t));
        return this.mark(MARK.bless, z.x, z.z, z.r, GOLD, 1, 0, 0, t);
      case 'bell':
        return this.mark(MARK.bell, z.x, z.z, z.r, GOLD, 1, 0, 0, t);
      case 'burst':
        if (fresh) this.burst(z.x, 0.5, z.z, 10, 3 + z.r, EMBER);
        this.lamp(z.x, 0.8, z.z, z.r * 2, FIRE, 1.5 * (1 - t));
        return this.mark(MARK.burst, z.x, z.z, z.r, FIRE, 1, 0, 0, t, seed);
      case 'warn':
        return this.mark(MARK.warn, z.x, z.z, z.r, BLOOD, 1, 0, 0, t);
      case 'dark':
        return this.mark(MARK.dark, z.x, z.z, z.r, COLD, Math.min(1, left, z.age * 4), 0, 0, t, seed * 20);
    }
  }

  private shot(m: { id: number; kind: string; x: number; z: number; vx: number; vz: number }, dt: number): void {
    if (!this.sees(m.x, m.z, 1.5)) return;
    const turn = Math.atan2(-m.vz * SIN, m.vx);
    switch (m.kind) {
      case 'arrow':
        this.spark(SPARK.streak, m.x, 1.05, m.z, 0.045, GOLD, 1, turn, 17);
        return this.spark(SPARK.dot, m.x, 1.05, m.z, 0.24, GOLD, 0.35);
      case 'bolt':
        this.lick(m.x, 0.72, m.z, 0.85, hashed(m.id), 1);
        this.spark(SPARK.dot, m.x, 1, m.z, 0.62, FIRE, 0.6);
        this.spark(SPARK.streak, m.x - m.vx * 0.05, 1, m.z - m.vz * 0.05, 0.17, EMBER, 0.65, turn, 4.5);
        this.lamp(m.x, 1.2, m.z, 2.6, FIRE, 0.6);
        if (Math.random() < dt * 40) this.mote({ x: m.x, y: 1, z: m.z, vy: 0.4, life: 0.4, size: 0.05, hue: EMBER });
        return;
      case 'spark':
        this.spark(SPARK.streak, m.x, 0.9, m.z, 0.06, GOLD, 0.9, turn, 6);
        return this.spark(SPARK.dot, m.x, 0.9, m.z, 0.2, [1, 0.9, 0.7], 0.8);
      case 'bone':
        this.spark(SPARK.streak, m.x, 1, m.z, 0.055, [0.85, 0.86, 0.8], 0.95, turn, 9);
        return this.spark(SPARK.dot, m.x, 1, m.z, 0.26, COLD, 0.4);
      default:
        this.spark(SPARK.dark, m.x, 0.9, m.z, 0.5, COLD, 1);
        this.mark(MARK.glow, m.x, m.z, 1.1, COLD, 0.3);
        return;
    }
  }

  private soul(o: { id: number; x: number; z: number; worth: number }): void {
    if (!this.sees(o.x, o.z, 0.5)) return;
    const big = o.worth > 30 ? 1.7 : o.worth > 6 ? 1.35 : 1;
    this.spark(SPARK.soul, o.x, 0.3 + 0.07 * Math.sin(this.clock * 3 + o.id), o.z, 0.21 * big, big > 1.5 ? [0.75, 0.5, 1] : SOUL, 0.95);
  }

  private drop(o: { id: number; kind: string; x: number; z: number }): void {
    if (!this.sees(o.x, o.z, 1)) return;
    const y = 0.45 + 0.09 * Math.sin(this.clock * 2.4 + o.id);
    const hue = o.kind === 'heart' ? BLOOD : o.kind === 'lure' ? SOUL : GOLD;
    this.mark(MARK.glow, o.x, o.z, 1.3, hue, 0.45);
    this.mark(MARK.ring, o.x, o.z, 0.5 + 0.06 * Math.sin(this.clock * 3), hue, 0.6, 0, 1);
    // A thin ray shows it from afar.
    this.spark(SPARK.streak, o.x, 1.35, o.z - 0.05, 0.1, hue, 0.42, -Math.PI / 2, 11);
    if (o.kind === 'heart') this.spark(SPARK.heart, o.x, y, o.z, 0.3, [1, 0.2, 0.12], 1);
    else if (o.kind === 'lure') {
      this.spark(SPARK.soul, o.x, y, o.z, 0.46, SOUL, 1);
      for (let i = 0; i < 3; i++) this.spark(SPARK.dot, o.x + Math.cos(this.clock * 3 + i * 2.1) * 0.45, y, o.z + Math.sin(this.clock * 3 + i * 2.1) * 0.45, 0.1, SOUL, 0.9);
    } else {
      this.lick(o.x, y - 0.2, o.z, 0.8, hashed(o.id), 1);
      this.spark(SPARK.soul, o.x, y, o.z, 0.34, GOLD, 1);
    }
  }

  private lay(dt: number): void {
    for (const f of this.fallen) {
      f.age += dt;
      const rank = RANKS[clamp(f.rank, 0, 3)]!;
      this.stand(f.kind, f.step, f.line, f.flip, f.x, 0, f.z, f.size, rank.body, 0, clamp(f.age / 0.55, 0.02, 1), 1 - f.age, 0, 1);
    }
    this.fallen = this.fallen.filter((f) => f.age < 0.55);
  }

  private float(dt: number): void {
    for (const m of this.motes) {
      m.age += dt;
      const slow = Math.exp(-m.drag * dt);
      m.vy -= m.fall * dt;
      m.vx *= slow;
      m.vz *= slow;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.z += m.vz * dt;
      if (m.y < 0.03 && m.fall > 0) {
        m.y = 0.03;
        m.vy *= -0.35;
      }
      const k = 1 - m.age / m.life;
      if (k > 0) this.spark(m.kind, m.x, m.y, m.z, m.size * (0.5 + 0.5 * k), m.hue, Math.min(1, k * 1.8), 0, m.long);
    }
    this.motes = this.motes.filter((m) => m.age < m.life);
  }

  private count(dt: number): void {
    for (const c of this.counts) {
      c.age += dt;
      const k = c.age / 0.7;
      const high = c.crit ? 0.26 : 0.155;
      const y = 1.5 + 0.9 * (1 - (1 - Math.min(1, k)) ** 2);
      const alpha = clamp((1 - k) * 2.2) * (c.crit ? 1 : 0.62);
      const step = high * 1.12;
      [...c.text].forEach((d, i) => this.spark(SPARK.digit, c.x + (i - (c.text.length - 1) / 2) * step, y, c.z + 0.5, high, c.crit ? [1, 0.6, 0.18] : [0.85, 0.8, 0.7], alpha, 0, 0.667, Number(d)));
    }
    this.counts = this.counts.filter((c) => c.age < 0.7);
  }

  private shake(much: number): void {
    this.quake = Math.max(this.quake, much);
  }

  /** Sparks, numbers and shakes for what has just happened. */
  private hear(d: Deed, s: Sight, seat: number): void {
    switch (d.type) {
      case 'hit': {
        if (!this.sees(d.x, d.z, 0)) return;
        if (Math.random() < 0.6 || d.crit) this.burst(d.x, 0.9, d.z, d.crit ? 5 : 2, d.crit ? 4 : 2.6, d.crit ? GOLD : EMBER);
        if (this.counts.length < this.grade.numbers && d.amount >= 1 && (d.crit || !this.counts.some((c) => c.age < 0.25 && Math.abs(c.x - d.x) < 0.9 && Math.abs(c.z - d.z) < 0.6))) this.counts.push({ text: String(Math.round(d.amount)), x: d.x + (Math.random() - 0.5) * 0.5, z: d.z, age: 0, crit: d.crit });
        return;
      }
      case 'kill': {
        if (!this.sees(d.x, d.z, 2)) return;
        const size = this.sizeOf({ kind: d.kind, elite: d.elite, rank: 0 });
        const side = sideOf(d.face, 5);
        if (this.fallen.length < 60) this.fallen.push({ kind: d.kind, x: d.x, z: d.z, ...side, step: d.kind === 'archer' ? 8 : 2, size, rank: Math.min(3, Math.floor(s.time / 330)), age: 0 });
        this.burst(d.x, 0.6 * size, d.z, d.kind === 'knight' || d.elite ? 22 : 5, 2.4 * size, d.kind === 'mara' ? COLD : BONE, { size: 0.05 * size });
        if (d.elite || d.kind === 'knight') this.shake(0.12);
        return;
      }
      case 'burst':
        return this.shake(0.03);
      case 'swing':
        return;
      case 'hurt':
        this.burst(d.x, 1, d.z, 5, 2.6, BLOOD);
        if (d.hero === seat) this.shake(0.1);
        return;
      case 'down':
        this.burst(d.x, 0.9, d.z, 34, 4.4, EMBER, { life: 0.9 });
        return this.shake(0.24);
      case 'rise':
      case 'heal':
        return this.burst(d.x, 0.4, d.z, d.type === 'rise' ? 26 : 8, 1.6, GOLD, { fall: -1.6, life: 0.9 });
      case 'drop':
        return this.burst(d.x, 0.5, d.z, 12, 2.6, d.kind === 'heart' ? BLOOD : d.kind === 'lure' ? SOUL : GOLD, { fall: -1 });
      case 'brazier':
        if (!d.lit) return;
        this.burst(d.x, 1, d.z, 40, 4, EMBER, { life: 1.1 });
        return this.shake(0.1);
      case 'level':
        this.seal = 1;
        for (const h of s.heroes) if (!h.gone && !h.down) this.burst(h.x, 0.2, h.z, 16, 1.8, GOLD, { fall: -2, life: 1 });
        return;
      case 'elite':
        return this.shake(0.12);
      case 'morok':
        this.burst(d.x, 1.5, d.z, 60, 6, COLD, { life: 1.2 });
        return this.shake(0.32);
      case 'over':
        if (d.won) {
          this.seal = 2.2;
          this.burst(0, 1, 0, 80, 7, GOLD, { fall: -0.6, life: 2.2 });
        }
        return;
    }
  }

  dispose(): void {
    this.gone = true;
    this.canvas.removeEventListener('webglcontextrestored', this.again);
    for (const one of this.made) one.dispose();
    for (const batch of [this.marks, this.blaze, this.licks, this.sparks]) batch.dispose();
    this.renderer.dispose();
    // A browser keeps only a few of these, and the table behind needs one too.
    this.renderer.forceContextLoss();
  }
}
