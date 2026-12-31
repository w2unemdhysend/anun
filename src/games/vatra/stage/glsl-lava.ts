import { LIQUID } from './glsl-liquid';
import { SEEN } from './glsl-seen';

/** What lies at the bottom of pits: lava, or fog in layers. iTile: the middle of a tile (x, z), its height, and what it is. */

const TILE = /* glsl */ `
attribute vec4 iTile;
varying vec3 vPos;
flat varying float vKind;
`;

export const LAVA = {
  vertex: /* glsl */ `
${TILE}
uniform vec2 uRuns;
uniform sampler2D uLiquid;
uniform vec4 uLiquidK;
uniform float uTime;
varying vec2 vRun;
float edge(vec2 q) { return textureLod(uLiquid, (q - uLiquidK.xy) * uLiquidK.zw, 0.0).x; }
void main() {
  vPos = vec3(iTile.x + position.x, iTile.z, iTile.y + position.y);
  vKind = iTile.w;
  // It runs one way, and along the walls where they stand in its way.
  float e = edge(vPos.xz);
  vec2 out_ = vec2(edge(vPos.xz + vec2(0.7, 0.0)) - edge(vPos.xz - vec2(0.7, 0.0)), edge(vPos.xz + vec2(0.0, 0.7)) - edge(vPos.xz - vec2(0.0, 0.7)));
  out_ /= max(length(out_), 0.05);
  float close = exp(-max(e, 0.0) * 0.7);
  vRun = uRuns - out_ * dot(uRuns, out_) * close;
  vRun *= mix(1.0, 0.45, close);
  vPos.y += (sin(vPos.x * 0.7 + uTime * 0.3) + sin(vPos.z * 0.6 - uTime * 0.23)) * 0.035;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`,
  fragment: /* glsl */ `
varying vec3 vPos;
varying vec2 vRun;
flat varying float vKind;
uniform vec2 uRuns;
uniform sampler2D uC, uE;
#if DETAIL > 1
uniform sampler2D uN;
#endif
${LIQUID}
/** From dark red through orange to a yellow that is almost white. */
vec3 heat(float t) {
  vec3 c = vec3(0.10, 0.004, 0.0006) * smoothstep(0.02, 0.24, t);
  c = mix(c, vec3(0.52, 0.030, 0.003), smoothstep(0.16, 0.42, t));
  c = mix(c, vec3(1.35, 0.205, 0.012), smoothstep(0.38, 0.68, t));
  c = mix(c, vec3(2.1, 0.62, 0.050), smoothstep(0.64, 0.94, t));
  return mix(c, vec3(3.3, 1.80, 0.40), smoothstep(0.92, 1.18, t));
}
/** x: how open the crust is there, y: how hot the stream is, z: how it is pulled into threads. */
vec3 stream(vec2 s) {
  vec2 along = vec2(dot(s, uRuns), dot(s, vec2(-uRuns.y, uRuns.x)));
  vec2 bend = vec2(noise(vec3(s * 0.21, 1.0)), noise(vec3(s * 0.21, 9.0))) - 0.5;
  vec2 q = along * vec2(0.55, 1.0) + bend * 3.4;
  float wide = noise(vec3(q * 0.24, uTime * 0.018)) * 0.64 + noise(vec3(q * 0.61, uTime * 0.03 + 4.0)) * 0.36;
  vec2 fine = q * vec2(0.8, 1.9) + bend * 2.0;
  float a = 1.0 - abs(noise(vec3(fine * 0.8, uTime * 0.05)) * 2.0 - 1.0);
  #if DETAIL > 0
  float b = 1.0 - abs(noise(vec3(fine * 2.1 + a, uTime * 0.08 + 7.0)) * 2.0 - 1.0), c = noise(vec3(fine * 4.6 - b, uTime * 0.12));
  #else
  float b = a, c = 0.5;
  #endif
  return vec3(wide, a * 0.5 + b * 0.32 + c * 0.18, b);
}
void main() {
  // Walls are thick, but not without end.
  if (relief(vPos.xz).g < -0.65) discard;
  vec4 L = liquid(vPos.xz);
  vec3 V = normalize(uEye - vPos);
  float edge = L.x + (noise(vec3(vPos.xz * 0.9, 2.0)) - 0.5) * 0.7;
  // The crust lies a little above the stream, and one looks past its edge.
  vec2 below = V.xz / max(V.y, 0.3) * 0.16;
  float go = uTime * 0.035, f0 = fract(go), f1 = fract(go + 0.5), w = abs(f0 * 2.0 - 1.0);
  vec2 s0 = vPos.xz - vRun * (f0 - 0.5) * 9.0, s1 = vPos.xz - vRun * (f1 - 0.5) * 9.0 + 13.7;
  #if DETAIL > 0
  vec3 A = mix(stream(s0), stream(s1), w), D = mix(stream(s0 - below), stream(s1 - below), w);
  #else
  vec3 A = stream(vPos.xz - uRuns * uTime * 0.16), D = A;
  #endif
  // The crust with its cracks: large plates, and beside the stream they are broken small.
  vec2 bend = (vec2(noise(vec3(vPos.xz * 0.33, 5.0)), noise(vec3(vPos.xz * 0.33, 12.0))) - 0.5) * 2.2;
  vec2 drift = uRuns * uTime * 0.045, u0 = (vPos.xz + bend - drift) * 0.135;
  vec3 alb = texture2D(uC, u0).rgb;
  float crack = texture2D(uE, u0).r;
  // Next to the rock it is thin and hot.
  float close = smoothstep(1.5, 0.05, edge), wide = A.x + close * 0.11;
  #if DETAIL > 1
  vec2 u1 = mat2(0.79, 0.61, -0.61, 0.79) * (vPos.xz - bend * 0.7 - drift) * 0.31 + 0.37;
  float two = smoothstep(0.40, 0.50, wide + (noise(vec3(vPos.xz * 0.4 - drift * 0.4, 21.0)) - 0.5) * 0.10);
  alb = mix(alb, texture2D(uC, u1).rgb, two);
  crack = mix(crack, texture2D(uE, u1).r, two);
  vec3 bump = mix(texture2D(uN, u0).xyz, texture2D(uN, u1).xyz, two) * 2.0 - 1.0;
  vec3 N = normalize(vec3(bump.x, 1.0, bump.y));
  #else
  vec3 N = vec3(0.0, 1.0, 0.0);
  #endif
  // The stream eats into it along its cracks, and carries pieces of it away.
  float eaten = wide + (A.z - 0.5) * 0.04 + (crack - 0.28) * 0.055;
  float open = smoothstep(0.525, 0.548, eaten), under = smoothstep(0.52, 0.58, D.x + close * 0.11 + (D.z - 0.5) * 0.04);
  float floe = smoothstep(0.60, 0.66, noise(vec3((vPos.xz - vRun * uTime * 0.11) * 0.9 + bend, 31.0)) + (0.25 - crack) * 0.12) * smoothstep(0.66, 0.55, wide);
  open *= 1.0 - floe;
  // Its cracks glow where it is thin, and whole fields of it are out.
  float beat = 0.75 + 0.5 * sin(uTime * 0.55 + noise(vec3(vPos.xz * 0.3, 3.0)) * 12.0), thin = smoothstep(0.37, 0.53, wide + (noise(vec3(vPos.xz * 0.17 - drift * 0.2, 27.0)) - 0.5) * 0.24);
  float seam = crack * (0.05 + 1.05 * thin * thin) * beat;
  // Cooled skin still glows where the stream has just left it.
  float skin = smoothstep(0.455, 0.535, wide) * (1.0 - open);
  float hot = 0.30 + 0.66 * D.y * D.y + 0.30 * smoothstep(0.57, 0.72, D.x) + close * 0.16 - 0.24 * (1.0 - under);
  #if DETAIL > 0
  // A dark film wrinkles on top of the stream and tears again.
  float film = noise(vec3((vPos.xz - vRun * uTime * 0.16) * vec2(1.5) + D.y * 1.6, uTime * 0.04));
  hot -= 0.42 * smoothstep(0.50, 0.66, film + (D.z - 0.5) * 0.22) * (1.0 - close * 0.6);
  #endif
  #if DETAIL > 0
  // Now and then a bubble comes up, grows and bursts.
  vec2 c = floor(vPos.xz * 0.62), q = fract(vPos.xz * 0.62) - 0.5;
  float own = hash(vec3(c, 5.0)), turn = uTime * (0.10 + 0.07 * own) + own * 9.0, t = fract(turn), luck = hash(vec3(c, floor(turn)));
  q -= (vec2(luck, fract(luck * 41.0)) - 0.5) * 0.5;
  float R = 0.05 + 0.17 * smoothstep(0.0, 0.7, t), r = length(q), on_ = step(0.55, luck) * step(0.35, own) * open;
  float dome = smoothstep(R, R * 0.86, r) * step(t, 0.72) * on_, ring = smoothstep(0.035, 0.0, abs(r - R - max(t - 0.72, 0.0) * 0.7)) * smoothstep(1.0, 0.7, t) * on_;
  hot += ring * 0.34 - dome * 0.26 * smoothstep(0.9, 0.1, r / R);
  #endif
  vec3 fire = heat(hot);
  vec3 rock = lit(vPos, N, alb * 0.75, 0.72, 0.0, 1.0, 0.0);
  rock += heat(seam * 0.95) * smoothstep(0.03, 0.2, seam) + vec3(0.30, 0.018, 0.002) * skin * skin * (0.25 + 0.75 * A.y);
  // The side of a plate that looks at the stream is lit by it, the other one throws a shadow.
  rock += vec3(0.9, 0.12, 0.008) * smoothstep(0.50, 0.535, eaten) * (1.0 - open) * 0.5;
  vec3 col = mix(rock, fire, open);
  gl_FragColor = done(fogged(col, vPos));
}`,
};

