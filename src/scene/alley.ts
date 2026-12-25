import { Color, Vector2, Vector3, Vector4, type MeshLambertMaterial, type MeshStandardMaterial } from 'three';
import type { Board } from './boards';
import type { Kit } from './furniture';
import { light } from './light';
import { OUTLINE } from './outline';

/**
 * The ground of a back alley after the rain: asphalt that was mended twice, steel plates over a trench, one manhole cover,
 * worn paint, and puddles in the hollows with the signs of the street in them. Nothing of it comes round again: every layer
 * is masked by the grain and the hollows of the one below it.
 */

/** How many of the signs that stand around the table light the ground and are seen in it. */
export const SIGNS = 4;

/** Where they stand (x and z), how high above the ground their light begins, and how high it ends. See signs.ts. */
export const street = {
  uSignAt: { value: Array.from({ length: SIGNS }, () => new Vector4()) },
  /** Where their posts touch the ground. */
  uFootAt: { value: Array.from({ length: SIGNS }, () => new Vector2()) },
  uSignOn: { value: 0 },
};

/** Tells the ground which signs there are now. Without any it is lit by the table and by the far end of the street. */
export function lightStreet(at: readonly Vector3[], feet: readonly Vector3[], from: number, to: number): void {
  street.uSignOn.value = Math.min(at.length, SIGNS);
  at.slice(0, SIGNS).forEach((p, i) => {
    street.uSignAt.value[i]!.set(p.x, p.z, from, to);
    street.uFootAt.value[i]!.set(feet[i]!.x, feet[i]!.z);
  });
}

const HEAD = /* glsl */ `
varying vec2 vAt; uniform vec2 uExtent; uniform vec3 bLine, uHaze; uniform float uFlow, uGlowK, uHdr, uCalm;
${OUTLINE}
float aHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float aNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(aHash(i), aHash(i + vec2(1, 0)), f.x), mix(aHash(i + vec2(0, 1)), aHash(i + vec2(1, 1)), f.x), f.y);
}
float boxOf(vec2 p, vec2 s) { vec2 d = abs(p) - s; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
/* The street does not run square to the table. */
vec2 along(vec2 p) { return vec2(0.956 * p.x + 0.292 * p.y, 0.956 * p.y - 0.292 * p.x); }
#ifdef RICH
uniform sampler2D tSteel, tSteelR; uniform vec4 uSignAt[${SIGNS}]; uniform vec2 uFootAt[${SIGNS}]; uniform float uSignOn;
/* A drop falls from the wires now and then. Its ring spreads in the puddle below. */
vec2 drip(vec2 p) {
  vec2 c = floor(p / 1.7); float h = aHash(c + 3.7), t = fract(uFlow * (0.13 + 0.1 * h) + h * 7.0) * 3.4;
  vec2 d = p - (c + 0.35 + 0.3 * vec2(aHash(c + 9.1), aHash(c + 5.3))) * 1.7; float r = length(d) + 0.0001, off = r - t * 0.62;
  return d / r * sin(off * 34.0) * exp(-off * off * 90.0) * smoothstep(1.0, 0.1, t) * smoothstep(0.0, 0.1, t) * step(h, 0.55);
}
/* One tall sign far down the street, with dark gaps between what is written on it. */
float tall(vec2 at, float az, float wide, float foot, float top, float soft) {
  float x = smoothstep(wide + soft, wide - soft * 0.6, abs(at.x - az)), y = smoothstep(foot - soft, foot + soft, at.y) * smoothstep(top + soft, top - soft, at.y);
  return x * y * mix(0.62, 0.25 + 0.75 * smoothstep(0.1, 0.24, abs(fract(at.y * 15.0 + az * 9.0) - 0.5)), smoothstep(0.06, 0.02, soft));
}
/* The street as the wet ground sees it: signs, and a few windows where somebody is still awake. */
vec3 town(vec3 way, float soft) {
  vec2 at = vec2(atan(way.x, -way.z), way.y);
  vec3 c = vec3(1.0, 0.2, 0.55) * (tall(at, -0.56, 0.012, 0.2, 0.66, soft) + 0.7 * tall(at, 0.33, 0.009, 0.4, 0.72, soft)) + vec3(0.2, 0.8, 1.0) * (tall(at, -0.24, 0.01, 0.3, 0.7, soft) + 0.8 * tall(at, 0.6, 0.013, 0.15, 0.62, soft)) + vec3(0.6, 0.34, 1.0) * (tall(at, 0.1, 0.011, 0.36, 0.74, soft) + 0.8 * tall(at, -0.86, 0.013, 0.1, 0.6, soft));
  vec2 pane = at * vec2(21.0, 17.0), nr = floor(pane); float who = aHash(nr + 1.7); vec2 in1 = abs(fract(pane) - 0.5);
  float lit = step(0.84, who) * smoothstep(0.34 + soft * 5.0, 0.28 - soft, in1.x) * smoothstep(0.38 + soft * 5.0, 0.3 - soft, in1.y) * smoothstep(0.74, 0.6, at.y);
  return c + mix(vec3(1.0, 0.62, 0.3), vec3(0.5, 0.75, 1.0), step(0.94, who)) * lit * 0.2;
}
#endif`;

