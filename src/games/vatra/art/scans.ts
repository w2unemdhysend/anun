import { RELIEF } from '../stage/glsl-sight';
import { BufferAttribute, BufferGeometry, InstancedMesh, Matrix4, Mesh, Vector3, Vector4, type Texture } from 'three';
import type { Building } from '../rendering/scenery';
import type { Slices } from '../rendering/slices';
import type { Store } from '../rendering/store';
import { FAMILIES, modelHere, sheetOf } from './assetManifest';
import { rawModel } from './models';
import { SCANS, type Family, type ScanId } from './scanList';

/**
 * Scanned things: rocks, cliffs, roots, stumps, old barrels. Whoever wants some of them somewhere:
 *
 *   LOADERS.push(({ lands, store, grade }) => fetchScans(['cliff-blocks', 'barrel'], store, grade.detail));   behind the loading screen
 *   yield* layScans(ctx, [{ id: 'cliff-blocks', at: new Matrix4()..., zone: 0 }]);                            in a builder
 *
 * Stone takes the colour of the picture its land has for `rock`, and from near by the grain of that picture, too. Wood and things keep their own.
 */
export interface Laid {
  id: ScanId;
  /** Metres, foot at y = 0. It may be stretched a little, but not mirrored. */
  at: Matrix4;
  /** Whose light and stone it has. */
  zone: 0 | 1;
  /** Seen from above it stays, though it hides somebody. */
  stays?: boolean;
}
interface Sheet {
  albedo: Texture;
  normal?: Texture;
  orm?: Texture;
}

const VERTEX = /* glsl */ `
varying vec3 vPos, vNor;
varying vec2 vUv;
varying mat3 vTurn;
varying float vFoot, vFree;
${RELIEF}
void main() {
  // It may be stretched, so normals are turned by what is left when that is taken out twice.
  vec3 k = vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz));
  vTurn = mat3(instanceMatrix[0].xyz / k.x, instanceMatrix[1].xyz / k.y, instanceMatrix[2].xyz / k.z);
  vNor = vTurn * normal;
  vUv = uv;
  vFoot = instanceMatrix[3].y;
  vFree = smoothstep(0.8, 1.2, relief(instanceMatrix[3].xz).g);
  vec4 w = instanceMatrix * vec4(position, 1.0);
  vPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAGMENT = /* glsl */ `
