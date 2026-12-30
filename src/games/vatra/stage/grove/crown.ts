/** Crowns come as lists of leaves (scripts/vatra/grove-bake.js, twenty bytes for each) and are given their shape here. */
export interface CrownInfo {
  /** How many leaves each level has: near, further away, far. */
  n: number[];
  lo: number[];
  hi: number[];
  /** The longest leaf and half of the widest one, in metres. */
  long: number;
  wide: number;
}
/** Corners of a plant, packed: how = flutter, chance, what it is (0 bark, 1 a picture of leaves, 2 a shaped leaf), light that comes in. */
export interface Corners {
  position: Float32Array;
  normal: Int8Array;
  uv: Float32Array;
  how: Uint8Array;
  tint: Uint8Array;
  index: Uint32Array;
}
const FIELDS = 20;
/** fold: a leaf with a rib, its halves rise beside it. bow: a twig that hangs down at its end. flat: two triangles, for far away. */
export type Cut = 'fold' | 'bow' | 'flat';
/** The part of a quarter of the picture that a leaf fills. */
const [IN, OUT] = [0.0025, 0.4975];

const { abs, cos, sin, sqrt, round, max, min } = Math;
const CORNERS: Readonly<Record<Cut, readonly (readonly [side: number, along: number])[]>> = {
  fold: [[-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]],
  bow: [[-1, 0], [1, 0], [-1, 0.5], [1, 0.5], [-1, 1], [1, 1]],
  flat: [[-1, 0], [1, 0], [-1, 1], [1, 1]],
};
const FACES: Readonly<Record<Cut, readonly number[]>> = {
  fold: [0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4],
  bow: [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4],
  flat: [0, 1, 2, 1, 3, 2],
};

/** One level of a crown. `bytes` holds all of them, one field after the other. */
export function crown(bytes: Uint8Array, info: CrownInfo, level: number, cut: Cut): Corners {
  const total = info.n.reduce((a, b) => a + b, 0);
  if (bytes.length !== total * FIELDS) throw new Error('a crown of another length than its list says');
  const from = info.n.slice(0, level).reduce((a, b) => a + b, 0);
  const n = info.n[level]!;
  const [corners, faces] = [CORNERS[cut], FACES[cut]];
  const per = corners.length;
  const out: Corners = { position: new Float32Array(n * per * 3), normal: new Int8Array(n * per * 4), uv: new Float32Array(n * per * 2), how: new Uint8Array(n * per * 4), tint: new Uint8Array(n * per * 4), index: new Uint32Array(n * faces.length) };
  const { lo, hi, long, wide } = info;
  const f = (k: number, i: number): number => bytes[k * total + i]!;
  let [v, t] = [0, 0];
  for (let i = from; i < from + n; i++) {
    const [bx, by, bz] = [0, 1, 2].map((s) => lo[s]! + ((f(s * 2, i) * 256 + f(s * 2 + 1, i)) / 65535) * (hi[s]! - lo[s]!)) as [number, number, number];
    // The way it grows, and its side turned around that.
    let [ax, az] = [f(6, i) / 127.5 - 1, f(7, i) / 127.5 - 1];
    let ay = 1 - abs(ax) - abs(az);
    if (ay < 0) [ax, az] = [(1 - abs(az)) * (ax < 0 ? -1 : 1), (1 - abs(ax)) * (az < 0 ? -1 : 1)];
    let l = sqrt(ax * ax + ay * ay + az * az) || 1;
    ax /= l;
    ay /= l;
    az /= l;
    let [rx, ry, rz] = abs(ay) < 0.9 ? [-az, 0, ax] : [0, az, -ay];
    l = sqrt(rx * rx + ry * ry + rz * rz) || 1;
    rx /= l;
    ry /= l;
    rz /= l;
    const [tx, ty, tz] = [ay * rz - az * ry, az * rx - ax * rz, ax * ry - ay * rx];
    const a = (f(9, i) / 255) * Math.PI * 2;
    const [ca, sa] = [cos(a), sin(a)];
    const [sx, sy, sz] = [rx * ca + tx * sa, ry * ca + ty * sa, rz * ca + tz * sa];
    let [gx, gy, gz] = [sy * az - sz * ay, sz * ax - sx * az, sx * ay - sy * ax];
    // The light of a crown: the way out of it, as it was baked.
    let [nx, nz] = [f(11, i) / 127.5 - 1, f(12, i) / 127.5 - 1];
    let ny = 1 - abs(nx) - abs(nz);
    if (ny < 0) [nx, nz] = [(1 - abs(nz)) * (nx < 0 ? -1 : 1), (1 - abs(nx)) * (nz < 0 ? -1 : 1)];
    l = sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    if (gx * nx + gy * ny + gz * nz < 0) [gx, gy, gz] = [-gx, -gy, -gz];
    const [length, half] = [(f(8, i) / 255) * long, (f(10, i) / 255) * wide];
    const chance = f(18, i);
    const cell = f(19, i);
    const [u0, v0] = [(cell & 1) * 0.5, ((cell >> 1) & 1) * 0.5];
    const down = (cell & 4) !== 0;
    const sag = cut === 'bow' ? 0.1 + (chance / 255) * 0.16 : 0;
    const lift = cut === 'fold' ? 0.24 + (chance / 255) * 0.3 : 0;
    const base = v;
    for (const [side, along] of corners) {
      const o = v * 3;
      // Halves rise towards the light; a twig gives way to its own weight.
      const up = lift * half * abs(side) - (cut === 'fold' ? along * along * length * 0.1 : 0);
      const fall = sag * length * along * along;
      out.position[o] = bx + ax * length * along + sx * half * side + gx * up;
      out.position[o + 1] = by + ay * length * along + sy * half * side + gy * up - fall;
      out.position[o + 2] = bz + az * length * along + sz * half * side + gz * up;
      const [qx, qy, qz] = [nx - sx * side * lift * 0.9 + ax * along * 0.15, ny - sy * side * lift * 0.9 + ay * along * 0.15, nz - sz * side * lift * 0.9 + az * along * 0.15];
      const m = 127 / (sqrt(qx * qx + qy * qy + qz * qz) || 1);
      out.normal.set([round(qx * m), round(qy * m), round(qz * m), 0], v * 4);
      out.uv[v * 2] = u0 + (side + 1) * 0.5 * (OUT - IN) + IN;
      out.uv[v * 2 + 1] = v0 + (down ? 1 - along : along) * (OUT - IN) + IN;
      out.how.set([min(255, max(40, f(17, i)) * (0.35 + 0.65 * along)), chance, 128, f(16, i)], v * 4);
      out.tint.set([f(13, i), f(14, i), f(15, i), 255], v * 4);
      v++;
    }
    for (const q of faces) out.index[t++] = base + q;
  }
  return out;
}

