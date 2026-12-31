import { RELIEF } from './glsl-sight';
import { SEEN } from './glsl-seen';
import { WIND } from './glsl-wind';

/**
 * One picture out of a sheet, see ./sheetPlan.ts. iMore: which of them, how high its foot stands, a number of its own.
 * uSheet: how many there are side by side and one below the other, and how much of its field each of them fills.
 * PANES glows and has lead between its panes, CLOTH hangs in the wind and has holes, CARVED is stone that stands out, PLANKS is wood with iron on it.
 */
const FIELD = /* glsl */ `
uniform vec4 uSheet;
/** q: 0 to 1 inside of the thing, upwards. */
vec2 field(float n, vec2 q) { return (vec2(mod(n, uSheet.x), uSheet.y - 1.0 - floor(n / uSheet.x)) + 0.5 + (q - 0.5) * uSheet.zw) / uSheet.xy; }
`;
export const SHEET = {
  asks: ['PANES', 'CARVED', 'PLANKS'],
  vertex: /* glsl */ `
attribute vec4 iMore, iEdge;
uniform float uTime;
varying vec2 vUv;
varying vec3 vPos, vNor, vTan;
flat varying vec4 vMore;
${FIELD}
#ifdef CLOTH
${WIND}
#endif
uniform sampler2D uC;
/** By how many metres a carving stands out, 0: by none. */
uniform float uCarve;
void main() {
  vec3 q = position;
  vUv = field(iMore.x, uv);
  // Only its face, and at its edges it stays where it is.
  vec2 rim = smoothstep(vec2(0.0), vec2(0.03, 0.015), min(uv, 1.0 - uv));
  if (uCarve > 0.0 && normal.z > 0.5) q.z += (textureLod(uC, vUv, 1.5).a - 0.55) * uCarve * rim.x * rim.y;
  vec4 w = instanceMatrix * vec4(q, 1.0);
  vNor = normalize(mat3(instanceMatrix) * normal);
  vTan = normalize(instanceMatrix[0].xyz);
  #ifdef CLOTH
  // It is nailed to its rod, and there is a wall behind it.
  float down = 1.0 - uv.y;
  vec3 out_ = normalize(instanceMatrix[2].xyz), by = wind(w.xyz + vTan * 0.4 * uv.x, 0.75 * down * down, iMore.z);
  float back = dot(by, out_);
  by -= out_ * min(back, 0.0) * 0.86;
  // Whatever moves it runs down through it as a wave.
  float air = min(length(by), 0.5), wave = sin(down * 7.0 - uTime * (2.6 + iMore.z) + uv.x * 2.4 + iMore.z * 40.0);
  w.xyz += by + out_ * (wave * 0.5 + 0.5) * air * 0.3 * down;
  vNor = normalize(vNor + vec3(0.0, 1.0, 0.0) * cos(down * 7.0 - uTime * (2.6 + iMore.z) + uv.x * 2.4 + iMore.z * 40.0) * air * 1.1 * down);
  #endif
  vPos = w.xyz;
  vMore = iMore;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  fragment: /* glsl */ `
varying vec2 vUv;
varying vec3 vPos, vNor, vTan;
flat varying vec4 vMore;
uniform sampler2D uC, uN, uE;
uniform vec4 uSheet;
uniform vec3 uTint;
uniform float uShine;
void main() {
  if (bitten(vPos, broken(vPos, vMore.y, HOUSE_REACH))) discard;
  #ifdef CLOTH
  // From behind the shoulder no cloth fills the picture: it gives way before it touches the eye, and to an eye between it and the wall much sooner.
  if (uIso < 0.5) {
    vec2 near = gl_FrontFacing ? vec2(1.25, 0.65) : vec2(3.4, 2.2);
    if (hatched(smoothstep(near.x, near.y, length(vPos - uEye)) * (1.0 - uIso))) discard;
  }
  #endif
  LOFT = max(vPos.y - vMore.y - 1.0, 0.0);
  vec4 c = texture(uC, vUv);
  float keeps = 1.0;
  #ifdef CLOTH
  #ifdef SOFT
  keeps = clamp((c.a - 0.45) / max(fwidth(c.a), 0.0001) + 0.5, 0.0, 1.0);
  if (keeps < uCrisp) discard;
  #else
  if (c.a < 0.45) discard;
  #endif
  #endif
  vec3 G = normalize(vNor);
  #ifndef CLOTH
  if (!gl_FrontFacing) G = -G;
  #endif
  // On its narrow sides the way along it points straight at the eye: there it is the way into the wall.
  vec3 along = vTan - G * dot(vTan, G), B = vec3(0.0, 1.0, 0.0), N = G;
  vec3 T = dot(along, along) > 0.01 ? normalize(along) : normalize(vec3(-G.z, 0.0, G.x) + 1e-5);
  B = normalize(B - G * dot(B, G) + T * 1e-4);
  vec3 alb = c.rgb * uTint, glow = vec3(0.0);
  float rough = 0.8, metal = 0.0, ao = 1.0;
  #ifdef MAPS
  vec4 t = texture(uN, vUv);
  vec2 slope = t.xy * 2.0 - 1.0;
  N = normalize(G + (T * slope.x + B * slope.y) / sqrt(max(1.0 - dot(slope, slope), 0.06)));
  rough = t.z;
  ao = t.w;
  #endif
  // Dust has settled where nobody wipes it, and no two of them are equally old.
  float broad = noise(vPos * 0.8) * 0.6 + noise(vPos * 2.3) * 0.4;
  float lead = 0.0;
  #ifdef CLOTH
  alb *= 0.72 + 0.5 * broad;
  // From behind one sees only its weave, and the light that falls through it: that of its front. On its back there is only the wall.
  if (!gl_FrontFacing) alb = mix(alb, vec3(dot(alb, vec3(0.3, 0.55, 0.15))), 0.5) * 0.8;
  #else
  if (IS_PANES) {
  #ifdef MAPS
  lead = smoothstep(0.35, 0.7, c.a);
  #endif
  // Behind it burns something that nobody has seen. Each window is lit from another height.
  vec2 in_ = fract(vUv * uSheet.xy);
  float lit_ = (0.62 + 0.5 * exp(-dot(in_ - vec2(0.5, 0.42 + 0.2 * vMore.z), in_ - vec2(0.5, 0.42 + 0.2 * vMore.z)) * 5.0)) * (0.8 + 0.35 * broad);
  // On the dark side of a hall there is only the night behind it (iMore.w): what little shines is left over from inside.
  glow = texture(uE, vUv).rgb * uShine * lit_ * (1.0 - 0.8 * vMore.w);
  alb = mix(c.rgb * 0.28, vec3(0.05, 0.052, 0.058), lead);
  metal = lead * 0.7;
  rough = mix(clamp(rough, 0.08, 0.5), 0.55, lead);
  } else if (IS_PLANKS) {
  #ifdef MAPS
  metal = c.a * 0.8;
  #endif
  alb *= (0.7 + 0.5 * broad) * (0.85 + 0.3 * vMore.z);
  } else alb *= 0.76 + 0.48 * broad;
  #endif
  // At the foot of a wall it is darker.
  if (!IS_PANES) alb *= 1.0 - 0.4 * exp(-max(vPos.y - vMore.y, 0.0) * 2.2);
  #if DETAIL > 1
  #ifndef CLOTH
  if (IS_CARVED) N = grained(N, vPos, G, 0.6, rough);
  #endif
  Surface s = surface(alb * mix(1.0, ao, 0.35), clamp(rough, 0.08, 1.0), metal, ao);
  if (IS_PANES) {
    s.coat = 0.7 * (1.0 - lead);
    s.coatRough = 0.14;
  }
  #ifdef CLOTH
  s.sheen = 0.35;
  s.sheenHue = alb * 1.5;
  // Light comes through it from the other side.
  s.scatter = 0.3;
  s.scatterHue = alb;
  #endif
  vec3 o = shade(s, vPos, N, G) + glow;
  #else
  vec3 o = lit(vPos, N, alb, rough, metal, 1.0, 0.0) + glow;
  #endif
  gl_FragColor = done(fogged(o, vPos));
  #ifdef SOFT
  gl_FragColor.a = keeps;
  #endif
}`,
};

/**
 * What a window of coloured glass throws onto the floor before it. Its matrix makes a square of one metre out of itself: from side to side, up, and
 * away from the wall. On the tiers with a last pass it lies on whatever is there, and lights it in its own colour.
 */
export const GLEAM = {
  vertex: /* glsl */ `
attribute vec4 iMore, iEdge;
${RELIEF}
varying vec3 vPos;
varying vec2 vAt;
flat varying vec4 vMore;
flat varying vec3 vMid, vAlong, vAway;
void main() {
  vMid = instanceMatrix[3].xyz;
  vAlong = instanceMatrix[0].xyz; vAway = instanceMatrix[2].xyz;
  vAlong /= dot(vAlong, vAlong); vAway /= dot(vAway, vAway);
  vec4 w = instanceMatrix * vec4(position * vec3(1.35, 1.0, 1.1), 1.0);
  vAt = position.xz * vec2(1.35, 1.1);
  w.y = max(w.y, relief(w.xz).r + 0.03);
  vPos = w.xyz;
  vMore = iMore;
  vec4 p = viewMatrix * w;
  p.xyz *= 0.985;
  gl_Position = projectionMatrix * p;
}`,
  fragment: /* glsl */ `
${SEEN}
${FIELD}
varying vec3 vPos;
varying vec2 vAt;
flat varying vec4 vMore;
flat varying vec3 vMid, vAlong, vAway;
uniform sampler2D uE;
#ifdef DEPTHS
uniform sampler2D uBehind;
#endif
uniform float uShine;
void main() {
  vec3 P = vPos, face = vec3(0.0, 1.0, 0.0);
  vec2 q = vAt;
  #ifdef DEPTHS
  P = uEye + (vPos - uEye) * (seen() * gl_FragCoord.w * 0.985);
  vec3 v = P - vMid;
  q = vec2(dot(v, vAlong), dot(v, vAway));
  face = normalize(cross(dFdx(P), dFdy(P)) + vec3(0.0, 1e-6, 0.0));
  face *= sign(dot(face, uEye - P));
  if (abs(v.y) > 0.9) discard;
  #endif
  if (abs(q.x) > 0.6 || abs(q.y) > 0.5) discard;
  // The higher a pane is, the further away and the softer its light lies.
  float far = q.y + 0.5;
  vec3 e = textureLod(uE, field(vMore.x, clamp(vec2(q.x + 0.5, far), 0.0, 1.0)), 0.6 + 3.0 * far).rgb;
  // White panes light the floor as well, but it is the colours that one is to see.
  float white = min(e.r, min(e.g, e.b)), most = max(e.r, max(e.g, e.b));
  e = max(e - white * 0.55, 0.0) / (1.0 + most * 0.5);
  float a = smoothstep(0.5, 0.40 - 0.14 * far, abs(q.x)) * smoothstep(0.0, 0.10, far) * (1.0 - smoothstep(0.35, 1.0, far)) * clamp(face.y, 0.0, 1.0);
  a *= 1.0 - lost(P.xz, 0.0);
  if (a < 0.004) discard;
  vec3 light = e * uShine * a;
  #ifdef DEPTHS
  // It brings out what the stone looks like.
  vec3 stone = min(textureLod(uBehind, gl_FragCoord.xy * uDepthK.zw, 0.0).rgb, 2.0);
  light *= 0.17 + 7.0 * min(dot(stone, vec3(0.3, 0.55, 0.15)), 0.12);
  #else
  light *= 0.14;
  #endif
  gl_FragColor = vec4(done(light).rgb, 0.0);
}`,
};