/** Layers from below: asphalt, patches, cracks, steel, paint, water. `high` is the relief in table units. */
const LAYERS = /* glsl */ `
vec2 q = along(vAt); float px = max(fwidth(vAt.x), fwidth(vAt.y));
float away = rimOf(vAt / (uExtent + vec2(0.7)));
#ifdef RICH
vec4 grit = texture2D(map, q / 1.9), coarse = texture2D(map, vec2(q.y, -q.x) / 4.7 + 0.31);
float grain = clamp(dot(grit.rgb + coarse.rgb, vec3(4.6)) - 0.06, 0.0, 1.0), big = aNoise(vAt * 0.27 + 4.7), mid = aNoise(vAt * 0.95 + 11.0), small = aNoise(vAt * 3.1 + 2.3);
#else
float grain = 0.5, big = NOISE1(vAt * 0.27 + 4.7), mid = NOISE1(vAt * 0.95 + 11.0), small = 0.5;
#endif
vec3 ground = mix(vec3(0.018, 0.021, 0.03), vec3(0.058, 0.062, 0.078), grain * 0.75 + mid * 0.25) * (0.72 + 0.56 * big);
float high = grain * 0.016 + small * 0.02, rough = 0.94 - 0.16 * grain, steel = 0.0;
// Two places where the road was opened and closed again: newer, darker, with a seam of tar around them.
float mend = min(boxOf(q - vec2(-uExtent.x - 4.1, 0.9), vec2(1.25, 1.7)), boxOf(q - vec2(1.4, -uExtent.y - 4.4), vec2(2.1, 0.95))) + (small - 0.5) * 0.09;
float mended = smoothstep(0.03, -0.03, mend), tar = smoothstep(0.075, 0.03, abs(mend));
ground = mix(ground, vec3(0.02, 0.022, 0.028) * (0.7 + 0.6 * grain), mended * 0.8);
ground = mix(ground, vec3(0.007, 0.008, 0.011), tar * 0.85); rough = mix(rough, 0.42, tar); high += tar * 0.012;
#ifdef RICH
float split = abs(aNoise(vAt * 1.1 + vec2(small, mid) * 1.3 + 7.0) - 0.5), torn = smoothstep(0.016, 0.003, split) * smoothstep(0.5, 0.66, big) * smoothstep(0.3, 0.6, small + grain * 0.3) * (1.0 - mended);
ground *= 1.0 - 0.6 * torn; high -= torn * 0.014;
#endif
// Paint goes on the asphalt, and comes off first where the grain stands up.
float side = q.x - uExtent.x - 2.75;
float bars = smoothstep(0.24, 0.21, abs(fract((q.x + 0.3) / 0.92) - 0.5) * 0.92) * smoothstep(1.25, 1.21, abs(q.y + uExtent.y + 3.3)) * smoothstep(-2.0, -2.3, q.x);
float edge = smoothstep(0.075, 0.045, abs(side + 1.12));
float worn = smoothstep(0.34, 0.66, mid * 0.62 + (1.0 - grain) * 0.42 + small * 0.12);
float paint = max(bars * 0.85, edge) * worn * (1.0 - mended);
ground = mix(ground, vec3(0.36, 0.37, 0.4) * (0.7 + 0.4 * big), paint * 0.72); rough = mix(rough, 0.62, paint); high += paint * 0.004;
// Steel plates over the trench. Every one was cut from another sheet.
vec2 sheet = vec2(side / 0.72, q.y / 2.3); float nr = floor(sheet.y), own = aHash(vec2(nr, 4.0)); vec2 on = vec2(side, (fract(sheet.y) - 0.5) * 2.3);
float lip = max(abs(on.x) - 0.7, abs(on.y) - 1.13), plate = smoothstep(0.012, -0.012, lip), gap = smoothstep(0.1, 0.0, abs(lip)) * step(abs(on.x), 0.8);
// The cover of a manhole.
vec2 hub = vAt - vec2(-uExtent.x - 2.55, -2.5); float r = length(hub), turn = atan(hub.y, hub.x);
float cover = smoothstep(0.8 + px, 0.8 - px, r), collar = smoothstep(0.93 + px, 0.93 - px, r) * (1.0 - cover);
steel = max(plate, cover);
#ifdef RICH
vec4 sheen = texture2D(tSteel, vec2(q.y, q.x) / 1.3); float scuff = texture2D(tSteelR, vec2(q.y, q.x) / 1.3).g;
// Raised lozenges, turned one way and the other.
vec2 t = on * 6.4, c = floor(t), f = fract(t) - 0.5; f = mod(c.x + c.y, 2.0) > 0.5 ? vec2(f.x + f.y, f.x - f.y) : vec2(f.x - f.y, f.x + f.y);
float loz = smoothstep(0.32, 0.08, length(f * vec2(0.42, 1.5))) * (1.0 - smoothstep(0.012, 0.03, px));
vec2 bolt = abs(on) - vec2(0.57, 1.0); float bolts = smoothstep(0.05, 0.035, length(bolt));
float rings = smoothstep(0.045, 0.015, abs(r - 0.7)) + smoothstep(0.04, 0.012, abs(r - 0.3)) + smoothstep(0.18, 0.13, abs(hub.x) + abs(hub.y));
float ribs = smoothstep(0.36, 0.16, abs(fract(turn * 2.546479) - 0.5)) * smoothstep(0.35, 0.41, r) * smoothstep(0.65, 0.59, r);
vec3 metalTone = sheen.rgb * mix(vec3(0.2, 0.22, 0.28), vec3(0.3, 0.32, 0.38), own);
// Rust and dirt sit where nobody treads.
float grime = smoothstep(0.35, 0.75, mid * 0.6 + small * 0.4 + 0.2 * smoothstep(0.35, 0.0, -lip) * plate);
metalTone = mix(metalTone, vec3(0.045, 0.03, 0.026), grime * 0.7);
ground = mix(ground, metalTone * mix(1.0, 1.5, max(loz * plate, clamp(rings + ribs, 0.0, 1.0) * cover)), steel);
rough = mix(rough, clamp(scuff * 0.7 + 0.26 + grime * 0.3, 0.38, 0.9), steel);
high = mix(high, (loz * 0.018 + bolts * 0.02) * plate + clamp(rings + ribs, 0.0, 1.0) * 0.016 * cover, steel);
ground = mix(ground, vec3(0.05, 0.053, 0.062), collar * 0.8); high += collar * 0.012;
#else
ground = mix(ground, mix(vec3(0.07, 0.08, 0.1), vec3(0.1, 0.11, 0.135), own), steel); ground = mix(ground, vec3(0.05, 0.053, 0.062), collar * 0.8);
#endif
float seam = max(gap * (1.0 - plate * 0.4), smoothstep(0.035, 0.0, abs(r - 0.82)));
ground *= 1.0 - 0.88 * seam;
#ifdef RICH
// Water stays where the ground lies low: first the pores fill, then the hollow. It does not come any closer than the rail.
float low = big * 0.68 + mid * 0.25 + small * 0.07 + 0.1 * exp(-dot(hub, hub) * 0.22) - steel * 0.1 - mended * 0.03;
for (int i = 0; i < ${SIGNS}; i++) if (float(i) < uSignOn) {
  vec2 d = vAt - uSignAt[i].xy - vec2(0.0, 1.2), foot = abs(vAt - uFootAt[i]); low += 0.18 * exp(-dot(d, d) * 0.26);
  ground *= 1.0 - 0.75 * smoothstep(0.62, 0.26, max(foot.x, foot.y));
}
float damp = smoothstep(0.4, 0.6, low + 0.04), water = smoothstep(0.592, 0.618, low - high * 1.2) * (1.0 - 0.6 * seam);
ground *= mix(1.0, 0.6, damp) * mix(1.0, 0.5, water);
rough = mix(rough * mix(1.0, 0.62, damp), 0.045, water);
#endif
#ifndef RICH
// Without a room to mirror the same ground would look dry and grey.
ground *= 0.5;
#endif
diffuseColor.rgb = ground * diffuse;`;

