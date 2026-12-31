import { BREAK, RELIEF, SIGHT } from '../glsl-sight';
import { WIND } from '../glsl-wind';
import { RISE } from '../../world/plan';
import { OVER_EDGE } from '../../world/thicket';
import { PRESSED } from '../trod';
import { SCARS, TURF } from './turf';

/** Metres over the ground up to which a plant follows it: a root all the way, a stem at this height no more. */
export const GRIP = 1.15;
/** Dots of a plant in the picture of all plants, plants in one of its rows, and the same for the list of those in sight, whose last row says where each model begins. */
export const BOOK = { dots: 8, row: 64, side: 128 } as const;

/**
 * Everything that has grown somewhere else (nursery.ts) and stands here now: trees, bushes, ferns, fungi, ivy.
 * All of their models lie in one heap of corners, and one call draws all of them. A corner knows which model it is of (aNor.w),
 * the list says where the plants of that model begin, and the picture of all plants says where each of them stands.
 *
 * aHow: how much it flutters, a chance of its own, what it is (0 bark, 0.5 a picture of leaves, 1 a leaf with its own shape), light that comes in.
 */
const HEAD = /* glsl */ `
${RELIEF}
attribute vec4 aNor, aHow, aTint;
uniform float uTime, uIso, uCutawayAlpha, uIsoMaskWeight;
uniform vec3 uEye, uHero;
/** iAt: where it stands, how big. iWay: cosine and sine of its turn, how far it leans to x and to z. iOwn: chance, how dry, how much it glows. and the ground in the middle of its foot, counted from iAt.y. iMore: land and how far its foot reaches (see REACHES), metres in which it is close, metres after which it is gone, -1 when its roots go over an edge, 1 when it hangs in a crown, 2 when it stands on the hill over a tunnel: that goes as a whole when seen from above. */
uniform highp sampler2D uPlants;
uniform highp sampler2D uSeen;
/** Of each model. Form: how high, how far its top gives way, how much leaves flutter, 1 when it hangs. Skin: sheets of bark, leaves and fine lines, 1 for a fungus (less: a quarter of how much lighter its leaves are). Kind: rough, how much light goes through, how much colours differ, where it is cut when it hides somebody from the view above. Span: between which parts of its reach this level is drawn. */
uniform highp sampler2D uModels;
/** What makes far away things near: the lens, and what this device can do. */
uniform float uLens;
${WIND}
${PRESSED}
${SCARS}
vec4 iAt, iWay, iOwn, iMore, gForm;
/** Metres from its middle to the farther ones of the heights around it. */
float gReach;
vec3 gNor, gFrom;
vec4 gScar;
/** gOver: how high it is over the ground right under it. */
float gHigh, gFar, gOver;
int gModel;
vec3 turned(vec3 q) { return vec3(q.x * iWay.x + q.z * iWay.y, q.y, q.z * iWay.x - q.x * iWay.y); }
/** The ground beside its foot, counted from iAt.y: eight ways, on each of them two heights (art/vegetation.ts writes them and has the same sum). */
float hug(vec2 d, ivec2 at) {
  float r = min(length(d) / gReach * 2.0, 1.999), turn = atan(d.y, d.x) * 1.2732395;
  if (turn < 0.0) turn += 8.0;
  int a = int(turn) & 7, b = (a + 1) & 7;
  vec4 p = texelFetch(uPlants, at + ivec2(4 + a / 2, 0), 0), q = (b / 2 == a / 2) ? p : texelFetch(uPlants, at + ivec2(4 + b / 2, 0), 0);
  vec2 h = mix((a & 1) == 0 ? p.xy : p.zw, (b & 1) == 0 ? q.xy : q.zw, fract(turn));
  return r < 1.0 ? mix(iOwn.w, h.x, r) : mix(h.x, h.y, r - 1.0);
}
/** The ground at a point, or as high as anything where there is stone: roots that run into it are not seen. */
float soil(vec2 xz) {
  vec4 r = relief(xz);
  return r.g > 0.0 ? r.r : iAt.y + 99.0;
}
/** Whether a point of a root still lies on something. Roots that go over an edge were grown over a straight one of ${RISE} m without end (scripts/vatra/grove-list.js), a third of a metre before the stem. */
bool borne(vec3 own, vec2 xz) {
  if (length(own.xz) < ${(OVER_EDGE - 0.2).toFixed(1)}) return true;
  // Where they go down there has to be that edge.
  if (abs(own.z - 0.35) < 0.65) return soil(iAt.xz + turned(vec3(own.x, 0.0, -0.4)).xz) > iAt.y - 0.4 && soil(iAt.xz + turned(vec3(own.x, 0.0, 1.05)).xz) < iAt.y - ${RISE} * iAt.w + 0.5;
  float least = soil(xz);
  for (int n = 0; n < 4; n++) least = min(least, soil(xz + 0.6 * (n < 2 ? vec2(float(n * 2 - 1), 0.0) : vec2(0.0, float(n * 2 - 5)))));
  return least > iAt.y + min(own.y, 0.0) - 0.45;
}
vec3 stand() {
  gModel = int(aNor.w * 127.0 + 0.5);
  int n = int(texelFetch(uSeen, ivec2(gModel, ${BOOK.side - 1}), 0).r + 0.5) + gl_InstanceID;
  n = int(texelFetch(uSeen, ivec2(n % ${BOOK.side}, n / ${BOOK.side}), 0).r + 0.5);
  ivec2 at = ivec2((n % ${BOOK.row}) * ${BOOK.dots}, n / ${BOOK.row});
  iAt = texelFetch(uPlants, at, 0);
  iWay = texelFetch(uPlants, at + ivec2(1, 0), 0);
  iOwn = texelFetch(uPlants, at + ivec2(2, 0), 0);
  iMore = texelFetch(uPlants, at + ivec2(3, 0), 0);
  gReach = floor(iMore.x * 0.5) / 16.0;
  iMore.x = mod(iMore.x, 2.0);
  gForm = texelFetch(uModels, ivec2(0, gModel), 0);
  float tall = gForm.x * iAt.w;
  gFar = distance(iAt.xyz + vec3(0.0, gForm.w > 0.5 ? -tall * 0.4 : tall * 0.3, 0.0), uEye) * uLens;
  vec3 q = position * iAt.w;
  // A cut face is only there while something is cut.
  if (aHow.z > 0.04 && aHow.z < 0.2 && (uCutawayAlpha > 0.99 || tall < 3.4)) q = vec3(0.0);
  gHigh = gForm.w > 0.5 ? clamp(-q.y / 2.0, 0.0, 1.0) : clamp(position.y / gForm.x, 0.0, 1.0);
  gScar = tall < 5.0 && gForm.w < 0.5 ? scars(iAt.xz) : vec4(0.0);
  float leaf = step(0.25, aHow.z), burnt = smoothstep(0.15, 0.95, gScar.z);
  // What has burnt has lost its leaves and lies low.
  q *= mix(1.0, mix(0.94, 0.55, leaf), burnt);
  q.y *= mix(1.0, 0.72, burnt);
  q = turned(q);
  q.xz += iWay.zw * q.y;
  gNor = turned(aNor.xyz);
  gFrom = q;
  vec3 p = iAt.xyz + q;
  // Roots, moss and fronds lie on the ground as it is, a stem goes over into standing straight. What lies there does so with all of it.
  gOver = 9.0;
  if (gReach > 0.0 && q.y < 2.6) {
    float up = hug(q.xz, at), by = gForm.w < -0.5 ? 1.0 : 1.0 - smoothstep(0.12, ${GRIP.toFixed(2)}, q.y);
    p.y += up * by;
    gOver = q.y - up * (1.0 - by);
  }
  // Where it lies on nothing it goes down into the earth before that, and the rest of it is left out (see main).
  if (iMore.w < -0.5 && q.y < 2.0 && !borne(position * iAt.w, p.xz)) {
    p.y = min(p.y, soil(p.xz)) - 2.2;
    gOver = -15.0;
  }
  float stiff = (1.0 - 0.9 * clamp(-gScar.w, 0.0, 1.0)) * (1.0 - burnt * 0.8);
  p += wind(vec3(iAt.x, iAt.y + gForm.x, iAt.z), gForm.y * iAt.w * gHigh * gHigh * stiff, iOwn.x);
  float g = 0.25 + 0.75 * gusts(p.xz);
  // Boughs have a rhythm of their own, slower than leaves and quicker than the stem: they rise and fall, the farther out the more, and not all of them at once.
  if (tall > 3.4 && gForm.y > 0.05 && gHigh > 0.15) {
    float arm = min(length(q.xz - iWay.zw * q.y), 7.0), turn = atan(q.z, q.x);
    float slow = uTime * (0.8 + 0.25 * iOwn.x) + iOwn.x * 31.0 + turn * 2.0 + q.y * 0.35;
    p.y += (sin(slow) + 0.5 * sin(slow * 1.73 + 1.1)) * arm * arm * 0.0042 * g * uWind.w * stiff;
  }
  // Every leaf has a wind of its own.
  float beat = uTime * (2.2 + 2.4 * aHow.y) + aHow.y * 41.0 + iOwn.x * 9.0;
  p += (gNor * sin(beat) + vec3(0.0, 0.5, 0.0) * sin(beat * 0.63 + 1.7)) * aHow.x * gForm.z * g * uWind.w * stiff;
  // It gives way to whoever goes through it.
  if (tall < 2.6 && gForm.w < 0.5 && gForm.y > 0.02) {
    vec2 d = iAt.xz - uHero.xz;
    float l = length(d), hit = smoothstep(1.15, 0.25, l) * step(abs(uHero.y - iAt.y), 1.6);
    vec2 press = pressed(iAt.xz + gFrom.xz * 0.5);
    p.xz += (d / max(l, 0.05) * hit * 0.42 + gScar.xy * 0.3) * gHigh * min(1.0, tall);
    p.y -= max(hit * 0.3, press.x * 0.55) * gHigh * gFrom.y;
  }
  return p;
}
`;

