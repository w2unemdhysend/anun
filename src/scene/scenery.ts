import {
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
  type Camera,
  type Object3D,
  type Texture,
} from 'three';
import type { Plan } from '../perf/tiers';
import type { WorldId } from '../profile/design';
import { ALIVE, LIVES, WHEELS } from './alive';
import { BOARD } from './boards';
import { CELL, FLOOR, FRAMES, GRID, HIGH, LOW, TALL, WIDE } from './brush';
import type { Someone } from './folk';
import type { Oval } from './furniture';
import { light, PACE } from './light';
import type { ThemeId } from './palette';
import { scrap } from './scrap';
import { MIRROR_LAYER } from './surface';
import type { Picture, Place } from './place';
import { placeOf } from './places';

/**
 * The pixel world a table can stand in, for those who picked it and whose computer can afford it: three pictures behind each
 * other, and between them people who watch the game. The walls are flat, what is painted on them is not: every pixel has a
 * height, a direction it faces and a shine (see `Brush.relief`), so it stands out of the wall as a small block, is lit by the
 * colour in play, by whatever is celebrated and by the pointer, and covers what lies behind it. Four draw calls; everything
 * that moves, moves in the shader.
 */

/** Half axes of the far wall. It keeps out of the way of everything that stands beside the table. */
export const wallOf = (oval: Oval): Oval => ({ x: oval.x * 1.5 + 2.2, z: Math.max(oval.z + 4.3, oval.z * 1.5 + 1.8) });
/** How much nearer the other two pictures stand. */
const GAPS = [0, 0.8, 1.7] as const;
/** The wall runs around the back and a little past the ends of the table, as an angle from its middle. */
const REACH = 1.9;
const STEPS = 160;

const measured = new Map<string, Float64Array>();
/** Length of the wall from its middle to every step of the way. */
function lengths({ x, z }: Oval): Float64Array {
  const key = `${x.toFixed(3)},${z.toFixed(3)}`;
  let list = measured.get(key);
  if (!list) {
    list = new Float64Array(STEPS + 1);
    for (let i = 1; i <= STEPS; i++) {
      const [a, b] = [((i - 1) / STEPS) * REACH, (i / STEPS) * REACH];
      list[i] = list[i - 1]! + Math.hypot((Math.sin(b) - Math.sin(a)) * x, (Math.cos(b) - Math.cos(a)) * z);
    }
    if (measured.size > 24) measured.clear();
    measured.set(key, list);
  }
  return list;
}
export const stretchOf = (wall: Oval): number => lengths(wall)[STEPS]!;

/** The place `s` units along the wall from its middle, to the right if positive. */
export function along(wall: Oval, s: number): { x: number; z: number } {
  const list = lengths(wall);
  const far = Math.min(Math.abs(s), list[STEPS]!);
  let i = 1;
  while (i < STEPS && list[i]! < far) i++;
  const a = ((i - 1 + (far - list[i - 1]!) / (list[i]! - list[i - 1]!)) / STEPS) * REACH;
  return { x: Math.sign(s) * Math.sin(a) * wall.x, z: -Math.cos(a) * wall.z };
}

/** How far a place is raised, so that the ground it was painted with lies on the floor of the table. */
export function liftOf(theme: ThemeId, ground: number | undefined): number {
  const { floor } = BOARD[theme];
  return floor && ground !== undefined ? -floor.drop - ground : 0;
}

/** The plan for a table: the pixel world belongs to it only if the player picked it. */
export const dressed = (plan: Plan, world: WorldId): Plan => (world === 'pixel' || !plan.scenery ? plan : { ...plan, scenery: 0 });

/** How glad somebody is, `since` seconds after something happened and `away` units along the wall from it. */
export function joyOf(since: number, away: number, power: number): number {
  const t = since - away * 0.06;
  return t <= 0 ? 0 : power * Math.exp(-t * 0.9) * Math.min(1, t * 8);
}
const JOY = 'float joyOf(float since, float away, float power) { float t = since - away * 0.06; return t <= 0.0 ? 0.0 : power * exp(-t * 0.9) * min(1.0, t * 8.0); }';

/** Side of a sprite, and how far it reaches below the feet. */
const FIELD = CELL / GRID;
const FOOT = -FLOOR / GRID;

/** Pixels keep sharp edges, softened over exactly one pixel of the screen. */
const SHARP = `
  vec4 look(sampler2D map, vec2 p, vec2 size) {
    vec2 t = p * size, w = max(fwidth(t), 0.0001), b = floor(t + 0.5);
    return textureGrad(map, (b + clamp((t - b) / w, -0.5, 0.5)) / size, dFdx(p), dFdy(p));
  }`;
