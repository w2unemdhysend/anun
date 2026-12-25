import { BufferGeometry, Color, Float32BufferAttribute, InstancedMesh, LatheGeometry, MeshStandardMaterial, ShaderMaterial, Vector2, Vector3, Vector4, type Mesh, type Texture } from 'three';
import type { Living, Yard } from './diorama';
import { ground, type Oval, type Shader } from './furniture';
import { glow, many } from './lamps';
import { light } from './light';
import { rimOf } from './outline';
import { asVector, laid, regionOf, smooth, weave, weaveMap, weaving } from './weave';
import { bank, painted, rise, shoreOf } from './shore';

/**
 * A floor of old stone with clear water on it, hardly deeper than a hand. Three things lie on top of each other, and the
 * highest is what one sees: stones, sand that fills their joints and drifts over them, and water that fills what is left.
 * So the shore runs around every single stone, and no edge of it had to be drawn.
 */

/** The surface of the water. The heights of stone and sand are measured from 0 to 1, like this one. */
export const LEVEL = 0.5;
/** Rings on the water at once. */
const MARKS = 4;
/** How high the bank rises towards the painted corals. */
const BANK = 0.72;
/** Farther away from the foot of a crystal than this, nothing is said about it. */
const FOOT = 3;

type Bed = (x: number, z: number) => readonly [stone: number, sand: number, weed: number, foot: number];

/** What the ground is like at every place. `wide` is the rail, `feet` are the places of the crystals. */
export function bedOf(oval: Oval, wide: number, feet: readonly Vector3[]): Bed {
  const { high } = weave();
  const [w, d] = [oval.x + wide, oval.z + wide];
  return (x, z) => {
    const out = Math.max(0, (rimOf(oval.form ?? 'oval', x / w, z / d) - 1) * Math.min(w, d));
    const near = feet.reduce((least, p) => Math.min(least, Math.hypot(x - p.x, z - p.z)), FOOT);
    // Beside the table and around the crystals the ground lies low: there the water is one calm sheet.
    const calm = Math.max(Math.exp(-((out / 1.25) ** 2)), 1 - smooth(1.3, 2.5, near));
    const stone = 0.47 + (high(x / 23 + 0.13, z / 23 + 0.7) - 0.5) * 0.62 + (high(0.4 - z / 9.3, x / 9.3 + 0.21) - 0.5) * 0.2;
    const sand = 0.17 + 0.37 * smooth(0.4, 0.68, high(x / 14 + 0.52, z / 14 + 0.18)) + 0.12 * (1 - smooth(1.1, 2.4, near));
    const weed = smooth(0.42, 0.7, high(z / 7.7 + 0.3, 0.66 - x / 7.7));
    return [stone + (Math.min(stone, 0.33) - stone) * calm, sand + (Math.min(sand, 0.4) - sand) * calm, weed, 1 - near / FOOT];
  };
}

export interface Thing {
  x: number;
  z: number;
  turn: number;
  tilt: number;
  size: number;
  shell: boolean;
}

