import { Batch } from '../view/batch';
import type { Blade } from './cast';
import { NOISE, TONE } from './glsl';
import { PRE } from './glsl-fx';
import { DIM } from './glsl-sight';
import { SEEN } from './glsl-seen';
import { grid, type Layer } from './layer';
import type { Rgb } from './signs';

const CODE = {
  vertex: /* glsl */ `
/** Hilt and point of the blade, now and one moment earlier. The last numbers: how old it is, 0 to 1, and how strong it was. */
attribute vec4 iTip, iEnd, iHilt, iBack, iHue;
uniform vec3 uEye, uHero;
${DIM}
varying vec2 vAt;
varying vec3 vPos;
flat varying vec4 vHue;
varying float vPower;
void main() {
  vec3 a = mix(iHilt.xyz, iTip.xyz, position.y), b = mix(iBack.xyz, iEnd.xyz, position.y);
  vPos = mix(a, b, position.x);
  vAt = vec2(mix(iTip.w, iEnd.w, position.x), position.y);
  vHue = iHue;
  vPower = mix(iHilt.w, iBack.w, position.x);
  dim(vPos);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`,
  fragment: /* glsl */ `
${PRE(NOISE, TONE)}
${SEEN}
varying vec2 vAt;
varying vec3 vPos;
flat varying vec4 vHue;
varying float vPower;
void main() {
  float t = clamp(1.0 - vAt.x, 0.0, 1.0), v = clamp(vAt.y, 0.0, 1.0), seed = vHue.r * 7.0 + vHue.b * 3.0;
  // Air that is torn open behind somebody: no edge, pointed at its end, and it does not begin inside of the body.
  if (vHue.a < 0.0) {
    float w = smoothstep(0.0, 0.8, 1.0 - abs(v * 2.0 - 1.0) / (0.2 + 0.8 * t));
    float line = noise(vec3(v * 15.0, vAt.x * 1.4, seed)) * 0.55 + noise(vec3(v * 38.0, vAt.x * 2.6, seed)) * 0.45;
    vec3 c = (vHue.rgb * (0.12 + 1.9 * line * line) + 0.5 * pow(line, 5.0)) * w * t * smoothstep(1.0, 0.86, t) * vPower;
    gl_FragColor = out4(c * smoothstep(0.0, 0.14, behind()) * smoothstep(0.35, 1.1, distance(vPos, uEye)), 0.0);
    return;
  }
  // Hot at the edge, thin and streaked towards the hilt, and it burns away from behind.
  float streak = noise(vec3(v * 24.0, vAt.x * 2.2, seed)) * 0.6 + noise(vec3(v * 60.0, vAt.x * 4.0, seed)) * 0.4;
  float burn = smoothstep(0.0, 0.35, t * 1.25 - 0.30 * noise(vPos * 5.0) - 0.05);
  float edge = smoothstep(0.90, 0.985, v) * smoothstep(1.0, 0.99, v), body = pow(v, 2.6);
  vec3 hot = mix(vHue.rgb, vec3(1.0, 0.97, 0.90), 0.65);
  vec3 c = vHue.rgb * body * (0.16 + 0.95 * streak * streak) * t * burn + hot * edge * t * t * 2.0 + hot * smoothstep(0.93, 1.0, t) * v * 0.5;
  c *= vPower * smoothstep(0.0, 0.14, behind()) * smoothstep(0.35, 1.1, distance(vPos, uEye));
  gl_FragColor = out4(c, 0.10 * body * t * vPower);
}`,
};

/** How many moments of a blade are kept, for how many seconds they are seen, and into how many pieces each step of its way is cut. */
const [KEEP, LAST] = [16, 0.24];
interface Track {
  /** Nine numbers for each moment: hilt, point, age, strength, one that is free. The newest comes first. */
  at: Float32Array;
  n: number;
  seen: number;
  hue: Rgb;
  /** For how many seconds this one can be seen. */
  long: number;
  /** Torn air and not the light of steel. */
  air: boolean;
}
const { min, hypot } = Math;
/** Between b and c, on a round way that comes from a and goes on to d. */
const round = (a: number, b: number, c: number, d: number, t: number): number => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** Light that follows the real blades. */
export class Blades implements Layer {
  readonly batch: Batch;
  readonly code = CODE;
  readonly order = 7;
  readonly lit = false;
  readonly uniforms = {};
  private readonly tracks = new Map<number, Track>();
  private readonly spare: Track[] = [];
  private frame = 0;
  private readonly fine: number;

