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
import type { WeatherId } from '../world/weather';
import { crossed, dustOf, eased, endOf, thickOf } from './atmosphere';
import type { CameraMask } from './cameraMask';
import { LIGHT } from './light';
import { OVER, TONE, type Materials } from './pbrMaterials';
import type { Scenery } from './scenery';
import { GATES, plain, type Uniforms } from './shared';
import { gusty, lightOf, weathered, WeatherLook, type Colour, type Scape } from './weatherLook';

type At = { x: number; y: number; z: number };
const { abs, floor, hypot, max, min, sin, sign, PI } = Math;
/** Used again and again, so that a frame leaves nothing behind. */
const [V, X] = [new Vector3(), new Vector3()];
const ASK: { biome: BiomeId } = { biome: 'crypts' };
const STORM = { much: 0, way: 0 };
const DUST: Colour = [0, 0, 0];
const SCAPE: Scape = { horizon: [0, 0, 0], zenith: [0, 0, 0], nadir: [0, 0, 0], cloud: [0, 0, 0], clouds: 0, sun: [0, 0, 0], disc: 0, stars: 0 };
/** How much of the light of fires hangs in the dust of a hall, seen along the ground and from above. */
const DUSTY = [0.05, 0.012] as const;
/** Seconds between two flashes far away: by itself, and in a storm. */
const FLASHES = [19, 11] as const;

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
  /** Rain, ash, and what they do to the sky and the light. */
  readonly weather: WeatherLook;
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
  /** Light the weather has changed: what it was before. */
  private readonly plainly = new Map<Vector3, { own: Vector3; last: Vector3 }>();
  private driven = 0;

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
    this.weather = new WeatherLook(u, paint);
    this.shapes = [dome, cloud, sheet, this.weather];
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
    this.mix = this.fresh ? there : crossed(this.mix, there, dt);
    const t = eased(this.mix);
    const [a, b] = s.looks;
    const iso = u.uIso!.value as number;
    const near = (n: string): Vector3 => u[n]!.value as Vector3;
    near('uLifted').set(...a.lifted).lerp(V.set(...b.lifted), t);
    near('uGain').set(...a.gain).lerp(V.set(...b.gain), t);
    const mixed = (f: (l: Look) => number): number => f(a) * (1 - t) + f(b) * t;
    // The weather is only felt where there is a sky.
    const sky = mixed((l) => (l.heaven ? 1 : 0));
    const now = this.weather.now;
    const cast = lightOf(now);
    this.driven = (this.driven + dt * now.clouds('storm') * 0.045) % 512;
    near('uCast').set(now.clouds('storm'), now.clouds('ash'), this.driven);
    // Through ash light falls in long beams, under the clouds of a storm there is hardly any.
    near('uBeams').set(...cast.sun).multiplyScalar(1 + 0.8 * now.clouds('ash'));
    u.uColour!.value = mixed((l) => l.colour) * (1 + (cast.colour - 1) * sky);
    for (let n = 0; n < 2; n++) if (s.looks[n]!.heaven) {
      for (const name of ['uSky', 'uEarth', 'uSide'] as const) this.tint((u[name]!.value as Vector3[])[n]!, cast.sky);
      this.tint((u.uSunHue!.value as Vector3[])[n]!, cast.sun);
    }
    // Looking down from above there is no bright sky in the picture, and the eye gets used to the ground.
    u.uExpose!.value = (LIGHT[s.lands[0]].expose * (1 - t) + LIGHT[s.lands[1]].expose * t) * (s.outside ? 1 + 0.28 * iso : 1);

    mask.shade(near('uGain'), u.uExpose!.value as number);
    this.nothing.visible = mask.view.mask > 0.004;

    // From above one looks into the dark, along the ground into the air.
    const darks = u.uDark!.value as Vector4[];
    const air = u.uAir!.value as Vector4;
    for (let n = 0; n < 2; n++) {
      const l = n ? b : a;
      // Under the sky the shaders put the colour of the sky on top of this, for every direction its own.
      if (l.heaven) for (let q = 0; q < 3; q++) darks[n]!.setComponent(q, l.dark[q]! * iso);
      else {
        dustOf(l, DUST);
        for (let q = 0; q < 3; q++) darks[n]!.setComponent(q, DUST[q]! + (l.dark[q]! - DUST[q]!) * iso);
      }
      darks[n]!.w = (thickOf(l, g) * (l.heaven ? cast.thick : 1) * (1 - iso) + g.dark * l.thick * iso) * mask.view.thin;
    }
    (u.uSkied!.value as Vector4).set(a.heaven ? 1 - iso : 0, b.heaven ? 1 - iso : 0, endOf(g), DUSTY[0] + (DUSTY[1] - DUSTY[0]) * iso);
    u.uMix!.value = t;
    air.x = max(mixed((l) => l.clear) * (1 - 0.35 * now.clouds('storm') * sky), mask.view.clear);
    air.w = s.outside ? floor(now.rain * 64) + min(0.998, now.soaked) : 0;
    (u.uMist!.value as Vector4).set(mixed((l) => l.mist.hue[0]), mixed((l) => l.mist.hue[1]), mixed((l) => l.mist.hue[2]), mixed((l) => l.mist.much) * (g.detail ? 1 : 0.6));
    const at = u.uMistAt!.value as Vector2;
    at.x = this.fresh ? hero.y : at.x + (hero.y - at.x) * min(1, dt * 1.6);
    at.y = mixed((l) => l.mist.high);

    this.heaven.visible = s.outside;
    this.air.visible = true;
    STORM.much = 0;
    if (s.outside) this.sky(s, eye, hero, t, iso, world, mixed);
    else this.storm(p, t, world, true);
    this.weather.update(dt, s.outside ? 1 : 0, p.breaches.length > 0 && (u.uCutawayAlpha!.value as number) > 0.05, STORM.much);
    // Clouds and what stands at the horizon: stage/skies.ts.
    if (s.outside) (u.uVault as unknown as { enter?: Skies['enter'] } | undefined)?.enter?.(s.lands, this.mix, p, this.fresh);
    const wind = this.wind(p, world);
    // A storm blows the way its rain is slanted, over whatever wind there is.
    const blown = cast.wind * sky;
    const gale = blown * gusty(world);
    const all = max(0.001, wind.k + gale);
    (u.uWind!.value as Vector4).set((wind.x * wind.k + 0.906 * gale) / all, (wind.z * wind.k + 0.423 * gale) / all, min(1.25, all), mixed((l) => l.wind) * (1 - 0.35 * now.at.clear) + blown * 0.55);
    const cloud = (this.mix > 0.5 ? b : a).air;
    u.uKind!.value = AIR[cloud.kind];
    (u.uAirHue!.value as Vector4).set(...cloud.hue, cloud.much * (a.air === b.air ? 1 : abs(this.mix - 0.5) * 2) * (cloud.kind === 'drop' ? 1 - 0.8 * now.at.clear : 1));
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
    const shining = (sun ? b : a).sun;
    for (const i of [0, 1, 2] as const) {
      SCAPE.sun[i] = (shining?.hue[i] ?? 0) * part * gate;
      SCAPE.horizon[i] = above((h) => h.horizon[i]!);
      SCAPE.zenith[i] = above((h) => h.zenith[i]!);
      SCAPE.nadir[i] = above((h) => h.nadir[i]!);
      SCAPE.cloud[i] = above((h) => h.cloud[i]!);
    }
    SCAPE.clouds = above((h) => h.clouds);
    SCAPE.disc = part > 0.02 ? (shining?.disc ?? 0) : 0;
    SCAPE.stars = above((h) => h.stars);
    weathered(SCAPE, this.weather.now);
    near('uSunC').set(...SCAPE.sun);
    near('uGlareWay').copy(near('uSunAt'));
    near('uGlare').copy(near('uSunC')).multiplyScalar(0.16 * (1 - iso) * mixed((l) => (l.sun ? 1 : 0)));
    near('uZenith').set(...SCAPE.zenith);
    near('uHorizon').set(...SCAPE.horizon);
    near('uNadir').set(...SCAPE.nadir);
    // Beyond the last trees there is only the dark, unless there really is an abyss.
    const deep = mixed((l) => (l === LOOKS.astral ? 1 : 0));
    // Along the ground one sees the sky only where there is one: through a gate, or from under it.
    const hall = a.heaven ? (b.heaven ? null : darks[1]!) : darks[0]!;
    const from = cellAt(p, eye.at.x, eye.at.z);
    const inside = from >= 0 && p.zone[from] === 1 ? !b.heaven : !a.heaven;
    const shut = u.uShut!.value as Vector4;
    if (hall && iso < 0.5 && !bare) {
      // The dust that all of that hall ends in.
      shut.set(hall.x, hall.y, hall.z, inside ? 1 : 0);
    } else shut.w = -1;
    for (let n = 0; n < GATES; n++) {
      const q = this.gates[n]!;
      q.w = hypot(q.x - hero.x, q.y - hero.z) < this.paint.grade.far - 1 ? this.tops[n]! : 0;
    }
    near('uNadir').lerp(V.copy(darks[0]!).lerp(X.copy(darks[1]!), t).multiplyScalar(0.12), iso * (1 - deep));
    (u.uClouds!.value as Vector4).set(...SCAPE.cloud, SCAPE.clouds);
    const storm = this.storm(p, t, world);
    (u.uHeaven!.value as Vector4).set(SCAPE.stars * (1 - iso * (1 - deep)), SCAPE.disc, storm.much, storm.way);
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
  /** Now and then clouds far away light up from behind, slowly. The thunder comes later. An eye that wants to be calm sees no light, and only hears it. */
  private storm(p: Place, t: number, world: number, deaf = false): { much: number; way: number } {
    STORM.much = 0;
    const has = (id: BiomeId | null): number => (id && BiomeRegistry[id].nature.lightning ? 1 : 0);
    const own = has(p.biome) * (1 - t) + has(p.from) * t;
    const storm = this.weather.now.rain;
    // Deep in a hall one hears the storm only where the vault is broken.
    if (deaf && !p.breaches.length) return STORM;
    const k = max(own * (1 - this.weather.now.at.clear), storm);
    if (k < 0.5) return STORM;
    const every = storm > 0.5 ? FLASHES[1] : FLASHES[0];
    const n = floor(world / every);
    const s = world - n * every - 2 - ((n * 7.31) % (every / 2));
    if (s < 0) return STORM;
    if (s > 1.5 && s < 3 && this.stormed !== n) {
      this.stormed = n;
      this.onThunder?.();
    }
    if (this.calm) return STORM;
    if (s < 2.8) STORM.much = k * sin((s / 2.8) * PI) ** 2 * (0.75 + 0.25 * sin(s * 3.1));
    STORM.way = n * 2.4;
    return STORM;
  }

  /** Multiplies a light by what the weather leaves of it. Whoever writes a new one into it is not undone: then that is the light. */
  private tint(v: Vector3, k: Readonly<Colour>): void {
    let q = this.plainly.get(v);
    if (!q) this.plainly.set(v, (q = { own: v.clone(), last: v.clone() }));
    if (!v.equals(q.last)) q.own.copy(v);
    v.set(q.own.x * k[0], q.own.y * k[1], q.own.z * k[2]);
    q.last.copy(v);
  }
  /** From now on it is this weather. `now`: it is there already. */
  turn(id: WeatherId | null, now = false): void {
    this.weather.turn(id, now);
  }

  dispose(): void {
    for (const q of this.shapes) q.dispose();
  }
}
