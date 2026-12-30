import { BackSide, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, SphereGeometry, Vector2, Vector3, Vector4, type Mesh } from 'three';
import type { Eye } from '../camera/eye';
import { AIR, DRIFT, SKY } from '../stage/glsl-land';
import { LOOKS, type Look } from '../stage/looks';
import { landOf, roofed } from '../stage/rims';
import type { Skies } from '../stage/skies';
import { corners } from '../view/batch';
import { BiomeRegistry } from '../world/biomes/registry';
import { cellAt } from '../world/ground';
import { gust, type Wind } from '../world/nature';
import { CELL, DX, DZ, RISE, type BiomeId, type Gate, type Place } from '../world/plan';
import type { CameraMask } from './cameraMask';
import { LIGHT } from './light';
import { OVER, TONE, type Materials } from './pbrMaterials';
import type { Scenery } from './scenery';
import { GATES, plain, type Uniforms } from './shared';

type At = { x: number; y: number; z: number };
const { abs, floor, hypot, max, min, sin, sign, PI } = Math;
/** Seconds from one land to the other. */
const OVER_IN = 2;
/** Used again and again, so that a frame leaves nothing behind. */
const [V, X] = [new Vector3(), new Vector3()];
const ASK: { biome: BiomeId } = { biome: 'crypts' };
const STORM = { much: 0, way: 0 };

/** Behind everything, as far away as anything can be. */
const NOTHING = {
  vertex: /* glsl */ `
varying vec3 vPos;
void main() {
  gl_Position = vec4(position.xy, 0.999999, 1.0);
  mat4 back = inverse(projectionMatrix * viewMatrix);
  vec4 a = back * vec4(position.xy, 0.5, 1.0);
  vPos = a.xyz / a.w;
}`,
  fragment: /* glsl */ `
varying vec3 vPos;
void main() {
  vec3 v = vPos - uEye;
  // The grain lies on the ground, so that it goes by when one walks.
  gl_FragColor = vec4(abyss(uEye.xz + v.xz * (uEye.y - uMistAt.x) / max(-v.y, 1e-4)) * uIsoMaskWeight, uIsoMaskWeight);
  #ifdef DIRECT
  gl_FragColor.rgb = tone(gl_FragColor.rgb / max(uIsoMaskWeight, 1e-3)) * uIsoMaskWeight;
  #endif
}`,
};

/** Sky, air, sun and colours of where one is, and how they turn into those of the next land. */
export class Mood {
  readonly heaven: Mesh;
  readonly air: Mesh;
  /** The dark where nobody has built anything, seen from above. */
  readonly nothing: Mesh;
  /** Which land one is in: 0 its own, 1 the one in front of it. In between while one walks from one to the other. */
  mix = 0;
  /** How bright the light burns that everybody carries. */
  carried = 1;
  /** Whether the sun shines on the hero. */
  sunny = false;
  /** Whether nobody has seen this place yet. The first picture has nothing to fade from. */
  fresh = true;
  /** Nothing lights up the clouds. */
  calm = false;
  /** Called a moment after the clouds of a storm have lit up. */
  onThunder?: () => void;
  private readonly gates: Vector4[];
  /** The last number of each of them: the sky forgets those that are too far away to be drawn. */
  private readonly tops = new Float32Array(GATES);
  private stormed = -1;
  private readonly shapes: { dispose(): void }[];