/** Light: the pool around the table, the signs next to it, and in the wet the same signs upside down. */
const GLOW = /* glsl */ `
{
  float air = max(away - 1.0, 0.0);
  outgoingLight *= max(exp(-pow(air * 0.62, 1.7)) * (0.1 + 0.9 * smoothstep(0.74, 1.16, away)), 0.06);
  // What the strip in the rail throws down on the ground.
  outgoingLight += diffuseColor.rgb * bLine * exp(-air * 2.4) * smoothstep(0.86, 1.03, away) * (0.4 + 1.8 * uGlowK);
  outgoingLight += uHaze * smoothstep(0.1, 1.7, air) * 0.2 * (0.6 + 0.8 * big) * exp(-air * 0.22);
  #ifdef RICH
  vec3 here = vec3(vAt.x, 0.0, vAt.y), look = normalize(vec3(cameraPosition.x, cameraPosition.y - floorY, cameraPosition.z) - here);
  // Every grain of the asphalt would throw its own spark: what is only damp mirrors as one soft sheet.
  vec2 lean = tilt * mix(0.16, 1.0, water); vec3 up = normalize(vec3(-lean.x, 1.0, -lean.y)), back = reflect(-look, up);
  float fres = 0.09 + 0.91 * pow(1.0 - max(dot(up, look), 0.0), 5.0), shine = mix(0.05 + 0.3 * damp, 1.0, water) * (1.0 - 0.45 * steel) * (1.0 - 0.6 * seam);
  vec3 lamps = vec3(0.0), lit = vec3(0.0);
  for (int i = 0; i < ${SIGNS}; i++) {
    if (float(i) >= uSignOn) break;
    vec4 s = uSignAt[i]; vec2 d = s.xy - vAt; float far = dot(d, d);
    lit += bLine * max(dot(up, normalize(vec3(d.x, 1.3, d.y))), 0.0) / (0.5 + far * 1.15);
    // How close the mirrored line of sight passes by the sign, and at what height.
    float go = max(dot(d, back.xz) / max(dot(back.xz, back.xz), 0.0001), 0.0), off = length(back.xz * go - d), y = back.y * go;
    float wide = mix(0.62, 0.17, water) + go * mix(0.05, 0.012, water);
    lamps += bLine * exp(-off * off / (wide * wide)) * smoothstep(s.z - wide, s.z + wide, y) * smoothstep(s.w + wide, s.w - wide, y) * 0.24 / wide;
  }
  // What is out of the picture is not out of the puddles.
  lamps += town(back, mix(0.045, 0.006, water)) * 0.8;
  float show = (0.3 + 0.7 * uGlowK) * (1.0 - 0.35 * uCalm);
  outgoingLight += diffuseColor.rgb * lit / (1.0 + 0.35 * max(lit.r, max(lit.g, lit.b))) * 2.0 * show + (lamps * (0.4 + 1.6 * fres) * 0.85 + uHaze * fres * 1.5) * shine * show * exp(-max(air - 1.6, 0.0) * 0.4);
  #endif
}`;

