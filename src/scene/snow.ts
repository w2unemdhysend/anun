import type { Vector3 } from 'three';
import type { Living, Yard } from './diorama';
import { ground, type Oval, type Shader } from './furniture';
import { light } from './light';
import { rimOf } from './outline';
import { bank, painted, rise, shoreOf } from './shore';
import { Storm } from './storm';
import { FINGER, Tread } from './tread';
import { asVector, laid, regionOf, smooth, weave, weaveMap, weaving } from './weave';

/**
 * Snow on the stones around the frosted table. How thick it lies is one map; the height of every stone is taken away from
 * it, so thin snow stays in the joints first and thick snow swallows them, and there is no edge that had to be drawn.
 */

/** Farther away from the foot of a crystal than this, nothing is said about it. */
const FOOT = 3;
/** How high the drift rises towards the painted village. */
const BANK = 0.72;
/** The snow of the painted hills, from its shade to its light. */
const TONES = ['#4a70a2', '#6890be', '#8fb1d6', '#b6cee8', '#dce9f7'] as const;
const DRIFTS = '0.42 + (texture2D(tWeave, p * vec2(0.045, 0.1)).b - 0.42) * 0.9 + (texture2D(tWeave, p * 0.3).b - 0.4) * 0.22 + 0.22 * vRise';

/** How thick the snow lies at a place, 0 to 1, and how near the foot of a crystal is. */
export function coverOf(oval: Oval, wide: number, feet: readonly Vector3[]): (x: number, z: number) => readonly [thick: number, foot: number] {
  const { high } = weave();
  const [w, d] = [oval.x + wide, oval.z + wide];
  return (x, z) => {
    const out = Math.max(0, (rimOf(oval.form ?? 'oval', x / w, z / d) - 1) * Math.min(w, d));
    const near = feet.reduce((least, p) => Math.min(least, Math.hypot(x - p.x, z - p.z)), FOOT);
    // Drifts are long, lie across the wind and are soft: their grain comes later, on the graphics card.
    const [u, v] = [(x + z * 0.4) / 27 + 0.31, (z - x * 0.4) / 13 + 0.62];
    const drift = smooth(0.32, 0.66, (high(u + 0.014, v) + high(u - 0.014, v) + high(u, v + 0.02) + high(u, v - 0.02)) / 4);
    const all = 0.08 + 0.8 * drift + 0.95 * Math.exp(-((out / 1.5) ** 2)) + 0.95 * (1 - smooth(1.1, 2.7, near)) + 0.35 * smooth(4, 8, out);
    return [1 - Math.exp(-all * 1.35), 1 - near / FOOT];
  };
}

/** Lays the snow over the plain stone. */
function cover(s: Shader, own: Record<string, { value: unknown }>, plain: boolean, marks: boolean, banked: boolean): void {
  Object.assign(s.uniforms, own);
  s.fragmentShader = s.fragmentShader.replace(
    'void main() {',
    /* glsl */ `uniform sampler2D tLay, tWeave${marks ? ', tTread' : ''}; uniform vec4 uBed; uniform float uTile, uDrop, uCalm;
    void main() { vec2 spot = (vAt - uBed.xy) / uBed.zw * 0.5 + 0.5; vec4 lay = texture2D(tLay, spot);`,
  );
  if (plain) {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38, 0.5, 0.68), smoothstep(0.2, 0.75, lay.r));');
    return;
  }
  s.fragmentShader = s.fragmentShader
    .replace(
      '#include <map_fragment>',
      /* glsl */ `#include <map_fragment>
      vec4 mark = ${marks ? 'texture2D(tTread, spot) * vec4(1.35, 1.0, 1.0, 1.0)' : 'vec4(0.0)'}, grain = texture2D(tWeave, vAt * 0.8), swept = texture2D(tWeave, vec2(vAt.x + vAt.y * 0.4, vAt.y - vAt.x * 0.4) * vec2(0.09, 0.26));
      mark.r = min(mark.r, 1.0);
      // A stone is a little higher in its middle, and the joints between them are deep.
      float stone = (textureLod(aoMap, vAt / uTile, 4.4).r - 0.8) * 0.55, joint = 1.0 - texture2D(aoMap, vAoMapUv).r;
      float deep = lay.r + (swept.b - 0.45) * 0.24 + (grain.b - 0.45) * 0.14 + joint * 0.24 - stone - mark.r * 0.3 + mark.g * 0.4;
      float snow = smoothstep(0.2, 0.5, deep), dust = smoothstep(0.0, 0.4, deep) * 0.4;
      // Pressed snow is bluer than what lies loose.
      vec3 loose = mix(vec3(0.16, 0.26, 0.44), vec3(0.35, 0.47, 0.65), clamp(swept.b * 0.7 + grain.b * 0.35 + 0.1, 0.0, 1.0)) * mix(vec3(1.0), vec3(0.42, 0.58, 0.86), mark.r) * (1.0 + 0.35 * mark.g);
      diffuseColor.rgb = mix(diffuseColor.rgb * 0.5, loose, max(snow, dust));`,
    )
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.92, max(snow, dust));')
    .replace(
      '#include <normal_fragment_maps>',
      /* glsl */ `#include <normal_fragment_maps>
      mat3 eye3 = mat3(viewMatrix); vec3 up = normalize(vNormal);
      vec2 lean = (lay.ba - 0.5) * 1.5 + (swept.rg - 0.5) * 0.42 + (grain.rg - 0.5) * 0.3 + mark.ba * 1.5;
      normal = normalize(mix(normal, up - eye3 * vec3(lean.x, 0.0, lean.y), snow));
      float relief = dot(normal - up, eye3 * vec3(-0.363, 0.888, 0.283));`,
    )
    .replace(
      '#include <aomap_fragment>',
      /* glsl */ `
      float shut = mix(texture2D(aoMap, vAoMapUv).r, 1.0, snow); reflectedLight.indirectDiffuse *= shut; reflectedLight.indirectSpecular *= shut * (1.0 - 0.8 * snow);
      // Light goes a little way into snow: its shades are blue and never black.
      reflectedLight.directDiffuse *= mix(vec3(1.0), mix(vec3(0.42, 0.6, 0.95), vec3(1.25, 1.18, 1.08), smoothstep(-0.2, 0.2, relief)), snow);`,
    )
    .replace(
      '#include <opaque_fragment>',
      /* glsl */ `{
        float near = (1.0 - lay.g) * ${FOOT.toFixed(1)};
        // The light inside the crystals and the colour in play seep into the snow around them.
        outgoingLight += bLine * snow * uGlowK * (0.16 * exp(-near * near * 0.5) + 0.05 * pool);
        // Single flakes catch the light, one after another.
        vec2 cell = floor(vAt * 21.0); float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453), k = fract(h * 57.3);
        float spark = step(0.982, h) * pow(max(sin(k * 6.2832 + uFlow * 0.55 + dot(cameraPosition.xz, vec2(3.0, 5.0)) + dot(cell, vec2(0.37, 0.61))), 0.0), 14.0);
        outgoingLight += vec3(0.85, 0.94, 1.0) * spark * smoothstep(0.5, 0.1, length(fract(vAt * 21.0) - 0.5)) * snow * pool * (0.75 - 0.35 * uCalm);
      }
      #include <opaque_fragment>`,
    );
  if (banked) painted(s, TONES, DRIFTS);
}