/** The wood of a model and its crown as one. */
export function joined(list: readonly Corners[]): Corners {
  if (list.length === 1) return list[0]!;
  const count = (k: keyof Corners): number => list.reduce((s, q) => s + q[k].length, 0);
  const out: Corners = { position: new Float32Array(count('position')), normal: new Int8Array(count('normal')), uv: new Float32Array(count('uv')), how: new Uint8Array(count('how')), tint: new Uint8Array(count('tint')), index: new Uint32Array(count('index')) };
  const at = { position: 0, normal: 0, uv: 0, how: 0, tint: 0, index: 0 };
  for (const q of list) {
    const base = at.position / 3;
    for (let i = 0; i < q.index.length; i++) out.index[at.index + i] = q.index[i]! + base;
    at.index += q.index.length;
    for (const k of ['position', 'normal', 'uv', 'how', 'tint'] as const) {
      out[k].set(q[k], at[k]);
      at[k] += q[k].length;
    }
  }
  return out;
}

/** What a cut face is, between bark and leaves. */
const FACE = 20;
/** Closes what a level cut across gapes with: a flat face with rings on every stem that goes through `y`. */
export function sawn(c: Corners, y: number, wood: readonly [number, number, number] | null): Corners {
  const P = c.position;
  const at: number[] = [];
  const names = new Map<string, number>();
  const sides: [number, number][] = [];
  const kin: number[] = [];
  const find = (a: number): number => {
    while (kin[a] !== a) a = kin[a] = kin[kin[a]!]!;
    return a;
  };
  const tint = [0, 0, 0];
  let seen = 0;
  for (let f = 0; f < c.index.length; f += 3) {
    const v = [c.index[f]!, c.index[f + 1]!, c.index[f + 2]!];
    if (c.how[v[0]! * 4 + 2] === 128) continue;
    const up = v.map((q) => P[q * 3 + 1]! > y);
    if (up[0] === up[1] && up[1] === up[2]) continue;
    const ends: number[] = [];
    for (let e = 0; e < 3; e++) {
      const [a, b] = [v[e]!, v[(e + 1) % 3]!];
      if (up[e] === up[(e + 1) % 3]) continue;
      const t = (y - P[a * 3 + 1]!) / (P[b * 3 + 1]! - P[a * 3 + 1]!);
      const [x, z] = [P[a * 3]! + (P[b * 3]! - P[a * 3]!) * t, P[a * 3 + 2]! + (P[b * 3 + 2]! - P[a * 3 + 2]!) * t];
      const key = `${round(x * 2000)} ${round(z * 2000)}`;
      let n = names.get(key);
      if (n === undefined) {
        names.set(key, (n = kin.length));
        kin.push(n);
        at.push(x, z);
      }
      ends.push(n);
    }
    if (ends[0] === ends[1]) continue;
    for (let k = 0; k < 3; k++) tint[k]! += c.tint[v[0]! * 4 + k]!;
    seen++;
    sides.push([ends[0]!, ends[1]!]);
    kin[find(ends[0]!)] = find(ends[1]!);
  }
  if (!sides.length) return c;
  const rings = new Map<number, { x: number; z: number; n: number; of: [number, number][] }>();
  const met = new Uint8Array(kin.length);
  for (const q of sides) {
    const r = find(q[0]);
    let ring = rings.get(r);
    if (!ring) rings.set(r, (ring = { x: 0, z: 0, n: 0, of: [] }));
    ring.of.push(q);
    for (const e of q) {
      met[e]!++;
      ring.x += at[e * 2]!;
      ring.z += at[e * 2 + 1]!;
      ring.n++;
    }
  }
  const hue = wood ?? (tint.map((t) => min(1, (t / seen / 255) * 1.35)) as [number, number, number]);
  const [pos, uv, index]: number[][] = [[], [], []];
  const base = P.length / 3;
  for (const ring of rings.values()) {
    // A leaf has no inside.
    if (ring.of.length < 3 || ring.of.some(([a, b]) => met[a]! < 2 || met[b]! < 2)) continue;
    const [x, z] = [ring.x / ring.n, ring.z / ring.n];
    const mid = base + pos!.length / 3;
    pos!.push(x, y, z);
    uv!.push(0, 0);
    for (const q of ring.of) {
      const n = base + pos!.length / 3;
      for (const e of q) {
        pos!.push(at[e * 2]!, y, at[e * 2 + 1]!);
        uv!.push(at[e * 2]! - x, at[e * 2 + 1]! - z);
      }
      index!.push(mid, n, n + 1);
    }
  }
  const n = pos!.length / 3;
  if (!n) return c;
  const more: Corners = { position: Float32Array.from(pos!), normal: new Int8Array(n * 4), uv: Float32Array.from(uv!), how: new Uint8Array(n * 4), tint: new Uint8Array(n * 4), index: Uint32Array.from(index!, (q) => q - base) };
  for (let k = 0; k < n; k++) {
    more.normal[k * 4 + 1] = 127;
    more.how.set([0, 128, FACE, 255], k * 4);
    more.tint.set([...hue.map((q) => round(q * 255)), 255], k * 4);
  }
  return joined([c, more]);
}