/** Fog far below. vKind counts the layers from below: the first one has nothing under it. */
export const ABYSS = {
  vertex: /* glsl */ `
${TILE}
void main() {
  vPos = vec3(iTile.x + position.x, iTile.z, iTile.y + position.y);
  vKind = iTile.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`,
  fragment: /* glsl */ `
varying vec3 vPos;
flat varying float vKind;
uniform vec3 uChasm;
${SEEN}
void main() {
  vec4 R = relief(vPos.xz);
  if (R.g < -0.65) discard;
  vec2 q = vPos.xz + vKind * 13.0;
  float t = uTime * (0.05 + 0.02 * vKind);
  vec2 bend = vec2(noise(vec3(q * 0.16 + t * 0.4, 1.0)), noise(vec3(q * 0.16 - t * 0.3, 6.0))) - 0.5;
  float n = noise(vec3(q * 0.17 + bend * 1.6 + t, t)) * 0.58 + noise(vec3(q * 0.43 - bend * 2.4 - t, t * 1.4 + 3.0)) * 0.30 + noise(vec3(q * 1.1 + bend * 3.0, t * 2.0)) * 0.12;
  vec3 lamps = texture2D(uLight, vPos.xz * uField.xy).rgb;
  float seen_ = 1.0 - max(lost(vPos.xz, 0.0), beneath(vPos));
  vec3 c = uChasm * (0.20 + 1.5 * smoothstep(0.30, 0.85, n) * smoothstep(0.30, 0.85, n)) + lamps * 0.006 * n;
  c *= seen_;
  // Where it meets the rock it is as dark as the foot of the rock, or it would be a cut-out piece of paper.
  float close = smoothstep(-0.4, 2.6, min(R.g, -R.b));
  bool last = vKind < 0.5;
  float a = smoothstep(0.40, 0.74, n) * 0.58;
  // Close to the eye a layer would be a wall.
  a *= seen_ * smoothstep(1.0, 5.0, distance(vPos, uEye)) * smoothstep(0.0, 1.6, behind());
  c *= last ? mix(0.16, 0.75, close) : 1.0 + 0.35 * vKind;
  // The air between the eye and the pit lies over it as over everything else. From above there is none.
  vec4 all = done(mix(fogged(c, vPos), c, uIso));
  gl_FragColor = last ? all : vec4(all.rgb * a, a);
}`,
};