/** Light is drawn in the same pixels as everything else: in steps, with dithered seams. */
const STEPPED = `
  float bayer(vec2 p) { p = mod(floor(p), 4.0); vec2 h = floor(p / 2.0), l = mod(p, 2.0); vec2 q = l * 2.0 * 2.0 + h; float a = mod(l.x + l.y, 2.0) * 2.0 + l.y, b = mod(h.x + h.y, 2.0) * 2.0 + h.y; return (a * 4.0 + b + 0.5) / 16.0; }
  float steps(float v, vec2 cell, float n) { return floor(v * n + bayer(cell)) / n; }`;

/**
 * Pixels stand out of their wall as blocks. A ray from the eye goes from block to block until it meets one: at its front, or at
 * the side it came in by. `ray` is how far it moves along the wall for every pixel it goes deeper.
 */
const BLOCKS = `
  int lifeOf(ivec2 i) { return int(mod(texelFetch(uRelief, i, 0).a * 255.0 + 0.5, 16.0)); }
  /** The pixel of the picture that is seen at a place of the wall: what is alive is not always where it was painted. */
  ivec2 wrap(vec2 c) {
    #ifdef SLIDE
    // A picture that goes by: where it ends it begins again.
    ivec2 i = ivec2(mod(c.x, uSize.x), clamp(c.y, 0.0, uSize.y - 1.0));
    #else
    // Water moves whole rows of pixels; a wall longer than its picture goes on with the mirror image.
    float x = c.x + floor(sin(c.y * 0.21 + uT * 0.9) * 1.5 * uSwell + 0.5);
    x = mod(x, 2.0 * uSize.x);
    ivec2 i = ivec2(x < uSize.x ? x : 2.0 * uSize.x - 1.0 - x, clamp(c.y, 0.0, uSize.y - 1.0));
    #endif
    int kind = lifeOf(i);
    if (kind == 0) return i;
    vec4 l = texelFetch(uLife, i, 0);
    ivec2 j = i;
    if (kind == ${LIVES.indexOf('turn')}) {
      vec4 wheel = uWheels[int(l.g * 255.0 + 0.5)];
      vec2 d = vec2(i) + 0.5 - wheel.xy;
      float go = uTurn * wheel.w / ${PACE}, s = sin(go), k = cos(go);
      j = ivec2(floor(wheel.xy + vec2(d.x * k + d.y * s, d.y * k - d.x * s)));
    } else j += ivec2(alive(kind, l.g, l.b, vec2(i), uT).xy);
    if (j == i || min(j.x, j.y) < 0 || j.x >= int(uSize.x) || j.y >= int(uSize.y)) return i;
    vec4 m = texelFetch(uLife, j, 0);
    // Where a thing has moved away, what lies behind it is seen; what stands in front of it is never touched.
    return abs(m.r - l.r) < 0.01 && max(m.a, l.a) > 0.9 ? j : i;
  }
  bool meet(vec2 p, vec2 ray, out vec2 c, out vec3 face, out float high) {
    c = floor(p);
    face = vec3(0.0, 0.0, 1.0);
    vec2 way = sign(ray), far = 1.0 / max(abs(ray), 0.0001);
    vec2 next = mix(p - c, c + 1.0 - p, step(0.0, way)) * far;
    float deep = 0.0;
    for (int i = 0; i < STEPS; i++) {
      high = texelFetch(uRelief, wrap(c), 0).b * ${TALL.toFixed(1)};
      float top = uTop - high, out_ = min(next.x, next.y);
      if (high > 0.1) {
        if (deep >= top) return true;
        if (min(out_, uTop) >= top) { face = vec3(0.0, 0.0, 1.0); return true; }
      }
      if (out_ >= uTop) return false;
      deep = out_;
      if (next.x < next.y) { next.x += far.x; c.x += way.x; face = vec3(-way.x, 0.0, 0.0); }
      else { next.y += far.y; c.y += way.y; face = vec3(0.0, -way.y, 0.0); }
    }
    return false;
  }`;

/** Air lies in front of what is far, the colour in play is thrown back by it, and searchlights cross it. */
const FAR = `float low = 1.0 - smoothstep(-1.4, 0.9, at.y);
            c = mix(c, uAir, uHaze * (0.6 + 0.8 * low));
            float ray = 0.0;
            for (float i = 0.0; i < uBeams; i++) {
              float home = (i + 0.5 - uBeams * 0.5) * 4.9;
              float turn = sin(uT * (0.21 + i * 0.037) + i * 2.1) * (0.34 + 0.3 * joy);
              float down = 3.3 - at.y;
              float off = abs(at.x - home - turn * down) / (0.12 + down * 0.17);
              ray += exp(-off * off * 2.4) * exp(-down * 0.36);
            }
            c += mix(vec3(1.0, 0.82, 0.6), uTone, 0.35) * steps(ray, cell, 5.0) * (0.22 + 0.4 * joy) * uGlowK * (1.0 - 0.6 * uCalm);`;
