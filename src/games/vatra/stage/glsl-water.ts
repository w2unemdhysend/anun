import { GROUND, LIQUID, RIPPLES } from './glsl-liquid';

/** Water of all kinds. iTile: the middle of a tile (x, z), how high it stands, and how open it is: 0.15 a pool, 0.35 a flooded street, 0.5 a canal, 1 the sea. */

/** The long waves of the sea. They run at the land, and the shallower it is, the lower they get, until they break. */
const SWELL = /* glsl */ `
/** x: height in metres, y: how near its crest it is, z: where in its beat it is. shore: metres to dry sand. */
vec3 swell(vec2 q, float shore) {
  float along = dot(q, vec2(-uShore.y, uShore.x)), crook = 1.5 * sin(along * 0.061 + 1.0) + 0.9 * sin(along * 0.137 + uTime * 0.05);
  float ph = shore * 0.56 + uTime * 0.62 + crook, c = 0.5 + 0.5 * cos(ph);
  float deep = smoothstep(9.0, 19.0, shore), high = 0.03 + 0.09 * smoothstep(0.5, 8.0, shore) + 0.46 * deep;
  float h = (c * c * c * 1.5 - 0.42) * high;
  // Out there others cross them.
  h += deep * 0.13 * (sin(dot(q, vec2(0.41, 0.27)) + uTime * 0.83) + 0.7 * sin(dot(q, vec2(-0.33, 0.52)) + uTime * 0.96 + 2.0));
  return vec3(h * uSwell, c, ph);
}
`;

/** How the sea leans where nobody can tell its waves apart any more. The near sea goes over into it, and stage/glsl-afar.ts goes on with it. */
export const ROLLING = /* glsl */ `
vec2 rolling(vec2 q) {
  float a = noise(vec3(q * vec2(0.11, 0.035), uTime * 0.21)), b = noise(vec3(q.yx * vec2(0.23, 0.31) + 5.0, uTime * 0.33));
  return vec2((a - 0.5) * 0.34 + (b - 0.5) * 0.16, (b - 0.5) * 0.3);
}
`;

/** What has been drawn already, and how far away it is: the ground one sees through the water, and what is mirrored in it. */
const BEHIND = /* glsl */ `
#ifdef DEPTHS
uniform highp sampler2D uDepth;
uniform vec4 uDepthK;
uniform sampler2D uBehind;
flat varying vec2 vLens;
float metres(vec2 uv) { float z = textureLod(uDepth, uv, 0.0).r * 2.0 - 1.0; return 2.0 * uDepthK.x * uDepthK.y / (uDepthK.y + uDepthK.x - z * (uDepthK.y - uDepthK.x)); }
/** Where a point lies in the picture, and how far away. */
vec3 seen(vec3 p) { vec3 v = (viewMatrix * vec4(p, 1.0)).xyz; return vec3(v.xy * vLens / max(-v.z, 0.05) * 0.5 + 0.5, -v.z); }
/** Follows the mirrored ray through the picture until it meets something. w: how sure that is. */
vec4 glass(vec3 p, vec3 R) {
  float stride = 0.24 + 0.09 * dither(gl_FragCoord.xy);
  vec3 q = p, was = p;
  for (int i = 0; i < GLASS; i++) {
    was = q;
    q += R * stride;
    stride *= 1.27;
    vec3 s = seen(q);
    if (s.z < 0.2 || s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) break;
    float gap = s.z - metres(s.xy);
    if (gap > 0.0 && gap < stride * 1.3 + 0.25) {
      for (int k = 0; k < 4; k++) {
        vec3 mid = (was + q) * 0.5, m = seen(mid);
        if (m.z > metres(m.xy)) q = mid; else was = mid;
      }
      s = seen(q);
      vec2 e = min(s.xy, 1.0 - s.xy);
      return vec4(min(textureLod(uBehind, s.xy, 0.0).rgb, 6.0), smoothstep(0.0, 0.12, e.x) * smoothstep(0.0, 0.14, e.y));
    }
  }
  return vec4(0.0);
}
#endif
`;

