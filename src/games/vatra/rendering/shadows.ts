import { DepthTexture, LessEqualCompare, LinearFilter, Matrix4, OrthographicCamera, type Camera, type Object3D, PerspectiveCamera, Scene, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget, type WebGLRenderer } from 'three';
import type { Eye } from '../camera/eye';
import { fade, LAMPS } from '../stage/field';
import type { Lamp, Place } from '../world/plan';
import type { View } from './cameraMask';
import type { Uniforms } from './shared';
import { Sieve } from './sieve';
import type { Grade } from './tiers';

/** From the corners of a picture to its middle. */
const HALF = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const [V, X, Y] = [new Vector3(), new Vector3(), new Vector3()];

/** Lamps that have shadows of their own on ultra, and how far from the hero they may stand. */
const FIRES: ReadonlySet<Lamp['kind']> = new Set(['brazier', 'hearth', 'torch']);
const FIRES_IN = 15;
/** Metres to which the picture of the sun reaches behind the shoulder when it is as wide as the camera mask says. */
const REACHES = 38;
/** Sides of a fire: +x, -x, +z, -z. Nobody looks at what is right above or below it. */
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** The one picture of shadows: under the sky it is the sun's, in halls it belongs to the lamp everybody carries. */
export class Shadows {
  readonly scene = new Scene();
  map: WebGLRenderTarget | null = null;
  readonly lantern = new PerspectiveCamera(104, 1, 0.6, 17);
  /** Looks the way the sun shines. How wide it sees says the camera mask. */
  private readonly sun = new OrthographicCamera(-22, 22, 22, -22, 1, 91);
  /** Whose shadows are drawn, and how much one sees of them just now. */
  private sunny = false;
  private k = 1;
  /** Fires of the place, the one that has shadows just now, how much one sees of them, and which side is drawn next. */
  private fires: readonly Lamp[] = [];
  private light = 1;
  private fire: Lamp | null = null;
  private lit = 0;
  private side = 0;
  /** Counts pictures while a fire has shadows. */
  private turn = 0;
  private stale = true;
  private readonly flames = SIDES.map(() => {
    const c = new PerspectiveCamera(90, 1, 0.55, 16);
    return c;
  });

  constructor(
    private readonly grade: Grade,
    private readonly shared: Uniforms,
  ) {
    this.fit();
  }
  /** The picture gets the size the grade says now. Whether there is one at all is a question for the shaders, and they are not asked here. */
  fit(): void {
    const { shadow } = this.grade;
    if (!shadow || this.map?.width === shadow) return;
    this.drop();
    const depth = new DepthTexture(shadow, shadow, UnsignedIntType);
    depth.compareFunction = LessEqualCompare;
    depth.minFilter = depth.magFilter = LinearFilter;
    this.map = new WebGLRenderTarget(shadow, shadow, { depthTexture: depth, generateMipmaps: false });
    this.shared.uShade!.value = depth;
    this.stale = true;
  }
  private drop(): void {
    this.map?.depthTexture?.dispose();
    this.map?.dispose();
    this.map = null;
  }

  /** Another place, other fires. */
  enter(p: Place, light: number): void {
    this.fires = this.grade.fires ? p.lamps.filter((l) => FIRES.has(l.kind)) : [];
    this.light = light;
    this.fire = null;
    this.lit = 0;
  }
  /** The fire that matters most where the hero stands. It keeps its shadows until another one is clearly stronger, and gives them up slowly. */
  private choose(hero: { x: number; y: number; z: number }, dt: number): void {
    const how = (l: Lamp): number => {
      const d2 = (l.x - hero.x) ** 2 + (l.y - hero.y - 1) ** 2 + (l.z - hero.z) ** 2;
      return d2 > FIRES_IN * FIRES_IN ? 0 : fade(LAMPS[l.kind], d2);
    };
    let [best, much] = [null as Lamp | null, 0.02];
    if (!this.sunny) for (const l of this.fires) {
      const s = how(l) * (l === this.fire ? 1.35 : 1);
      if (s > much) [best, much] = [l, s];
    }
    if (best !== this.fire) {
      this.lit -= dt * 4;
      if (this.lit > 0) return;
      this.fire = best;
      this.lit = 0;
      this.stale = true;
    } else if (best) this.lit = Math.min(1, this.lit + dt * 3);
  }

