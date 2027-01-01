import {
  CanvasTexture,
  Color,
  CustomBlending,
  ACESFilmicToneMapping,
  Euler,
  Fog,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  NoToneMapping,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OneMinusSrcColorFactor,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  ShaderMaterial,
  SrcAlphaFactor,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  ZeroFactor,
  type Object3D,
  type Texture,
} from 'three';
import { DRAW2, faceIndex, FACE_WILD } from '../games/adun/engine';
import { FrameGate } from '../perf/pace';
import { pixelRatio, type Plan } from '../perf/tiers';
import { BOARD, picturesOf, setsOf, SHARED, type Finish } from './boards';
import { backCell, drawAtlas, isLateBack } from './cardArt';
import { GuestSheet, loadCover, type Cover } from './guests';
import { fontsReady } from './cardInk';
import { atlasTexture, Card3D, CardLayer, cardMaterial, cardUniforms, guestCode, THICK, type CardMaterial, type Flight } from './cardMesh';
import { FORM_ID, type Form } from './outline';
import { Callout } from './callout';
import { ContactShade, Particles, TurnRing } from './effects';
import { DeckGlow } from './deckGlow';
import { Emblem, type Token } from './emblem';
import { hold, sliceOf, splayOf } from './fan';
import { Film } from './film';
import { makeHandGround, REACH } from './handGround';
import { HandLight, handUniforms, sceneLight } from './handLight';
import type { Highlight } from './highlight';
import { gesture, ponder, touchOf, type GestureId, type Pose } from './gesture';
import { CARD_H, CARD_W, NO_INSET, planHand, solveLayout, type HandPlan, type Inset, type TableLayout } from './layout';
import { browseAt, heldPoses, NEAR_STEP, PITCH, seenAt, type HeldPose } from './ownHand';
import { COVER, EXPOSURE, HDR, light } from './light';
import { SUITS, THEME, type BackId, type SkinId, type ThemeId } from './palette';
import { MOODS, Reaction, type Mood } from './reaction';
import { Stickers, type Throw } from './stickers';
import { Comet, HEAD, rimPath } from './rim';
import { Rig } from './rig';
import { placeOf } from './places';
import type { Oval } from './furniture';
import { dressed } from './scenery';
import { sweep } from './scrap';
import { showOf, type Show } from './show';
import { Signature } from './signature';
import { buildRoom, cardRoom, leaveDarkroom, skyNow, skyOf } from './studio';
import { MIRROR_LAYER, TableSurface, WINGS } from './surface';
import { Shelf } from './textures';
import { Trails } from './trails';
import { Vfx, type Moment } from './vfx';
import { Site, Sites } from './site';
import { dissolve } from './veil';
import { landing, tableRoom, type Landing, type Room } from './landing';
import { solveMesa, type Mesa } from './mesa';
import { placePiles, type SpreadId } from './piles';
import { freeSpots } from './yard';
import type { VfxId, WorldId } from '../profile/design';
import type { ArtId } from './synth';

/** How the cards of one player look to everybody. `skin` is the deck, where it is known; `cover` a back they have made. */
export interface Wear {
  back: BackId;
  skin?: SkinId | null;
  cover?: Cover | null;
}

export interface Look {
  theme: ThemeId;
  skin: SkinId;
  symbols: boolean;
  vfx: VfxId;
  world: WorldId;
  piles: SpreadId;
}

/** A part of the window, in CSS pixels. */
export interface View {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Things a game without cards puts on the table. The arena moves them on with every frame and lays their shadows with its own. */
export interface Guest {
  readonly group: Object3D;
  update(dt: number, time: number, calm: number): void;
  shade(contact: ContactShade): void;
}

const E = new Euler();
const FACE_UP = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0));
const FACE_DOWN = new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, Math.PI, 'XYZ'));
const TURN = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const TILT = new Quaternion();
const POSE = new Quaternion();
const BACK = new Quaternion();
const AXIS = new Vector3();
const WAY = new Vector3();
const EYE = new Vector3();
/** How much the audience likes what happened. */
const GLAD: Record<Exclude<Moment, 'play'>, number> = { color: 0.6, stack: 0.8, skip: 0.5, reverse: 0.6, call: 1 };
const CENTRE = new Vector3();

/** Shadow painted over the picture. It leaves the mark of print alone, by which the film knows cards (see cardMesh.ts). */
const PAINT = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const;

/** Where a hand is held, and how. */
class Grip {
  readonly at = new Vector3();
  readonly base = new Quaternion();
  stir = 0;
}

export const ease = {
  linear: (u: number) => u,
  out: (u: number) => 1 - (1 - u) ** 3,
  inOut: (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2),
  in: (u: number) => u * u,
  /** Accelerates into the table: gives throws their slap. */
  slam: (u: number) => (u < 0.7 ? 0.62 * (1 - (1 - u / 0.7) ** 2) : 0.62 + 0.38 * ((u - 0.7) / 0.3) ** 1.6),
};

interface Tween {
  t: number;
  dur: number;
  fn: (u: number) => void;
  done: () => void;
}

export interface FlightOptions {
  dur?: number;
  delay?: number;
  arc?: number;
  /** How far a dealt card swings out sideways. */
  bow?: number;
  spin?: number;
  /** The movement of a hand. Without it the card flies an even arc. */
  hand?: GestureId;
  side?: Vector3;
  ease?: (u: number) => number;
  /** Colour of the ribbon behind it; false flies without one. */
  trail?: string | false;
  still?: Flight['still'];
  onLand?: () => void;
}

/** Cards that lie open on the table as real cards, however long the game is. */
const DISCARD_LIMIT = 20;
/** Seconds the eye takes from one place to the next. */
const GLIDE = 0.8;
/** Seconds a new size has to hold before the table is rebuilt to fit it. */
const REST = 0.15;
/** Milliseconds the next arena waits for its pictures while the old one is still there to look at, and at the very beginning. */
const PATIENCE = 2500;
const FIRST = 1500;
/** Milliseconds for its shaders. Whoever is slower than that shows a table that stutters rather than none. */
const FORGE = 6000;
/** Milliseconds a frame spends on what goes on behind the stage, and when nobody sees the table anyway. */
const [ASIDE, UNSEEN] = [3, 14];

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const TOUCH = new Vector3();
/** How much of a card has come to where it belongs: nothing while it waits in the deck, everything once it is there. */
const arrived = (c: Card3D): number => (!c.flight ? 1 : c.flight.delay > 0 ? 0 : Math.min(1, c.flight.t / c.flight.dur) ** 3);

/** How far the hand turns after the pointer. */
const SWING = 0.045;