export const WATER = {
  vertex: /* glsl */ `
attribute vec4 iTile;
uniform float uTime, uSwell;
uniform vec2 uShore;
uniform sampler2D uLiquid;
uniform vec4 uLiquidK;
varying vec3 vPos;
varying vec4 vWave;
flat varying float vOpen;
varying vec2 vRun;
#ifdef DEPTHS
flat varying vec2 vLens;
#endif
#ifdef SEA
${SWELL}
#endif
vec4 liquid(vec2 q) { return textureLod(uLiquid, (q - uLiquidK.xy) * uLiquidK.zw, 0.0); }
${GROUND}
void main() {
  vPos = vec3(iTile.x + position.x, iTile.z, iTile.y + position.y);
  vOpen = iTile.w;
  vWave = vec4(0.0);
  vec4 L = liquid(vPos.xz);
  vec2 g = vec2(liquid(vPos.xz + vec2(0.8, 0.0)).z - L.z, liquid(vPos.xz + vec2(0.0, 0.8)).z - L.z) / 0.8;
  // Streets under water run slowly, and never through a wall.
  vec2 out_ = g / max(length(g), 0.05);
  vRun = uShore.yx - out_ * dot(uShore.yx, out_) * exp(-max(L.z, 0.0) * 0.6);
  #ifdef SEA
  vec3 s = swell(vPos.xz, L.z);
  float dh = (swell(vPos.xz, L.z + 0.4).x - s.x) / 0.4;
  // Where the open sea takes over the waves have gone flat.
  float flat_ = 1.0 - clamp(L.w - 1.0, 0.0, 1.0);
  s.x *= flat_;
  vWave = vec4(dh * g * flat_, s.y, s.z);
  // Where the sand begins it lies on it as a skin.
  // Behind a wall the picture of the ground says 99: no water climbs up there.
  float ground = min(relief(vPos.xz).r, vPos.y + 1.5);
  float thin = smoothstep(2.6, -0.2, L.z);
  vPos.y = mix(vPos.y + s.x, max(ground, vPos.y - 0.15) + 0.018 + 0.03 * smoothstep(-0.2, 1.6, L.z), thin);
  #endif
  vec4 p = viewMatrix * vec4(vPos, 1.0);
  #ifdef SEA
  p.xyz *= 1.0 - 0.0016 * thin;
  #endif
  #ifdef DEPTHS
  vLens = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
  #endif
  gl_Position = projectionMatrix * p;
}`,
  fragment: /* glsl */ `
varying vec3 vPos;
varying vec4 vWave;
flat varying float vOpen;
varying vec2 vRun;
uniform vec3 uWater;
uniform float uClear, uSwell;
uniform vec2 uShore;
#if DETAIL < 2
uniform vec3 uZenith, uHorizon;
#endif
${LIQUID}
${RIPPLES}
${BEHIND}
#ifdef SEA
${ROLLING}
/** How far up the sand the last wave has run just now, in metres, and whether it is still running. */
vec2 wash(vec2 q) {
  float along = dot(q, vec2(-uShore.y, uShore.x)), crook = 1.5 * sin(along * 0.061 + 1.0) + 0.9 * sin(along * 0.137 + uTime * 0.05);
  float ph = fract((uTime * 0.62 + crook) / 6.2832), up = smoothstep(0.0, 0.26, ph) * (1.0 - smoothstep(0.30, 0.96, ph));
  float turn = floor((uTime * 0.62 + crook) / 6.2832), tongue = noise(vec3(along * 0.23, turn * 3.7, 2.0)) * 0.7 + noise(vec3(along * 0.71, turn * 1.9, 7.0)) * 0.3;
  return vec2(-0.5 + up * (1.1 + 2.6 * tongue), step(ph, 0.28));
}
#endif
void main() {
  #ifndef SEA
  if (relief(vPos.xz).g < -1.2) discard;
  #endif
  vec4 L = liquid(vPos.xz);
  vec3 to = uEye - vPos;
  float l = length(to), far = smoothstep(46.0, 9.0, l);
  vec3 V = to / l;
  float crook = noise(vec3(vPos.xz * 0.8, 1.0)) * 0.65 + noise(vec3(vPos.xz * 2.3, 5.0)) * 0.35 - 0.5;
  float edge = L.x + crook * (vOpen < 0.3 ? 0.55 : 0.16), wild = mix(0.05, 0.17, smoothstep(0.2, 1.0, vOpen)) * (0.55 + 0.45 * far);
  vec3 ring = stirred(vPos.xz);
  float t = uTime, foam = 0.0, wet = 1.0, water = 1.0;
  vec2 lace0 = vPos.xz * 0.31, s = ruffle(vPos.xz - vRun * t * 0.12 * step(0.3, vOpen) * step(vOpen, 0.9), wild) + ring.xy;
  float ground = relief(vPos.xz).r;
  // What the ground does not say, the way to the shore does: a pool is deepest in its middle.
  float depth = max(clamp(vPos.y - ground, 0.0, 4.0), min(max(edge, 0.0) * 0.26, vOpen < 0.3 ? 0.55 : 0.3));
  #ifdef SEA
  s += vWave.xy;
  float away = clamp(L.w - 1.0, 0.0, 1.0), wide = max(smoothstep(40.0, 88.0, l), away);
  if (wide > 0.0) s = mix(s, -rolling(vPos.xz), wide);
  float inland = -L.z + crook * 0.5;
  vec2 run = wash(vPos.xz);
  // The skin of water that has run up, and the sand it leaves behind.
  float skin = smoothstep(0.03, -0.12, inland - run.x);
  water = max(smoothstep(0.15, -0.25, inland), skin);
  wet = max(water, smoothstep(3.1, 1.5, inland + crook * 0.8));
  if (wet < 0.01) discard;
  depth = mix(0.02, depth, smoothstep(-0.2, 1.4, L.z));
  s *= mix(0.10, 1.0, smoothstep(-0.6, 1.5, L.z));
  // The front of the wave, the foam that streams back, and the lines further out that roll in.
  float fore = run.x - inland, front = smoothstep(-0.02, 0.10, fore) * exp(-max(fore, 0.0) * 1.35) * mix(0.62, 1.0, run.y), back = smoothstep(-0.1, 0.4, fore) * smoothstep(-5.0, -0.6, inland);
  float crest = smoothstep(0.80, 0.985, vWave.z), shelf = smoothstep(19.0, 11.0, L.z) * smoothstep(1.0, 4.0, L.z);
  float tail = smoothstep(0.0, 0.5, fract(vWave.w / 6.2832)) * smoothstep(1.0, 0.45, fract(vWave.w / 6.2832));
  foam = max(front, back * 0.5) + crest * (0.30 + 0.75 * shelf) * smoothstep(0.5, 3.0, L.z) + tail * shelf * 0.36;
  foam += smoothstep(0.9, 0.05, L.x) * step(L.x + 0.3, L.z) * (0.55 + 0.35 * sin(vWave.w));
  lace0 += uShore * (run.x * 0.1 + t * 0.02);
  foam *= 1.0 - wide * smoothstep(8.0, 20.0, L.z);
  wet *= 1.0 - smoothstep(0.55, 1.0, away);
  #else
  water = smoothstep(-0.04, 0.07, edge);
  wet = smoothstep(-0.55, -0.12, edge);
  if (wet < 0.01) discard;
  // A thread of foam along walls, and more of it where something stands in the stream.
  float breath = 0.10 + 0.05 * sin(t * 0.8 + vPos.x * 0.7 + vPos.z * 0.5);
  foam = smoothstep(breath + 0.26, breath * 0.4, edge) * mix(0.34, 0.72, smoothstep(0.2, 0.5, vOpen));
  #endif
  foam += ring.z * 0.8;
  #ifdef FELT
  foam += smoothstep(0.35, 1.0, length(ring.xy)) * 0.3;
  #endif
  #ifdef DEPTHS
  vec2 at = gl_FragCoord.xy * uDepthK.zw;
  float own = l * dot(V, vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])), below = metres(at) - own;
  // Whatever stands in the water, a barrel or a leg, has its own thread of foam.
  float gone = below * l / own * V.y;
  foam += smoothstep(0.10, 0.02, gone) * smoothstep(0.05, 0.12, depth - gone) * 0.6;
  #endif
  // Lace of two sizes. Little of it leaves threads, much of it is white all over, with bubbles in it.
  lace0 += (vec2(noise(vec3(vPos.xz * 0.8, 21.0)), noise(vec3(vPos.xz * 0.8, 27.0))) - 0.5) * 0.17 + (vec2(noise(vec3(vPos.xz * 2.6, 23.0)), noise(vec3(vPos.xz * 2.6, 29.0))) - 0.5) * 0.05;
  float big = texture2D(uRipple, lace0 + s * 0.08).a, small = texture2D(uRipple, lace0 * 2.7 - s * 0.05 + 0.4).a;
  foam = clamp(foam * (0.7 + 0.6 * noise(vec3(vPos.xz * 1.1, t * 0.2))), 0.0, 1.0);
  float thread = big * 0.62 + small * 0.42, bubbles = texture2D(uRipple, lace0 * 7.0 + s * 0.05).a;
  foam = smoothstep(0.96 - foam * 0.70, 1.26 - foam * 0.68, thread + foam * foam * 0.06) * (0.78 + 0.3 * bubbles) * water;
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y));
  // Ankle-deep water is clear, deep water keeps what falls into it: red first.
  float path = depth * (1.0 + 0.75 / max(V.y, 0.28));
  #ifdef DEPTHS
  // The ground is seen where the waves bend the look to, unless something in front of the water stands there.
  vec2 aside = -s * vec2(1.0, 0.6) * 0.42 * clamp(below, 0.0, 1.2) / own * vLens * 0.5;
  float under = metres(at + aside) - own;
  if (under < 0.0) { aside = vec2(0.0); under = below; }
  path = mix(path, max(under, 0.0) * l / own, water);
  #endif
  #ifdef SEA
  // Out there is no ground below: towards it the sea gets so deep that nobody sees where that is.
  path += 9.0 * smoothstep(0.0, 0.6, away);
  #endif
  vec3 left = exp(-vec3(1.9, 0.86, 0.70) * path * (1.75 - uClear));
  float through = dot(left, vec3(0.3, 0.5, 0.2));
  // What is left of the light down there comes back dark and coloured.
  vec3 alb = uWater * 1.25 * (1.0 - left) * (0.45 + 0.75 * exp(-path * 0.45));
  #if DETAIL > 0
  // Light that the waves gather below: where two sheets of lace agree.
  vec2 q = vPos.xz - s * depth * 2.0 - V.xz / max(V.y, 0.35) * depth * 0.55, bow = texture2D(uRipple, q * 0.11 + t * 0.01).rg * 0.05;
  float seams = min(texture2D(uRipple, q * 0.17 + bow + vec2(0.013, 0.008) * t).a, texture2D(uRipple, vec2(q.y, -q.x) * 0.205 + bow.yx - vec2(0.009, 0.015) * t + 0.3).a);
  seams = smoothstep(0.30, 0.74, seams);
  seams *= seams * 1.5;
  #ifdef FELT
  vec2 fu = (q - uFeltK.xy) * uFeltK.z;
  if (uFeltK.z > 0.0 && all(greaterThan(fu, vec2(0.04))) && all(lessThan(fu, vec2(0.96)))) seams = max(seams + (texture2D(uFelt, fu).r - 1.0) * 1.1, 0.0);
  #endif
  seams *= smoothstep(0.03, 0.16, depth) * far;
  #ifndef DEPTHS
  alb += seams * left * vec3(0.10, 0.12, 0.11);
  #endif
  #endif
  alb = mix(alb, vec3(0.58, 0.62, 0.63), foam);
  vec3 c = lit(vPos, N, alb * water, mix(mix(0.24, 0.09, water), 0.8, foam), 0.0, 1.0, 0.0);
  // The sky lies on it.
  vec3 R = reflect(-V, N);
  R.y = abs(R.y) + 0.015;
  R = normalize(R);
  float zone = max(ZONE, 0.0);
  #if DETAIL > 1
  vec3 over = mirrored(vPos, R, 0.16, zone, uAir.z > 0.5 ? mix(0.35, 1.0, texture2D(uPlace, vPos.xz * uField.xy).a) : 1.0);
  #else
  vec3 over = uAir.z > 0.5 ? mix(uHorizon, uZenith, sqrt(R.y)) : SKY * 0.5;
  #endif
  // And every fire, drawn long.
  vec4 B = texture(uWays, vec3(vPos.xz * uField.xy, 0.0));
  vec3 A = texture2D(uLight, (vPos.xz + R.xz * 2.5) * uField.xy).rgb, F = normalize(vec3(B.x, max(B.y - vPos.y, 0.3), B.z));
  vec2 az = normalize(R.xz + 1e-4) - normalize(F.xz + 1e-4);
  float streak = exp(-dot(az, az) * 9.0) * exp(-abs(R.y - F.y) * 2.2) * smoothstep(0.15, 0.6, length(B.xz));
  over += A * streak * 0.9;
  #if defined(DEPTHS) && defined(GLASS)
  vec4 image = glass(vPos + vec3(0.0, 0.03, 0.0), R);
  over = mix(over, image.rgb, image.a);
  #endif
  float nv = clamp(dot(N, V), 0.0, 1.0), fr = 0.035 + 0.965 * pow(clamp(1.0 - nv, 0.0, 1.0), 5.0);
  // Wet sand is a poor mirror, but a mirror.
  fr = mix(fr * 0.72 + 0.02, fr, water) * (1.0 - foam * 0.9);
  c += over * fr;
  // How much one still sees of the ground: none through foam, less where it is deep, and wet ground is dark.
  float cover = mix(0.44 * wet, 1.0 - through * 0.93, water);
  cover = max(1.0 - (1.0 - cover) * (1.0 - fr), foam);
  float a = wet;
  #if DETAIL < 1
  cover = max(cover, 0.55 * water);
  #endif
  vec3 far_ = fogged(c / max(cover, 0.05), vPos);
  #ifdef DIRECT
  // The curve of film belongs to the colour itself, not to the part of it that is seen.
  gl_FragColor = vec4(tone(far_) * cover * a, cover * a);
  #else
  far_ *= cover;
  #endif
  #ifdef DEPTHS
  // The ground itself, with the light of the waves on it. Where there is only wet sand the picture stays as it is.
  float whole = water * a;
  vec3 deep = textureLod(uBehind, at + aside, 0.0).rgb;
  deep = min(deep, 8.0) * left * (0.92 + seams * 1.35) * (1.0 - fr) * (1.0 - foam);
  gl_FragColor = vec4(mix(far_ * a, far_ + deep, whole), mix(cover * a, 1.0, whole));
  #endif
}`,
};