export const PLANT = {
  vertex: /* glsl */ `
${HEAD}
// Drawn twice, see FIRST: both times at the very same place.
invariant gl_Position;
varying vec3 vPos, vNor, vTint;
varying vec2 vUv;
/** Chance of the leaf, what it is, light that comes in, how far up. */
varying vec4 vHow;
/** Height over its foot, how far away, how burnt, how cold. */
varying vec4 vWay;
flat varying vec4 vOwn, vForm, vSkin, vKind;
/** Its land, how much of this level has come, how much of it has gone, how much of the whole plant gives way to the view from above. */
flat varying vec4 vFade;
/** How much of this corner is broken off, because it stands before ground that is seen from above. Then how far beyond the walls it still has light, and how high it is over the ground under it. */
varying vec3 vGive;
${SIGHT}${BREAK}
void main() {
  vec3 p = stand();
  vec4 span = texelFetch(uModels, ivec2(3, gModel), 0);
  float tall = gForm.x * iAt.w, e = gFar / iMore.y;
  vPos = p;
  vNor = gNor;
  vUv = uv;
  vTint = aTint.rgb * aTint.rgb;
  vHow = vec4(aHow.y, aHow.z, aHow.w, gHigh);
  vOwn = iOwn;
  vForm = vec4(tall, gForm.yzw);
  vSkin = texelFetch(uModels, ivec2(1, gModel), 0);
  vKind = texelFetch(uModels, ivec2(2, gModel), 0);
  vKind.w *= iAt.w;
  vWay = vec4(gFrom.y, gFar, gScar.z, max(-gScar.w, 0.0));
  float low = smoothstep(span.x, span.y, e), gone = max(smoothstep(span.z, span.w, e), smoothstep(iMore.z * 0.82, iMore.z, gFar));
  // Bushes that stand between the hero and the eye go as a whole. Trees keep their foot: one has to see what is in the way.
  vec2 d = iAt.xz - uHero.xz, c = normalize(uEye.xz - uHero.xz + vec2(0.0, 1e-4));
  float near = 1.0 - smoothstep(1.1, 2.6, length(d - c * clamp(dot(d, c), 0.0, tall * 0.9)));
  // A sign on the ground is never hidden, whoever stands on it.
  float sign = step(0.4, tall) * smoothstep(0.1, 0.5, pressed(iAt.xz).x);
  vFade = vec4(iMore.x, low, gone, (1.0 - gForm.w) * max(step(1.25, tall) * near, sign));
  vGive = vec3(0.0, 0.0, gOver);
  if (uCutawayAlpha < 0.99) {
    vec4 here = relief(iAt.xz);
    // What grows on a wall or on a height goes with it.
    bool aloft = iMore.w > 1.5 || (here.g < 0.0 && iAt.y > uHero.y + 0.9), hangs = gForm.w > 0.5;
    if (tall > 3.4 || aloft || hangs) {
      float foot = hangs ? iAt.y - tall - 1.0 : iAt.y, reach = here.g < 0.0 || hangs ? HOUSE_REACH + 5.0 : TREE_REACH;
      // Every leaf for itself, and the whole crown when its stem is in the way.
      vGive.x = broken(p, foot, reach);
      if (!hangs) vGive.x = max(vGive.x, broken(iAt.xyz + vec3(0.0, vKind.w + 1.4, 0.0), foot, reach));
      if (aloft) vKind.w = -9.0;
      // The hill over a tunnel is not there at all.
      if (iMore.w > 1.5) vGive.x = 1.0 - uCutawayAlpha;
    }
    // Crowns beyond the walls still have some light, those in another glade do not.
    vGive.y = max(p.y - max(iAt.y, uHero.y) - 0.6, 0.0) * mix(0.55, 0.15, smoothstep(0.0, 1.0, here.g));
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
  fragment: /* glsl */ `
varying vec3 vPos, vNor, vTint;
varying vec2 vUv;
varying vec4 vHow, vWay;
flat varying vec4 vOwn, vForm, vSkin, vKind, vFade;
varying vec3 vGive;
uniform highp sampler2DArray uSkin;
#ifdef BARKED
uniform highp sampler2DArray uRough;
#endif
/** In both lands: moss on bark (a: how much), what colours the leaves, light that comes from within. */
uniform vec4 uMossy[2];
uniform vec3 uHue[2], uShine[2];
uniform float uSnow[2];
#ifdef SOILED
${TURF}
/** The ground of both lands: its picture, how it is tinted and how many metres one is wide, the moss on it and how much of that there is. */
uniform sampler2D uSoil, uSoil1;
uniform vec4 uSoilK[2], uSoilM[2];
/** What the ground looks like at a point, by the same sums as in glsl-relief.ts: whoever goes down into it takes on its colour. */
vec3 groundAt(vec3 p, int land, vec2 dx, vec2 dy) {
  float k = uSoilK[land].w, broad = noise(p * 0.23) * 0.6 + noise(p * 0.71) * 0.4, fine = noise(p * 2.3), tuft = noise(p * 13.0);
  vec4 t = land > 0 ? textureGrad(uSoil1, p.xz * k, dx * k, dy * k) : textureGrad(uSoil, p.xz * k, dx * k, dy * k);
  vec3 c = t.rgb * uSoilK[land].rgb * (0.76 + 0.48 * broad);
  float m = uSoilM[land].w * 0.85;
  c = mix(c, uSoilM[land].rgb * (0.5 + 0.9 * tuft) * (0.7 + 0.6 * fine), smoothstep(0.42, 0.72, m * (0.55 + 0.75 * fine) + (0.5 - t.a) * 0.3 * m + (tuft - 0.5) * 0.14));
  vec4 g = turf(p.xz);
  return mix(c, g.rgb, g.a);
}
#endif
void main() {
  int land = int(vFade.x + 0.5);
  // Before anything is left out: afterwards nobody knows any more how fast they change.
  vec2 ux = dFdx(vUv), uy = dFdy(vUv), gx = dFdx(vPos.xz), gy = dFdy(vPos.xz);
  float give = 0.0;
  // From above a tree that hides seen ground loses its crown, and its stem is cut clean. Whoever stands low stays whole, or goes as a whole.
  if (uCutawayAlpha < 0.99) {
    float tree = step(3.4, vForm.x) * (1.0 - vForm.w);
    bool face = vHow.y > 0.04 && vHow.y < 0.2, gone = (vForm.w > 0.5 || vKind.w < 0.0 || vWay.x > vKind.w + (face ? -0.1 : 0.004)) && bitten(vPos, vGive.x);
    if (face != gone) discard;
    give = (1.0 - uCutawayAlpha) * (1.0 - tree) * vFade.w;
  }
  LOFT = vGive.y;
  // Nor does anything stand right before the eye, nor between the eye and the one it follows.
  vec3 to = vPos - uEye, way = uHero + vec3(0.0, 1.1, 0.0) - uEye;
  // Leaves go sooner than wood: one bough of them would fill half of the picture. From above nothing is so near.
  float wood = max(step(vHow.y, 0.25), step(0.5, vSkin.w)), off = length(to);
  give = max(give, mix(smoothstep(4.2, 2.0, off) * step(2.6, vForm.x + vForm.w * 9.0), smoothstep(2.4, 1.1, off), max(wood, uIso)));
  give = max(give, smoothstep(2.4, 1.1, off));
  float along = clamp(dot(to, way) / dot(way, way), 0.0, 1.0);
  give = max(give, smoothstep(mix(1.9, 1.35, wood), mix(0.85, 0.6, wood), length(to - way * along)) * step(along, 0.95) * (1.0 - uIso));
  if (hatched(give)) discard;
  if (vGive.z < -3.0) discard;
  // One level goes as the next one comes, dot for dot.
  float dots = dither(gl_FragCoord.xy);
  if (dots >= vFade.y || dots < vFade.z) discard;

  // Where a stem has been cut one sees its rings, and through a shell of bark that is open the dark wood inside.
  bool stump = vHow.y > 0.04 && vHow.y < 0.2, inside = false;
  #ifdef FIRST
  if (stump) {
    gl_FragColor = vec4(1.0);
    return;
  }
  #endif
  bool bark = vHow.y < 0.25, picture = !bark && vHow.y < 0.75;
  vec3 alb, G = normalize(vNor), N = G, V = normalize(uEye - vPos);
  float ao = vHow.z, rough = vKind.x, through = vKind.y, cover = 1.0;
  float sheet = bark ? vSkin.x : picture ? vSkin.y : vSkin.z;
  // Leaves stay sharp for longer than they should: a crown is made of what one sees through it.
  float sharp = picture ? 0.6 : 1.0;
  #ifdef FIRST
  vec4 t = picture ? textureGrad(uSkin, vec3(vUv, sheet), ux * sharp, uy * sharp) : vec4(1.0);
  #else
  vec4 t = textureGrad(uSkin, vec3(vUv, sheet), ux * sharp, uy * sharp);
  #endif
  if (picture) {
    // A leaf seen along its face is a black line, and no leaf looks like that.
    float face = abs(dot(normalize(cross(dFdx(vPos), dFdy(vPos))), V));
    if (face < 0.07 + 0.14 * fract(dots * 3.7)) discard;
    // How many dots of the picture lie in one of the screen. From some on leaves and gaps are one, and then it is chance that lets light through.
    float many = max(length(ux), length(uy)) * float(textureSize(uSkin, 0).x), far = smoothstep(11.0, 36.0, many);
    #ifdef SOFT
    cover = mix(clamp((t.a - 0.42) / max(fwidth(t.a), 0.0001) + 0.5, 0.0, 1.0), clamp(t.a * 1.2 + (dots - 0.5) * 0.5, 0.0, 1.0), far);
    if (cover < uCrisp) discard;
    #else
    if (t.a < mix(0.42, 0.12 + 0.6 * fract(dots * 7.31), far)) discard;
    #endif
  }
  // The first time only says how far away everything is. Then only what is seen gets light, once for every dot.
  #ifdef FIRST
  gl_FragColor = vec4(cover);
  return;
  #endif
  // Light goes through leaves, so none of them is dark from below.
  if (!bark) N = normalize(N - V * min(dot(N, V), 0.0) * 1.25 + vec3(0.0, 0.45 * through, 0.0));
  // Whatever stands under a crown is dark, but not black.
  if (bark) ao = mix(0.55, 1.0, ao);
  if (bark) {
    // Only the view from above cuts a stem open. Whoever stands low may see the under side of a root, which has none of its own: that is bark as well.
    if (!stump && !gl_FrontFacing) {
      if (uCutawayAlpha < 0.99) inside = true;
      else N = G = -G;
    }
    alb = t.rgb * mix(vec3(1.0), vTint, 0.6);
    ao *= mix(0.45, 1.0, t.a);
    rough = 0.9;
    through = 0.0;
  } else if (picture) alb = t.rgb * mix(vec3(1.0), vTint, 0.8);
  else alb = vTint * mix(1.0, dot(t.rgb, vec3(0.33)) * 1.12, 0.85);
  #ifdef BARKED
  if (!picture) {
    vec4 r = textureGrad(uRough, vec3(vUv, sheet), ux, uy);
    // The slopes of the picture, laid on whatever way it runs over the shape.
    vec3 px = dFdx(vPos), py = dFdy(vPos);
    vec3 a = cross(py, N), b = cross(N, px);
    vec3 T = a * ux.x + b * uy.x, B = a * ux.y + b * uy.y;
    float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
    vec2 s = r.xy * 2.0 - 1.0;
    float near = 1.0 - smoothstep(14.0, 34.0, vWay.y);
    N = normalize(N + (T * s.x + B * s.y) * k * (bark ? 1.5 : 0.7) * near);
  } else through *= mix(0.6, 1.15, textureGrad(uRough, vec3(vUv, sheet), ux, uy).g);
  #endif
  if (!bark) {
    alb *= uHue[land];
    if (vSkin.w < 0.5) alb *= 1.0 + 4.0 * vSkin.w;
    // No leaf is like the next one, and no plant like its neighbour. Some leaves are old, more of them where it is dry.
    float own = vHow.x, luck = vOwn.x;
    alb *= 1.0 + vKind.z * vec3(0.5 * (own - 0.5) + 0.35 * (luck - 0.5), 0.34 * (own - 0.5) + 0.12 * (luck - 0.5), 0.2 * (own - 0.5));
    float grey = dot(alb, vec3(0.3, 0.59, 0.11)), old = smoothstep(1.0 - vOwn.y, 1.0 - vOwn.y * 0.6, own) * step(0.001, vOwn.y);
    alb = mix(alb, grey * vec3(2.1, 1.35, 0.62), old * 0.85);
    alb *= mix(picture ? 0.45 : 0.7, 1.0, ao);
  } else {
    alb *= mix(0.5, 1.0, ao);
    vec4 moss = uMossy[land];
    if (moss.a > 0.0) {
      float n = noise(vPos * 1.7 + 3.0) * 0.6 + noise(vPos * 6.3) * 0.4;
      // Above, on the side away from the sun, and near the ground.
      float m = G.y * 0.55 + dot(G.xz, vec2(-0.5, -0.32)) * 0.5 + 0.62 * exp(-max(vGive.z, 0.0) * 1.3) + (n - 0.5) * 1.25 + (1.0 - t.a) * 0.2;
      m = smoothstep(0.62 - moss.a * 0.5, 0.8 - moss.a * 0.38, m) * min(1.0, moss.a * 1.6);
      alb = mix(alb, moss.rgb * (0.4 + 0.55 * noise(vPos * 7.3) + 0.5 * noise(vPos.zxy * 23.0)) * mix(0.6, 1.0, ao), m);
      rough = mix(rough, 1.0, m);
    }
  }
  // Down at the ground it is damp, dark and full of earth, and a root goes over into what it runs into. Low plants come up out of the dark between their leaves.
  float over = vGive.z;
  if (over < 1.0) {
    ao *= mix(0.5, 1.0, smoothstep(-0.05, bark ? 0.42 : 0.24, over));
    #ifdef SOILED
    if (over < 0.45 && vForm.w > -0.5) {
      float n = noise(vPos * vec3(4.1, 2.2, 4.1)) * 0.65 + noise(vPos * 14.0) * 0.35;
      float dirt = bark ? smoothstep(0.24, 0.01, over - (n - 0.42) * 0.42 - max(G.y, 0.0) * 0.03) : 0.75 * smoothstep(0.1, 0.0, over - (n - 0.5) * 0.1);
      if (dirt > 0.0) {
        alb = mix(alb, groundAt(vPos, land, gx, gy), dirt);
        rough = mix(rough, 1.0, dirt);
        through *= 1.0 - dirt;
      }
    }
    #endif
  }
  // The four quarters of the picture of a mushroom: stem below, gills above it, caps to the right.
  float stem = 0.0, gill = 0.0, lines = 1.0, within = 1.0;
  if (vSkin.w > 0.5 && vUv.x >= 0.5) {
    // A cap that hangs like a bell is lit at its hem and dull at its top.
    within = mix(1.0, mix(1.0, 0.12, smoothstep(0.25, 0.85, vHow.w)), 1.0 - abs(G.y));
    alb *= mix(0.6, 1.0, within);
  } else if (vSkin.w > 0.5) {
    stem = step(vUv.y, 0.5);
    gill = 1.0 - stem;
    float many = stem > 0.5 ? 17.0 : 58.0, u = vUv.x * 2.0 * many + stem * (noise(vPos * 1.3) - 0.5) * 1.6;
    lines = mix(0.5 + 0.5 * cos(6.2832 * u), 0.5, smoothstep(0.25, 0.7, 2.0 * many * max(abs(ux.x), abs(uy.x))));
    if (stem > 0.5) {
      // Dark and earthy at the foot, pale under the cap, with fine ribs all the way up.
      within = clamp(vUv.y * 2.0, 0.0, 1.0);
      float up = smoothstep(0.0, 0.8, within + (noise(vPos * 2.7) - 0.5) * 0.14);
      alb *= mix(vec3(0.2, 0.15, 0.12), vec3(0.86), up) * (0.62 + 0.42 * lines);
      ao *= mix(0.55, 1.0, up) * (0.75 + 0.25 * lines);
      through *= 0.3;
      rough = 0.72;
    } else {
      // Ridges that run down to the ground go out on the way.
      within = smoothstep(0.05, 0.75, vHow.w);
      alb *= (0.7 + 0.4 * lines) * mix(vec3(0.3, 0.22, 0.17), vec3(1.0), within);
    }
  }
  if (uSnow[land] > 0.0) {
    float s = smoothstep(0.35, 0.75, G.y + (noise(vPos * 2.4) - 0.5) * 0.9) * uSnow[land];
    alb = mix(alb, vec3(0.62, 0.68, 0.76), s);
    through *= 1.0 - s;
  }
  float fire = vWay.z, black = smoothstep(0.1, 0.65, fire);
  alb = mix(alb, vec3(0.012, 0.01, 0.009), black * 0.95);
  alb = mix(alb, vec3(0.52, 0.6, 0.68), vWay.w * 0.6);
  if (stump) {
    // Rings, cracks, and a rim of bark.
    float r = length(vUv), n = noise(vec3(vUv * 7.0, vOwn.x * 40.0));
    float ring = 0.5 + 0.5 * sin((r + n * 0.05) * 120.0), crack = smoothstep(0.1, 0.0, abs(fract(atan(vUv.y, vUv.x) * 1.9 + n * 0.5) - 0.5)) * smoothstep(0.02, 0.2, r);
    alb = vTint * (0.72 + 0.28 * ring) * (0.75 + 0.5 * n) * (1.0 - 0.45 * crack);
    rough = 0.85;
    ao = 1.0;
    N = G = vec3(0.0, 1.0, 0.0);
  }
  Surface s = surface(alb, rough, 0.0, ao);
  s.scatter = through * mix(0.35, 1.0, ao) * (1.0 - black);
  s.scatterHue = alb * vec3(1.5, 1.3, 0.55);
  if (vSkin.w > 0.5) s.scatterHue = alb * vec3(1.3, 1.0, 0.85);
  AIRY = 0.42 * through * smoothstep(1.8, 3.4, vForm.x);
  // Pads on the water stay wet and shine.
  DRY = bark ? 0.0 : vKind.x < 0.37 ? 0.3 : 0.88;
  vec3 c = shade(s, vPos, N, G);
  // With the sun behind it a crown shines where it is thin: light comes through more leaves than the one that is seen, so shadows do not count, only how deep inside it hangs.
  if (!bark && uAir.z > 0.5 && vSkin.w < 0.5) {
    vec3 sun = land > 0 ? uSunWay[1] : uSunWay[0];
    c += uSunHue[land] * s.scatterHue * s.scatter * pow(clamp(dot(-V, sun) * 0.75 + 0.25, 0.0, 1.0), 4.0) * 0.55 * smoothstep(0.1, 0.9, vHow.z);
  }
  // Under a roof of leaves light comes from everywhere, a little of it from the ground.
  if (stump) c += alb * uSky[land] * 0.5;
  else c += alb * (uSky[land] * (0.3 + 0.2 * N.y) + uEarth[land] * (0.45 - 0.25 * N.y)) * (0.4 + 0.6 * ao) * (1.0 - black) * (bark ? 2.2 : 1.35);
  // Light of its own comes from between the gills. A stem has none, only what falls on its upper end.
  if (vOwn.z > 0.0 && !stump) c += uShine[land] * vOwn.z * (gill > 0.5 ? (alb + 0.1) * (0.7 + 2.2 * (1.0 - lines)) * within * within : alb * within * (stem > 0.5 ? 0.9 * smoothstep(0.45, 1.0, within) : 0.35 + 1.9 * smoothstep(0.3, -0.8, G.y)) * (0.35 + 0.65 * ao)) * (0.82 + 0.18 * sin(uTime * 0.8 + vOwn.x * 20.0));
  float ember = smoothstep(0.035, 0.14, fire) * smoothstep(0.98, 0.4, fire);
  if (!stump) c += vec3(1.0, 0.27, 0.035) * ember * (0.4 + 1.6 * noise(vPos * 7.0 + uTime * 0.9)) * (0.6 + vHow.w);
  if (inside) c = vec3(0.075, 0.05, 0.03) * (uSky[land] + uEarth[land]) * exp(-max(vKind.w - vWay.x, 0.0) * 3.0);
  gl_FragColor = vec4(done(fogged(c, vPos)).rgb, cover);
}`,
  shade: /* glsl */ `
${HEAD}
varying vec2 vPick;
varying vec2 vUv;
void main() {
  vec3 p = stand();
  // Shadows come from a coarser shape than the one that is seen: a stem keeps inside of its own bark, or it would lie in its own shadow in stripes.
  if (aHow.z < 0.1) p -= gNor * 0.05 * min(1.0, iAt.w);
  vPick = vec2(aHow.z, texelFetch(uModels, ivec2(1, gModel), 0).y);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  // In a high crown leaves lie over each other many times, and one of them is enough for a shadow: two in five stay away.
  if (gForm.x * iAt.w > 5.0 && vPick.x > 0.25 && vPick.x < 0.75 && fract(aHow.y * 37.0) < 0.4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`,
  dark: /* glsl */ `
precision highp sampler2DArray;
varying vec2 vPick;
varying vec2 vUv;
uniform sampler2DArray uSkin;
void main() {
  if (vPick.x > 0.25 && vPick.x < 0.75 && textureLod(uSkin, vec3(vUv, vPick.y), 1.0).a < 0.35) discard;
  gl_FragColor = vec4(1.0);
}`,
};