  /** `sunny`: whether the sun shines on the hero. The old shadows fade before the new ones come. */
  aim(sunny: boolean, eye: Eye, hero: { x: number; y: number; z: number }, dt: number, fresh: boolean, view: View): void {
    if (fresh) [this.sunny, this.k] = [sunny, 1];
    else if (sunny !== this.sunny) {
      this.k -= dt * 3.5;
      if (this.k <= 0) [this.sunny, this.k] = [sunny, 0];
    } else this.k = Math.min(1, this.k + dt * 3.5);
    // How much farther than usual it shall reach. The same dots then lie on more ground.
    const wide = this.grade.reach / REACHES, deep = Math.max(1, wide);
    const [span, ahead] = [view.span * wide, view.ahead * wide];
    const dotWide = (2 * span) / (this.grade.shadow || 1);
    // The lamp of a hero is large and near, the sun is small and far away. Both leave edges a few centimetres wide, and an edge is never finer than a dot.
    if (this.sunny) (this.shared.uShadeS!.value as Vector2).set(Math.max(0.0016 / wide, 1.2 / (this.grade.shadow || 1)), (0.0007 * Math.max(1, dotWide / 0.049)) / deep);
    else (this.shared.uShadeS!.value as Vector2).set(0.0052, 0.0011);
    (this.shared.uShadeK!.value as Vector2).set(this.sunny ? 0 : this.k, this.sunny ? this.k : 0);
    // Four pictures of a fire need half of the room.
    const half = this.grade.fires && !this.sunny;
    this.shared.uShadeR!.value = half ? 0.5 : 1;
    this.choose(hero, dt);
    const at = this.shared.uFireAt!.value as Vector4;
    const f = this.fire;
    if (f) {
      const g = LAMPS[f.kind];
      at.set(f.x, f.y, f.z, this.lit);
      (this.shared.uFireK!.value as Vector4).set(g.power * this.light * (g.colour[0] * 0.2126 + g.colour[1] * 0.7152 + g.colour[2] * 0.0722), 1 / (g.reach * g.reach), 1 / (g.soft * g.soft), 0);
    } else at.w = 0;
    if (!this.sunny || !this.grade.shadow) return;
    // It looks at the ground in front of the eye, in steps of its own dots, or edges would crawl.
    const way = this.shared.uGlareWay!.value as Vector3;
    const l = Math.hypot(eye.way.x, eye.way.z) || 1;
    V.set(hero.x + (eye.way.x / l) * ahead - (l > 0.9 ? 0 : 2), hero.y, hero.z + (eye.way.z / l) * ahead);
    const s = this.sun;
    if (s.right !== span) {
      [s.left, s.right, s.top, s.bottom] = [-span, span, span, -span];
      s.far = 1 + 90 * deep;
      s.updateProjectionMatrix();
    }
    s.position.copy(way).multiplyScalar(50 * deep).add(V);
    s.lookAt(V);
    s.updateMatrixWorld();
    const [right, up] = [X.setFromMatrixColumn(s.matrixWorld, 0), Y.setFromMatrixColumn(s.matrixWorld, 1)];
    const [u, w] = [V.dot(right), V.dot(up)];
    s.position.addScaledVector(right, Math.round(u / dotWide) * dotWide - u).addScaledVector(up, Math.round(w / dotWide) * dotWide - w);
    s.updateMatrixWorld();
  }

  /** Somebody else has drawn into the picture: the next one is made anew, all of it. */
  again(): void {
    this.stale = true;
  }
  /** `lamp` is where the light everybody carries hangs. */
  render(r: WebGLRenderer, lamp: { x: number; y: number; z: number }, hero: { x: number; y: number; z: number }): void {
    if (!this.map) return;
    const l = this.lantern;
    l.position.set(lamp.x, lamp.y, lamp.z);
    l.up.set(0, 0, 1);
    l.lookAt(hero.x + 0.6, hero.y, hero.z - 0.3);
    l.updateMatrixWorld();
    const from = this.sunny ? this.sun : l;
    // While a fire has shadows, it and the lamp take turns: a shadow that is one picture old is seen by nobody, and half the work is saved.
    const { fire } = this;
    const all = this.stale || !fire || this.sunny;
    const turn = this.turn++;
    const lamps = all || turn % 2 === 0;
    if (lamps) (this.shared.uShadeM!.value as Matrix4).copy(HALF).multiply(from.projectionMatrix).multiply(from.matrixWorldInverse);
    const { map, grade } = this;
    const n = grade.shadow;
    if (!grade.fires) {
      r.setRenderTarget(map);
      r.clear();
      this.draw(r, from);
      return;
    }
    const part = (x: number, y: number, w: number): void => {
      map.viewport.set(x, y, w, w);
      map.scissor.set(x, y, w, w);
      map.scissorTest = true;
      r.setRenderTarget(map);
      r.clear();
    };
    if (lamps) {
      part(0, 0, this.sunny ? n : n / 2);
      this.draw(r, from);
    }
    if (!fire || this.sunny || (lamps && !all)) return;
    // One side at a time, every second time the one the hero is on, and all of them when the fire is a new one. A flame is never still, so nobody sees that.
    const [dx, dz] = [hero.x - fire.x, hero.z - fire.z];
    const his = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 0 : 1) : dz > 0 ? 2 : 3;
    for (let i = 0; i < (all ? 4 : 1); i++) {
      const q = !all && turn % 4 === 1 ? his : (this.side = (this.side + 1) % 4);
      const c = this.flames[q]!;
      const [x, z] = SIDES[q]!;
      c.position.set(fire.x, fire.y, fire.z);
      c.lookAt(fire.x + x, fire.y, fire.z + z);
      c.updateMatrixWorld();
      part(n / 2 + (q % 2) * (n / 4), Math.floor(q / 2) * (n / 4), n / 4);
      this.draw(r, c);
    }
    this.stale = false;
  }
  /** Only what this light can see. */
  private draw(r: WebGLRenderer, from: Camera): void {
    this.sieve.aim(from);
    this.scene.traverseVisible(this.sift);
    r.render(this.scene, from);
  }
  private readonly sieve = new Sieve();
  private readonly sift = (o: Object3D): void => void (o.layers.mask = this.sieve.keeps(o) ? 1 : 0);

  dispose(): void {
    this.drop();
  }
}