  constructor(
    private readonly u: Uniforms,
    private readonly paint: Materials,
  ) {
    this.gates = u.uGates!.value as Vector4[];
    const g = paint.grade;
    const more = { DETAIL: g.detail, GATES };
    // It fills what everything else has left free.
    const dome = new SphereGeometry(1, 24, 14);
    this.heaven = plain(dome, paint.bare({ vertex: SKY.vertex, fragment: SKY.fragment(TONE) }, {}, { side: BackSide, depthWrite: false }, more), 9);
    const cloud = new InstancedBufferGeometry();
    corners(cloud, -1);
    const at = new Float32Array(g.air * 4);
    for (let i = 0, q = 77731; i < at.length; i++) at[i] = (q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    cloud.setAttribute('iAt', new InstancedBufferAttribute(at, 4));
    cloud.instanceCount = g.air;
    this.air = plain(cloud, paint.bare({ vertex: DRIFT.vertex, fragment: DRIFT.fragment(TONE) }, {}, { ...OVER, side: DoubleSide }, more), 8);
    const sheet = corners(new BufferGeometry(), -1);
    this.nothing = plain(sheet, paint.lit(NOTHING, {}, [], { ...OVER }), -5);
    this.heaven.visible = this.air.visible = this.nothing.visible = false;
    this.shapes = [dome, cloud, sheet];
  }

  /** The world is somewhere else all of a sudden, and everything in it with it. */
  shift(by: At): void {
    (this.u.uMistAt!.value as Vector2).x += by.y;
  }
  /** Another place. Its lands may be the ones one is in already: then nothing begins anew. */
  enter(s: Scenery, was: Scenery | null): void {
    this.seams(s.place);
    const now = was?.lands[this.mix > 0.5 ? 1 : 0];
    const goes = was && now !== undefined && this.mix > 0.001 && this.mix < 0.999;
    if (was && s.lands[0] === was.lands[0] && s.lands[1] === was.lands[1]) return;
    // The land one stands in was the far one, and is now the near one, or the other way round.
    if (!goes && now !== undefined && s.lands.includes(now)) this.mix = s.lands[0] === now ? 0 : 1;
    else if (goes && s.lands[0] === was.lands[1] && s.lands[1] === was.lands[0]) this.mix = 1 - this.mix;
    else this.fresh = true;
  }

  update(s: Scenery, eye: Eye, hero: At, dt: number, world: number, mask: CameraMask): void {
    const { u, paint } = this;
    const p = s.place;
    const g = paint.grade;
    const c = cellAt(p, hero.x, hero.z);
    const there = p.from && c >= 0 && p.zone[c] === 1 ? 1 : 0;
    const step = dt / OVER_IN;
    this.mix = this.fresh ? there : this.mix + max(-step, min(step, there - this.mix));
    const t = this.mix * this.mix * (3 - 2 * this.mix);
    const [a, b] = s.looks;
    const iso = u.uIso!.value as number;
    const near = (n: string): Vector3 => u[n]!.value as Vector3;
    near('uLifted').set(...a.lifted).lerp(V.set(...b.lifted), t);
    near('uGain').set(...a.gain).lerp(V.set(...b.gain), t);
    u.uColour!.value = a.colour + (b.colour - a.colour) * t;
    const mixed = (f: (l: Look) => number): number => f(a) * (1 - t) + f(b) * t;
    // Looking down from above there is no bright sky in the picture, and the eye gets used to the ground.
    u.uExpose!.value = (LIGHT[s.lands[0]].expose * (1 - t) + LIGHT[s.lands[1]].expose * t) * (s.outside ? 1 + 0.28 * iso : 1);

    mask.shade(near('uGain'), u.uExpose!.value as number);
    this.nothing.visible = mask.view.mask > 0.004;

    // From above one looks into the dark, along the ground into the air.
    const darks = u.uDark!.value as Vector4[];
    const air = u.uAir!.value as Vector4;
    for (let n = 0; n < 2; n++) {
      const l = n ? b : a;
      for (let q = 0; q < 3; q++) darks[n]!.setComponent(q, l.dark[q]! + (l.heaven ? l.heaven.horizon[q]! * 0.86 - l.dark[q]! : 0) * (1 - iso));
      darks[n]!.w = g.dark * l.thick * mask.view.thin;
    }
    u.uMix!.value = t;
    air.x = max(mixed((l) => l.clear), mask.view.clear);
    (u.uMist!.value as Vector4).set(mixed((l) => l.mist.hue[0]), mixed((l) => l.mist.hue[1]), mixed((l) => l.mist.hue[2]), mixed((l) => l.mist.much) * (g.detail ? 1 : 0.6));
    const at = u.uMistAt!.value as Vector2;
    at.x = this.fresh ? hero.y : at.x + (hero.y - at.x) * min(1, dt * 1.6);
    at.y = mixed((l) => l.mist.high);

    this.heaven.visible = s.outside;
    this.air.visible = true;
    if (s.outside) this.sky(s, eye, hero, t, iso, world, mixed);
    // Clouds and what stands at the horizon: stage/skies.ts.
    if (s.outside) (u.uVault as unknown as { enter?: Skies['enter'] } | undefined)?.enter?.(s.lands, this.mix, p, this.fresh);
    const wind = this.wind(p, world);
    (u.uWind!.value as Vector4).set(wind.x, wind.z, wind.k, mixed((l) => l.wind));
    const cloud = (this.mix > 0.5 ? b : a).air;
    u.uKind!.value = AIR[cloud.kind];
    (u.uAirHue!.value as Vector4).set(...cloud.hue, cloud.much * (a.air === b.air ? 1 : abs(this.mix - 0.5) * 2));
    this.carried = mixed((l) => l.carried);
  }

  private sky(s: Scenery, eye: Eye, hero: At, t: number, iso: number, world: number, mixed: (f: (l: Look) => number) => number): void {
    const { u } = this;
    const p = s.place;
    const [a, b] = s.looks;
    const near = (n: string): Vector3 => u[n]!.value as Vector3;
    const darks = u.uDark!.value as Vector4[];
    // From inside of a hall one sees the sky of the land before its gate.
    const [sa, sb] = [a.heaven ? a : b, b.heaven ? b : a];
    // Halls at an abyss have lost their vaults (covered in world/beyond.ts): the sky is everywhere.
    const bare = BiomeRegistry[p.biome].rim === 'abyss';
    const gate = bare ? 1 : 1 - (1 - this.gate(p, hero)) * mixed((l) => (l.heaven ? 0 : 1));
    const above = (f: (l: NonNullable<Look['heaven']>) => number): number => (sa.heaven ? f(sa.heaven) * (1 - t) + f(sb.heaven!) * t : 0) * gate;
    const sun = (this.mix > 0.5 || !a.sun) && b.sun ? 1 : 0;
    const part = a.sun && b.sun && a !== b ? abs(this.mix - 0.5) * 2 : 1;
    near('uSunAt').copy((u.uSunWay!.value as Vector3[])[sun]!);
    near('uSunC').copy((u.uSunHue!.value as Vector3[])[sun]!).multiplyScalar(part * gate);
    near('uGlareWay').copy(near('uSunAt'));
    near('uGlare').copy(near('uSunC')).multiplyScalar(0.16 * (1 - iso) * mixed((l) => (l.sun ? 1 : 0)));
    for (const [name, k] of [['uZenith', 'zenith'], ['uHorizon', 'horizon'], ['uNadir', 'nadir']] as const)
      near(name).set(above((h) => h[k][0]), above((h) => h[k][1]), above((h) => h[k][2]));
    // Beyond the last trees there is only the dark, unless there really is an abyss.
    const deep = mixed((l) => (l === LOOKS.astral ? 1 : 0));
    // Along the ground one sees the sky only where there is one: through a gate, or from under it.
    const hall = a.heaven ? (b.heaven ? null : darks[1]!) : darks[0]!;
    const from = cellAt(p, eye.at.x, eye.at.z);
    const inside = from >= 0 && p.zone[from] === 1 ? !b.heaven : !a.heaven;
    const shut = u.uShut!.value as Vector4;
    if (hall && iso < 0.5 && !bare) {
      // As bright as the air makes the walls that stand there.
      const [air, haze] = [u.uMist!.value as Vector4, near('uGlare')];
      V.copy(darks[0]!).lerp(X.copy(darks[1]!), t).multiplyScalar(0.15).addScaledVector(X.copy(hall), 0.85).lerp(X.copy(air), min(0.3, air.w * 0.6)).addScaledVector(haze, 0.1);
      shut.set(V.x, V.y, V.z, inside ? 1 : 0);
    } else shut.w = -1;
    for (let n = 0; n < GATES; n++) {
      const q = this.gates[n]!;
      q.w = hypot(q.x - hero.x, q.y - hero.z) < this.paint.grade.far - 1 ? this.tops[n]! : 0;
    }
    near('uNadir').lerp(V.copy(darks[0]!).lerp(X.copy(darks[1]!), t).multiplyScalar(0.12), iso * (1 - deep));
    (u.uClouds!.value as Vector4).set(above((h) => h.cloud[0]), above((h) => h.cloud[1]), above((h) => h.cloud[2]), above((h) => h.clouds));
    const storm = this.storm(p, t, world);
    (u.uHeaven!.value as Vector4).set(above((h) => h.stars) * (1 - iso * (1 - deep)), part > 0.02 ? ((sun ? b : a).sun?.disc ?? 0) : 0, storm.much, storm.way);
    const c = cellAt(p, hero.x, hero.z);
    const land = c >= 0 ? landOf(p, c) : null;
    this.sunny = !!land && land.open && !roofed(p, c) && LOOKS[land.id].sun !== null;
  }

  /** Cells next to each other are one gate. */
  private seams(p: Place): void {
    this.tops.fill(0);
    const wide = this.u.uWidth!.value as Vector4;
    let n = -1;
    let last: Gate | null = null;
    for (const g of p.pass) {
      const c = g.k * p.w + g.i;
      const [low, high] = [p.level[c]! * RISE, p.high[c]! + 1.7 + 200];
      const q = this.gates[n];
      if (q && last && last.dir === g.dir && abs(last.i - g.i) + abs(last.k - g.k) === 1) {
        q.x += (g.i - last.i) * 2;
        q.y += (g.k - last.k) * 2;
        q.z = min(q.z, low);
        wide.setComponent(n, wide.getComponent(n) + 2);
        this.tops[n] = max(abs(this.tops[n]!), high) * sign(this.tops[n]!);
      } else {
        if (++n >= GATES) break;
        this.gates[n]!.set((g.i + 0.5 + DX[g.dir]! / 2) * CELL, (g.k + 0.5 + DZ[g.dir]! / 2) * CELL, low, 0);
        wide.setComponent(n, 2);
        this.tops[n] = high * (DX[g.dir] ? 1 : -1);
      }
      last = g;
    }
  }
  /** 1 near a gate between two lands. Deep in a hall there is no sky, not even behind a gap in the wall. */
  private gate(p: Place, hero: { x: number; z: number }): number {
    let d = Infinity;
    for (const g of p.pass) d = min(d, hypot(g.i * 4 + 2 - hero.x, g.k * 4 + 2 - hero.z));
    return max(0, min(1, (min(46, this.paint.grade.far) - d) / 14));
  }
  private wind(p: Place, world: number): Wind {
    ASK.biome = this.mix > 0.5 && p.from ? p.from : p.biome;
    return gust(ASK, world);
  }
  /** Now and then clouds far away light up from behind, slowly. The thunder comes later. */
  private storm(p: Place, t: number, world: number): { much: number; way: number } {
    STORM.much = 0;
    const has = (id: BiomeId | null): number => (id && BiomeRegistry[id].nature.lightning ? 1 : 0);
    const k = has(p.biome) * (1 - t) + has(p.from) * t;
    if (this.calm || k < 0.5) return STORM;
    const n = floor(world / 19);
    const s = world - n * 19 - 2 - ((n * 7.31) % 9);
    if (s < 0) return STORM;
    if (s > 1.5 && s < 3 && this.stormed !== n) {
      this.stormed = n;
      this.onThunder?.();
    }
    if (s < 2.8) STORM.much = k * sin((s / 2.8) * PI) ** 2 * (0.75 + 0.25 * sin(s * 3.1));
    STORM.way = n * 2.4;
    return STORM;
  }

  dispose(): void {
    for (const q of this.shapes) q.dispose();
  }
}
