import { Batch } from '../view/batch';
import { MARK } from './glsl-fx';
import { ROOM } from './glsl-marks';
import { SEEN } from './glsl-seen';
import { grid, type Layer } from './layer';

export const CODE = {
  vertex: /* glsl */ `
attribute vec4 iAt, iForm, iHue, iMore;
uniform sampler2D uRelief;
uniform vec4 uReliefK;
varying vec3 vPos;
flat varying vec4 vForm, vHue, vMid;
float high(vec2 xz) { return textureLod(uRelief, (xz / uReliefK.z + 0.5) * vec2(1.0 / (1.0 / (uReliefK.x * uReliefK.z) + 1.0), 1.0 / (1.0 / (uReliefK.y * uReliefK.z) + 1.0)), 0.0).r; }
void main() {
  vMid = vec4(iAt.xyz, max(iAt.w, 0.01));
  vForm = iForm; vHue = iHue;
  vec2 q = position.xy * (iAt.w + ${ROOM.toFixed(2)});
  vec3 w = vec3(iAt.x + q.x, iAt.y, iAt.z + q.y);
  float g = high(w.xz);
  if (abs(g - iAt.y) < 1.3) w.y = g + 0.02;
  vPos = w;
  vec4 p = viewMatrix * vec4(w, 1.0);
  p.xyz *= 0.998;
  gl_Position = projectionMatrix * p;
}`,
  fragment: /* glsl */ `
${SEEN}
#ifdef DEPTHS
uniform sampler2D uBehind;
#endif
varying vec3 vPos;
/** What, two numbers of its own: a makes its edge, b opens it. */
flat varying vec4 vForm, vHue, vMid;
float web(vec2 p, float t) {
  vec2 i = floor(p), f = p - i;
  float a = 9.0, b = 9.0;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 g = vec2(x, y);
    float h = hash(vec3(i + g, 1.7));
    vec2 d = g + 0.5 + 0.4 * sin(t + 6.2831 * vec2(h, fract(h * 57.3))) - f;
    float e = dot(d, d);
    if (e < a) { b = a; a = e; } else b = min(b, e);
  }
  return sqrt(b) - sqrt(a);
}
void main() {
  int k = int(vForm.y + 0.5);
  vec3 P = vPos;
  #ifdef DEPTHS
  P = uEye + (vPos - uEye) * (seen() * gl_FragCoord.w);
  float over = P.y - relief(P.xz).r;
  vec3 up = cross(dFdy(P), dFdx(P));
  if (over > 0.24 || over < -0.6 || (over > 0.07 && abs(up.y) < 0.55 * length(up))) discard;
  #else
  if (relief(vPos.xz).r < vPos.y - 0.6) discard;
  #endif
  vec2 off = P.xz - vMid.xz;
  float size = vMid.w, r = length(off) / size, a = vForm.z, b = vForm.w, open_ = max(b, 0.02), q1 = 0.5, q2 = 0.5;
  float n = noise(vec3(P.xz * 0.8, a * 7.0)) * 0.6 + noise(vec3(P.xz * 2.3, a * 3.0)) * 0.4;
  vec3 V = normalize(uEye - P), G = vec3(0.0, 1.0, 0.0), N = G, ground = vec3(0.0), own = ground;
  // Each of them says what it is made of. The light comes once for all: written out three times it would take three times as long to translate.
  Surface s = surface(vec3(0.5), 0.9, 0.0, 1.0);
  bool ice = k == ${MARK.slick}, oil = k == ${MARK.oil};
  float m, deep = 0.0, F = 0.0;
  if (k == ${MARK.slick}) {
    // Water freezes over from the point outwards: needles first, the skin behind them.
    float th = atan(off.y, off.x), grown = 1.0 - (1.0 - b) * (1.0 - b) * (1.0 - b), tooth = noise(vec3(cos(th) * 9.0, sin(th) * 9.0, a * 5.0)) * 0.6 + noise(vec3(cos(th) * 26.0, sin(th) * 26.0, a)) * 0.4;
    float e = grown * (0.74 + 0.34 * tooth), in_ = smoothstep(e + 0.01, e - 0.02, r), left = 1.0 - smoothstep(0.72, 1.0, b);
    if (in_ * left < 0.01) discard;
    float seam = 1.0 - smoothstep(0.0, 0.07, web(P.xz * 1.3, a * 6.0));
    s = surface(vHue.rgb * 0.09, 0.22, 0.0, 1.0);
    s.coat = 1.0; s.coatRough = 0.05;
    N = normalize(vec3((n - 0.5) * 0.12, 1.0, (tooth - 0.5) * 0.10));
    own = vHue.rgb * (smoothstep(0.10, 0.0, abs(r - e)) * (1.0 - b) * 1.6 + seam * 0.22);
    m = in_ * left * vHue.a * 0.8;
  } else {
    float e = r / open_ + (n - 0.5) * (oil ? 0.5 : 0.36);
    deep = (1.0 - e) * size * open_;
    float in_ = smoothstep(0.0, 0.05, deep);
    if (in_ < 0.01) discard;
    // It is thick: its edge is round and catches the light. In the middle it lies almost still.
    vec2 away_ = off / max(length(off), 0.05);
    float bulge = exp(-deep * (oil ? 7.0 : 11.0)) * (oil ? 0.85 : 0.55), t = uTime * (oil ? 0.10 : 0.55);
    q1 = noise(vec3(P.xz * 1.7, t));
    q2 = noise(vec3(P.xz * 1.7 + 7.0, t + 3.0));
    N = normalize(vec3(away_.x * bulge + (q1 - 0.5) * (oil ? 0.10 : 0.12), 1.0, away_.y * bulge + (q2 - 0.5) * (oil ? 0.10 : 0.12)));
    F = 0.03 + 0.97 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
    m = in_ * vHue.a;
    if (oil) {
      s = surface(vec3(0.010, 0.0075, 0.005), 0.30, 0.0, 1.0);
      s.coat = 1.0; s.coatRough = 0.045;
    } else {
      s.scatter = 0.3;
      s.scatterHue = s.alb;
    }
  }
  vec3 c = shade(s, P, ice || oil ? N : G, G) + own;
  if (oil) {
    // Thin at the rim, there it breaks the light into colours.
    // Farther in it is thick everywhere: one or two bands follow the edge, the rest only drifts.
    float film = 1.7 * (1.0 - exp(-deep * 3.4)) + noise(vec3(P.xz * 1.1, uTime * 0.10)) * 0.9 + (1.0 - dot(N, V)) * 1.2;
    vec3 oily = 0.5 + 0.5 * cos(6.2832 * (film * vec3(0.9, 1.1, 1.34) + vec3(0.05, 0.36, 0.66)));
    float rim_ = smoothstep(0.55, 0.0, deep);
    c = c * mix(vec3(1.0), oily * 1.7, 0.14 + 0.5 * rim_) + oily * lumen(SKY) * (0.012 + rim_ * 0.14) + vHue.rgb * smoothstep(0.07, 0.02, abs(deep - 0.045)) * 0.05;
    m *= 0.95;
  } else if (!ice) {
    // One sees the stones through it, darker, and the net of light on them.
    vec2 soft_ = P.xz + (vec2(q1, q2) - 0.5) * 0.7;
    float net = exp(-web(soft_ * 2.3, uTime * 0.9) * 7.0) * exp(-web(soft_ * 1.7 + 4.7, uTime * 0.7 + 2.0) * 4.0) * 1.6;
    vec3 lamp = c;
    c = mirrored(P, reflect(-V, N), 0.04, max(ZONE, 0.0), 1.0) * F + lamp * vHue.rgb * (0.05 + 0.60 * net * smoothstep(0.0, 0.4, deep));
    c += lamp * smoothstep(0.05, 0.0, abs(deep - 0.05)) * 0.30;
    #ifdef DEPTHS
    ground = textureLod(uBehind, gl_FragCoord.xy * uDepthK.zw + (viewMatrix * vec4(N.x, 0.0, N.z, 0.0)).xy * 0.02, 0.0).rgb * mix(vec3(0.62), vHue.rgb * 1.1, 0.35) * (1.0 - F);
    m *= 0.98;
    #else
    m *= 0.55;
    #endif
  }
  gl_FragColor = vec4((done(fogged(c, P)).rgb + ground) * m, m);
}`,
};

/** Oil, puddles and ice on water: what lies on the ground and mirrors the lamps. Lit like everything else. */
export class Spills implements Layer {
  readonly batch: Batch;
  readonly code = CODE;
  readonly order = 3;
  readonly lit = true;
  readonly lies = true;
  readonly uniforms = {};

  constructor(pool: number) {
    this.batch = new Batch(['iAt', 'iForm', 'iHue', 'iMore'], pool < 300 ? 24 : 48, -1);
    const n = pool < 100 ? 5 : pool < 500 ? 8 : 12;
    grid(this.batch, n, n, -1, false, -1);
  }
}

/** Which marks are liquids. */
export const wet = (kind: number): boolean => kind === MARK.oil || kind === MARK.pool || kind === MARK.slick;