/** A few coins and shells, half sunk in the sand: most of them near the crystals, the rest where the sand has gathered. */
export function strew(oval: Oval, wide: number, bed: Bed, tries: number, feet: readonly Vector3[] = []): Thing[] {
  const all: Thing[] = [];
  const roll = (i: number, n: number): number => {
    const s = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  const [w, d] = [oval.x + wide, oval.z + wide];
  for (let i = 0; i < tries * 4 && all.length < tries; i++) {
    const [a, home] = [roll(i, 1) * Math.PI * 2, feet[Math.floor(roll(i, 7) * feet.length)]];
    const [x, z] = home && i % 5 < 3 ? [home.x + Math.cos(a) * (1.25 + 1.5 * roll(i, 2) ** 1.6), home.z + Math.sin(a) * (1.25 + 1.5 * roll(i, 2) ** 1.6)] : [Math.cos(a) * w * (1.1 + 0.75 * roll(i, 2)), Math.sin(a) * d * (1.1 + 0.9 * roll(i, 2))];
    const [stone, sand, , foot] = bed(x, z);
    if (sand < stone - 0.1 || foot > 1 - 1.05 / FOOT || rimOf(oval.form ?? 'oval', x / w, z / d) < 1.06) continue;
    all.push({ x, z, turn: roll(i, 3) * 6.28, tilt: 0.12 + 0.5 * roll(i, 4), size: 0.85 + 0.35 * roll(i, 5), shell: roll(i, 6) > 0.8 });
  }
  return all;
}

/** Sand at the foot of the painted corals: deep sea in the hollows, sun on the crests. */
const TONES = ['#174a55', '#226068', '#34787a', '#4f8d88', '#78a38e'] as const;
const DUNES = '0.3 + 0.13 * sin(p.x * 2.1 + p.y * 6.3 + texture2D(tWeave, p * 0.11).b * 11.0) + (texture2D(tWeave, p * 0.23).b - 0.4) * 0.55 + 0.12 * vRise';

/** Ground and water, for every shader that has to know where one ends and the other begins. `stone` is the picture whose red part is dark in the joints. */
const BED = (stone: string | null): string => /* glsl */ `
uniform sampler2D tBed, tWeave; uniform vec4 uBed; uniform float uTile;
vec4 bedAt(vec2 p) { return texture2D(tBed, (p - uBed.xy) / uBed.zw * 0.5 + 0.5); }
/* Heights of stone and sand. Every stone is a little higher in its middle, and the joints between them are deep. */
vec2 heightAt(vec4 bed, vec2 p) {
  ${stone ? `float fine = texture2D(tWeave, p * 0.31).b - 0.5; return bed.rg + vec2((textureLod(${stone}, p / uTile, 4.4).r - 0.8) * 0.5 + fine * 0.12, fine * 0.08);` : 'return bed.rg;'}
}`;

/** How the water leans at a place. Without `moves` it stands still. */
const RIPPLES = (moves: boolean): string => /* glsl */ `
vec2 leanAt(vec2 p) {
  float t = ${moves ? 'uFlow' : '0.0'};
  vec2 s = (texture2D(tWeave, p * 0.17 + t * vec2(0.022, 0.013)).rg + texture2D(tWeave, vec2(p.y, -p.x) * 0.25 - t * vec2(0.015, 0.021)).rg - 1.0) * ${moves ? '0.34' : '0.12'};
  ${
    moves
      ? `// The wave that repaints the table goes on through the water, and a finger leaves rings in it.
  vec2 off = p - uOrigin; float r = length(off) + 0.001, d = r - uWave;
  s += off / r * cos(d * 4.6) * exp(-d * d * 0.7) * uPower * 0.42 * (1.0 - smoothstep(9.0, 18.0, uWave)) * (1.0 - uCalm);
  for (int i = 0; i < ${MARKS}; i++) {
    vec4 m = uMarks[i]; if (m.w <= 0.0) continue;
    off = p - m.xy; r = length(off) + 0.001; d = r - m.z * 1.5;
    s += off / r * cos(d * 9.0) * exp(-d * d * 3.5) * m.w * 0.6;
  }`
      : ''
  }
  return s;
}`;

/** Paints the bed and the water over the plain stone. */
function flood(s: Shader, own: Record<string, { value: unknown }>, plain: boolean, moves: boolean, banked: boolean): void {
  Object.assign(s.uniforms, own);
  const put = (at: string, code: string, before = false): void => {
    s.fragmentShader = s.fragmentShader.replace(at, before ? `${code}\n${at}` : `${at}\n${code}`);
  };
  put(
    'void main() {',
    /* glsl */ `
    uniform vec3 uShoal, uSand; uniform float uDrop, uWide, uCalm, uWave, uPower; uniform vec2 uOrigin; uniform vec4 uMarks[${MARKS}];
    ${BED(plain ? null : 'aoMap')}
    ${plain ? '' : RIPPLES(moves)}`,
    true,
  );
  // What lies where: `deep` is how much water stands over the ground, below 0 the ground is dry.
  const layers = /* glsl */ `
    vec4 bed = bedAt(vAt); vec2 high = heightAt(bed, vAt);
    float sandy = smoothstep(-0.02, 0.05, high.y - high.x), deep = ${LEVEL.toFixed(2)} - max(high.x, high.y);
    float water = smoothstep(0.0, 0.03, deep), damp = smoothstep(-0.13, -0.005, deep), shoal = exp(-max(deep, 0.0) * 5.0);`;
  if (plain) {
    put(
      '#include <map_fragment>',
      `${layers}
      diffuseColor.rgb = mix(diffuseColor.rgb, uSand * 0.5, sandy * 0.45) * mix(1.0, 0.7, damp);
      diffuseColor.rgb = mix(diffuseColor.rgb, uShoal * mix(0.5, 1.0, shoal), water * 0.6);`,
    );
    return;
  }
  s.fragmentShader = s.fragmentShader.replace(
    '#include <map_fragment>',
    /* glsl */ `${layers}
    vec2 lean = leanAt(vAt) * mix(0.55, 1.0, smoothstep(0.0, 0.2, deep));
    // Through the water the ground is seen a little aside of where it is.
    vec3 stone = diffuseColor.rgb * texture2D(map, vMapUv + lean * max(deep, 0.0) * 0.5).rgb;
    vec4 grit = texture2D(tWeave, vAt * 0.9);
    // Old stones are not all of one colour, and weed grows where they are sometimes wet.
    stone *= mix(vec3(0.8, 0.95, 1.05), vec3(1.5, 1.2, 0.86), smoothstep(0.3, 0.8, bed.r + (grit.b - 0.5) * 0.3));
    float weed = bed.b * smoothstep(-0.2, -0.05, deep) * smoothstep(0.2, 0.04, deep) * smoothstep(0.36, 0.62, grit.b);
    stone = mix(stone, mix(vec3(0.02, 0.07, 0.045), vec3(0.1, 0.2, 0.06), grit.b * grit.b), weed * 0.85);
    // Sand keeps the marks of the waves that laid it down.
    float marks = sin(dot(vAt, vec2(5.6, 8.4)) + grit.b * 2.6 + texture2D(tWeave, vAt * 0.12).b * 9.0);
    vec3 sand = uSand * (0.72 + 0.5 * grit.b) * (1.0 + 0.09 * marks);
    diffuseColor.rgb = mix(stone, sand, sandy);
    // Wet ground is darker, and water swallows the red first.
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.55, 0.58), damp) * mix(vec3(1.0), exp(-max(deep, 0.0) * vec3(8.0, 1.9, 1.5)) * vec3(1.05, 1.5, 1.4), water);`,
  );
  put('#include <roughnessmap_fragment>', 'roughnessFactor = mix(mix(roughnessFactor, 0.85, sandy) * mix(1.0, 0.8, damp), 0.1, water);');
  put(
    '#include <normal_fragment_maps>',
    /* glsl */ `
    mat3 eye3 = mat3(viewMatrix); vec3 up = normalize(vNormal), key = eye3 * vec3(-0.363, 0.888, 0.283);
    normal = normalize(mix(normal, up + eye3 * vec3(marks * 0.05, 0.0, marks * 0.08), max(sandy, damp * 0.3)));
    // The stones below keep their shape, although it is the water that shines.
    float relief = clamp(1.0 + 1.5 * dot(normal - up, key), 0.25, 1.8);
    normal = normalize(mix(normal, up + eye3 * vec3(lean.x, 0.0, lean.y), water));`,
  );
  s.fragmentShader = s.fragmentShader.replace(
    '#include <aomap_fragment>',
    /* glsl */ `
    float shut = mix(texture2D(aoMap, vAoMapUv).r, 1.0, sandy);
    float net = min(texture2D(tWeave, vAt * 0.33 + lean * 0.05${moves ? ' + uFlow * vec2(0.011, 0.017)' : ''}).a, texture2D(tWeave, vAt * 0.4 + 0.37${moves ? ' - uFlow * vec2(0.016, -0.009)' : ''}).a);
    vec3 lit = vec3(mix(1.0, relief, water));
    // The waves gather light into a net that wanders over the ground, sharpest where the water is thin.
    lit += vec3(0.9, 1.25, 1.1) * net * water * mix(0.7, 1.5, shoal) * (1.0 - 0.45 * uCalm);
    reflectedLight.directDiffuse *= lit; reflectedLight.indirectDiffuse *= lit * shut;
    reflectedLight.indirectSpecular *= mix(shut, 1.0, water) * (1.0 + 1.4 * water);`,
  );
  put(
    '#include <opaque_fragment>',
    /* glsl */ `
    {
      vec3 at = vec3(vAt.x, -uDrop, vAt.y), V = normalize(cameraPosition - at), N = normalize(vec3(lean.x, 1.0, lean.y)), R = reflect(-V, N);
      float mirror = (0.1 + 0.9 * pow(1.0 - max(dot(N, V), 0.0), 3.0)) * water, near = (1.0 - bed.a) * ${FOOT.toFixed(1)};
      // Light that has gone into the water comes out of it again, the colour of the sea.
      outgoingLight += uShoal * water * (1.0 - shoal) * 0.34 * pool;
      // The table stands in front of what the water mirrors: dark from below, with its rail shining along the edge.
      float r = rimOf((vAt + R.xz / max(R.y, 0.25) * (uDrop - 0.2)) / (uExtent + uWide));
      outgoingLight *= 1.0 - 0.45 * smoothstep(1.02, 0.9, r) * water;
      outgoingLight += (vec3(1.0, 0.74, 0.34) * exp(-pow((r - 0.99) * 24.0, 2.0)) * 0.9 + bLine * exp(-pow(max(r - 1.0, 0.0) * 2.6, 2.0)) * (0.25 + 0.75 * uGlowK) * 0.55) * mirror;
      // Around the foot of a crystal its light goes into the water, and a ring of foam comes and goes.
      vec4 lace = texture2D(tWeave, vAt * 0.62 + ${moves ? 'uFlow * vec2(0.006, -0.004)' : '0.0'});
      float swell = ${moves ? 'sin(uFlow * 0.7 + bed.b * 9.0) * 0.06' : '0.0'};
      float ring = exp(-pow((near - 1.62 - swell - (lace.b - 0.5) * 0.3) * 6.0, 2.0)) + 0.4 * exp(-pow((near - 2.05 + swell * 1.6 - (lace.b - 0.5) * 0.5) * 8.0, 2.0));
      outgoingLight += bLine * exp(-near * near * 0.75) * (0.1 + 0.5 * net) * (0.2 + 0.8 * uGlowK) * water;
      outgoingLight += vec3(0.62, 0.86, 0.82) * ring * smoothstep(0.25, 0.95, lace.a + lace.b * 0.5) * 0.42 * water * max(pool, 0.3);
      // Where it ends the water stands up in a thin bright line.
      outgoingLight += uShoal * exp(-pow((deep - 0.014) * 70.0, 2.0)) * smoothstep(0.35, 0.7, lace.b) * 0.55 * max(pool, 0.12);
    }`,
    true,
  );
  if (banked) painted(s, TONES, DUNES);
}

/** What the crystals leave on the water: the same stones, standing on their heads. They lie on the surface, so whatever stands in front of it covers them. */
function mirrored(shape: BufferGeometry, pieces: Parameters<typeof many>[2], own: Record<string, { value: unknown }>, stone: Texture): InstancedMesh {
  const m = new ShaderMaterial({
    ...glow,
    uniforms: { ...own, tStone: { value: stone }, ...light },
    vertexShader: /* glsl */ `
      varying vec3 vM, vN; uniform float uDrop, uFlow;
      void main() {
        vec4 w = instanceMatrix * vec4(position, 1.0); vN = mat3(instanceMatrix) * normal;
        w.y = -2.0 * uDrop - w.y; vN.y = -vN.y;
        // It sways with the ripples, more the farther it reaches down.
        float low = -uDrop - w.y; w.x += sin(low * 3.1 - uFlow * 1.3 + instanceMatrix[3].x * 5.0) * 0.045 * low;
        vM = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
        // Same place in the picture, but as near as the water there.
        vec4 f = projectionMatrix * viewMatrix * vec4(mix(cameraPosition, w.xyz, (cameraPosition.y + uDrop - 0.012) / (cameraPosition.y - w.y)), 1.0);
        gl_Position.z = f.z / f.w * gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vM, vN; uniform sampler2D tStone; uniform vec3 bLine; uniform float uDrop, uFlow, uGlowK, uCalm, uWave, uPower; uniform vec2 uOrigin; uniform vec4 uMarks[${MARKS}];
      ${BED('tStone')} ${RIPPLES(true)}
      void main() {
        vec2 p = mix(cameraPosition, vM, (cameraPosition.y + uDrop) / (cameraPosition.y - vM.y)).xz;
        vec4 bed = bedAt(p); vec2 high = heightAt(bed, p); float deep = ${LEVEL.toFixed(2)} - max(high.x, high.y), water = smoothstep(0.0, 0.05, deep);
        if (water < 0.01) discard;
        vec2 lean = leanAt(p); vec3 n = normalize(vN);
        float key = max(dot(n, normalize(vec3(-0.45, -0.6, 0.6))), 0.0), far = -uDrop - vM.y;
        // Ripples that lean away show the sky instead: the picture is broken into bands.
        float band = smoothstep(-0.16, 0.12, lean.y + lean.x * 0.4);
        vec3 c = bLine * (0.3 + 1.1 * key) * mix(0.25, 1.0, band) * exp(-far * 0.36);
        gl_FragColor = vec4(c * water * 0.8 * (0.35 + 0.65 * uGlowK) * (1.0 - 0.3 * uCalm), 0.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = many(shape, m, pieces);
  mesh.renderOrder = 3;
  return mesh;
}

/** One half of a shell, its ribs running together at the hinge. */
function shell(): BufferGeometry {
  const [pos, idx]: [number[], number[]] = [[], []];
  const [n, rows] = [18, 4];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
    const [a, r] = [((i / n) * 2 - 1) * 1.25, j / rows];
    const rib = Math.cos((i / n) * Math.PI * 2 * 7) * 0.012 * r;
    pos.push(Math.sin(a) * r * 0.17 * (1 + rib * 3), Math.sin(r * 2.5) * 0.06 + rib, Math.cos(a) * r * 0.2 - 0.08);
    if (i < n && j < rows) {
      const k = j * (n + 1) + i;
      idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Coins and shells. What lies deeper is dimmer and greener. */
function treasure(things: readonly Thing[], bed: Bed, drop: number, room: Texture | null): InstancedMesh[] {
  const coin = new LatheGeometry([[0, -0.016], [0.118, -0.016], [0.13, -0.008], [0.13, 0.008], [0.118, 0.016], [0.1, 0.016], [0.095, 0.01], [0, 0.01]].map(([x, y]) => new Vector2(x, y)), 22);
  const kinds = [
    [coin, new MeshStandardMaterial({ color: '#ffc95c', metalness: 1, roughness: 0.3, envMap: room, envMapIntensity: 1.1 })],
    [shell(), new MeshStandardMaterial({ color: '#f4d8c4', metalness: 0, roughness: 0.5, envMap: room, envMapIntensity: 0.6, side: 2 })],
  ] as const;
  return kinds.map(([g, m], k) => {
    const mine = things.filter((t) => t.shell === !!k);
    const mesh = many(g, m, mine.map((t) => ({ p: new Vector3(t.x, (k ? 0.01 : 0.018) - drop, t.z), s: t.size, turn: t.turn, tilt: k ? t.tilt * 0.4 : t.tilt })));
    mine.forEach((t, i) => {
      const [stone, sand] = bed(t.x, t.z);
      const deep = Math.max(0, LEVEL - Math.max(stone, sand));
      mesh.setColorAt(i, new Color(Math.exp(-deep * 5), Math.exp(-deep * 1.4), Math.exp(-deep * 1.2)));
    });
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    return mesh;
  }).filter((m) => m.count);
}

/** Water on the stones around the table, for a board whose floor asks for it. */
export function* shallows({ board, oval, kit, feet }: Yard): Generator<void, Living> {
  const { plan, uniforms } = kit;
  const floor = board.floor!;
  const plain = !plan.tex;
  const moves = plan.waves > 0;
  const table: Oval = { ...oval, form: board.form };
  yield* weaving();
  const bed = bedOf(table, board.rail.wide, feet);
  const shore = plan.scenery ? shoreOf(oval, feet) : null;
  const region = regionOf(oval);
  const cells = [192, 256, 320][plan.detail]!;
  // Towards the painted place the ground rises to a bank of sand.
  const map = yield* laid(region, cells, Math.round((cells * region.d) / region.w), (x, z) => {
    const [stone, sand, weed, foot] = bed(x, z);
    const up = shore ? smooth(0.05, 0.6, rise(shore, x, z)) : 0;
    return [stone, sand + (0.66 - sand) * up, weed, foot];
  });
  yield;
  const noise = weaveMap();
  const marks = Array.from({ length: MARKS }, () => new Vector4());
  const own = {
    tBed: { value: map },
    tWeave: { value: noise },
    uBed: { value: asVector(region) },
    uTile: { value: floor.tile },
    uDrop: { value: floor.drop },
    uWide: { value: board.rail.wide },
    uShoal: { value: new Color('#2fb8b0') },
    uSand: { value: new Color('#b08e54') },
    uMarks: { value: marks },
    bLine: uniforms.bLine!,
    uFlow: uniforms.uFlow!,
    uWave: uniforms.uWave!,
    uPower: uniforms.uPower!,
    uOrigin: uniforms.uOrigin!,
    uCalm: light.uCalm,
  };
  const mesh = ground(board, kit, { shape: shore ? bank(shore, BANK) : undefined, paint: (s) => flood(s, own, plain, moves, !!shore), key: `${shore ? 'bank' : 'flat'}` })!;
  const meshes: Mesh[] = [mesh];
  if (!plain && plan.props) meshes.push(...treasure(strew(table, board.rail.wide, bed, plan.props > 1 ? 34 : 18, feet), bed, floor.drop, kit.room));
  let next = 0;
  return {
    meshes,
    mirror: moves ? (shape, pieces) => [mirrored(shape, pieces, own, kit.shelf.set(floor.set, plan.tex).arm)] : undefined,
    update(dt) {
      for (const m of marks) if (m.w > 0) m.set(m.x, m.y, m.z + dt, Math.max(0, m.w - dt * 0.36));
    },
    press: moves
      ? (_, { x, z }) => {
          // A finger that is dragged leaves a ring every now and then, not one for every step.
          const last = marks[(next + MARKS - 1) % MARKS]!;
          if (last.w > 0.6 && Math.hypot(last.x - x, last.y - z) < 0.9) return;
          marks[next]!.set(x, z, 0, 1);
          next = (next + 1) % MARKS;
        }
      : undefined,
    dispose() {
      map.dispose();
      noise.dispose();
    },
  };
}