  constructor(pool: number) {
    this.fine = pool < 300 ? 1 : pool < 800 ? 2 : 3;
    this.batch = new Batch(['iTip', 'iEnd', 'iHilt', 'iBack', 'iHue'], 5 * KEEP * this.fine, 0);
    grid(this.batch, 1, 1, 0);
  }
  /** One blade in this picture. `long` stretches its trail, `air` is the ribbon behind somebody who flies. */
  follow(id: number, b: Blade, dt: number, hue: Rgb, long = 1, air = false): void {
    let k = this.tracks.get(id);
    if (!k) {
      if (b.live < 0.02) return;
      k = this.spare.pop() ?? { at: new Float32Array(KEEP * 9), n: 0, seen: 0, hue, long, air };
      k.n = 0;
      this.tracks.set(id, k);
    }
    [k.seen, k.hue, k.long, k.air] = [this.frame, hue, LAST * long, air];
    const { at } = k;
    // Whoever has been put somewhere else does not draw a line across the whole hall.
    if (k.n && hypot(b.tx - at[3]!, b.ty - at[4]!, b.tz - at[5]!) > 3.4) k.n = 0;
    for (let i = 0; i < k.n; i++) at[i * 9 + 6]! += dt;
    at.copyWithin(9, 0, (KEEP - 1) * 9);
    [at[0], at[1], at[2], at[3], at[4], at[5], at[6], at[7]] = [b.bx, b.by, b.bz, b.tx, b.ty, b.tz, 0, air && !k.n ? 0 : b.live];
    k.n = min(KEEP, k.n + 1);
    while (k.n > 1 && at[(k.n - 1) * 9 + 6]! > k.long) k.n--;
  }
  draw(): void {
    const { fine } = this;
    for (const [id, k] of this.tracks) {
      if (k.seen !== this.frame) {
        this.tracks.delete(id);
        this.spare.push(k);
        continue;
      }
      const { at } = k;
      for (let i = 0; i + 1 < k.n; i++) {
        if (at[i * 9 + 7]! < 0.02 && at[i * 9 + 16]! < 0.02) continue;
        const [p, a, b, q] = [(i ? i - 1 : 0) * 9, i * 9, (i + 1) * 9, min(k.n - 1, i + 2) * 9];
        for (let s = 0; s < fine; s++) {
          const o = this.batch.next();
          if (o < 0) return;
          const d = this.batch.data;
          for (let e = 0; e < 2; e++) {
            const t = (s + e) / fine;
            for (let c = 0; c < 3; c++) {
              d[o + e * 4 + c] = round(at[p + 3 + c]!, at[a + 3 + c]!, at[b + 3 + c]!, at[q + 3 + c]!, t);
              d[o + 8 + e * 4 + c] = round(at[p + c]!, at[a + c]!, at[b + c]!, at[q + c]!, t);
            }
            d[o + e * 4 + 3] = min(1, (at[a + 6]! + (at[b + 6]! - at[a + 6]!) * t) / k.long);
            d[o + 11 + e * 4] = at[a + 7]! + (at[b + 7]! - at[a + 7]!) * t;
          }
          [d[o + 16], d[o + 17], d[o + 18], d[o + 19]] = [k.hue[0], k.hue[1], k.hue[2], k.air ? -1 : 1];
        }
      }
    }
    this.frame++;
  }
  shift(x: number, y: number, z: number): void {
    for (const k of this.tracks.values())
      for (let i = 0; i < k.n; i++)
        for (let e = 0; e < 6; e += 3) [k.at[i * 9 + e], k.at[i * 9 + e + 1], k.at[i * 9 + e + 2]] = [k.at[i * 9 + e]! + x, k.at[i * 9 + e + 1]! + y, k.at[i * 9 + e + 2]! + z];
  }
  empty(): void {
    for (const k of this.tracks.values()) this.spare.push(k);
    this.tracks.clear();
  }
}