/** Water that falls. iTop: its lip and how wide it is. iWay: away from the wall, where it lands, a number of its own. Corners with z = 1 are the foam at its foot. */
export const FALLS = {
  vertex: /* glsl */ `
attribute vec4 iTop, iWay;
varying vec2 vAt;
varying vec3 vPos, vNor;
flat varying vec4 vOwn;
varying float vFoot;
void main() {
  vec3 n = vec3(iWay.x, 0.0, iWay.y), b = vec3(-n.z, 0.0, n.x);
  float tall = iTop.y - iWay.z;
  vAt = position.xy;
  vFoot = position.z;
  vOwn = vec4(iTop.w, tall, iWay.w, 0.0);
  if (position.z < 0.5) {
    float t = position.y;
    // Slow over the lip, then faster and faster, and it spreads a little.
    vPos = iTop.xyz + n * (0.05 + 0.42 * sqrt(t) + 0.03 * tall * t) - vec3(0.0, tall * t, 0.0) + b * position.x * iTop.w * (0.5 + 0.12 * t);
    vPos += n * 0.10 * (1.0 - position.x * position.x);
    vNor = normalize(n + vec3(0.0, 0.25, 0.0) + b * position.x * 0.5);
  } else {
    float r = iTop.w * 0.8 + 0.7;
    vPos = vec3(iTop.x, iWay.z + 0.05, iTop.z) + n * (0.5 + 0.03 * tall + (position.y * 2.0 - 1.0) * r) + b * position.x * r;
    vNor = vec3(0.0, 1.0, 0.0);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`,
  fragment: /* glsl */ `
varying vec2 vAt;
varying vec3 vPos, vNor;
flat varying vec4 vOwn;
varying float vFoot;
uniform vec3 uWater;
uniform sampler2D uRipple;
void main() {
  float x = vAt.x, a, white;
  if (vFoot < 0.5) {
    float down = vAt.y * vOwn.y, t = sqrt(max(down, 0.0) + 0.12) * 1.15 - uTime * 0.95, across = x * vOwn.x;
    float s1 = noise(vec3(across * 7.0 + vOwn.z * 40.0, t * 2.4, 1.0)), s2 = noise(vec3(across * 17.0 + vOwn.z * 20.0, t * 4.4, 4.0)), s3 = noise(vec3(across * 2.6, t * 1.1, 9.0));
    float body = s1 * 0.5 + s2 * 0.3 + s3 * 0.3;
    float side = smoothstep(1.0, 0.62, abs(x) + (s3 - 0.5) * 0.55 * smoothstep(0.0, 0.3, vAt.y));
    // It tears apart on its way down.
    white = smoothstep(0.42 + 0.10 * vAt.y, 0.78, body);
    a = side * smoothstep(0.16 + 0.2 * vAt.y, 0.62, body + 0.16) * mix(0.92, 0.5, vAt.y) * smoothstep(0.0, 0.03, vAt.y);
    a *= smoothstep(1.0, 0.86, vAt.y) * 0.75 + 0.25;
  } else {
    vec2 q = vec2(x, vAt.y * 2.0 - 1.0);
    float r = length(q), rings = 0.5 + 0.5 * sin(r * 17.0 - uTime * 3.4);
    float lace = texture2D(uRipple, vPos.xz * 0.5 - q * uTime * 0.05).a + texture2D(uRipple, vPos.xz * 1.3 + 0.3).a * 0.6;
    white = 0.9;
    a = smoothstep(0.62, 1.1, lace + smoothstep(0.75, 0.1, r) * 0.7 + rings * 0.16) * smoothstep(1.0, 0.45, r) * 0.8;
  }
  if (a < 0.01) discard;
  vec3 c = lit(vPos, normalize(vNor), mix(uWater * 2.0 + vec3(0.05, 0.07, 0.07), vec3(0.44, 0.48, 0.49), white), mix(0.18, 0.7, white), 0.0, 1.0, 0.45);
  gl_FragColor = vec4(done(fogged(c, vPos)).rgb * a, a);
}`,
};
