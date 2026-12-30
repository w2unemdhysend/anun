import { Vector4 } from 'three';

/** Explosions the air remembers. */
export const BLASTS = 4;
/** Metres a second at which one of them travels, and seconds after which nothing sways any more. */
const FRONT = 17;
const RESTS = 2.6;

/**
 * One wind for leaves, lianas, ferns, banners and cloaks. `wind` gives the metres by which a point gives way.
 * p: where it hangs or stands. soft: how many metres it can give way, 0 at the root. own: any number of its own, 0 to 1.
 */
export const WIND = /* glsl */ `
/** The way of the gust, how strong it is just now, and the wind that never stops in this land. */
uniform vec4 uWind;
/** The last explosions: where, and how hard. Then how many seconds ago. */
uniform vec4 uBlast[${BLASTS}], uBlastK;
/** Waves of air that run over the ground, 0 to 1. */
float gusts(vec2 q) {
  float a = dot(q, vec2(0.864, 0.503)) * 0.21 - uTime * 1.35, b = dot(q, vec2(-0.503, 0.864)) * 0.13;
  float w = 0.5 + 0.5 * sin(a + 0.8 * sin(b + uTime * 0.21)), v = 0.5 + 0.5 * sin(a * 0.43 + 2.1 * sin(b * 1.7 - uTime * 0.13) + 1.3);
  return w * w * (0.35 + 0.65 * v);
}
vec3 wind(vec3 p, float soft, float own) {
  if (soft <= 0.0) return vec3(0.0);
  float t = uTime * (1.1 + 0.5 * own) + own * 17.0 + dot(p.xz, vec2(0.7, 0.5)), all = uWind.w + uWind.z;
  vec2 m = vec2(0.864, 0.503) * uWind.w * (0.12 + 0.7 * gusts(p.xz)) + uWind.xy * uWind.z * (0.85 + 0.25 * sin(t * 2.3));
  m += (vec2(-0.503, 0.864) * sin(t * 1.7) + vec2(0.864, 0.503) * sin(t * 2.6 + p.y)) * 0.07 * all;
  for (int i = 0; i < ${BLASTS}; i++) {
    vec4 q = uBlast[i];
    if (q.w <= 0.0) continue;
    vec2 d = p.xz - q.xz;
    float l = length(d) + 0.3, s = uBlastK[i] - l / ${FRONT.toFixed(1)};
    // Away from it at once, back again, and it takes a while until all is still.
    if (s > 0.0) m += d / l * q.w * exp(-s * 2.4) * cos(s * (6.0 + own)) / (1.0 + l * l * 0.06);
  }
  m /= 1.0 + 0.45 * length(m);
  return vec3(m.x, -0.42 * dot(m, m), m.y) * soft;
}
`;

const { sin, cos, exp, hypot } = Math;

/** The air of the realm: what blows, and what has just blown up. */
export class Gale {
  readonly wind = new Vector4(0, 0, 0, 0);
  private readonly blasts = Array.from({ length: BLASTS }, () => new Vector4(0, 0, 0, 0));
  private readonly ages = new Vector4(0, 0, 0, 0);
  readonly uniforms = { uWind: { value: this.wind }, uBlast: { value: this.blasts }, uBlastK: { value: this.ages } };
  private time = 0;
  private next = 0;

  /** Something explodes. `hard`: 1 throws a banner out as far as it goes. */
  blast(x: number, y: number, z: number, hard: number): void {
    const i = this.next;
    this.next = (i + 1) % BLASTS;
    this.blasts[i]!.set(x, y, z, hard);
    this.ages.setComponent(i, 0);
  }
  move(dt: number): void {
    this.time += dt;
    for (let i = 0; i < BLASTS; i++) {
      const age = this.ages.getComponent(i) + dt;
      this.ages.setComponent(i, age);
      if (age > RESTS + 1.4) this.blasts[i]!.w = 0;
    }
  }
  empty(): void {
    for (const q of this.blasts) q.w = 0;
  }
  /** The same as in the shader, for things on springs: metres for a point that can give way by one metre. */
  at(x: number, z: number, out: { x: number; z: number }, own = 0.5): void {
    const w = this.wind;
    const t = this.time * (1.1 + 0.5 * own) + own * 17 + x * 0.7 + z * 0.5;
    const [a, b] = [(x * 0.864 + z * 0.503) * 0.21 - this.time * 1.35, (z * 0.864 - x * 0.503) * 0.13];
    const [u, v] = [0.5 + 0.5 * sin(a + 0.8 * sin(b + this.time * 0.21)), 0.5 + 0.5 * sin(a * 0.43 + 2.1 * sin(b * 1.7 - this.time * 0.13) + 1.3)];
    const steady = w.w * (0.12 + 0.7 * u * u * (0.35 + 0.65 * v)) + sin(t * 2.6) * 0.07 * (w.w + w.z);
    const side = sin(t * 1.7) * 0.07 * (w.w + w.z);
    const gust = w.z * (0.85 + 0.25 * sin(t * 2.3));
    let [mx, mz] = [0.864 * steady - 0.503 * side + w.x * gust, 0.503 * steady + 0.864 * side + w.y * gust];
    for (let i = 0; i < BLASTS; i++) {
      const q = this.blasts[i]!;
      if (q.w <= 0) continue;
      const [dx, dz] = [x - q.x, z - q.z];
      const l = hypot(dx, dz) + 0.3;
      const s = this.ages.getComponent(i) - l / FRONT;
      if (s <= 0) continue;
      const k = (q.w * exp(-s * 2.4) * cos(s * (6 + own))) / (1 + l * l * 0.06) / l;
      mx += dx * k;
      mz += dz * k;
    }
    const n = 1 + 0.45 * hypot(mx, mz);
    out.x = mx / n;
    out.z = mz / n;
  }
}