/** A ribbon on the near picture shows the colour in play, and runs faster when people cheer. */
const NEAR = `if (uBand.y > uBand.x && at.y > uBand.x && at.y < uBand.y) {
              vec2 q = vec2(fract((at.x - floor(uT * 0.4 * (1.0 - 0.7 * uCalm) * GRID) / GRID) * GRID / 14.0) * 14.0, (at.y - uBand.x) * GRID);
              q = abs(floor(q) + 0.5 - vec2(7.0, 3.0));
              float gem = q.x + q.y;
              float on = step(gem, 3.0) + 0.45 * step(4.5, gem) * step(gem, 5.6);
              c = uTone * (0.72 + 0.28 * lit) * (0.05 + on * (0.7 + 0.7 * joy)) * (0.35 + uGlowK * (0.65 + (uHdr - 1.0) * 0.3));
            }`;

const MAPS = ['uMap', 'uRelief', 'uLife'] as const;
/** Cuts one layer for the size the table has now. */
type Shape = (paint: ShaderMaterial) => BufferGeometry;

export class Scenery {
  private shapes: Shape[] = [];
  /** Pictures that go by: how far each has come, in pixels. */
  private slides: { at: { value: number }; pace: number; w: number }[] = [];
  readonly group = new Group();
  private readonly clock = { value: 0 };
  /** When something last happened, where along the wall, and how big it was. */
  private readonly cheered = { value: new Vector3(-99, 0, 0) };
  private readonly fog = { value: new Color() };
  /** The lit air of the place, and the colour in play, which reaches everybody around. */
  private readonly air = { value: new Color() };
  private readonly tone = { value: new Color('#ffffff') };
  private people: { who: Someone; at: Vector3 }[] = [];
  private poked: InstancedBufferAttribute | null = null;
  /** Where the pointer is, -1 to 1 over the picture: it carries a small light. */
  private readonly hand = { value: new Vector2(0, 0) };
  private key = '';
  private oval: Oval = { x: 6, z: 4 };
  private lift = 0;
  private hung = Promise.resolve();
  /** It comes out of the dark once it is painted, 0 to 1. */
  private readonly risen = { value: 0 };

  constructor(private readonly scene: Object3D) {}

  /** `level` 0 keeps the plain dark, 1 paints the place, 2 adds the light in its air. It answers once everything hangs. */
  build(theme: ThemeId, oval: Oval, level: 0 | 1 | 2, mirrored: boolean, fog: string, air: string): Promise<void> {
    this.fog.value.set(fog);
    this.air.value.set(air);
    const key = level ? [theme, level, mirrored].join() : '';
    const grown = Math.abs(oval.x - this.oval.x) + Math.abs(oval.z - this.oval.z) > 0.005;
    this.oval = { ...oval };
    this.stretch(1, 1);
    if (key === this.key) {
      if (grown) this.bend();
      return this.hung;
    }
    this.dispose();
    this.key = key;
    if (!level) return (this.hung = Promise.resolve());
    this.hung = placeOf(theme).then(
      // Somebody may have gone on to another place in the meantime.
      (place) => {
        if (this.key !== key) return;
        this.lift = liftOf(theme, place.feel.ground);
        this.raise(place, level, mirrored);
      },
      () => {
        if (this.key === key) this.key = '';
      },
    );
    return this.hung;
  }

  private raise(place: Place, level: number, mirrored: boolean): void {
    this.risen.value = 0;
    this.shapes = [];
    const add = (paint: ShaderMaterial, shape: Shape): void => {
      this.shapes.push(shape);
      this.group.add(new Mesh(shape(paint), paint));
    };
    place.walls.forEach((picture, i) => {
      if (i === 2) add(this.folkPaint(place), () => this.crowd(place));
      if (picture) add(this.wallPaint(picture, place.feel, i, level), (paint) => this.wall(this.nearer(GAPS[i]!), paint));
    });
    this.group.children.forEach((m, i) => {
      m.frustumCulled = false;
      m.renderOrder = -12 + i;
      if (mirrored) m.layers.enable(MIRROR_LAYER);
    });
    this.scene.add(this.group);
  }

  /** The walls follow the table at a distance; `gap` brings them nearer. */
  private nearer(gap: number): Oval {
    const wall = wallOf(this.oval);
    return { x: wall.x - gap, z: wall.z - gap };
  }

  /** The table has another size. What was painted stays, it only hangs differently. */
  private bend(): void {
    (this.group.children as Mesh<BufferGeometry, ShaderMaterial>[]).forEach((m, i) => {
      const old = m.geometry;
      scrap(() => old.dispose());
      m.geometry = this.shapes[i]!(m.material);
    });
  }