/** Only what begins below `y`: all that is left of a tree from above. */
export function stumpOf(c: Corners, y: number): Corners | null {
  const kept: number[] = [];
  for (let f = 0; f < c.index.length; f += 3) {
    const v = [c.index[f]!, c.index[f + 1]!, c.index[f + 2]!];
    if (v.some((q) => c.position[q * 3 + 1]! <= y + 1e-4)) kept.push(...v);
  }
  if (!kept.length) return null;
  const at = new Map<number, number>();
  const index = Uint32Array.from(kept, (v) => {
    let n = at.get(v);
    if (n === undefined) at.set(v, (n = at.size));
    return n;
  });
  const from = [...at.keys()];
  const pick = <T extends Float32Array | Int8Array | Uint8Array>(a: T, s: number, to: T): T => {
    from.forEach((v, k) => {
      for (let q = 0; q < s; q++) to[k * s + q] = a[v * s + q]!;
    });
    return to;
  };
  const n = from.length;
  return { position: pick(c.position, 3, new Float32Array(n * 3)), normal: pick(c.normal, 4, new Int8Array(n * 4)), uv: pick(c.uv, 2, new Float32Array(n * 2)), how: pick(c.how, 4, new Uint8Array(n * 4)), tint: pick(c.tint, 4, new Uint8Array(n * 4)), index };
}