export class Arena {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera();
  readonly surface = new TableSurface();
  readonly ring = new TurnRing();
  readonly particles = new Particles();
  readonly callout = new Callout();
  private readonly vfx = new Vfx(this.scene, this.particles);
  readonly reaction: Reaction;
  readonly stickers: Stickers;
  private readonly baseCam = new PerspectiveCamera();
  private readonly rig = new Rig(this.scene);
  /** The arena on stage, with everything that belongs to it alone. At the very beginning it is an empty one. */
  private site = this.found('arena', 'plain');
  /** The arena that was asked for, for as long as it is not ready. */
  private next: Site | null = null;
  /** Every arena that is kept, the one on stage included. */
  private readonly sites = new Sites();
  /** Small pieces of work behind the stage. Every frame does a few of them, those of the arena that is waited for first. */
  private readonly jobs: { site: Site; heavy: boolean; run: () => void }[] = [];
  private pumping: ReturnType<typeof setTimeout> | undefined;
  private freight: { mark: WebGLSync; since: number } | null = null;
  private readonly wings = { cam: new PerspectiveCamera(), sheet: new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 }) };
  private readonly shelf = new Shelf();
  private readonly trails = new Trails();
  private readonly signature = new Signature(this.scene);
  private readonly emblem = new Emblem();
  private readonly deckGlow = new DeckGlow();
  private readonly comet = new Comet();
  private film: Film | null = null;
  private readonly tableCards: CardLayer;
  private readonly handCards: CardLayer;
  private readonly halo: InstancedMesh;
  private readonly handShade: InstancedMesh;
  private readonly handGround: ReturnType<typeof makeHandGround>;
  private readonly contact = new ContactShade(this.surface.uniforms.uExtent!);
  private cards: CardMaterial = cardMaterial(true);
  /** The same cards in the player's own hand, lit by the table. */
  private held: CardMaterial = cardMaterial(true, false, true);
  private readonly handLight = new HandLight();
  private highlight: Highlight = 'subtle';
  /** The colour in play, or null. */
  private suit: number | null = null;
  /** The neutral room cards reflect, and the room of this table. */
  private studio: Texture | null = null;
  private readonly dark = new Color();

  layout!: TableLayout;
  handPlan: HandPlan = { slots: [], arcs: [], cardW: 0, cardH: 0, rows: 0, top: 0 };
  /** Where its cards belong right now. */
  private poses: HeldPose[] = [];
  /** Parts of the screen the table has to stay clear of: notch, rounded corners, home bar. */
  inset: () => Inset = () => NO_INSET;
  /** Called after every relayout so the DOM HUD can follow the seats. */
  onLayout: (l: TableLayout) => void = () => {};
  /** Called with the time between two drawn frames. */
  onFrame: (ms: number) => void = () => {};
  onContextLost: () => void = () => {};
  /** Another arena is being prepared, or has just taken the stage. */
  onNext: (waiting: boolean) => void = () => {};

  /** Seat order: hands[0] is always the local player, then clockwise. */
  hands: Card3D[][] = [[]];
  pile: Card3D[] = [];
  discard: Card3D[] = [];
  private loose = new Set<Card3D>();
  /** Every hand as one thing around its grip: how it stands, and how much it still gives after a card came or went. */
  private readonly grips: Grip[] = [];
  private backs: number[] = [54];
  private wears: readonly Wear[] = [];
  /** Prints of the players whose cards look different from the viewer's. */
  private readonly guests: GuestSheet;
  private readonly recycled: Card3D[] = [];

  /** Seats whose cards are grey right now, each with the mark of whoever greyed them last. */
  private readonly stunned = new Map<number, object>();
  /** What the own hand was told to stand out, for when it is itself again. */
  private marked: { playable: ReadonlySet<number>; dimRest: boolean } = { playable: new Set(), dimRest: false };
  /** The own hand is held together as one packet. */
  private closed = false;

  focus = -1;
  selected = -1;
  timeScale = 1;
  menu = true;
  private look: Look = { theme: 'arena', skin: 'prism', symbols: false, vfx: 'shockwave', world: 'plain', piles: 'pair' };
  /** The table before the player's own wish where the cards should lie. */
  private plainLayout!: TableLayout;
  /** The camera that layout was made for. Under a window onto the table the real one looks past the middle. */
  private readonly plainCam = new PerspectiveCamera();
  private view: View | null = null;
  /** A picture that stands on the table: in the whole window, and in the part of it that is shown right now. */
  private mesa: Mesa | null = null;
  private viewMesa: Mesa | null = null;
  private guest: Guest | null = null;
  /** The eye on its way from where it was to where it belongs. */
  private readonly glide = { t: 1, from: new Vector3(), shift: 0 };
  /** The window in CSS pixels, and layout pixels per one of those: the layout may cover only a part of it. */
  private screen = { w: 1, h: 1, k: 1 };
  private tweens: Tween[] = [];
  private shake = 0;
  private spotTo = new Vector3();
  private spotPower = 0;
  private danger = 0;
  private dangerTo = 0;
  private pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  private time = 0;
  /** Counts what hands have done, so that no movement repeats another. */
  private moves = 0;
  /** The rival whose turn it is. */
  private thinker = -1;
  private last = 0;
  private seats = 3;
  private plan: Plan | null = null;
  private cover: 'open' | 'dim' | 'covered' = 'open';
  /** Frames still to be drawn behind an opaque screen. */
  private unseen = 3;
  private readonly gate = new FrameGate();
  private lost = false;
  private painting = 0;
  private raf = 0;
  private resting = false;
  private glowTo = 1;
  calm = false;
  private lightSet = false;
  private show: Show = showOf({ bloom: 'off' }, 1, 0);
  private share = 1;
  /** What the canvas was sized for. */
  private sized = '';
  /** Time left until a new size is taken over. */
  private restless = 0;
  private want = { x: 6, z: 4 };
  private mist: Fog | null = null;

  constructor(
    readonly canvas: HTMLCanvasElement,
    powerPreference: WebGLPowerPreference,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference });
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.autoClear = true;
    // Asking for errors makes the game wait for every single shader. Players could not do anything about them.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.shelf.queued = true;
    this.scene.add(this.site.root);

    this.tableCards = new CardLayer(this.cards, 300);
    this.handCards = new CardLayer(this.held, 230);
    this.tableCards.mesh.castShadow = true;
    this.tableCards.mesh.receiveShadow = true;
    this.tableCards.mesh.layers.enable(MIRROR_LAYER);
    this.halo = this.makeHalo();
    this.handShade = this.makeHandShade();
    this.handGround = makeHandGround(PAINT);

    this.particles.mesh.layers.enable(MIRROR_LAYER);
    this.trails.mesh.layers.enable(MIRROR_LAYER);
    this.scene.add(this.surface.mesh, this.ring.mesh, this.tableCards.mesh, this.handCards.mesh, this.halo, this.handShade, this.handGround);
    this.scene.add(this.contact.mesh, this.particles.mesh, this.trails.mesh, this.callout.group, this.emblem.group, this.comet.mesh, this.deckGlow.group);
    this.guests = new GuestSheet(this.renderer);
    this.reaction = new Reaction(this.scene, this.renderer);
    this.stickers = new Stickers(this.scene, this.renderer);
    // three.js rebuilds its own state after a lost context, and it listens first. What was only ever on the GPU is up to us.
    canvas.addEventListener('webglcontextlost', () => {
      this.lost = true;
      this.onContextLost();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      leaveDarkroom(this.renderer);
      this.setStudio(this.studio !== null, true);
      this.freight = null;
      // Arenas and pictures were only on the graphics card. Everything starts over with an empty stage.
      this.shelf.reset();
      for (const site of this.sites.all) this.sites.drop(site);
      this.next = null;
      this.site = this.found(this.look.theme, this.look.world);
      this.scene.add(this.site.root);
      this.furnish();
      void this.paintCards(true);
      this.gate.reset();
    });
    document.addEventListener('visibilitychange', () => (document.hidden ? cancelAnimationFrame(this.raf) : this.start()));
    this.resize();
  }

  /* ------------------------------------------------------------ setup */

  /** The lights mirrored in the cards. Only the physical material needs them, so cheaper presets do not keep them. */
  private setStudio(on: boolean, again = false): void {
    if (on === (this.studio !== null) && !again) return;
    this.studio?.dispose();
    this.scene.environment = this.studio = on ? cardRoom(this.renderer) : null;
  }

  /** Compiles everything that may appear later, hidden things included. Otherwise the first wild card would cost a frame or two. */
  private warm(): void {
    const { renderer } = this;
    renderer.setRenderTarget(this.film?.target ?? null);
    renderer.compile(this.scene, this.camera);
    renderer.setRenderTarget(null);
  }

  /** The room the furniture of an arena reflects. Its panorama may still be on its way; the room is hung again when it arrives. */
  private roomOf(site: Site): Texture {
    const { room, sky: air } = BOARD[site.theme];
    const sky = skyNow(room.sky);
    const key = sky ? 'sky' : 'air';
    if (site.room?.key === key) return site.room.map;
    if (sky === undefined) void Promise.all([skyOf(room.sky), site.work]).then(([s]) => s && this.refit(site));
    const map = buildRoom(this.renderer, sky ? { color: room.tint, power: room.power, sky } : { color: air[1], power: 1.5, sky: null }, room.panels);
    site.setRoom({ key, map });
    return map;
  }

  /**
   * Soft shadow each card of the big hand throws on whatever lies behind it. It hangs just under the card's face,
   * so the depth buffer decides what it falls on and it moves with the card at every moment of a hover.
   */
  private makeHandShade(): InstancedMesh {
    const g = new PlaneGeometry(CARD_W + 0.8, CARD_H + 0.8);
    g.setAttribute('iPow', new InstancedBufferAttribute(new Float32Array(120), 1));
    const m = new ShaderMaterial({
      ...PAINT,
      uniforms: { ...light },
      vertexShader:
        'attribute float iPow; varying vec2 vP; varying float vA; void main(){ vP = position.xy; vA = iPow; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec2 vP; varying float vA; uniform float uFilm; ${COVER}
        void main(){ vec2 d = abs(vP) - vec2(${(CARD_W / 2 - 0.095).toFixed(3)}, ${(CARD_H / 2 - 0.095).toFixed(3)});
        float edge = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.095;
        // Only around the outline: a card bent in flight would otherwise dip through its own flat shadow.
        if (edge < -0.03) discard;
        float gap = max(edge, 0.0);
        // A tight contact line and a soft falloff, faded out before the edge of the quad.
        float a = (0.4 * exp(-gap * 9.0) + 0.34 * exp(-gap * 48.0)) * (1.0 - smoothstep(0.24, 0.4, gap));
        gl_FragColor = vec4(0.0, 0.0, 0.0, cover((1.0 - pow(1.0 - a, 0.4545)) * vA)); }`,
    });
    const mesh = new InstancedMesh(g, m, 120);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1;
    mesh.count = 0;
    return mesh;
  }

  /** Light around playable cards: a crisp line right at the edge and a thin veil outside it. */
  private makeHalo(): InstancedMesh {
    const g = new PlaneGeometry(1.7, 2.2);
    const strength = new InstancedBufferAttribute(new Float32Array(120), 1);
    g.setAttribute('iPow', strength);
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      // Screen, not add: on a pale table the halo tints instead of burning out to white.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcColorFactor,
      uniforms: { uGlow: cardUniforms.uGlow, uTime: cardUniforms.uTime, uHalo: handUniforms.uHalo, uPulse: handUniforms.uPulse },
      vertexShader:
        'attribute float iPow; varying vec2 vP; varying float vA; void main(){ vP = position.xy; vA = iPow; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec2 vP; varying float vA; uniform vec3 uGlow; uniform float uTime, uHalo, uPulse;
        void main(){ vec2 d = abs(vP) - vec2(0.405, 0.655); float s = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.095;
        float g = (exp(-max(s, 0.0) * 60.0) * 0.8 + exp(-max(s, 0.0) * 15.0) * 0.42 * uHalo) * step(-0.12, s) * (1.0 - smoothstep(0.24, 0.34, s));
        gl_FragColor = vec4(uGlow * g * vA * uHalo * (1.0 + uPulse * sin(uTime * 4.0)), 0.0);
        #include <colorspace_fragment>
        }`,
    });
    const mesh = new InstancedMesh(g, m, 120);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.renderOrder = 5;
    return mesh;
  }

  setLook(look: Look): void {
    const repaint = look.skin !== this.look.skin || look.symbols !== this.look.symbols || !cardUniforms.uAtlas.value;
    const moved = look.piles !== this.look.piles && !!this.layout;
    this.look = { ...look };
    this.furnish();
    if (moved) this.movePiles();
    if (repaint) void this.paintCards();
  }

  /* ------------------------------------------------------------ arenas */

  private found(theme: ThemeId, world: WorldId): Site {
    const { uExtent, uRes, bLine } = this.surface.uniforms;
    return new Site(`${theme}/${world}`, theme, world, { extent: uExtent!, res: uRes!, tint: bLine! });
  }

  /** The arena with this name: one that is kept, or a plot of land that is still empty. */
  private siteOf(theme: ThemeId, world: WorldId): Site {
    const known = this.sites.get(`${theme}/${world}`);
    if (known) return known;
    const site = this.found(theme, world);
    this.sites.add(site);
    return site;
  }

  /**
   * Brings the arena that is wanted onto the stage. The one that stands there already is brought up to date on the spot; any
   * other is prepared behind it, and the old one stays in the picture until everything is ready.
   */
  private furnish(): void {
    const { plan, look } = this;
    if (!plan || !this.layout || this.lost) return;
    this.outfit(plan);
    const site = this.siteOf(look.theme, look.world);
    this.next = site === this.site ? null : site;
    if (this.next) void this.prepare(site);
    else {
      this.build(site);
      this.enter();
      this.warm();
    }
    this.trim();
    this.onNext(this.next !== null);
    this.pace();
  }

  /** What every arena has in common, and what belongs to the player and not to the place. */
  private outfit(plan: Plan): void {
    const { shelf } = this;
    shelf.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const has = (id: ArtId): Texture | null => (plan.tex ? shelf.art(id) : null);
    this.scene.fog = plan.tex ? (this.mist ??= new Fog(0)) : null;
    this.vfx.set(this.look.vfx, plan.detail);
    this.signature.set(plan.detail > 0, has('shock'));
    this.solid = plan.detail > 0;
    this.emblem.set(this.solid);
    this.particles.setSpark(has('spark'));
    cardUniforms.uLinen.value = plan.coat ? has('linen') : null;
    cardUniforms.uFoil.value = plan.coat ? has('foil') : null;
  }

  /** The pictures an arena is made of. */
  private needsOf(site: Site): Site['needs'] {
    const { tex, coat } = this.plan!;
    const board = BOARD[site.theme];
    return tex ? { sets: setsOf(board), art: [...SHARED, ...picturesOf(board), ...(coat ? (['linen', 'foil'] as const) : [])] } : { sets: [], art: [] };
  }

  /** Builds an arena for this size of the table, one part after the other. Every part keeps what still fits. */
  private *parts(site: Site, oval: Oval): Generator<void> {
    const plan = dressed(this.plan!, site.world);
    const board = BOARD[site.theme];
    const theme = THEME[site.theme];
    const { shelf } = this;
    const { art } = (site.needs = this.needsOf(site));
    const has = (id: ArtId): Texture | null => (art.includes(id) ? shelf.art(id) : null);
    const set = (f: Finish) => shelf.set(f.set, plan.tex);
    yield;
    const room = plan.detail > 1 ? this.roomOf(site) : null;
    yield;
    const inlay = has(board.art === 'rune' ? 'rune' : 'circuit');
    site.top = this.surface.make(theme, plan.detail, plan.tex ? { board, set: set(board.top), mat: board.mat ? set(board.mat) : null, inlay, room } : null, plan.coat, site.top);
    site.air.set(theme.air, plan.shards, has(theme.air === 'petals' ? 'petal' : 'spark'), plan.scenery > 0);
    yield;
    // What stands around the table comes last: the old one of another size is stretched until this one takes its place.
    yield* site.diorama.raise(board, site.theme, oval, { plan, shelf, room, uniforms: this.surface.uniforms }, this.spots(site));
    site.built = oval;
    void site.scenery.build(site.theme, oval, plan.scenery, plan.mirror === 'full', board.fog, board.haze);
    const { floor, rail } = board;
    site.rain.set(floor?.art === 'wet' ? { oval, drop: floor.drop, rail, lamps: site.diorama.lamps, eye: this.baseCam.position, ring: has('ripple') } : null, plan);
  }

  private build(site: Site): void {
    for (const _ of this.parts(site, this.want));
    site.ready = true;
  }

  /** Builds an arena on the side, a piece in every frame. `after` belongs to the last piece. */
  private async erect(site: Site, after?: () => void): Promise<void> {
    const parts = this.parts(site, this.want);
    for (let done = false; !done; ) {
      done = true;
      await this.later(site, () => {
        done = !!parts.next().done;
        if (done) after?.();
      });
    }
  }

  /** The table has another size, or something an arena had to do without has arrived. */
  private refit(site: Site): void {
    if (this.lost || !site.ready || !this.sites.has(site)) return;
    void this.erect(site, () => {
      if (site === this.site) this.enter();
      // The shaders are the same as before, and what was replaced is only thrown away after this.
      void this.compile(site.root, ...this.model(site));
    });
  }

  /**
   * How much of the table is there, 0..1: its pictures, its shaders with the first drawing of everything, and the faces of the
   * cards. 1 means that the next frame shows all of it and nothing has to be waited for any more.
   */
  get prepared(): number {
    const site = this.next ?? this.site;
    if (!this.plan || this.lost) return 0;
    const pictures = this.shelf.share(site.needs.sets, this.plan.tex, site.needs.art);
    const stands = site.ready && !this.next;
    const faces = cardUniforms.uAtlas.value !== null;
    const sky = this.plan.detail <= 1 || skyNow(BOARD[site.theme].room.sky) !== undefined;
    // In a tab in the background nothing is drawn, and nobody waits there either.
    const still = this.jobs.length === 0 && !this.shelf.waiting && (this.unseen <= 0 || document.hidden);
    if (stands && faces && sky && still && pictures === 1) return 1;
    return Math.min(0.97, pictures * 0.6 + Number(stands) * 0.25 + Number(faces) * 0.12);
  }

  private prepare(site: Site): Promise<void> {
    return (site.work ??= this.equip(site)
      .catch((e: unknown) => {
        // A table that comes out of its shaders late is still better than none.
        console.error(e);
        if (this.sites.has(site) && !this.lost) this.build(site);
      })
      .then(() => void (site.ready = true)));
  }

  /**
   * Gets an arena ready behind the stage: its pictures, its shaders, and a first drawing of everything in a corner nobody
   * sees. All of it goes in pieces small enough for the frames that are drawn meanwhile.
   */
  private async equip(site: Site): Promise<void> {
    const plan = dressed(this.plan!, site.world);
    const gone = (): boolean => this.lost || !this.sites.has(site);
    const { shelf } = this;
    const patience = sleep(this.site.ready ? PATIENCE : FIRST);
    const { sets, art } = (site.needs = this.needsOf(site));
    const pictures = shelf.arrived(sets, plan.tex, art);
    const painted = plan.scenery ? placeOf(site.theme).catch(() => {}) : null;
    if (plan.detail > 1) await Promise.race([skyOf(BOARD[site.theme].room.sky), patience]);
    await this.erect(site);
    if (gone()) return;
    // At the very beginning the cards and everything else on the table are new, too.
    const rest = this.site.ready ? [] : [this.scene];
    const cast: Mesh[] = this.model(site);
    if (rest.length) for (const token of this.emblem.usual) await this.later(site, () => void cast.push(...this.emblem.prepare(token)));
    for (const root of [site.root, ...rest]) root.traverse((o) => o instanceof Mesh && cast.push(o));
    const drawn = this.forge(site, cast);
    // The place is painted by this very computer: it comes for sure.
    if (painted) {
      await painted;
      await site.scenery.build(site.theme, site.built, plan.scenery, plan.mirror === 'full', BOARD[site.theme].fog, BOARD[site.theme].haze);
      if (gone()) return;
      const walls: Mesh[] = [];
      site.scenery.group.traverse((o) => o instanceof Mesh && walls.push(o));
      cast.push(...walls);
      await this.forge(site, walls);
    }
    await Promise.all([drawn, Promise.race([pictures, patience])]);
    while (shelf.waiting && !gone()) await this.later(site, () => {});
    await Promise.all(site.scenery.maps.map((map) => this.later(site, () => this.renderer.initTexture(map))));
    if (gone()) return;
    await Promise.all(cast.map((m) => this.later(site, () => this.rehearse(m, site), true)));
    // The water makes its first waves.
    await this.later(site, () => site.rain.flow(this.renderer), true);
  }

  /** Orders the shaders one after the other: the driver takes them all at once, but would not draw anything meanwhile. */
  private async forge(site: Site, cast: readonly Mesh[]): Promise<void> {
    const ready: Promise<void>[] = [];
    await Promise.all([
      this.later(site, () => void ready.push(site.rain.warm(this.renderer)), true),
      ...cast.map((m) => this.later(site, () => void ready.push(this.compile(m)), true)),
    ]);
    await Promise.all(ready);
  }

  private model(site: Site): Mesh[] {
    return site.top ? [this.surface.model(site.top)] : [];
  }

  /** Orders the shaders for what hangs on these, as this scene and its lamps need them, and waits until the driver has them. */
  private async compile(...roots: Object3D[]): Promise<void> {
    const { renderer } = this;
    renderer.setRenderTarget(this.film?.target ?? null);
    const all = roots.map((root) => renderer.compileAsync(root, this.camera, this.scene));
    renderer.setRenderTarget(null);
    await Promise.race([Promise.all(all), sleep(FORGE)]);
  }

  /** The first drawing of anything takes the longest, so it happens here: on four pixels, or in the corner of the picture. */
  private rehearse(m: Mesh, site: Site): void {
    if (this.lost || !this.sites.has(site)) return;
    const { renderer, scene, camera, wings: { cam, sheet } } = this;
    cam.copy(camera, false);
    cam.layers.set(WINGS);
    m.layers.enable(WINGS);
    let top: Object3D = m;
    const hidden: Object3D[] = [];
    for (let o: Object3D | null = m; o && o !== scene; o = o.parent) {
      top = o;
      if (o.visible) continue;
      hidden.push(o);
      o.visible = true;
    }
    const guest = !top.parent;
    if (guest) scene.add(top);
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    try {
      if (this.film) renderer.setRenderTarget(sheet);
      else {
        renderer.autoClear = false;
        renderer.setScissorTest(true);
        renderer.setScissor(0, 0, 1, 1);
        renderer.setViewport(0, 0, 1, 1);
      }
      renderer.render(scene, cam);
    } finally {
      renderer.setRenderTarget(null);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, this.screen.w, this.screen.h);
      renderer.autoClear = true;
      renderer.shadowMap.autoUpdate = shadows;
      if (guest) scene.remove(top);
      for (const o of hidden) o.visible = false;
      m.layers.disable(WINGS);
    }
  }

  /** Puts a piece of work off until a frame has time for it. One that gives the graphics card a lot to do has the frame to itself. */
  private later(site: Site, job: () => void, heavy = false): Promise<void> {
    return new Promise((done, fail) => {
      this.jobs.push({
        site,
        heavy,
        run: () => {
          try {
            if (this.sites.has(site)) job();
            done();
          } catch (e) {
            fail(e as Error);
          }
        },
      });
      this.pump();
    });
  }

  /** While nobody watches the table there is no frame to wait for, and in a tab in the background there are none at all. */
  private pump(): void {
    const unwatched = (): boolean => !this.lost && this.jobs.length > 0 && (document.hidden || !this.site.ready || (this.cover === 'covered' && this.unseen <= 0));
    if (this.pumping || !unwatched()) return;
    this.pumping = setTimeout(() => {
      this.pumping = undefined;
      if (!unwatched()) return;
      this.backstage(false);
      this.pump();
    });
  }

  /** Leaves a mark behind the last piece of work, so that we know when the graphics card is through with it. */
  private load(): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    this.freight = mark && { mark, since: performance.now() };
  }

  /** The graphics card still has its hands full. Another heavy piece on top of that would hold up the next frames. */
  private get laden(): boolean {
    const { freight } = this;
    if (!freight) return false;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl.getSyncParameter(freight.mark, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - freight.since < 300) return true;
    gl.deleteSync(freight.mark);
    this.freight = null;
    return false;
  }

  /** What goes on behind the stage after a frame: a picture is hung, a piece of the next arena built, or it steps out. */
  private backstage(drawn: boolean): void {
    const end = performance.now() + (drawn ? ASIDE : UNSEEN);
    do {
      const picture = this.shelf.unpack();
      if (picture) {
        this.renderer.initTexture(picture);
        if (drawn) break;
      } else {
        const first = Math.max(0, this.jobs.findIndex((j) => j.site === this.next));
        const heavy = drawn && this.jobs[first]?.heavy;
        if (heavy && this.laden) break;
        const [job] = this.jobs.splice(first, 1);
        if (!job) break;
        job.run();
        if (heavy) {
          this.load();
          break;
        }
      }
    } while (performance.now() < end);
    const { next } = this;
    if (next?.ready) {
      if (drawn && this.plan!.detail > 0) dissolve(this.canvas);
      this.stage(next);
    }
    // Whoever is still being prepared may need a shader of what has been taken away.
    if (this.sites.all.every((s) => s.ready)) sweep();
  }

  /** The next arena takes the stage. */
  private stage(site: Site): void {
    this.site.root.removeFromParent();
    if (!this.site.ready) {
      // Nothing has been seen so far. A few frames are drawn in any case: the film has shaders of its own.
      this.unseen = 3;
    }
    this.site = site;
    site.seen = true;
    this.next = null;
    this.scene.add(site.root);
    this.enter();
    site.scenery.enter();
    this.fit(this.want.x, this.want.z);
    this.trim();
    this.onNext(false);
    this.pace();
  }

  /** Whatever the stage, the light and the cards have to know about the arena that stands here now. */
  private enter(): void {
    const { site } = this;
    const board = BOARD[site.theme];
    const theme = THEME[site.theme];
    light.uForm.value = FORM_ID[board.form ?? 'oval'];
    if (site.top) this.surface.wear(site.top);
    this.rig.setBoard(board, theme.key, site.diorama.lamps);
    site.rain.enter();
    this.relight();
    if (this.held instanceof MeshStandardMaterial) this.held.envMap = site.room?.map ?? null;
    this.ring.pale = this.comet.pale = theme.pattern === 3;
    this.dark.set(board.fog);
    this.mist?.color.copy(this.dark);
    this.haze();
  }

  /** Lets go of the arenas nobody has looked at for the longest time, and of the pictures only they needed. */
  private trim(guest?: Site): void {
    const { plan, sites } = this;
    if (!plan) return;
    sites.trim(plan.arenas, [this.site, this.next, guest]);
    const needs = sites.all.map((s) => s.needs);
    this.shelf.keep(needs.flatMap((n) => n.sets), plan.tex, [...(plan.tex ? SHARED : []), ...needs.flatMap((n) => n.art)]);
  }

  /** Somebody may be about to pick this arena. It is prepared already, where there is room to keep it. */
  foresee(theme: ThemeId, world: WorldId): void {
    if (!this.plan || this.plan.arenas < 2 || this.lost || this.next || !this.site.ready) return;
    const site = this.siteOf(theme, world);
    void this.prepare(site);
    this.trim(site);
  }

  /**
   * Paints all cards at the size the plan asks for and swaps the texture once it is complete. A newer call wins.
   * The canvas is emptied after the upload: on a phone it would hold as much memory as the texture itself.
   */
  private async paintCards(anew = false): Promise<void> {
    const ticket = ++this.painting;
    const stale = (): boolean => ticket !== this.painting;
    await fontsReady();
    if (stale() || !this.plan) return;
    const { cell } = this.plan;
    void this.guests.setup(Math.min(cell, 256), this.look.symbols, anew);
    const { maxTextureSize, getMaxAnisotropy } = this.renderer.capabilities;
    const sheet = document.createElement('canvas');
    await drawAtlas(sheet, this.look.skin, this.look.symbols, maxTextureSize < 8192 ? Math.min(cell, 256) : cell, stale);
    if (stale() || this.lost) return;
    const tex: CanvasTexture = atlasTexture(sheet, Math.min(cell > 256 ? 8 : 4, getMaxAnisotropy()));
    tex.colorSpace = SRGBColorSpace;
    this.renderer.initTexture(tex);
    sheet.width = sheet.height = 1;
    cardUniforms.uAtlas.value?.dispose();
    cardUniforms.uAtlas.value = tex;
  }

  /** The hand is lit by this table and by the colour in play. */
  private relight(): void {
    this.handLight.set(sceneLight(this.site.theme, this.suit), this.baseCam.quaternion);
  }

  /**
   * Glow of the table 0..1, Eye-Comfort, and the light around playable cards, which goes its own way. Only targets change
   * here; frame() eases the shared uniforms.
   */
  setLight(glow: number, calm: boolean, highlight: Highlight): void {
    this.glowTo = glow;
    this.highlight = highlight;
    this.calm = this.particles.calm = this.ring.calm = this.stickers.calm = calm;
    if (calm) this.shake = 0;
    if (this.lightSet) return;
    this.lightSet = true;
    light.uGlowK.value = glow;
    light.uCalm.value = calm ? 1 : 0;
  }

  private easeLight(dt: number): void {
    const k = 1 - Math.exp(-dt * 12);
    for (const [u, to] of [[light.uGlowK, this.glowTo], [light.uCalm, this.calm ? 1 : 0]] as const) {
      u.value += (to - u.value) * k;
      if (Math.abs(to - u.value) < 0.002) u.value = to;
    }
    if (this.plan) this.show = showOf(this.plan, light.uGlowK.value, light.uCalm.value);
  }

  /**
   * Moves the running table to another performance plan. Only what differs is rebuilt, everything replaced leaves the
   * GPU at once, and neither the cards nor their flights notice.
   */
  setPlan(plan: Plan): void {
    const old = this.plan;
    this.plan = plan;
    const changed = (...keys: (keyof Plan)[]): boolean => !old || keys.some((k) => old[k] !== plan[k]);
    this.pace();
    if (changed('detail', 'coat')) {
      const { detail, coat } = plan;
      const lacquer = detail > 1;
      const before = [this.cards, this.held];
      this.cards = this.tableCards.mesh.material = cardMaterial(lacquer, coat);
      this.held = this.handCards.mesh.material = cardMaterial(lacquer, coat, true);
      for (const m of before) m.dispose();
      this.setStudio(lacquer);
      if (!old || detail > 0 !== old.detail > 0) for (const layer of [this.tableCards, this.handCards]) layer.setShape(detail > 0);
      this.reaction.setQuality(lacquer ? Infinity : 256, lacquer);
      cardUniforms.uSharp.value = lacquer ? 0 : -0.6;
      this.renderer.toneMapping = lacquer ? ACESFilmicToneMapping : NoToneMapping;
      this.renderer.toneMappingExposure = EXPOSURE;
    }
    if (changed('bloom', 'smooth', 'detail')) {
      this.film?.dispose();
      this.film = plan.bloom === 'off' && (plan.smooth === 'basic' || plan.detail < 2) ? null : new Film(this.renderer, this.scene, this.camera, plan.bloom !== 'full', this.dark, plan.smooth !== 'basic');
      light.uFilm.value = this.film ? 1 : 0;
      light.uHdr.value = this.film ? HDR : 1;
    }
    if (changed('shadow')) {
      this.rig.setShadow(plan.shadow);
      this.contact.power = plan.shadow ? 0.34 : 0.5;
    }
    if (changed('lamps')) this.rig.setLamps(plan.lamps);
    if (changed('stickers', 'detail')) this.stickers.setRoom(plan.stickers, plan.detail > 1 ? 384 : plan.detail ? 256 : 160);
    if (changed('trails')) this.trails.setRoom(plan.trails);
    if (changed('particles')) this.particles.setRoom(plan.particles);
    if (changed('cell')) void this.paintCards();
    if (changed('mirror')) this.surface.setMirror(plan.mirror);
    if (changed('shards', 'detail', 'tex', 'coat', 'props', 'scenery', 'shadow', 'mirror', 'lamps')) {
      // What was prepared for another quality is of no use any more.
      for (const site of this.sites.all) if (site !== this.site) this.sites.drop(site);
      if (this.next && this.site.ready && !this.lost) {
        this.build(this.site);
        this.enter();
      }
      this.furnish();
    } else this.trim();
    if (changed('scale', 'mirror', 'bloom', 'smooth', 'detail')) this.sizeCanvas();
    if (changed('fan')) this.hands.forEach((_, i) => this.arrange(i));
    this.gate.reset();
  }

  /** Share of the plan's resolution that is really drawn: the auto-scaler turns this first. */
  setShare(k: number): void {
    if (k === this.share) return;
    this.share = k;
    this.sizeCanvas();
  }

  /** Tells the arena how much of it is in view: a dim backdrop needs fewer frames, a covered one is not drawn at all. */
  setCover(cover: 'open' | 'dim' | 'covered'): void {
    this.cover = cover;
    this.pace();
    this.gate.reset();
  }

  private pace(): void {
    const cap = this.plan?.fps ?? 'max';
    // Behind an opaque screen nothing is drawn, so the frames are free for what is being prepared.
    const most = this.cover === 'open' || (this.cover === 'covered' && this.next) ? Infinity : this.cover === 'dim' ? 30 : 10;
    const limit = Math.min(cap === 'max' ? Infinity : cap, most);
    this.gate.limit = limit === Infinity ? 'max' : limit;
  }

  /** Another world has the whole window: until it is over not even the clock runs here. */
  rest(on: boolean): void {
    if (on === this.resting) return;
    this.resting = on;
    if (on) cancelAnimationFrame(this.raf);
    else this.start();
  }

  start(): void {
    if (this.resting) return;
    cancelAnimationFrame(this.raf);
    this.last = 0;
    this.gate.reset();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      if (this.gate.pass(now)) this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Canvas pixels per CSS pixel under the current plan. */
  get pixelRatio(): number {
    const { w, h } = this.screen;
    return pixelRatio(this.plan?.scale ?? 1, this.plan?.smooth, w * h) * this.share;
  }

  private sizeCanvas(): void {
    const { w, h } = this.screen;
    const dpr = this.pixelRatio;
    // Every resizing takes the pictures of the canvas and the film apart, even to the same size.
    const sized = [w, h, dpr, this.film?.id, this.plan?.mirror].join();
    if (sized === this.sized) return;
    this.sized = sized;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.surface.resize(w * dpr, h * dpr);
    this.film?.setSize(this.canvas.width, this.canvas.height);
    // Resizing wipes the canvas, so the very next frame has to be drawn whatever the frame limit says.
    this.gate.reset();
  }

  resize(): void {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    const mesa = this.view ? this.viewMesa : this.mesa;
    if (mesa) return this.stand(mesa, Math.max(280, w), Math.max(240, h));
    this.glide.t = 1;
    const v = this.view ?? { x: 0, y: 0, w, h };
    // The layout needs some room to work with: a smaller window onto the table shows the same picture scaled down.
    // A window has no badges and buttons to leave room for: measured on a larger screen they hardly count, and the cards grow.
    const k = this.view ? Math.max(1, 760 / v.w, 560 / v.h) : 1;
    const [W, H] = this.view ? [v.w * k, v.h * k] : [Math.max(280, w), Math.max(240, h)];
    this.screen = { w: this.view ? w : W, h: this.view ? h : H, k };
    this.baseCam.clearViewOffset();
    this.plainLayout = solveLayout(this.baseCam, W, H, Math.max(1, this.seats - 1), this.view ? NO_INSET : this.inset());
    this.plainCam.copy(this.baseCam);
    this.layout = placePiles(this.plainLayout, this.look.piles, this.plainCam);
    // The ends of the fan hang low. In a game they run off the screen; under a window onto the table there are buttons.
    if (this.view) this.layout.hand.bottom -= Math.round(this.layout.hand.cardH * 0.17);
    // The table is centred in its part of the window and simply carries on behind whatever covers the rest.
    if (this.view) this.baseCam.setViewOffset(W, H, -v.x * k, -v.y * k, w * k, h * k);
    this.settleIn();
  }

  /** The same table under a picture. Where only the place of the picture has changed, the eye glides over there. */
  private stand(mesa: Mesa, w: number, h: number): void {
    const { baseCam, glide, screen } = this;
    const near = !this.calm && !!this.layout?.mesa && screen.w === w && screen.h === h && this.last > 0;
    // It may be on its way already: then it goes on from there.
    if (near) Object.assign(glide, { from: this.eyeAt(new Vector3()), shift: this.shiftAt(), t: 0 });
    else glide.t = 1;
    this.screen = { w, h, k: 1 };
    baseCam.clearViewOffset();
    this.plainLayout = this.layout = solveMesa(baseCam, w, h, mesa, this.inset());
    this.plainCam.copy(baseCam);
    this.settleIn();
  }

  private eyeAt(out: Vector3): Vector3 {
    const { t, from } = this.glide;
    return out.lerpVectors(from, this.baseCam.position, ease.inOut(t));
  }
  private shiftAt(): number {
    const { t, shift } = this.glide;
    const to = this.baseCam.view?.offsetX ?? 0;
    return shift + (to - shift) * ease.inOut(t);
  }

  /** Everything follows a new layout. */
  private settleIn(): void {
    this.sizeCanvas();
    const l = this.layout;
    this.camera.copy(this.baseCam);
    this.camera.layers.enable(0);
    this.ring.radius = this.surface.uniforms.uRing!.value = l.ringR;
    this.ring.mesh.position.x = 0;
    const { x, z } = l.table;
    this.surface.setExtent(x, z);
    this.rig.setReach(x, z);
    this.relight();
    this.haze();
    this.fit(x, z);
    this.relayout(true);
    // What lay in a free place a moment ago may now lie under somebody's cards.
    this.stickers.clear();
    this.onLayout(l);
  }

  /** The surface takes any size at once. The rail and what stands around it are stretched while the window is being dragged, and rebuilt when it rests. */
  private fit(x: number, z: number): void {
    const { site } = this;
    const { built } = site;
    this.want = { x, z };
    const { rail } = BOARD[site.theme];
    light.uRail.value.set(x + rail.wide, z + rail.wide, rail.high);
    if (!site.ready) return;
    site.diorama.stretch(x / built.x, z / built.z);
    site.scenery.stretch(x / built.x, z / built.z);
    const fits = Math.abs(built.x - x) + Math.abs(built.z - z) < 0.01 && site.diorama.fits(this.spots(site));
    this.restless = fits ? 0 : REST;
  }

  /** Where something may stand around this table: not where a rival sits. */
  private spots(site: Site): number[] {
    return freeSpots(BOARD[site.theme].props, this.want, (v) => this.toScreen(v), this.layout.seats.flatMap((s) => (this.view ? [s.hand] : [s.hand, s.badge])));
  }

  /** The air thickens behind the table, from wherever the camera stands. */
  private haze(): void {
    if (!this.mist) return;
    const far = this.baseCam.position.length();
    this.mist.near = far * 1.12;
    this.mist.far = far * 2.3;
  }

  /** Shows the table in a part of the window; null gives it the whole window back. */
  frameIn(view: View | null, mesa: Mesa | null = null): void {
    if (JSON.stringify([view, mesa]) === JSON.stringify([this.view, this.viewMesa])) return;
    this.view = view;
    this.viewMesa = mesa;
    this.resize();
  }

  /** A picture stands on the table: the table goes to where the page wants it. null gives the table back to the cards. */
  setMesa(mesa: Mesa | null): void {
    if (JSON.stringify(mesa) === JSON.stringify(this.mesa)) return;
    this.mesa = mesa;
    if (!this.view) this.resize();
  }

  /** What a game without cards puts on the table, or nothing. */
  host(guest: Guest | null): void {
    this.guest?.group.removeFromParent();
    this.guest = guest;
    if (!guest) return;
    this.scene.add(guest.group);
    // Its shaders are made aside. Otherwise the whole table would wait for them.
    guest.group.visible = false;
    void this.compile(guest.group).finally(() => void (guest.group.visible = true));
  }

  /** The room this table stands in, for metal that is to shine in it. */
  get roomMap(): Texture | null {
    return this.site.room?.map ?? null;
  }
  /** The rail of this table. */
  get railing(): { wide: number; high: number; form: Form } {
    const { rail, form } = BOARD[this.site.theme];
    return { wide: rail.wide, high: rail.high, form: form ?? 'oval' };
  }

  setPointer(x: number, y: number): void {
    this.pointer.x = x;
    this.pointer.y = y;
  }

  /* ------------------------------------------------------------ cards */

  private make(id: number, back: number): Card3D {
    const c = this.recycled.pop() ?? new Card3D();
    c.id = id;
    c.face = id < 0 ? 0 : faceIndex(id);
    c.back = back;
    c.s = c.ts = 1;
    c.glow = c.dim = c.occ = c.flash = c.bend = c.tGlow = c.tDim = c.tOcc = c.splay = 0;
    c.k = 13;
    c.thin = 1;
    c.dye = c.print = -1;
    c.local = c.spare = false;
    c.flight = null;
    return c;
  }

  /** Dresses the cards of every seat, the viewer's first. A picture that is new here shows as soon as it is decoded. */
  wear(wears: readonly Wear[]): void {
    this.wears = wears;
    this.backs.length = wears.length;
    this.guests.loosen();
    wears.forEach(({ back, cover }, seat) => {
      const late = isLateBack(back);
      const plain = late ? guestCode(this.guests.back(back)) + backCell(back) : backCell(back);
      if (!cover) return this.putOn(seat, plain);
      const own = (image?: HTMLImageElement): void => this.putOn(seat, guestCode(this.guests.cover(cover.id, image)) + backCell(late ? 'ember' : back));
      if (this.guests.hasCover(cover.id)) return own();
      this.putOn(seat, plain);
      void loadCover(cover).then((image) => image && this.wears === wears && own(image));
    });
  }

  private putOn(seat: number, back: number): void {
    this.backs[seat] = back;
    for (const c of this.hands[seat] ?? []) c.back = back;
    // The deck on the table is the viewer's own.
    if (!seat) for (const c of this.pile) c.back = back;
  }

  /** The same for every seat, on a table where nobody else plays. */
  dress(wear: Wear): void {
    this.wear(this.hands.map(() => wear));
  }

  /** The face of a card as its owner has it. Where that is the viewer's own deck, no second print is needed. */
  private printOf(seat: number, face: number): number {
    const skin = seat ? this.wears[seat]?.skin : null;
    return skin && skin !== this.look.skin ? this.guests.face(face, skin) : -1;
  }

  /** Clears the table for `n` seats. */
  reset(n: number, wears: readonly Wear[]): void {
    this.seats = n;
    this.hands = Array.from({ length: n }, () => []);
    this.grips.length = 0;
    this.suit = null;
    this.relight();
    this.pile = [];
    this.discard = [];
    this.wear(wears);
    this.loose.clear();
    this.tweens.forEach((t) => t.done());
    this.tweens = [];
    this.reaction.stop();
    this.stickers.clear();
    this.emblem.clear();
    this.stunned.clear();
    this.closed = false;
    this.focus = this.selected = -1;
    this.menu = false;
    this.danger = this.dangerTo = 0;
    this.resize();
  }

  private pileGap(): number {
    return this.seats >= 7 ? 0.0056 : 0.0082;
  }

  private pileSlot(c: Card3D, i: number): void {
    const jitter = Math.sin(i * 91.7) * 0.5 + Math.sin(i * 13.3) * 0.5;
    const { drawPos, drawTwist } = this.layout;
    // A table without a deck still counts its cards. They are out of sight under the first one that was played.
    const { away } = this;
    c.tp.set(drawPos.x + jitter * 0.022, away ? 0.002 : (i + 0.5) * this.pileGap() + 0.004, drawPos.z + Math.sin(i * 47.1) * 0.018);
    c.tq.setFromAxisAngle(Y, drawTwist + jitter * 0.045).multiply(FACE_DOWN);
    c.ts = 1;
    c.thin = this.pileGap() / THICK;
    c.tOcc = 0;
    c.spare = away;
  }

  /** The player wants no deck on the table. For the deal there is one all the same, or the cards would come from nowhere. */
  private get away(): boolean {
    return !this.layout.deck && this.discard.length > 0;
  }

  /** The deck sinks under the played cards, and only then it is gone. */
  private tuck(): void {
    this.pile.forEach((c, i) => {
      this.pileSlot(c, i);
      c.spare = false;
    });
    void this.wait(0.4).then(() => this.pile.forEach((c) => (c.spare = this.away)));
  }

  /** The player has picked another place for the piles: the deck is lifted over there in one piece, the played cards slide. */
  private movePiles(): void {
    const { deck } = this.layout;
    this.layout = placePiles(this.plainLayout, this.look.piles, this.plainCam);
    this.discard.forEach((c, i) => this.discardSlot(c, i));
    if (!this.layout.deck) this.tuck();
    else {
      this.pile.forEach((c, i) => {
        this.pileSlot(c, i);
        if (!c.flight) void this.fly(c, { dur: 0.5, arc: deck ? 0.9 : 0.5, trail: false });
      });
    }
    this.onLayout(this.layout);
  }

  private discardSlot(c: Card3D, i: number): void {
    const seed = c.id * 12.9898 + 4.1;
    const r1 = (Math.sin(seed) * 43758.5) % 1;
    const r2 = (Math.sin(seed * 1.7) * 23421.6) % 1;
    const r3 = (Math.sin(seed * 2.3) * 9341.2) % 1;
    const { discardPos } = this.layout;
    c.tp.set(discardPos.x + r1 * 0.17, 0.014 + i * THICK * 0.92, discardPos.z + r2 * 0.13);
    c.tq.setFromAxisAngle(Y, r3 * 0.62).multiply(FACE_UP);
    c.ts = 1;
    c.thin = 1;
    c.tOcc = 0;
  }

  /** Recomputes every target. `snap` moves cards there at once. */
  relayout(snap = false): void {
    if (!this.layout) return;
    this.pile.forEach((c, i) => this.pileSlot(c, i));
    this.discard.forEach((c, i) => this.discardSlot(c, i));
    this.hands.forEach((_, i) => this.arrange(i));
    if (snap) {
      for (const c of this.everyCard()) {
        if (c.flight) continue;
        c.at.copy(c.p.copy(c.tp));
        c.aq.copy(c.q.copy(c.tq));
        c.s = c.ts;
      }
    }
  }

  /** Top cards first: the depth test then throws the covered ones away before any of their pixels is shaded. */
  private *everyCard(): Generator<Card3D> {
    for (const heap of [this.pile, this.discard, this.hands[0]!]) for (let i = heap.length - 1; i >= 0; i--) yield heap[i]!;
    for (let h = 1; h < this.hands.length; h++) yield* this.hands[h]!;
    yield* this.loose;
  }

  /** Lays out one hand: a fan that stands on the table in front of a rival, or the big one of the local player. */
  arrange(seat: number): void {
    const hand = this.hands[seat];
    if (!hand || !this.layout) return;
    if (seat === 0) {
      this.arrangeLocal(hand);
      return;
    }
    const spot = this.layout.seats[seat - 1];
    if (!spot) return;
    const n = hand.length;
    const grip = (this.grips[seat] ??= new Grip());
    // It breathes from where it stands.
    grip.base.setFromAxisAngle(Y, spot.yaw);
    grip.at.copy(spot.pos);
    const way = spot.side < 0 ? -1 : 1;
    // On the cheapest preset a very long hand keeps its width but draws only some of its cards, spread evenly from end to end.
    const shown = Math.min(n, this.plan?.fan ?? n);
    const pitch = (n - 1) / Math.max(1, shown - 1);
    const drawn = Array.from({ length: shown }, (_, k) => Math.round(k * pitch));
    const splay = (splayOf(n) / Math.max(1, n - 1)) * pitch;
    const apart = sliceOf(n) * pitch;
    hand.forEach((c, i) => {
      const front = way < 0 ? n - 1 - i : i;
      const rank = drawn.indexOf(front);
      c.spare = rank < 0;
      hold(spot, c.spare ? front : rank * pitch, n, c.tp, c.tq);
      // The back faces the table, the face stays with its owner.
      c.tq.multiply(TURN);
      c.ts = spot.scale;
      c.thin = 1;
      c.back = this.backs[seat] ?? 54;
      c.k = 13;
      // Shadow on the part next to the overlapping neighbour (mirrored: we look at the back).
      const last = front === n - 1 || !!hand[way < 0 ? i - 1 : i + 1]?.flight;
      c.tOcc = last ? 0 : way < 0 ? -Math.max(0.02, 1 - apart) : Math.min(0.99, apart);
      c.splay = last ? 0 : splay;
      c.tGlow = 0;
      c.tDim = this.stunned.has(seat) ? 2 : 0;
    });
  }

  /** Camera-space placement in pixels: keeps the hand inside the viewport on any screen. */
  private toHandSpace(x: number, y: number, depth: number, out: Vector3): Vector3 {
    const { W, H } = this.layout;
    const half = depth * Math.tan((this.baseCam.fov * Math.PI) / 360);
    out.set(((x / W) * 2 - 1) * half * this.baseCam.aspect, (1 - (y / H) * 2) * half, -depth);
    return out.applyMatrix4(this.baseCam.matrixWorld);
  }

  private get handDepth(): number {
    return this.baseCam.near * 2.6;
  }

  /** The hand is one slanted plane. How much further away than its middle it is at this height of the view (in tangents). */
  private slant(ry: number): number {
    const { H } = this.layout;
    const mid = (1 - ((this.handPlan.top + this.layout.hand.bottom) / 2 / H) * 2) * Math.tan((this.baseCam.fov * Math.PI) / 360);
    const lean = Math.tan(PITCH);
    return (1 - lean * mid) / (1 - lean * ry);
  }

  private arrangeLocal(hand: Card3D[]): void {
    const { W, H, portrait, hand: box } = this.layout;
    const plan = planHand(box, hand.length, W);
    this.handPlan = plan;
    const half = Math.tan((this.baseCam.fov * Math.PI) / 360);
    // Cards that can be played stand out by a few pixels on any screen.
    const raise = Math.max(8, Math.min(12, plan.cardH * 0.065));
    const poses = heldPoses(plan, this.focus, { W, H, portrait, box, px: (2 * half) / H / 0.09 }, (i) => (hand[i]!.tGlow > 0.5 ? raise : hand[i]!.tDim > 0.5 ? -raise * 0.3 : 0));
    this.poses = poses;
    const mid = plan.slots[(hand.length - 1) >> 1];
    hand.forEach((c, i) => {
      let { x, y, roll, yaw } = poses[i]!;
      const { grow, near } = poses[i]!;
      if (this.closed) {
        ({ x, y } = mid!);
        roll = (i - (hand.length - 1) / 2) * 0.012;
        yaw = plan.rows > 1 ? 0 : roll * 0.3;
      }
      const depth = this.handDepth * (1 - near * 0.09) * this.slant((1 - (y / H) * 2) * half);
      this.toHandSpace(x, y, depth, c.tp);
      c.tq.copy(this.baseCam.quaternion).multiply(TILT.setFromEuler(E.set(-PITCH, yaw, roll, 'XYZ')));
      c.ts = (plan.cardW * grow * 2 * depth * half) / H / CARD_W;
      // A larger card is also thicker. Its face stays in its own layer.
      c.tp.addScaledVector(AXIS.set(0, 0, 1).applyQuaternion(c.tq), (THICK / 2) * c.ts * (1 / grow - 1));
      c.thin = 1;
      c.spare = false;
      c.back = this.backs[0] ?? 54;
      // drawHalo() gives this hand real shadows: a target could not keep up with cards that lift and part.
      c.tOcc = c.splay = 0;
      c.k = 17;
    });
    const grip = (this.grips[0] ??= new Grip());
    grip.base.copy(this.baseCam.quaternion);
    this.toHandSpace(W / 2, (plan.top + box.bottom) / 2, this.handDepth, grip.at);
  }

  /** Puts the wide shadow under the hand as it is now. It comes with the cards and spreads as they come. */
  private settle(): void {
    const { handGround: g, handPlan: plan } = this;
    const { H, hand: box } = this.layout;
    const here = this.hands[0]!.map(arrived);
    const power = Math.max(0, ...here);
    g.visible = power > 0.002;
    if (!g.visible) return;
    g.material.uniforms.uPower!.value = power;
    const all = plan.slots.reduce((sum, _, i) => sum + (here[i] ?? 0), 0);
    const mid = plan.slots.reduce((sum, s, i) => sum + s.x * (here[i] ?? 0), 0) / all;
    const ends = plan.slots.flatMap((s, i) => [-1, 1].map((side) => mid + (s.x + (side * s.w) / 2 - mid) * (here[i] ?? 0)));
    const [x0, x1] = [Math.min(...ends), Math.max(...ends)];
    const side = plan.cardW * REACH.side;
    const top = plan.top - plan.cardH * REACH.up;
    const low = box.bottom + plan.cardH * REACH.down;
    const depth = this.handDepth * 1.12;
    this.toHandSpace((x0 + x1) / 2, (top + low) / 2, depth, g.position);
    g.quaternion.copy(this.baseCam.quaternion);
    const px = (2 * depth * Math.tan((this.baseCam.fov * Math.PI) / 360)) / H;
    g.scale.set((x1 - x0 + side * 2) * px, (low - top) * px, 1);
  }

  setFocus(i: number): void {
    if (i === this.focus) return;
    this.focus = i;
    this.arrange(0);
  }

  /**
   * The card of the own hand at this point of the page, or -1. While a pointer looks through the hand, that is the one
   * whose place it is over. With `seen` it is the one drawn there right now, for a finger that comes down on it.
   */
  pick(px: number, py: number, seen = false): number {
    const { k } = this.screen;
    if (!this.hands[0]!.length) return -1;
    return (seen ? seenAt : browseAt)(this.handPlan, this.poses, this.focus, (px - (this.view?.x ?? 0)) * k, (py - (this.view?.y ?? 0)) * k);
  }

  /** How far card `i` has made room to the side for the chosen one, in pixels of the page. */
  aside(i: number): number {
    return ((this.poses[i]?.x ?? 0) - (this.handPlan.slots[i]?.x ?? 0)) / this.screen.k;
  }

  /** Marks playable cards: lit and slightly raised; the rest are dimmed when `dimRest`. */
  mark(playable: ReadonlySet<number>, dimRest: boolean): void {
    this.marked = { playable, dimRest };
    const stunned = this.stunned.has(0);
    this.hands[0]!.forEach((c) => {
      c.tGlow = !stunned && playable.has(c.id) ? 1 : 0;
      c.tDim = stunned ? 2 : dimRest && !playable.has(c.id) ? 1 : 0;
    });
    this.arrange(0);
  }

  /** The hand of somebody who misses a turn goes grey for a moment. */
  numb(seat: number, seconds: number): void {
    const mark = {};
    const show = (): void => (seat ? this.arrange(seat) : this.mark(this.marked.playable, this.marked.dimRest));
    this.stunned.set(seat, mark);
    show();
    void this.wait(seconds).then(() => {
      // Skipped again in the meantime, or the table was cleared.
      if (this.stunned.get(seat) !== mark) return;
      this.stunned.delete(seat);
      show();
    });
  }

  /* ------------------------------------------------------------ flights */

  fly(c: Card3D, o: FlightOptions = {}): Promise<void> {
    // Eye-Comfort: same timing, but a low, level glide.
    if (this.calm) o = { ...o, arc: (o.arc ?? 1.2) * 0.5, spin: 0, hand: undefined, ease: ease.inOut };
    // The timer guarantees progress even if the card is recycled mid-air by a resync.
    const timeout = this.wait((o.delay ?? 0) + (o.dur ?? 0.45) + 0.2);
    const landed = new Promise<void>((resolve) => {
      const flight: Flight = {
        t: 0,
        dur: o.dur ?? 0.45,
        delay: o.delay ?? 0,
        p0: c.p.clone(),
        q0: c.q.clone(),
        s0: c.s,
        arc: o.arc ?? 1.2,
        side: o.side ?? null,
        spin: o.spin ?? 0,
        hand: o.hand ?? null,
        touch: touchOf(++this.moves),
        ease: o.ease ?? ease.inOut,
        still: o.still,
        onLand: () => {
          o.onLand?.();
          resolve();
        },
      };
      c.flight = flight;
    });
    if (!this.calm && o.trail !== false && (o.arc ?? 1.2) >= 0.5) this.trails.follow(c, o.trail ?? '#ffdca0');
    return Promise.race([landed, timeout]);
  }

  /** A sideways bow for a flight, always to the right of its way. */
  private sweep(from: Vector3, to: Vector3, wide: number): Vector3 {
    return new Vector3().subVectors(to, from).setY(0).cross(Y).normalize().multiplyScalar(wide);
  }

  /** The way from the deck to a hand: a bow like any other, but where the deck lies at the edge it goes round by the middle of the table. */
  private outOf(c: Card3D, seat: number, wide: number): Vector3 {
    const side = this.sweep(c.p, c.tp, wide);
    if (!seat || Math.hypot(c.p.x, c.p.z) < 1.4) return side;
    const [x, z] = [c.p.x + c.tp.x, c.p.z + c.tp.z];
    return x * side.x + z * side.z > 0 ? side.negate() : side;
  }

  /** A card that has to cross the whole table needs a moment longer than one that goes next door. */
  private unhurried(c: Card3D, seat: number, dur: number): number {
    if (!seat) return dur;
    return dur * Math.min(1.28, Math.max(1, (Math.hypot(c.tp.x - c.p.x, c.tp.z - c.p.z) / 4.2) ** 0.5));
  }

  tween(dur: number, fn: (u: number) => void): Promise<void> {
    return new Promise((done) => this.tweens.push({ t: 0, dur, fn, done }));
  }
  wait(sec: number): Promise<void> {
    return this.tween(sec, () => {});
  }
  /** Everything that is under way reaches its end now. */
  finish(): void {
    for (const c of [...this.everyCard()]) {
      if (!c.flight) continue;
      c.flight.delay = 0;
      c.flight.t = c.flight.dur;
      this.stepCard(c, 0);
    }
    for (const tw of this.tweens.splice(0)) {
      tw.fn(1);
      tw.done();
    }
  }

  /** Brings pile and hand sizes in line with the authoritative state without animating. */
  sync(counts: number[], hand: number[], drawCount: number, discard: number[]): void {
    while (this.pile.length > drawCount) this.recycled.push(this.pile.pop()!);
    while (this.pile.length < drawCount) {
      const c = this.make(-1, this.backs[0] ?? 54);
      this.pileSlot(c, this.pile.length);
      c.p.copy(c.tp);
      c.q.copy(c.tq);
      this.pile.push(c);
    }
    this.hands.forEach((cards, seat) => {
      if (seat === 0) return;
      const want = counts[seat] ?? 0;
      while (cards.length > want) this.recycled.push(cards.pop()!);
      while (cards.length < want) cards.push(this.spawnAt(seat));
      cards.forEach((c) => (c.id = -1));
    });
    const { away } = this;
    this.syncLocal(hand);
    const top = discard[discard.length - 1];
    if (top !== undefined && this.discard[this.discard.length - 1]?.id !== top) {
      this.discard = discard.map((id, i) => {
        const c = this.make(id, this.backs[0] ?? 54);
        this.discardSlot(c, i);
        c.p.copy(c.tp);
        c.q.copy(c.tq);
        return c;
      });
    }
    if (away !== this.away) this.pile.forEach((c, i) => this.pileSlot(c, i));
    this.hands.forEach((_, i) => this.arrange(i));
  }

  private spawnAt(seat: number): Card3D {
    const c = this.make(-1, this.backs[seat] ?? 54);
    const spot = this.layout.seats[seat - 1];
    if (spot) c.at.copy(c.p.copy(spot.pos).setY(spot.air));
    return c;
  }

  /** Reorders and re-labels the local hand to match `ids`, keeping card objects where possible. */
  syncLocal(ids: number[]): void {
    const pool = [...this.hands[0]!];
    const next = ids.map((id) => {
      const at = pool.findIndex((c) => c.id === id);
      return at >= 0 ? pool.splice(at, 1)[0]! : null;
    });
    const blanks = pool;
    this.hands[0] = ids.map((id, i) => {
      const c = next[i] ?? blanks.pop() ?? this.make(id, this.backs[0] ?? 54);
      if (c.id !== id) {
        c.id = id;
        c.face = faceIndex(id);
      }
      c.local = !c.flight;
      return c;
    });
    this.recycled.push(...blanks);
    if (this.focus >= ids.length) this.focus = -1;
    this.arrange(0);
  }

  /** The own hand closes, is put in order while nobody can look, and opens again. */
  async gather(ids: number[], seconds: number): Promise<void> {
    const { hands } = this;
    this.closed = true;
    this.arrange(0);
    await this.wait(seconds * 0.45);
    // The table was cleared, or the hands have moved on.
    if (this.hands !== hands) return;
    this.syncLocal(ids);
    this.closed = false;
    this.arrange(0);
    await this.wait(seconds * 0.55);
  }

  /** A ripple runs up through the pile: the cards are about to be dealt. */
  riffle(seconds: number): Promise<void> {
    const { pile } = this;
    const high = this.calm ? 0.1 : 0.32;
    return this.tween(seconds, (u) => {
      pile.forEach((c, i) => {
        const up = i / pile.length;
        c.p.y = c.tp.y + Math.sin(Math.PI * Math.min(1, Math.max(0, u * 1.4 - up * 0.4))) * up * high;
      });
    });
  }

  setPile(count: number): void {
    this.pile = [];
    for (let i = 0; i < count; i++) {
      const c = this.make(-1, this.backs[0] ?? 54);
      this.pileSlot(c, i);
      c.p.copy(c.tp);
      c.q.copy(c.tq);
      this.pile.push(c);
    }
  }

  /** Takes the top card of the pile and sends it to a hand. */
  drawTo(seat: number, id: number, o: FlightOptions = {}): Promise<void> {
    const c = this.pile.pop() ?? this.spawnPile();
    if (this.away) {
      // Nobody can pull it off a deck: it grows out of the middle, over the cards that lie there.
      c.p.set(this.layout.discardPos.x, this.discard.length * THICK + 0.06, this.layout.discardPos.z);
      c.s = 0.01;
    }
    const still = { back: c.back, thin: c.thin };
    c.thin = 1;
    c.id = id;
    if (id >= 0) c.face = faceIndex(id);
    const hand = this.hands[seat]!;
    if (seat === 0) hand.push(c);
    else hand.splice(this.layout.seats[seat - 1]!.side < 0 ? 0 : hand.length, 0, c);
    c.back = this.backs[seat] ?? 54;
    this.arrange(seat);
    const landing = this.fly(c, {
      side: this.outOf(c, seat, o.bow ?? 0.35),
      arc: seat === 0 ? 0.6 : 1.3,
      hand: 'pull',
      still,
      ...o,
      dur: this.unhurried(c, seat, o.dur ?? 0.42),
      onLand: () => {
        if (seat === 0) c.local = true;
        this.stir(seat, 0.6);
        o.onLand?.();
      },
    });
    if (seat) {
      // The card below stays lit until this one really lies on it.
      this.arrange(seat);
      void landing.then(() => this.arrange(seat));
    }
    return landing;
  }

  private spawnPile(): Card3D {
    const c = this.make(-1, this.backs[0] ?? 54);
    this.pileSlot(c, 0);
    c.p.copy(c.tp);
    c.q.copy(c.tq);
    return c;
  }

  /** A hand gives a little when a card comes or goes. */
  private stir(seat: number, power: number): void {
    const grip = this.grips[seat];
    if (grip) grip.stir = Math.max(grip.stir, power);
  }

  /** Throws a card from a hand onto the discard pile. */
  throwCard(seat: number, id: number, o: FlightOptions = {}): Promise<void> {
    const hand = this.hands[seat]!;
    // A rival plays the card it was toying with, or any other: nobody sees which one it is.
    let at = seat === 0 ? hand.findIndex((c) => c.id === id) : ponder(this.time, seat, hand.length).card;
    if (at < 0) at = hand.length - 1;
    const c = hand.splice(at, 1)[0] ?? this.spawnAt(seat);
    if (seat === 0) this.focus = this.selected = -1;
    // It leaves from where it was seen last, not from where it would lie in a hand that stands still.
    c.p.copy(c.at);
    c.q.copy(c.aq);
    this.stir(seat, 1);
    this.arrange(seat);
    // The gap closes from both sides, the nearest cards first.
    hand.forEach((d, i) => (d.k -= Math.min(8, Math.abs(i + 0.5 - at) * 1.3)));
    // Cards that hurt are brought down hard, the others are tossed.
    const face = faceIndex(id);
    const landing = this.land(c, id, { hand: face >= 52 || face % 13 === DRAW2 ? 'slap' : 'toss', side: this.sweep(c.p, this.layout.discardPos, 0.55), ...o });
    c.print = this.printOf(seat, face);
    return landing;
  }

  /** Any loose card onto the discard pile. */
  land(c: Card3D, id: number, o: FlightOptions = {}): Promise<void> {
    c.local = c.spare = false;
    c.id = id;
    c.face = faceIndex(id);
    c.tGlow = c.tDim = c.glow = c.dim = c.tOcc = c.occ = 0;
    c.dye = c.print = -1;
    this.discard.push(c);
    this.discard.forEach((d, i) => {
      // Sink older cards instead of growing the heap forever.
      this.discardSlot(d, i - Math.max(0, this.discard.length - DISCARD_LIMIT));
    });
    return this.fly(c, {
      dur: 0.42,
      arc: 1.5,
      ease: ease.slam,
      trail: c.face < 52 ? SUITS[Math.floor(c.face / 13)]!.light : '#ffffff',
      ...o,
      onLand: () => {
        while (this.discard.length > DISCARD_LIMIT) this.recycled.push(this.discard.shift()!);
        c.flash = 0.35;
        // It comes down on one edge and the weight pulls it flat.
        if (!this.calm) {
          c.q.premultiply(TILT.setFromAxisAngle(AXIS.set(Math.sin(id * 2.4), 0, Math.cos(id * 2.4)), 0.075));
          c.p.y += 0.055;
        }
        o.onLand?.();
      },
    });
  }

  openCard(id: number): Promise<void> {
    const c = this.pile.pop() ?? this.spawnPile();
    c.thin = 1;
    const first = !this.layout.deck && !this.discard.length;
    const landing = this.land(c, id, { dur: 0.62, arc: 1.7, ease: ease.inOut });
    if (first) this.tuck();
    return landing;
  }

  /** Discards slide back under the pile. */
  async reshuffle(count: number): Promise<void> {
    const top = this.discard.pop();
    const moving = this.discard;
    this.discard = top ? [top] : [];
    moving.forEach((c) => this.loose.add(c));
    await Promise.all(
      moving.map((c, i) => {
        this.pileSlot(c, i);
        c.thin = 1;
        return this.fly(c, { delay: i * 0.025, dur: 0.4, arc: this.away ? 0.12 : 0.9 });
      }),
    );
    moving.forEach((c) => {
      this.loose.delete(c);
      this.recycled.push(c);
    });
    this.setPile(count);
  }

  /** Hands trade places. `map[i]` is the seat that receives hand i. */
  async moveHands(map: number[], newLocal: number[], stagger = 0.03): Promise<void> {
    const before = this.hands;
    const after: Card3D[][] = before.map(() => []);
    before.forEach((h, i) => (after[map[i]!] = h));
    this.hands = after;
    this.focus = this.selected = -1;
    const flights: Promise<void>[] = [];
    after.forEach((hand, to) => {
      const from = map.indexOf(to);
      if (from === to) return;
      if (to === 0) {
        hand.forEach((c, i) => {
          c.id = newLocal[i] ?? -1;
          if (c.id >= 0) c.face = faceIndex(c.id);
        });
      } else hand.forEach((c) => (c.id = -1));
      this.arrange(to);
      const a = from === 0 ? new Vector3(0, 0, 4) : this.layout.seats[from - 1]!.pos;
      const b = to === 0 ? new Vector3(0, 0, 4) : this.layout.seats[to - 1]!.pos;
      // Both hands curve to their own right, so crossing swaps never collide.
      const side = new Vector3().subVectors(b, a).cross(Y).normalize().multiplyScalar(-1.5);
      hand.forEach((c, i) => {
        c.local = false;
        c.tGlow = c.tDim = 0;
        flights.push(
          this.fly(c, {
            delay: i * Math.min(stagger, 0.35 / hand.length),
            dur: 0.78,
            arc: 1.1 + (i % 3) * 0.12,
            side,
            spin: 1,
            onLand: () => {
              if (to === 0) c.local = true;
            },
          }),
        );
      });
    });
    await Promise.all(flights);
  }

  /** Lifts an offender's hand to the centre, face up. Returns a function that sends it back. */
  async reveal(seat: number, ids: number[], guilty: (id: number) => boolean): Promise<() => Promise<void>> {
    const hand = this.hands[seat]!;
    const cards = hand.slice(0, ids.length);
    while (cards.length < ids.length) cards.push(this.spawnAt(seat));
    const { W, H, stage } = this.layout;
    const n = ids.length;
    const depth = this.baseCam.near * 3.4;
    const perPx = (2 * depth * Math.tan((this.baseCam.fov * Math.PI) / 360)) / H;
    const cardW = Math.min(stage.h * 0.3, W * 0.22, (stage.w * 0.96) / (1 + (n - 1) * 0.42));
    const step = Math.min(cardW * 0.82, (stage.w * 0.97 - cardW) / Math.max(1, n - 1));
    const state = cards.map((c) => ({ c, id: c.id, face: c.face, local: c.local }));
    await Promise.all(
      cards.map((c, i) => {
        c.local = c.spare = false;
        c.id = ids[i]!;
        c.face = faceIndex(ids[i]!);
        c.print = this.printOf(seat, c.face);
        const u = i - (n - 1) / 2;
        this.toHandSpace(stage.x + stage.w / 2 + u * step, stage.y + stage.h * 0.36 + Math.min(u * u * 1.2, stage.h * 0.12), depth - i * 0.02, c.tp);
        c.tq.copy(this.baseCam.quaternion).multiply(new Quaternion().setFromAxisAngle(Z, -u * 0.03));
        c.ts = cardW * perPx;
        c.tOcc = i < n - 1 ? Math.min(0.99, step / cardW) : 0;
        c.tGlow = 0;
        return this.fly(c, { dur: 0.5, delay: i * 0.05, arc: 0.8, ease: ease.out });
      }),
    );
    cards.forEach((c) => {
      c.tGlow = guilty(c.id) ? 1 : 0;
      c.tDim = guilty(c.id) ? 0 : 1;
      if (guilty(c.id)) c.flash = 0.6;
    });
    return async () => {
      state.forEach(({ c, id, face }) => {
        c.id = seat === 0 ? c.id : id;
        if (seat !== 0) c.face = face;
        c.print = -1;
        c.tGlow = c.tDim = 0;
      });
      this.arrange(seat);
      await Promise.all(
        state.map(({ c, local }, i) => this.fly(c, { dur: 0.4, delay: i * 0.02, arc: 0.4, onLand: () => (c.local = local) })),
      );
    };
  }

  /** Winner fountain: loose cards spiral up from the pile. */
  celebrate(): void {
    this.site.scenery.cheer(1.8);
    if (this.calm) return;
    const origin = this.layout.discardPos;
    for (let i = 0; i < 34; i++) {
      const c = this.make(Math.floor(Math.random() * 108), this.backs[i % this.backs.length] ?? 54);
      // It waits for its turn under the card that won.
      c.p.set(origin.x, 0, origin.z);
      c.q.copy(FACE_UP);
      const a = (i / 34) * Math.PI * 6;
      c.tp.set(Math.cos(a) * (3 + Math.random() * 6), -1.5, Math.sin(a) * (2 + Math.random() * 3) + 1);
      c.tq.setFromEuler(E.set(Math.random() * 3, Math.random() * 3, Math.random() * 3));
      c.ts = 0.7;
      this.loose.add(c);
      void this.fly(c, { dur: 1.9 + Math.random() * 0.8, delay: i * 0.035, arc: 5 + Math.random() * 2, spin: 2 + Math.random() * 2, ease: ease.linear }).then(() => {
        this.loose.delete(c);
        this.recycled.push(c);
      });
    }
  }

  /* ------------------------------------------------------------ mood */

  /** The middle of a rival's hand, or the point in front of the own one. Bursts start here. At height 0 it is the table below, for the spotlight. */
  seatPoint(seat: number, height = 0.6): Vector3 {
    const s = this.layout.seats[seat - 1];
    return s ? s.pos.clone().setY(height && s.air) : this.groundAt(this.layout.W / 2, this.layout.hand.bottom - this.layout.hand.budget - 30).setY(height);
  }

  /** The point of the table under a point of the window. */
  groundAt(x: number, y: number): Vector3 {
    const { w, h } = this.screen;
    const d = new Vector3((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(this.baseCam).sub(this.baseCam.position).normalize();
    return this.baseCam.position.clone().addScaledVector(d, -this.baseCam.position.y / d.y);
  }

  toScreen(v: Vector3): { x: number; y: number } {
    const p = v.clone().project(this.baseCam);
    return { x: ((p.x + 1) / 2) * this.screen.w, y: ((1 - p.y) / 2) * this.screen.h };
  }

  /** The free middle of the table in window pixels, wherever the table is shown. */
  get free(): View {
    const { stage: s } = this.layout;
    const { k } = this.screen;
    return { x: (this.view?.x ?? 0) + s.x / k, y: (this.view?.y ?? 0) + s.y / k, w: s.w / k, h: s.h / k };
  }

  spotlight(seat: number | null): void {
    this.thinker = seat ?? -1;
    this.spotPower = seat === null ? 0 : 0.55;
    if (seat !== null) this.spotTo.copy(this.seatPoint(seat, 0));
  }

  /** Signs of cards are things on the table here. The cheapest preset has none, and says it on the flat screen instead. */
  solid = false;

  /** The sign of the card just played rises out of it. False on the preset that has to do without. A sum stays until it is taken. */
  sign(token: Token, suit: number, stays = false): boolean {
    return this.emblem.show(token, this.layout.discardPos, suit, stays, this.layout.portrait);
  }

  /** The sum that is due stands by the pile, also for somebody who has just come back. */
  hold(token: Token, suit: number): void {
    if (!this.emblem.holds(token)) this.sign(token, suit, true);
  }

  /** The sign over the pile flies to a player. False if there is none, and then nothing has to be waited for. */
  send(token: Token, seat: number, seconds: number): boolean {
    const size = this.layout.seats[seat - 1]?.scale ?? 0.8;
    return this.emblem.send(token, this.seatPoint(seat, 0.6), size, seconds);
  }

  /** The colour wheel of a wild card, as a thing on the table. False on the preset that has to do without. */
  wheel(suit: number, seconds: number): boolean {
    return this.emblem.wheel(this.layout.discardPos, suit, seconds);
  }

  /** Light under the deck: there is nothing to play, so a card has to be taken. */
  beckon(on: boolean): void {
    this.deckGlow.want = on;
  }

  /** The turn goes over: a spark runs along the rim, the way the game runs, from one player to the next. */
  async pass(from: number, to: number, dir: 1 | -1, color: string): Promise<void> {
    if (this.calm || from === to) return;
    const { comet } = this;
    const end = this.seatPoint(to, 0);
    const { ringR, table } = this.layout;
    comet.start(this.seatPoint(from, 0), end, dir, ringR, table, color);
    let there = false;
    await this.tween(0.6, (u) => {
      comet.at(u);
      if (there || u < HEAD) return;
      there = true;
      this.particles.emit({ at: rimPath(end, end, 1, ringR, 1, new Vector3(), table).setY(0.05), count: 14, colors: [color, '#ffffff'], sprite: 'streak', speed: 2.6, up: 0.6, gravity: 3, size: 0.12, life: 0.4 });
    });
  }

  recolor(suit: number, power: number): void {
    this.suit = suit < 0 ? null : suit;
    // A wild card on top shows the colour that was named for it.
    const top = this.discard[this.discard.length - 1];
    if (top && top.face >= FACE_WILD) top.dye = suit < 0 ? -1 : suit;
    this.relight();
    this.surface.recolor(suit, this.vfx.wave ? power : power * 0.4, this.layout.discardPos);
  }

  /** The player's own effect for a moment of the game. `count` says how big it is on a full particle budget. */
  effect(moment: Moment, colors: readonly string[], count: number, at = this.layout.discardPos, dir: 1 | -1 = this.ring.way): void {
    this.vfx.play(moment, at, colors, count, dir, this.layout.ringR);
    // A style of the player's own keeps the stage; the shapes that say what happened step back a little.
    const power = this.vfx.wave ? 1 : 0.55;
    const tone = colors[0]!;
    if (moment === 'color') this.signature.recolour(at, tone, power);
    else if (moment === 'reverse') this.signature.reverse(CENTRE, tone, dir, this.layout.ringR, 0.6 + 0.4 * power);
    else if (moment === 'stack') this.signature.stack();
    else if (moment === 'play') this.signature.thud(at, tone, count > 20 ? 0.8 : 0.35);
    // Whoever is around sees it, first those behind it.
    this.site.scenery.cheer(moment === 'play' ? (count > 20 ? 0.7 : 0.3) : GLAD[moment], at.x * 1.5);
    this.rig.strike(moment === 'play' ? (count > 20 ? 0.55 : 0.3) : moment === 'color' || moment === 'call' ? 1 : 0.7);
  }

  /** Somebody in the audience is greeted: they jump, wave and throw a few stars. True if there was anybody. */
  greet(px: number, py: number): boolean {
    const r = this.canvas.getBoundingClientRect();
    const at = this.site.scenery.poke(((px - r.left) / r.width) * 2 - 1, 1 - ((py - r.top) / r.height) * 2, this.camera);
    if (!at) {
      this.site.diorama.touch(px, py, r, this.camera);
      return false;
    }
    if (!this.calm) this.particles.emit({ at, count: 9, colors: SUITS.map((s) => s.light), sprite: 'star', speed: 1.7, up: 0.8, gravity: 2.4, size: 0.1, life: 0.8 });
    return true;
  }

  /** How hard it rains right now, 0..1. */
  get downpour(): number {
    return this.site.rain.now.rain;
  }

  /** Something heavy came down on the table: the lamp over it jumps. */
  strike(power: number): void {
    this.rig.strike(power);
  }

  setDanger(stack: number): void {
    if (stack <= 0) this.emblem.release();
    this.dangerTo = stack <= 0 ? 0 : Math.min(1, 0.25 + stack * 0.07);
  }

  impact(strength: number): void {
    if (this.calm) return;
    this.shake = Math.min(1.4, this.shake + strength);
    this.site.rain.thump(strength);
    this.surface.uniforms.uPulse!.value = Math.max(this.surface.uniforms.uPulse!.value, strength);
  }

  /** One big emoji hops out of a player's portrait and lands on the glass in front of their hand. */
  react(seat: number, portrait: { x: number; y: number }, url: string, mood: Mood, onTouch: (n: number) => void): void {
    const l = this.layout;
    const px = Math.max(112, Math.min(236, Math.min(l.W, l.H) * 0.29)) * (l.seats.length > 7 ? 0.84 : 1);
    const right = new Vector3(1, 0, 0).applyQuaternion(this.baseCam.quaternion);
    const spot = l.seats[seat - 1];
    const to = spot ? spot.pos.clone().setY(0) : this.groundAt(l.W * (l.portrait ? 0.5 : 0.34), l.hand.bottom - l.hand.budget - (l.portrait ? 34 : 14));
    const size = px / Math.max(1, this.toScreen(to.clone().add(right)).x - this.toScreen(to).x);
    if (spot) to.copy(this.standing(seat, to, size, px, portrait));
    const { sparks } = MOODS[mood];
    const middle = (): Vector3 => to.clone().setY(size * 0.35);
    void this.reaction.play({
      url,
      mood,
      from: this.groundAt(portrait.x, portrait.y),
      to,
      size,
      onTouch: (n) => {
        if (n === 0) this.particles.emit({ at: to.clone().setY(0.05), count: 26, colors: sparks, sprite: mood === 'pain' ? 'dot' : 'star', speed: 3.4, up: 0.75, gravity: 7, size: 0.1, life: 0.7, radius: size * 0.18 });
        onTouch(n);
      },
      onLeave: () => this.particles.emit({ at: middle().setY(size * 0.8), count: 22, colors: sparks, sprite: 'star', speed: 2.6, up: 0.3, gravity: 1.2, size: 0.12, life: 0.75, radius: size * 0.12 }),
    });
  }

  /** Where the sticker of a seat may lie on the table. Seats are counted from the player's own. */
  room(seat: number, lying: readonly Landing[]): Room {
    return tableRoom(this.layout, this.baseCam, seat, lying);
  }

  /** How much the ground is foreshortened in the middle of the picture. */
  get flat(): number {
    const { x, z } = this.layout.discardPos;
    const at = (dx: number, dz: number): { x: number; y: number } => this.toScreen(new Vector3(x + dx, 0, z + dz));
    return Math.abs(at(0, 0.5).y - at(0, -0.5).y) / Math.abs(at(0.5, 0).x - at(-0.5, 0).x);
  }

  /**
   * Throws a sticker from a portrait to a free place on the ground. Where all of them are taken, the oldest sticker makes
   * room. False when there is no place even so.
   */
  stick(who: Pick<Throw, 'seat' | 'url' | 'onLand' | 'onLeave'>, portrait: { x: number; y: number }, room: (lying: readonly Landing[]) => Room, over = false): boolean {
    this.stickers.dismiss(who.seat);
    let spot = landing(room(this.stickers.lying));
    while (!spot && this.stickers.dismiss()) spot = landing(room(this.stickers.lying));
    if (!spot) return false;
    const to = this.groundAt(spot.x, spot.y);
    const size = spot.size / Math.max(1, this.toScreen(to.clone().setX(to.x + 1)).x - this.toScreen(to).x);
    this.stickers.put({ ...who, from: this.groundAt(portrait.x, portrait.y), to, size, spot, over });
    return true;
  }

  /** The clearest place near a hand: towards the middle, off both piles and the portrait, inside the screen. */
  private standing(seat: number, hand: Vector3, size: number, px: number, portrait: { x: number; y: number }): Vector3 {
    const l = this.layout;
    const inward = l.discardPos.clone().sub(hand).setY(0).normalize();
    const card = Math.abs(this.toScreen(l.drawPos.clone().setX(l.drawPos.x + CARD_W)).x - this.toScreen(l.drawPos).x);
    const busy = [
      { ...this.toScreen(l.drawPos), r: card * 0.8, cost: 1.4 },
      { ...this.toScreen(l.discardPos), r: card * 0.7, cost: 1 },
      { ...portrait, r: l.avatar * 0.6, cost: 1.4 },
      // Never in front of somebody else's cards: it must be obvious whose face this is.
      ...l.seats.filter((_, i) => i !== seat - 1).map((s) => ({ ...this.toScreen(s.pos), r: card * s.scale, cost: 1.6 })),
    ];
    const r = px * 0.4;
    let best = hand;
    let least = Infinity;
    for (const step of [0.62, 0.85, 0.42, 0.22]) {
      for (const turn of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4]) {
        const at = hand.clone().addScaledVector(inward.clone().applyAxisAngle(Y, turn), size * step);
        const foot = this.toScreen(at);
        const c = { x: foot.x, y: foot.y - px * 0.33 };
        let cost = Math.abs(turn) * 0.06 + Math.abs(0.62 - step) * 0.4;
        for (const b of busy) cost += (Math.max(0, r + b.r - Math.hypot(b.x - c.x, b.y - c.y)) / px) * b.cost;
        cost += (Math.max(0, r - c.x) + Math.max(0, c.x + r - l.W) + Math.max(0, r - c.y)) / (px * 0.25);
        if (cost < least) [best, least] = [at, cost];
      }
    }
    return best;
  }

  /* ------------------------------------------------------------ frame */

  private stepCard(c: Card3D, dt: number): void {
    const f = c.flight;
    if (f) {
      c.follow.stop();
      if (f.delay > 0) {
        f.delay -= dt;
        // Until its turn comes it is seen where it lies. A new card has not been drawn anywhere yet.
        c.at.copy(c.p);
        c.aq.copy(c.q);
        return;
      }
      f.t += dt;
      const raw = Math.min(1, f.t / f.dur);
      const u = f.ease(raw);
      if (f.hand) this.carry(c, f, gesture(f.hand, raw, f.touch));
      else {
        c.p.lerpVectors(f.p0, c.tp, u);
        const hump = 4 * raw * (1 - raw);
        c.p.y += f.arc * hump;
        if (f.side) c.p.addScaledVector(f.side, hump);
        c.q.slerpQuaternions(f.q0, c.tq, Math.min(1, raw * 1.12));
        if (f.spin) c.q.premultiply(TILT.setFromAxisAngle(Y, (1 - raw) ** 1.5 * f.spin * Math.PI * raw * 1.6));
        // It banks into the bow like anything that flies.
        if (f.side && !this.calm) c.q.premultiply(TILT.setFromAxisAngle(AXIS.subVectors(c.tp, f.p0).setY(0).normalize(), Math.sin(raw * Math.PI) * Math.min(0.5, f.side.length() * 0.6)));
        c.s = f.s0 + (c.ts - f.s0) * u;
        c.bend = Math.sin(raw * Math.PI) * 0.55;
      }
      if (raw >= 1) {
        c.flight = null;
        c.bend = 0;
        f.onLand?.();
      }
    } else if (c.local) {
      c.follow.step(c, this.calm ? 15 : 21, dt);
    } else {
      const a = 1 - Math.exp(-dt * c.k);
      c.p.lerp(c.tp, a);
      c.q.slerp(c.tq, a);
      c.s += (c.ts - c.s) * a;
    }
    const b = 1 - Math.exp(-dt * 11);
    c.glow += (c.tGlow - c.glow) * b;
    c.dim += (c.tDim - c.dim) * b;
    // Nothing lies over a card in the air: its neighbour's shadow comes with the landing.
    c.occ = c.flight || Math.abs(c.tOcc) < 0.001 ? 0 : c.occ === 0 || Math.sign(c.occ) !== Math.sign(c.tOcc) ? c.tOcc : c.occ + (c.tOcc - c.occ) * b;
    c.flash *= Math.exp(-dt * 9);
    c.at.copy(c.p);
    c.aq.copy(c.q);
  }

  /** One moment of a card in somebody's hand, or just out of it. */
  private carry(c: Card3D, f: Flight, m: Pose): void {
    c.s = f.s0 + (c.ts - f.s0) * m.go;
    WAY.subVectors(c.tp, f.p0).normalize();
    c.p.lerpVectors(f.p0, c.tp, m.go).addScaledVector(WAY, -m.back * CARD_H * c.s);
    c.p.y += f.arc * m.lift;
    if (f.side) c.p.addScaledVector(f.side, m.sway);
    // From here on only the way over the table counts.
    WAY.setY(0).normalize();
    if (m.slip) c.p.addScaledVector(WAY, -m.slip * CARD_H * c.ts);
    c.q.slerpQuaternions(f.q0, c.tq, m.flip);
    c.q.premultiply(TILT.setFromAxisAngle(Y, m.turn));
    c.q.premultiply(TILT.setFromAxisAngle(WAY, m.roll));
    c.q.premultiply(TILT.setFromAxisAngle(AXIS.crossVectors(WAY, Y), m.pitch));
    c.bend = m.bend;
  }

  /**
   * Rivals breathe: the whole fan rocks where it stands, everybody at their own pace. The player's own hand turns a little after
   * the pointer. Both move as one piece, so cards that lie close together never cut through each other.
   */
  private holdHands(dt: number): void {
    const calm = light.uCalm.value;
    const { sx, sy } = this.pointer;
    this.hands.forEach((hand, seat) => {
      const grip = this.grips[seat];
      if (!grip || !hand.length) return;
      grip.stir = grip.stir < 0.01 ? 0 : grip.stir * Math.exp(-dt * 5.5);
      const give = Math.sin(Math.min(1, grip.stir) * Math.PI) * (1 - 0.6 * calm);
      if (seat) {
        const t = this.time * (0.8 + 0.13 * ((seat * 5) % 4)) + seat * 2.4;
        const breath = 1 - 0.75 * calm;
        // Only so much to the sides that no corner dips into the cloth.
        E.set(Math.sin(t) * 0.014 * breath + give * 0.07, 0, Math.sin(t * 0.61 + 1.3) * 0.005 * breath, 'XYZ');
      } else {
        const swing = this.plan?.coat ? SWING * (1 - calm) : 0;
        if (!swing && !give) return;
        E.set(sy * swing + give * 0.03, sx * swing, 0, 'XYZ');
      }
      const turn = POSE.copy(grip.base).multiply(TILT.setFromEuler(E)).multiply(BACK.copy(grip.base).invert());
      if (seat && seat === this.thinker && hand.length > 1 && calm < 0.5) {
        const { card, up } = ponder(this.time, seat, hand.length);
        const c = hand[card]!;
        if (!c.flight) c.at.addScaledVector(AXIS.set(0, 1, 0).applyQuaternion(c.aq), up * 0.17 * CARD_H * c.s * (1 - calm));
      }
      for (const c of hand) {
        // A card on its way in joins the movement as it arrives.
        const share = arrived(c);
        if (!share) continue;
        TILT.identity().slerp(turn, share);
        c.at.sub(grip.at).applyQuaternion(TILT).add(grip.at);
        c.aq.premultiply(TILT);
      }
    });
  }

  frame(now: number): void {
    const ms = this.last ? now - this.last : 16;
    this.last = now;
    this.onFrame(ms);
    const real = Math.min(0.25, ms / 1000);
    this.easeLight(real);
    // Down to ten frames a second the game keeps its real pace; only the picture gets coarser.
    const dt = Math.min(real, 0.1) * this.timeScale;
    this.time += dt;
    cardUniforms.uTime.value = this.time;

    if (this.restless > 0 && (this.restless -= real) <= 0) {
      this.refit(this.site);
    }
    for (const tw of [...this.tweens]) {
      tw.t += dt;
      tw.fn(Math.min(1, tw.t / tw.dur));
      if (tw.t >= tw.dur) {
        this.tweens.splice(this.tweens.indexOf(tw), 1);
        tw.done();
      }
    }

    this.tableCards.begin();
    this.handCards.begin();
    for (const c of this.everyCard()) this.stepCard(c, dt);
    this.holdHands(dt);
    for (const c of this.everyCard()) {
      if (!c.spare || c.flight) (c.local ? this.handCards : this.tableCards).push(c);
    }
    this.tableCards.end();
    this.handCards.end();
    this.drawHalo();
    this.handLight.update(real, this.time, this.highlight, light.uCalm.value);

    /* camera: idle sway, pointer parallax, impact shake */
    const pt = this.pointer;
    pt.sx += (pt.x - pt.sx) * (1 - Math.exp(-real * 3));
    pt.sy += (pt.y - pt.sy) * (1 - Math.exp(-real * 3));
    this.shake *= Math.exp(-dt * 6.5);
    const amp = this.baseCam.near * 0.05;
    this.camera.position.copy(this.baseCam.position);
    this.camera.quaternion.copy(this.baseCam.quaternion);
    this.camera.fov = this.baseCam.fov;
    {
      const jolt = this.shake * amp * 1.5;
      // Nobody is aiming at cards in a menu, so the table may sway more there.
      // A picture of the page that stands on it cannot sway along, so there it hardly moves at all.
      const drift = amp * (this.layout.mesa ? 0.16 : this.menu ? 2.4 : 1) * (1 - light.uCalm.value);
      if (this.glide.t < 1) {
        this.glide.t = Math.min(1, this.glide.t + real / GLIDE);
        this.eyeAt(this.camera.position);
        const { w, h } = this.screen;
        this.camera.setViewOffset(w, h, this.shiftAt(), 0, w, h);
      }
      this.camera.translateX((pt.sx * 0.5 + Math.sin(this.time * 0.4) * 0.12) * drift + Math.sin(this.time * 71) * jolt);
      this.camera.translateY((-pt.sy * 0.35 + Math.cos(this.time * 0.33) * 0.1) * drift + Math.cos(this.time * 83) * jolt);
      this.camera.rotateZ(Math.sin(this.time * 64) * this.shake * 0.006);
    }
    this.camera.updateMatrixWorld(true);

    /* mood */
    this.danger += (this.dangerTo - this.danger) * (1 - Math.exp(-dt * 4));
    const u = this.surface.uniforms;
    u.uDanger!.value = this.danger;
    const spot = u.uSpot!.value;
    const g = 1 - Math.exp(-dt * 5);
    spot.x += (this.spotTo.x - spot.x) * g;
    spot.y += (this.spotTo.z - spot.y) * g;
    spot.w += (this.spotPower - spot.w) * g;
    this.surface.update(dt, this.time);
    this.ring.tint(this.surface.lineColor, dt);
    this.ring.update(dt, this.time);
    light.uTurn.value = this.ring.turned;
    light.uHeading.value = this.ring.heading;
    this.touch(dt);
    const { site } = this;
    site.air.update(dt, this.surface.lineColor);
    site.rain.update(dt, light.uCalm.value);
    site.diorama.update(dt, this.show);
    site.scenery.update(dt, this.surface.lineColor, this.pointer.sx, -this.pointer.sy);
    this.rig.update(dt, this.time, this.show, light.uCalm.value, this.surface.lineColor, { x: spot.x, y: spot.y, w: spot.w });
    this.vfx.update(dt);
    this.signature.update(dt, this.danger, this.layout.ringR, light.uCalm.value);
    this.emblem.update(dt, this.camera, light.uCalm.value, this.callout.group.visible);
    this.deckGlow.update(dt, this.layout, this.away ? 0 : this.pile.length * this.pileGap(), light.uCalm.value);
    this.trails.update(dt);
    this.particles.update(dt);
    this.reaction.update(dt, this.time, this.camera);
    this.stickers.update(dt);
    this.guest?.update(dt, this.time, light.uCalm.value);
    const { W, H, portrait, stage } = this.layout;
    this.callout.update(dt, this.camera, H, Math.min(stage.w * 0.94, stage.h * 2.6, W * (portrait ? 0.86 : 0.46), 860), (stage.y + stage.h * 0.44) / H);

    // Behind an opaque screen, or without a context, the game's own clock runs on and nothing is drawn.
    // The first few frames are drawn all the same: shaders are then ready before the table is first seen.
    const drawn = !this.lost && site.ready && (this.cover !== 'covered' || this.unseen > 0);
    if (drawn) this.draw();
    if (!this.lost) this.backstage(drawn);
  }

  private draw(): void {
    this.unseen--;
    this.ground();
    this.settle();
    this.site.rain.flow(this.renderer);
    this.site.diorama.flow(this.renderer);
    this.surface.renderMirror(this.renderer, this.scene, this.camera);
    if (this.film) this.film.render(this.show.bloom, 0.62);
    else {
      this.renderer.setClearColor(this.dark, 1);
      this.renderer.render(this.scene, this.camera);
    }
  }

  /** The pointer brushes over the ground around the table: grass bends, water ripples. It has to move for that. */
  private touch(dt: number): void {
    const drop = BOARD[this.site.theme].floor?.drop;
    const t = light.uTouch.value;
    if (drop === undefined) {
      t.z = 0;
      return;
    }
    TOUCH.set(this.pointer.sx, -this.pointer.sy, 0.5).unproject(this.baseCam).sub(this.baseCam.position);
    if (TOUCH.y > -0.01) return;
    const k = (this.baseCam.position.y + drop) / -TOUCH.y;
    const [x, z] = [this.baseCam.position.x + TOUCH.x * k, this.baseCam.position.z + TOUCH.z * k];
    const far = Math.hypot(x - t.x, z - t.y);
    const ease = 1 - Math.exp(-dt * 9);
    t.x += (x - t.x) * ease;
    t.y += (z - t.y) * ease;
    t.z += ((this.calm ? 0 : Math.min(1, far * 1.6)) - t.z) * (1 - Math.exp(-dt * (far > 0.2 ? 8 : 1.1)));
  }

  private ground(): void {
    const { contact, layout: l } = this;
    contact.begin();
    this.guest?.shade(contact);
    if (this.pile.length && !this.away) contact.add(l.drawPos.x + 0.05, l.drawPos.z + 0.08, 1.75, 2.2, l.drawTwist);
    if (this.discard.some((c) => !c.flight)) contact.add(l.discardPos.x + 0.05, l.discardPos.z + 0.08, 1.9, 2.3, 0);
    l.seats.forEach((spot, i) => {
      const hand = this.hands[i + 1] ?? [];
      const n = hand.length;
      if (!n) return;
      // It stands on the cloth: a few soft spots along the bend of the fan, right under the cards, run into one shadow.
      const spots = Math.min(5, Math.ceil(sliceOf(n) * (n - 1) * 1.6) + 1);
      const wide = (n - 1) / Math.max(1, spots - 1) || 1;
      for (let k = 0; k < spots; k++) {
        const at = spots > 1 ? k * wide : 0;
        // Each spot is as dark as there are cards above it: none while they still wait in the deck.
        let [here, all] = [0, 0];
        hand.forEach((c, j) => {
          const share = Math.max(0, 1 - Math.abs((spot.side < 0 ? n - 1 - j : j) - at) / wide);
          here += share * arrived(c);
          all += share;
        });
        const soft = ((spots > 1 ? 0.5 : 0.7) * here) / (all || 1);
        if (soft < 0.004) continue;
        hold(spot, at, n, EYE, POSE);
        contact.add(EYE.x + 0.05, EYE.z + 0.08, 1.7 * spot.scale, 1.15 * spot.scale, spot.yaw, soft);
      }
    });
    contact.end();
  }

  /** Light and shadow around the big hand, placed from where the cards are right now. */
  private drawHalo(): void {
    const pow = this.halo.geometry.getAttribute('iPow') as InstancedBufferAttribute;
    const shade = this.handShade.geometry.getAttribute('iPow') as InstancedBufferAttribute;
    // Resting neighbours lie only this far apart, so the shadow has to fit in between.
    const under = this.layout ? this.handDepth * 0.09 * NEAR_STEP * 0.4 : 0;
    let n = 0;
    let k = 0;
    const m = this.halo.matrix.clone();
    const p = new Vector3();
    const s = new Vector3();
    for (const c of this.hands[0] ?? []) {
      if (k < 120 && (c.local || c.flight)) {
        p.set(0, 0, (THICK / 2) * c.s - under).applyQuaternion(c.aq).add(c.at);
        this.handShade.setMatrixAt(k, m.compose(p, c.aq, s.setScalar(c.s)));
        // A card on its way in brings its shadow along gradually.
        shade.setX(k, arrived(c));
        k++;
      }
      if (!c.local || c.glow < 0.03 || n >= 120) continue;
      p.set(0, 0, -THICK * 1.4).applyQuaternion(c.aq).multiplyScalar(c.s).add(c.at);
      this.halo.setMatrixAt(n, m.compose(p, c.aq, s.setScalar(c.s)));
      pow.setX(n, c.glow);
      n++;
    }
    this.handShade.count = k;
    this.handShade.instanceMatrix.needsUpdate = shade.needsUpdate = true;
    this.halo.count = n;
    this.halo.visible = handUniforms.uHalo.value > 0.01;
    if (n) {
      this.halo.instanceMatrix.needsUpdate = true;
      pow.needsUpdate = true;
    }
  }
}