varying vec3 vPos, vNor;
varying vec2 vUv;
varying mat3 vTurn;
varying float vFoot, vFree;
uniform sampler2D uScan;
#if DETAIL > 1
uniform sampler2D uScanN, uScanO;
#endif
#ifdef ROCK
uniform sampler2D uC;
#if DETAIL > 1
uniform sampler2D uN;
#endif
uniform vec3 uTint;
uniform float uScale;
#endif
/** Which grey is the middle of a sheet, and what stone looks like where no picture of it has come. */
uniform vec4 uStone;
uniform vec4 uCover;
void main() {
  #ifndef STAYS
  if (bitten(vPos, broken(vPos, vFoot, mix(HOUSE_REACH, FREE_REACH, vFree)))) discard;
  #endif
  #ifdef HOLLOW
  if (!gl_FrontFacing && uIso > 0.5) {
    gl_FragColor = done(night(vPos));
    return;
  }
  #endif
  vec3 G = normalize(vNor), N = G;
  if (!gl_FrontFacing) { G = -G; N = -N; }
  vec3 alb = texture2D(uScan, vUv).rgb;
  float rough = 0.85, metal = 0.0, ao = 1.0;
  #if DETAIL > 1
  vec3 fine = texture2D(uScanN, vUv).xyz * 2.0 - 1.0, orm = texture2D(uScanO, vUv).rgb;
  if (dot(fine, fine) > 0.2) N = normalize(vTurn * fine) * (gl_FrontFacing ? 1.0 : -1.0);
  ao = orm.r;
  rough = orm.g;
  metal = orm.b;
  #endif
  #ifdef STONY
  alb /= uStone.w;
  #ifdef ROCK
  // The whole picture seen as one dot is the colour of this land.
  vec3 mean = textureLod(uC, vec2(0.5), 12.0).rgb;
  #if DETAIL > 1
  float close = smoothstep(26.0, 5.0, length(vPos - uEye));
  if (close > 0.01) {
    Face a, b;
    faces(vPos, N, a, b);
    a.uv *= uScale; a.dx *= uScale; a.dy *= uScale;
    b.uv *= uScale; b.dx *= uScale; b.dy *= uScale;
    vec3 c = textureGrad(uC, a.uv, a.dx, a.dy).rgb * a.w;
    vec4 n = textureGrad(uN, a.uv, a.dx, a.dy);
    vec3 push = bent(a, n.xy * 2.0 - 1.0);
    vec2 more = n.zw * a.w;
    if (b.w > 0.0) {
      c += textureGrad(uC, b.uv, b.dx, b.dy).rgb * b.w;
      n = textureGrad(uN, b.uv, b.dx, b.dy);
      push += bent(b, n.xy * 2.0 - 1.0);
      more += n.zw * b.w;
    }
    N = normalize(N + push * 0.62 * close);
    mean = mix(mean, c, 0.62 * close);
    rough = mix(rough, more.x, 0.6 * close);
    ao *= mix(1.0, more.y, 0.6 * close);
  }
  #endif
  alb *= mean * uTint;
  #else
  alb *= uStone.rgb;
  #endif
  #endif
  float broad = noise(vPos * 0.23) * 0.6 + noise(vPos * 0.71) * 0.4;
  alb *= 0.8 + 0.4 * broad;
  // It stands in the ground, not on it: dark and damp at the foot.
  float foot = exp(-max(vPos.y - vFoot, 0.0) * 5.0);
  ao *= 1.0 - 0.4 * foot;
  alb *= 1.0 - 0.3 * foot;
  #if DETAIL > 1
  N = grained(N, vPos, G, 0.6, rough);
  #endif
  if (uCover.w > 0.0) {
    // Moss, snow or sand on what looks up, thin where the scan stands out.
    float speck = noise(vPos * 2.3), lay = uCover.w * smoothstep(0.42, 0.86, G.y * 0.45 + N.y * 0.5 + (speck - 0.5) * 0.35);
    float tuft = mix(0.8, 0.22, smoothstep(0.08, 0.24, uCover.g));
    alb = mix(alb, uCover.rgb * (1.0 - 0.5 * tuft + tuft * noise(vPos * 13.0)), lay * 0.9);
    rough = mix(rough, 0.92, lay);
    metal *= 1.0 - lay;
    N = normalize(mix(N, G, lay * 0.4));
  }
  gl_FragColor = done(fogged(shade(surface(alb, rough, metal, ao), vPos, N, G), vPos));
}`;

type Level = { position: BufferAttribute; normal: BufferAttribute; uv: BufferAttribute; index: BufferAttribute; tall: number };
const shapes = new Map<ScanId, Level[]>();
/** The sheets lie on the card of one stage, so they go with it. */
const sheets = new WeakMap<Store, Map<Family, Sheet>>();
let latest: Store | null = null;

async function shape(id: ScanId): Promise<void> {
  if (shapes.has(id)) return;
  const root = await rawModel(id);
  if (!root) return;
  const out: Level[] = [];
  for (let l = 0; l < 3; l++) {
    const m = root.getObjectByName(`lod${l}`);
    const g = m instanceof Mesh ? (m.geometry as BufferGeometry) : null;
    if (!g?.index) continue;
    g.computeBoundingBox();
    out.push({ position: g.getAttribute('position') as BufferAttribute, normal: g.getAttribute('normal') as BufferAttribute, uv: g.getAttribute('uv') as BufferAttribute, index: g.index, tall: g.boundingBox!.max.y });
  }
  if (out.length) shapes.set(id, out);
}
async function sheet(family: Family, store: Store, detail: number, small: boolean): Promise<void> {
  const mine = sheets.get(store) ?? new Map<Family, Sheet>();
  sheets.set(store, mine);
  if (mine.has(family)) return;
  const files = sheetOf(family, detail);
  if (!files?.albedo) return;
  await store.once(`scans:${family}`, async () => {
    const got = await Promise.all((['albedo', 'normal', 'orm'] as const).map(async (kind) => (files[kind] ? ([kind, await store.picture(`${import.meta.env.BASE_URL}textures/vatra/${files[kind]}`, kind === 'albedo', small ? { size: 1024 } : {})] as const) : null)));
    for (const q of got) if (q) q[1].anisotropy = 4;
    mine.set(family, Object.fromEntries(got.filter((q) => q !== null)) as unknown as Sheet);
  });
}
/** Fetches models and their sheets. Whatever does not come is simply not laid. */
export async function fetchScans(ids: Iterable<ScanId>, store: Store, detail: number, small = false): Promise<void> {
  latest = store;
  const list = [...new Set(ids)].filter((id) => modelHere(id));
  const families = new Set(list.map((id) => SCANS[id].family));
  await Promise.allSettled([...list.map((id) => shape(id)), ...[...families].map((f) => sheet(f, store, detail, small))]);
}
/** Whether it can be laid right now. */
export const scanReady = (id: ScanId): boolean => shapes.has(id) && !!latest && !!sheets.get(latest)?.has(SCANS[id].family);

/** Metres from the hero, for something one metre high, at which the second and the third level begin. */
const REACH = [8, 24] as const;

/** Sets scans down. Returns how many of them there were pictures and shapes for. `fine`: the first level that is used, 0 to 2. */
export function* layScans(ctx: Building, all: readonly Laid[], o: { casts?: boolean; fine?: number } = {}): Slices<number> {
  const groups = new Map<string, Laid[]>();
  for (const q of all) if (scanReady(q.id)) {
    const key = `${q.id} ${q.zone} ${q.stays ? 1 : 0}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(q);
  }
  const paints = new Map<string, ReturnType<Building['lit']>>();
  const [scale, spot] = [new Vector3(), new Vector3()];
  let n = 0;
  for (const list of groups.values()) {
    const { id, zone, stays } = list[0]!;
    const { family } = SCANS[id];
    const levels = shapes.get(id)!.slice(Math.max(o.fine ?? 0, ctx.grade.fine === 2 ? 0 : 1));
    const pictures = sheets.get(latest!)!.get(family)!;
    const { grey } = FAMILIES[family];
    const key = `${family} ${zone} ${stays ? 1 : 0}`;
    let paint = paints.get(key);
    if (!paint) {
      const look = ctx.look(zone);
      const rock = grey ? ctx.maps('rock', zone) : null;
      const here = !!rock?.maps?.uC && (ctx.grade.detail < 2 || !!rock.maps.uN);
      paint = ctx.lit({ vertex: VERTEX, fragment: FRAGMENT }, {
        uScan: { value: pictures.albedo }, uScanN: { value: pictures.normal ?? null }, uScanO: { value: pictures.orm ?? null },
        uC: { value: rock?.maps?.uC ?? null }, uN: { value: rock?.maps?.uN ?? null }, uTint: { value: new Vector3(...(rock?.skin.tint ?? [1, 1, 1])) }, uScale: { value: 1 / (rock?.skin.metres ?? 4) },
        uStone: { value: new Vector4(...look.rock, grey ?? 1) }, uCover: { value: new Vector4(...look.cover.hue, look.cover.much) },
      }, [...(grey ? ['STONY'] : []), ...(here ? ['ROCK'] : []), stays ? 'STAYS' : 'HOLLOW']);
      paints.set(key, paint);
    }
    const spots = list.map((q) => {
      spot.setFromMatrixPosition(q.at);
      scale.setFromMatrixScale(q.at);
      const size = SCANS[id].size;
      return { at: q.at, x: spot.x, z: spot.z, big: Math.max(size[0] * scale.x, size[1] * scale.y, size[2] * scale.z) };
    });
    const meshes = levels.map((level) => {
      const g = ctx.own(new BufferGeometry());
      for (const name of ['position', 'normal', 'uv'] as const) g.setAttribute(name, new BufferAttribute(level[name].array, level[name].itemSize, level[name].normalized));
      g.setIndex(new BufferAttribute(level.index.array, 1));
      const mesh = ctx.own(new InstancedMesh(g, paint, list.length));
      mesh.count = 0;
      return { mesh, shade: ctx.add(mesh, { casts: o.casts ?? true, zone }) as InstancedMesh | null };
    });
    ctx.near((x, z) => {
      const count = meshes.map(() => 0);
      for (const q of spots) {
        const far = Math.hypot(q.x - x, q.z - z) / Math.max(q.big, 0.25);
        const l = Math.min(far > REACH[1] ? 2 : far > REACH[0] ? 1 : 0, meshes.length - 1);
        meshes[l]!.mesh.setMatrixAt(count[l]!++, q.at);
      }
      meshes.forEach(({ mesh, shade }, l) => {
        mesh.count = count[l]!;
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (shade) {
          shade.count = mesh.count;
          shade.visible = mesh.visible;
        }
      });
    });
    n += list.length;
    yield;
  }
  return n;
}