/** Snow on the stones around the table, for a board whose floor asks for it. */
export function* snow({ board, oval, kit, feet }: Yard): Generator<void, Living> {
  const { plan, uniforms } = kit;
  const floor = board.floor!;
  const plain = !plan.tex;
  const lively = plan.waves > 0;
  const table: Oval = { ...oval, form: board.form };
  yield* weaving();
  const thick = coverOf(table, board.rail.wide, feet);
  const shore = plan.scenery ? shoreOf(oval, feet) : null;
  const region = regionOf(oval);
  const cols = [160, 224, 288][plan.detail]!;
  const rows = Math.round((cols * region.d) / region.w);
  // First how thick it lies, one cell more on every side, then how that leans.
  const [dx, dz] = [(2 * region.w) / cols, (2 * region.d) / rows];
  const wide = cols + 2;
  const lies = new Float32Array(wide * (rows + 2));
  const foot = new Float32Array(lies.length);
  for (let j = 0, n = 0; j < rows + 2; j++) {
    if (j % 32 === 0) yield;
    for (let i = 0; i < wide; i++, n++) {
      const [x, z] = [region.x - region.w + (i - 0.5) * dx, region.z - region.d + (j - 0.5) * dz];
      const [much, near] = thick(x, z);
      lies[n] = shore ? Math.max(much, smooth(0.05, 0.5, rise(shore, x, z))) : much;
      foot[n] = near;
    }
  }
  const map = yield* laid(region, cols, rows, (x, z) => {
    const n = Math.round((z - region.z + region.d) / dz + 0.5) * wide + Math.round((x - region.x + region.w) / dx + 0.5);
    return [lies[n]!, foot[n]!, 0.5 + (lies[n + 1]! - lies[n - 1]!) / (4 * dx), 0.5 + (lies[n + wide]! - lies[n - wide]!) / (4 * dz)];
  });
  yield;
  const noise = weaveMap();
  const tread = lively ? new Tread(region, plan.waves, uniforms.uExtent!, noise) : null;
  const storm = plan.detail && plan.props ? new Storm(region, floor.drop, { sheets: lively ? 2 : 1, flakes: lively ? 90 : 40, puffs: lively, square: !!shore }, noise, uniforms.uExtent!) : null;
  const own = {
    tLay: { value: map },
    tWeave: { value: noise },
    ...(tread && { tTread: tread.map }),
    uBed: { value: asVector(region) },
    uTile: { value: floor.tile },
    uDrop: { value: floor.drop },
    uCalm: light.uCalm,
  };
  const mesh = ground(board, kit, { shape: shore ? bank(shore, BANK) : undefined, paint: (s) => cover(s, own, plain, lively, !!shore), key: shore ? 'bank' : 'flat' })!;
  let pulse = 0;
  return {
    meshes: [mesh, ...(storm?.meshes ?? [])],
    update(dt) {
      storm?.update(dt, light.uCalm.value > 0.5);
      tread?.update(dt);
      // A strong card has landed: the blow goes through the table and sweeps the loose snow away from it.
      const now = uniforms.uPulse!.value as number;
      if (tread && now > pulse + 0.25) {
        tread.blow(Math.min(1, now));
        for (let i = 0; i < 22; i++) {
          const a = (i / 22) * Math.PI * 2;
          const [x, z] = [Math.cos(a), Math.sin(a)];
          storm?.puff({ x: x * (oval.x + 1.5), y: -floor.drop, z: z * (oval.z + 1.5) }, 3, { x: x * 2.2, z: z * 2.2 }, 0.8);
        }
      }
      pulse = now;
    },
    flow: tread ? (renderer) => tread.flow(renderer) : undefined,
    press: tread
      ? (from, to) => {
          tread.press(from, to);
          const long = from.distanceTo(to);
          if (!long) storm?.puff(to, 14);
          else if (long > FINGER * 0.3) storm?.puff(to, 3, { x: ((to.x - from.x) / long) * 0.8, z: ((to.z - from.z) / long) * 0.8 }, 0.7);
        }
      : undefined,
    dispose() {
      map.dispose();
      noise.dispose();
      tread?.dispose();
    },
  };
}