  /** It is there at once: what comes on stage has been prepared behind it. */
  enter(): void {
    if (this.group.children.length) this.risen.value = 1;
  }

  /** The painted pictures, to be moved to the graphics card ahead of time. */
  get maps(): Texture[] {
    return (this.group.children as Mesh<BufferGeometry, ShaderMaterial>[]).flatMap((m) => MAPS.flatMap((k) => (m.material.uniforms[k]?.value as Texture | undefined) ?? []));
  }

  /** `body` says what the pixels feel like and not what colour they have. */
  private picture(data: Uint8ClampedArray<ArrayBuffer>, w: number, h: number, body = false): DataTexture {
    // Pictures are painted from the top, textures are filled from the bottom.
    const up = new Uint8ClampedArray(data.length);
    for (let y = 0; y < h; y++) up.set(data.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
    const map = new DataTexture(up, w, h);
    if (!body) map.colorSpace = SRGBColorSpace;
    map.magFilter = LinearFilter;
    map.minFilter = LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
  }

  private passing(w: number, pace?: number): { value: number } {
    const at = { value: 0 };
    if (pace) this.slides.push({ at, pace, w });
    return at;
  }

  private wall(oval: Oval, paint: ShaderMaterial): BufferGeometry {
    const far = stretchOf(oval);
    paint.uniforms.uEnd!.value = far / WIDE;
    const [pos, uv, index, face]: [number[], number[], number[], number[]] = [[], [], [], []];
    const n = 96;
    for (let i = 0; i <= n; i++) {
      const x = (i / n) * 2 * far - far;
      const p = along(oval, x);
      // The wall runs to the right, and faces the table.
      const [q, r] = [along(oval, x - 0.05), along(oval, x + 0.05)];
      const long = Math.hypot(r.x - q.x, r.z - q.z);
      for (const [j, y] of [LOW, HIGH].entries()) {
        pos.push(p.x, y + this.lift, p.z);
        face.push((r.x - q.x) / long, 0, (r.z - q.z) / long);
        uv.push(0.5 + x / WIDE, j);
      }
      if (i < n) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setAttribute('aRight', new Float32BufferAttribute(face, 3));
    g.setIndex(index);
    return g;
  }

  private wallPaint(b: Picture, feel: Place['feel'], layer: number, level: number): ShaderMaterial {
    return new ShaderMaterial({
      side: DoubleSide,
      transparent: layer > 0 || !!feel.slide,
      depthWrite: layer === 0 && !feel.slide,
      uniforms: {
        uMap: { value: this.picture(b.px, b.w, b.h) },
        uRelief: { value: this.picture(b.body, b.w, b.h, true) },
        uLife: { value: this.picture(b.lives, b.w, b.h, true) },
        uWheels: { value: Array.from({ length: WHEELS }, (_, k) => (([x, y, r, speed]) => new Vector4(x, b.h - y, r, speed))(b.wheels[k] ?? [0, 0, 0, 0])) },
        uSize: { value: [b.w, b.h] },
        uTop: { value: Math.min(TALL, b.top + 0.1) },
        uHand: this.hand,
        uSwell: { value: (feel.swell ?? 0) * (1 - layer * 0.3) },
        uSlide: this.passing(b.w, feel.slide?.[layer]),
        uHaze: { value: (feel.air ?? 0.1) * (1 - layer * 0.5) },
        uEnd: { value: 1 },
        uT: this.clock,
        uIn: this.risen,
        uCheer: this.cheered,
        uFog: this.fog,
        uAir: this.air,
        uTone: this.tone,
        uBeams: { value: level > 1 && layer === 0 ? (feel.beams ?? 0) : 0 },
        uBand: { value: feel.ribbon ?? [0, 0] },
        ...light,
      },
      defines: { GRID: GRID.toFixed(1), STEPS: level > 1 ? 22 : 14, RAYS: level > 1 ? 4 : 2, ...(feel.slide && { SLIDE: 1 }) },
      vertexShader: `attribute vec3 aRight; varying vec2 vUv; varying vec3 vEye, vTable; varying vec4 vClip;
        void main() {
          vUv = uv;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vec3 right = normalize(aRight), out_ = vec3(-right.z, 0.0, right.x);
          vec3 eye = cameraPosition - w.xyz, table = vec3(0.0, 0.6, 0.0) - w.xyz;
          vEye = vec3(dot(eye, right), eye.y, dot(eye, out_));
          vTable = vec3(dot(table, right), table.y, dot(table, out_));
          gl_Position = projectionMatrix * viewMatrix * w;
          // In z: how much wider than high the picture is.
          vClip = vec4(gl_Position.xy, projectionMatrix[1][1] / projectionMatrix[0][0], gl_Position.w);
        }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vEye, vTable; varying vec4 vClip; uniform sampler2D uMap, uRelief, uLife; uniform vec4 uWheels[${WHEELS}]; uniform vec2 uSize, uBand, uHand; uniform vec3 uCheer, uFog, uAir, uTone; uniform float uSwell, uSlide, uHaze, uEnd, uT, uTurn, uGlowK, uHdr, uCalm, uBeams, uTop, uIn;
        ${STEPPED} ${JOY} ${ALIVE} ${BLOCKS}
        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }

        /** From here to the pointer, on the screen: 1 is as far as its light reaches. */
        vec2 off;
        /** Colour of one block, as seen and lit. */
        vec3 block(vec2 cell, vec3 face, float high, vec3 eye) {
          ivec2 i = wrap(cell);
          vec4 t = texelFetch(uMap, i, 0), body = texelFetch(uRelief, i, 0);
          float lamp = step(0.9, t.a), front = face.z;
          vec3 n = mix(face, normalize(vec3(body.rg * 2.0 - 1.0, 0.0) + vec3(0.0, 0.0, 1.0) * sqrt(max(1.0 - dot(body.rg * 2.0 - 1.0, body.rg * 2.0 - 1.0), 0.05))), front);
          vec2 at = vec2(((cell.x + 0.5 - uSlide) / uSize.x - 0.5) * ${WIDE.toFixed(1)}, ${LOW.toFixed(1)} + (cell.y + 0.5) / uSize.y * ${(HIGH - LOW).toFixed(1)});
          float away = abs(at.x - uCheer.y), since = uT - uCheer.x;
          float joy = min(joyOf(since, away, uCheer.z), 1.0) * (1.0 - uCalm);
          // The sides of a block: light falls on its top, not on its flanks. What lies deeper is darker.
          vec3 c = t.rgb * (front > 0.5 ? 0.84 + 0.2 * high / uTop : face.y > 0.0 ? 1.28 : 0.6);

          #ifdef SLIDE
          // From here on it is the picture that counts, not the wall it goes by on.
          cell = vec2(i);
          #endif
          // The table throws the colour in play at everything that faces it.
          vec3 l = normalize(vTable);
          float lit = max(dot(n, l), 0.0);
          vec3 h = normalize(l + eye);
          float shine = pow(max(dot(n, h), 0.0), mix(5.0, 38.0, body.a)) * body.a;
          vec3 more = uTone * steps(lit * lit * (0.26 + 0.8 * joy), cell, 6.0);
          vec3 spark = (uTone * 0.7 + uAir * 0.5) * shine * (0.5 + 1.1 * joy);
          // A wave of light runs along the wall from where something happened.
          float wave = exp(-pow((away - since * 16.0) * 0.55, 2.0)) * exp(-since * 0.7) * min(uCheer.z, 1.4) * (1.0 - uCalm);
          vec3 side = normalize(vec3(sign(uCheer.y - at.x) * 1.3, 0.15, 0.55));
          more += uTone * steps(max(dot(n, side), 0.0) * wave * 1.7, cell, 6.0);
          // And whoever moves the pointer carries a lantern over it.
          float near = max(1.0 - dot(off, off), 0.0);
          vec3 hand = normalize(vec3(off * 1.7, 0.42));
          more += vec3(1.0, 0.83, 0.62) * steps(max(dot(n, hand), 0.0) * near * near * 0.95, cell, 6.0);
          spark += vec3(1.0, 0.86, 0.66) * pow(max(dot(n, normalize(hand + eye)), 0.0), mix(5.0, 30.0, body.a)) * body.a * near;
          c += (c + 0.012) * more * (1.0 - lamp) + (c * 0.7 + 0.05) * steps(min(spark.r + spark.g + spark.b, 3.0) / 3.0, cell, 5.0) * spark * 1.5 * (0.35 + 0.65 * uGlowK) * (1.0 - lamp);

          ${layer ? NEAR : FAR}
          // Lamps shine, and here and there one breathes.
          float own = hash(floor(cell / 10.0));
          float breath = 1.0 - 0.26 * step(0.6, own) * floor(1.0 + 2.0 * sin(uT * (0.8 + own * 2.0) + own * 60.0)) * 0.5 * (1.0 - uCalm);
          int kind = lifeOf(i);
          if (kind > 0) { vec4 l = texelFetch(uLife, i, 0); breath = alive(kind, l.g, l.b, vec2(i), uT).z; }
          return c * mix(1.0, breath * (0.6 + 0.4 * uGlowK) * (1.0 + (uHdr - 1.0) * 0.42 * uGlowK), lamp);
        }

        void main() {
          off = (uHand - vClip.xy / vClip.w) * vec2(vClip.z, 1.0) / 0.5;
          vec3 eye = normalize(vEye);
          vec2 p = vUv * uSize + vec2(uSlide, 0.0), slope = clamp(eye.xy / max(eye.z, 0.18), -2.5, 2.5);
          #ifdef SLIDE
          // Behind this picture is the open sky, so every ray has to reach its ground: seen from the side it stands out less.
          slope *= min(1.0, float(STEPS - 2) / max((abs(slope.x) + abs(slope.y)) * uTop, 1.0));
          #endif
          vec2 dx = dFdx(p), dy = dFdy(p);
          vec4 sum = vec4(0.0);
          for (int i = 0; i < RAYS; i++) {
            // Several rays for every pixel of the screen, so edges are smooth.
            vec2 o = RAYS > 2 ? vec2(i == 0 ? -0.125 : i == 1 ? 0.375 : i == 2 ? 0.125 : -0.375, i == 0 ? -0.375 : i == 1 ? -0.125 : i == 2 ? 0.375 : 0.125) : vec2(i == 0 ? -0.25 : 0.25);
            vec2 cell; vec3 face; float high;
            if (meet(p + o.x * dx + o.y * dy + slope * uTop, -slope, cell, face, high)) sum += vec4(block(cell, face, high, eye), 1.0);
            // Its shadow falls on whatever is behind it.
            ${layer && !feel.slide ? 'else sum.a += texelFetch(uMap, wrap(floor(p + o.x * dx + o.y * dy + vec2(-4.0, 5.0))), 0).a > 0.1 ? 0.42 : 0.0;' : ''}
          }
          sum /= float(RAYS);
          if (sum.a < 0.01) discard;
          vec3 c = sum.rgb / sum.a;
          // It comes out of the dark at the floor, overhead and at both ends.
          float seen = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.76, vUv.y) * smoothstep(uEnd, uEnd - 0.16, abs(vUv.x - 0.5)) * uIn;
          c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), 0.18 * uCalm) * (1.0 - 0.2 * uCalm);
          ${feel.slide ? `// Its foot falls apart into single pixels, and the clouds below go on from there.
          // Beside the table the wall would be seen almost along its face: by then it is gone in the same way.
          float left = smoothstep(0.03, 0.17, vUv.y) * smoothstep(uEnd - 0.14, uEnd - 0.22, abs(vUv.x - 0.5));
          if (bayer(floor(p)) >= left) discard;
          // The last pixels are hardly brighter than the night, so none of them sparkles alone.
          c = mix(vec3(0.07, 0.035, 0.2), c, smoothstep(0.0, 0.85, left));
          gl_FragColor = vec4(c * (0.8 + 0.2 * uGlowK), sum.a * uIn);` : layer ? 'gl_FragColor = vec4(mix(uFog * min(dot(sum.rgb, vec3(99.0)), 1.0), c, 0.25 + 0.75 * seen), sum.a * smoothstep(0.0, 0.3, seen));' : 'gl_FragColor = vec4(mix(uFog, c, seen), 1.0);'}
          #include <colorspace_fragment>
        }`,
    });
  }

  private crowd({ people }: Place): BufferGeometry {
    const [wall, front] = [this.nearer(GAPS[1]), this.nearer(GAPS[2])];
    this.people = people
      .filter(({ x }) => Math.abs(x) < stretchOf(front) - 1)
      .map((who) => {
        const k = 0.14 + who.deep * 0.72;
        const { x, z } = along({ x: front.x + (wall.x - front.x) * k, z: front.z + (wall.z - front.z) * k }, who.x);
        return { who, at: new Vector3(x, who.y + this.lift, z) };
      })
      // Painted from the back to the front.
      .sort((a, b) => b.who.deep - a.who.deep);
    const g = new InstancedBufferGeometry();
    const plane = new PlaneGeometry(FIELD, FIELD);
    plane.translate(0, FOOT + FIELD / 2, 0);
    g.index = plane.index;
    g.setAttribute('position', plane.getAttribute('position'));
    g.setAttribute('uv', plane.getAttribute('uv'));
    g.setAttribute('iAt', new InstancedBufferAttribute(Float32Array.from(this.people.flatMap(({ at }) => [at.x, at.y, at.z])), 3));
    g.setAttribute('iWho', new InstancedBufferAttribute(Float32Array.from(this.people.flatMap(({ who }, i) => [who.who, (i * 0.618) % 1, who.flip ? -1 : 1, who.roam])), 4));
    this.poked = new InstancedBufferAttribute(new Float32Array(this.people.length * 2).map((_, i) => (i % 2 ? this.people[(i - 1) / 2]!.who.x : -99)), 2);
    g.setAttribute('iPoke', this.poked);
    g.instanceCount = this.people.length;
    return g;
  }

  private folkPaint({ folk: { px, body, kinds }, feel }: Place): ShaderMaterial {
    const [w, h] = [CELL * FRAMES, CELL * kinds];
    return new ShaderMaterial({
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMap: { value: this.picture(px, w, h) },
        uRelief: { value: this.picture(body, w, h, true) },
        uHand: this.hand,
        uSize: { value: [w, h] },
        uKinds: { value: kinds },
        uAir: this.air,
        uTone: this.tone,
        uT: this.clock,
        uIn: this.risen,
        uCheer: this.cheered,
        ...light,
      },
      vertexShader: `attribute vec3 iAt; attribute vec4 iWho; attribute vec2 iPoke; uniform vec3 uCheer; uniform float uT, uKinds, uCalm; varying vec2 vUv, vP, vCell; varying vec3 vEye, vTable; varying vec4 vClip; varying float vJoy, vSide;
        ${JOY}
        void main() {
          float ph = iWho.y, roam = iWho.w;
          float joy = joyOf(uT - uCheer.x - ph * 0.18, abs(iPoke.y - uCheer.y), uCheer.z);
          float poke = uT - iPoke.x;
          joy = max(joy, step(poke, 1.6) * (1.0 - poke / 1.9));
          bool glad = joy > 0.16;
          float beat = step(0.5, fract(uT * 2.6 + ph));
          // They breathe, and every few seconds they blink, now and then twice.
          float breath = 4.0 * step(0.5, fract(uT * (roam > 0.7 ? 1.3 : 0.34 + 0.1 * ph) + ph * 5.0));
          float lid = fract(uT * (0.19 + 0.1 * ph) + ph * 7.0);
          bool shut = lid > 0.965 || (ph > 0.5 && lid > 0.9 && lid < 0.93);
          float frame = glad ? 2.0 + beat : shut ? 1.0 : breath;
          // Everybody hops in their own time, and higher the gladder they are.
          float hop = glad ? abs(sin(uT * (6.2 + ph * 1.6) + ph * 6.28)) * min(joy, 1.0) * 0.26 * (1.0 - 0.75 * uCalm) : 0.0;
          float way = uT * (0.16 + 0.1 * ph) + ph * 6.28;
          vec3 at = iAt + vec3(0.0, hop + roam * sin(uT * 0.6 + ph * 20.0) * 0.12, 0.0);
          at.y = floor(at.y * ${GRID}.0 + 0.5) / ${GRID}.0;
          vec2 n = normalize(cameraPosition.xz - at.xz);
          vec3 right = vec3(n.y, 0.0, -n.x);
          at += right * sin(way) * roam * 1.1;
          float side = roam > 0.7 ? (cos(way) > 0.0 ? -1.0 : 1.0) : iWho.z;
          vUv = vec2((frame + 0.5 + (uv.x - 0.5) * side) / ${FRAMES}.0, 1.0 - (iWho.x + 1.0 - uv.y) / uKinds);
          vJoy = min(joy, 1.0);
          vSide = side;
          vP = position.xy;
          vCell = vec2((uv.x - 0.5) * side + 0.5, uv.y);
          vec3 p = at + (right * position.x + vec3(0.0, position.y, 0.0));
          vec3 out_ = vec3(n.x, 0.0, n.y), eye = cameraPosition - p, table = vec3(0.0, 0.6, 0.0) - p;
          vEye = vec3(dot(eye, right), eye.y, dot(eye, out_));
          vTable = vec3(dot(table, right), table.y, dot(table, out_));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          vClip = vec4(gl_Position.xy, projectionMatrix[1][1] / projectionMatrix[0][0], gl_Position.w);
        }`,
      fragmentShader: `varying vec2 vUv, vP, vCell; varying vec3 vEye, vTable; varying vec4 vClip; varying float vJoy, vSide; uniform sampler2D uMap, uRelief; uniform vec2 uSize, uHand; uniform vec3 uAir, uTone; uniform float uCalm, uGlowK, uHdr, uIn;
        ${SHARP} ${STEPPED}
        void main() {
          vec4 t = look(uMap, vUv, uSize);
          // Their shadow falls to the right on whatever is behind them.
          vec2 back = vCell + vec2(-3.0, 3.0) / ${CELL}.0;
          float shade = 0.0;
          if (min(back.x, back.y) > 0.0 && max(back.x, back.y) < 1.0) shade = 0.36 * step(0.4, look(uMap, vUv + vec2(-3.0 * vSide, 3.0) / uSize, uSize).a);
          float own = min(t.a / 0.8, 1.0);
          float all = own + shade * (1.0 - own);
          if (all < 0.02) discard;
          float lamp = smoothstep(0.86, 0.97, t.a);
          vec2 cell = floor(vUv * uSize);
          vec4 body = texelFetch(uRelief, ivec2(cell), 0);
          vec2 lean = (body.rg * 2.0 - 1.0) * vec2(vSide, 1.0);
          vec3 n = normalize(vec3(lean, sqrt(max(1.0 - dot(lean, lean), 0.05)))), eye = normalize(vEye), l = normalize(vTable);
          // The table lights them from the front, the hall from above, and one pixel of it runs along their shoulders.
          float edge = step(0.4, t.a) * (1.0 - step(0.4, look(uMap, vUv + vec2(-0.5 * vSide, 2.0) / uSize, uSize).a));
          float lit = max(dot(n, l), 0.0);
          vec2 off = (uHand - vClip.xy / vClip.w) * vec2(vClip.z, 1.0) / 0.5;
          float near = max(1.0 - dot(off, off), 0.0);
          vec3 hand = normalize(vec3(off * 1.7, 0.42));
          vec3 c = t.rgb * (0.42 + uAir * 0.34 * max(n.y + 0.55, 0.0) + uTone * steps(lit * lit * (0.2 + 0.62 * vJoy), cell, 6.0) + vec3(1.0, 0.83, 0.62) * steps(max(dot(n, hand), 0.0) * near * near * 0.8, cell, 6.0)) * (0.62 + 0.38 * smoothstep(0.1, 0.7, vP.y));
          c += (uTone * 0.6 + uAir * 0.4) * steps(pow(max(dot(n, normalize(l + eye)), 0.0), mix(6.0, 34.0, body.a)) * body.a, cell, 5.0) * 0.4;
          c += edge * (uAir * 0.26 + uTone * 0.12) * (0.4 + 0.6 * vJoy) * (0.4 + 0.6 * uGlowK);
          ${feel.slide ? '// Out in the open the moon shows their colours, and draws its line along everything that looks up.\n          c = max(c, t.rgb * (0.66 + 0.3 * lit)); c = mix(c, vec3(0.62, 0.6, 0.86), edge * 0.62);' : ''}
          c = mix(c, t.rgb * (0.7 + 0.4 * uHdr * uGlowK), lamp);
          c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), 0.18 * uCalm) * (1.0 - 0.2 * uCalm);
          gl_FragColor = vec4(c * own / all, all * uIn);
          #include <colorspace_fragment>
        }`,
    });
  }

  /** Something happened at the table. A small thing does not interrupt a big one. `x` is where along the wall it is seen first. */
  cheer(power: number, x = 0): void {
    if (!this.key) return;
    const { x: when, z: old } = this.cheered.value;
    if (power < joyOf(this.clock.value - when, 0, old)) return;
    this.cheered.value.set(this.clock.value, x, power);
  }

  /** Somebody was tapped: `x` and `y` run from -1 to 1 over the picture. Gives the place over their head. */
  poke(x: number, y: number, camera: Camera): Vector3 | null {
    let best = -1;
    let least = 1;
    const p = new Vector3();
    this.people.forEach(({ who, at }, i) => {
      const [foot, head] = [0.1, 1].map((k) => p.copy(at).setY(at.y + k).project(camera).clone()) as [Vector3, Vector3];
      const high = Math.abs(head.y - foot.y);
      // Those who wander are easier to hit: they are not quite where they started.
      const wide = high * 0.5 * (1 + who.roam * 2);
      const far = Math.max(Math.abs(x - (foot.x + head.x) / 2) / wide, Math.abs(y - (foot.y + head.y) / 2) / (high * 0.62));
      // The nearer ones come later.
      if (far <= 1 && (best < 0 || far < least + 0.2)) [best, least] = [i, far];
    });
    if (best < 0 || !this.poked) return null;
    this.poked.setX(best, this.clock.value);
    this.poked.needsUpdate = true;
    const { at } = this.people[best]!;
    return at.clone().setY(at.y + 1);
  }

  /** A quick fit for a table that is being resized. */
  stretch(x: number, z: number): void {
    this.group.scale.set(x, 1, z);
  }

  /** `x` and `y` say where the pointer is, from -1 to 1 over the picture. */
  update(dt: number, tone: Color, x: number, y: number): void {
    if (!this.key) return;
    this.hand.value.set(x, y);
    if (this.group.children.length) this.risen.value = Math.min(1, this.risen.value + dt * 1.6);
    this.tone.value.lerp(tone, 1 - Math.exp(-dt * 3));
    const go = dt * (1 - 0.5 * light.uCalm.value);
    this.clock.value += go;
    for (const { at, pace, w } of this.slides) at.value = (at.value + go * pace * GRID) % w;
  }

  dispose(): void {
    for (const m of [...this.group.children] as Mesh[]) {
      const paint = m.material as ShaderMaterial;
      scrap(() => {
        m.geometry.dispose();
        for (const map of MAPS) (paint.uniforms[map]?.value as DataTexture | undefined)?.dispose();
        paint.dispose();
      });
      this.group.remove(m);
    }
    this.shapes = [];
    this.slides = [];
    this.group.removeFromParent();
    this.people = [];
    this.poked = null;
    this.key = '';
  }
}