/** Makes a street out of the floor's own material. Plain presets get the same street without water: colours only, one cheap step a layer. */
export function pave(m: MeshStandardMaterial | MeshLambertMaterial, board: Board, kit: Kit): void {
  const { plan, shelf, uniforms } = kit;
  const drop = board.floor!.drop;
  const rich = plan.tex > 0;
  if (!plan.props) lightStreet([], [], 0, 0);
  const steel = plan.tex ? shelf.set('titanium', plan.tex) : null;
  m.color = new Color(board.floor!.tint).multiplyScalar(board.floor!.gain ?? 1);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uHaze: { value: new Color(board.haze) }, uExtent: uniforms.uExtent, uFlow: uniforms.uFlow, bLine: uniforms.bLine }, light);
    if (steel) Object.assign(s.uniforms, { tSteel: { value: steel.albedo }, tSteelR: { value: steel.arm } }, street);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${rich ? '#define RICH' : `#define NOISE1(p) ${plan.detail ? 'aNoise(p)' : '0.5'}`}\n${HEAD}`)
      .replace('#include <map_fragment>', LAYERS)
      .replace('#include <opaque_fragment>', `${GLOW}\n#include <opaque_fragment>`);
    if (!rich) return;
    s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = steel * 0.85 * (1.0 - water);')
      .replace(
        '#include <normal_fragment_maps>',
        `vec2 ax = dFdx(vAt), ay = dFdy(vAt); float hx = dFdx(high), hy = dFdy(high), det = ax.x * ay.y - ax.y * ay.x;
        vec2 tilt = clamp(vec2(hx * ay.y - hy * ax.y, hy * ax.x - hx * ay.x) / (abs(det) > 1e-9 ? det : 1e-9), -0.35, 0.35) * smoothstep(0.05, 0.012, px);
        // A breath of wind on the water, and the rings of what drips into it.
        vec2 w = vAt * 2.3 + vec2(uFlow * 0.22, -uFlow * 0.13); float n = aNoise(w);
        vec2 stir = vec2(n - aNoise(w + vec2(0.2, 0.0)), n - aNoise(w + vec2(0.0, 0.2))) * 0.05${plan.waves ? ' + drip(vAt) * 0.07 * (1.0 - 0.7 * uCalm)' : ''};
        tilt = mix(tilt, stir, clamp(water * 4.0, 0.0, 1.0));
        normal = normalize(mat3(viewMatrix) * vec3(-tilt.x, 1.0, -tilt.y));`,
      )
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 1.0 - 0.7 * seam; reflectedLight.indirectSpecular *= (1.0 - 0.8 * seam) * (1.0 + 1.4 * water);')
      .replace('floorY', (-drop).toFixed(3));
  };
  m.customProgramCacheKey = () => `alley-${rich}-${plan.detail > 0}-${plan.waves > 0}`;
}
