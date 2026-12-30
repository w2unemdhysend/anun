import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { BoxGeometry } from 'three';
import { createHangingPlants, createMeshLOD, createSurface, createTree } from 'treegen';
import { MeshoptSimplifier as Fewer } from 'meshoptimizer/simplifier';
import { GROVE } from './grove-list.js';

/** Runs the library for every plant asked for and writes plain numbers: <out>/<name>.bin with <name>.json, pictures as <skin>-<what>.rgba. grove_pack.py goes on from there. */
const [BARK, LEAF, FINE] = [0, 1, 2];
/** Their single picture is a whole twig already, and another one than those of the far crown. */
const NEEDLES = new Set(['needle', 'pine', 'scale']);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---- corners */
function read(g, kind) {
  const n = g.attributes.position.count;
  const w = g.attributes.wind;
  const m = { n, p: new Float32Array(g.attributes.position.array), o: new Float32Array(g.attributes.normal.array), u: new Float32Array(n * 2), c: new Float32Array(n * 3).fill(1), w: new Float32Array(n * 2), k: new Uint8Array(n).fill(kind), i: new Uint32Array(g.index ? g.index.array : Array.from({ length: n }, (_, j) => j)) };
  // Some of them keep these as whole numbers.
  const { uv } = g.attributes;
  if (uv) for (let j = 0; j < n; j++) m.u.set([uv.getX(j), uv.getY(j)], j * 2);
  const c = g.attributes.color;
  if (c) for (let j = 0; j < n; j++) m.c.set([c.getX(j), c.getY(j), c.getZ(j)], j * 3);
  if (w) for (let j = 0; j < n; j++) m.w.set([w.getX(j), w.getY(j)], j * 2);
  return m;
}
/** Only the corners that are used, in the order they are met. */
function packed(m, index) {
  const at = new Int32Array(m.n).fill(-1);
  const from = [];
  const i = new Uint32Array(index.length);
  for (let j = 0; j < index.length; j++) {
    const v = index[j];
    if (at[v] < 0) at[v] = from.push(v) - 1;
    i[j] = at[v];
  }
  const pick = (a, s, T = Float32Array) => { const b = new T(from.length * s); from.forEach((v, j) => { for (let q = 0; q < s; q++) b[j * s + q] = a[v * s + q]; }); return b; };
  return { n: from.length, p: pick(m.p, 3), o: pick(m.o, 3), u: pick(m.u, 2), c: pick(m.c, 3), w: pick(m.w, 2), k: pick(m.k, 1, Uint8Array), i };
}
function joined(list) {
  const n = list.reduce((s, m) => s + m.n, 0);
  const out = { n, p: new Float32Array(n * 3), o: new Float32Array(n * 3), u: new Float32Array(n * 2), c: new Float32Array(n * 3), w: new Float32Array(n * 2), k: new Uint8Array(n), i: new Uint32Array(list.reduce((s, m) => s + m.i.length, 0)) };
  let [v, t] = [0, 0];
  for (const m of list) {
    out.p.set(m.p, v * 3); out.o.set(m.o, v * 3); out.u.set(m.u, v * 2); out.c.set(m.c, v * 3); out.w.set(m.w, v * 2); out.k.set(m.k, v);
    for (const i of m.i) out.i[t++] = i + v;
    v += m.n;
  }
  return out;
}
/** Small things that fall away leave the others a little wider, else a fern grows thin. */
function fewer(m, tris) {
  if (m.i.length / 3 <= tris) return packed(m, m.i);
  const size = 8;
  const a = new Float32Array(m.n * size);
  for (let j = 0; j < m.n; j++) a.set([m.o[j * 3], m.o[j * 3 + 1], m.o[j * 3 + 2], m.u[j * 2], m.u[j * 2 + 1], m.c[j * 3], m.c[j * 3 + 1], m.c[j * 3 + 2]], j * size);
  const go = (index, flags, target) => Fewer.simplifyWithAttributes(index, m.p, 3, a, size, [0.12, 0.12, 0.12, 0.02, 0.02, 0.12, 0.12, 0.12], null, target, 1, flags)[0];
  let i = go(m.i, ['Permissive'], tris * 3);
  // What hangs together cannot be made simpler than one piece: then whole pieces go.
  if (i.length > tris * 3.45) i = go(i, ['Permissive', 'Prune'], tris * 3);
  if (i.length > tris * 3.45) i = thinned(m, i, tris);
  return packed(m, i);
}
/** Every so many pieces that hang together one stays, and it stays bigger. */
function thinned(m, index, tris) {
  const root = new Int32Array(m.n).map((_, j) => j);
  const find = (v) => { while (root[v] !== v) v = root[v] = root[root[v]]; return v; };
  const same = new Map();
  for (const v of index) { const key = `${m.p[v * 3].toFixed(5)},${m.p[v * 3 + 1].toFixed(5)},${m.p[v * 3 + 2].toFixed(5)}`; const o = same.get(key); if (o === undefined) same.set(key, v); else root[find(v)] = find(o); }
  for (let j = 0; j < index.length; j += 3) { root[find(index[j + 1])] = find(index[j]); root[find(index[j + 2])] = find(index[j]); }
  const pieces = new Map();
  for (let j = 0; j < index.length; j += 3) { const r = find(index[j]); let q = pieces.get(r); if (!q) pieces.set(r, (q = [])); q.push(index[j], index[j + 1], index[j + 2]); }
  const list = [...pieces.values()];
  const big = list.filter((q) => q.length > 45).flat();
  const small = list.filter((q) => q.length <= 45);
  const total = small.reduce((s, q) => s + q.length, 0);
  const keep = clamp((tris * 3 - big.length) / Math.max(1, total), 0.12, 1);
  const grow = Math.min(2.2, keep ** -0.42);
  const out = [...big];
  small.forEach((q, j) => {
    if ((j * 0.61803398875) % 1 >= keep) return;
    const own = [...new Set(q)];
    // It grows out of the point where it is held: the one that moves least in the wind.
    const foot = own.reduce((a, b) => (m.w[b * 2] < m.w[a * 2] ? b : a));
    for (const v of own) if (v !== foot) for (let s = 0; s < 3; s++) m.p[v * 3 + s] = m.p[foot * 3 + s] + (m.p[v * 3 + s] - m.p[foot * 3 + s]) * grow;
    out.push(...q);
  });
  return new Uint32Array(out);
}

/** Of a group of mushrooms the biggest, brought into the middle. */
function alone(m) {
  const root = new Int32Array(m.n).map((_, j) => j);
  const find = (v) => { while (root[v] !== v) v = root[v] = root[root[v]]; return v; };
  for (let j = 0; j < m.i.length; j += 3) { root[find(m.i[j + 1])] = find(m.i[j]); root[find(m.i[j + 2])] = find(m.i[j]); }
  const parts = new Map();
  for (const v of m.i) { const r = find(v); let q = parts.get(r); if (!q) parts.set(r, (q = { lo: 1e9, hi: -1e9, x: 0, z: 0, n: 0 })); q.lo = Math.min(q.lo, m.p[v * 3 + 1]); q.hi = Math.max(q.hi, m.p[v * 3 + 1]); q.x += m.p[v * 3]; q.z += m.p[v * 3 + 2]; q.n++; }
  const all = [...parts.entries()].map(([r, q]) => ({ r, ...q, x: q.x / q.n, z: q.z / q.n }));
  const top = Math.max(...all.map((q) => q.hi));
  const stems = all.filter((q) => q.lo < top * 0.05 && q.hi > top * 0.35);
  const best = stems.reduce((a, b) => (b.hi > a.hi ? b : a));
  const mine = new Set(all.filter((q) => stems.reduce((a, b) => (Math.hypot(b.x - q.x, b.z - q.z) < Math.hypot(a.x - q.x, a.z - q.z) ? b : a)) === best).map((q) => q.r));
  const out = packed(m, m.i.filter((v) => mine.has(find(v))));
  let [x, z, n] = [0, 0, 0];
  for (let j = 0; j < out.n; j++) if (out.p[j * 3 + 1] < top * 0.05) { x += out.p[j * 3]; z += out.p[j * 3 + 2]; n++; }
  for (let j = 0; j < out.n; j++) { out.p[j * 3] -= x / n; out.p[j * 3 + 2] -= z / n; }
  return out;
}

/* ---- light that does not come in: a coarse grid of how full the air is, and a few ways out of it */
function shaded(levels, much) {
  const m = levels[0];
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let j = 0; j < m.p.length; j++) { lo[j % 3] = Math.min(lo[j % 3], m.p[j]); hi[j % 3] = Math.max(hi[j % 3], m.p[j]); }
  const cell = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 44;
  const dim = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / cell) + 1);
  const full = new Float32Array(dim[0] * dim[1] * dim[2]);
  const put = (x, y, z, v) => { const i = Math.floor((x - lo[0]) / cell), j = Math.floor((y - lo[1]) / cell), k = Math.floor((z - lo[2]) / cell); if (i >= 0 && j >= 0 && k >= 0 && i < dim[0] && j < dim[1] && k < dim[2]) full[(k * dim[1] + j) * dim[0] + i] += v; };
  for (let t = 0; t < m.i.length; t += 3) {
    const [a, b, c] = [m.i[t] * 3, m.i[t + 1] * 3, m.i[t + 2] * 3];
    const u = [0, 1, 2].map((s) => m.p[b + s] - m.p[a + s]), v = [0, 1, 2].map((s) => m.p[c + s] - m.p[a + s]);
    const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    const many = clamp(Math.ceil(area / (cell * cell) * 3), 1, 60);
    for (let s = 0; s < many; s++) { let r1 = ((s + 0.5) * 0.7548776662) % 1, r2 = ((s + 0.5) * 0.569840291) % 1; if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; } put(m.p[a] + u[0] * r1 + v[0] * r2, m.p[a + 1] + u[1] * r1 + v[1] * r2, m.p[a + 2] + u[2] * r1 + v[2] * r2, area / many / (cell * cell)); }
  }
  const ways = Array.from({ length: 18 }, (_, q) => { const y = 1 - (q + 0.5) / 18 * 1.25, r = Math.sqrt(Math.max(0, 1 - y * y)), t = q * 2.39996; return [Math.cos(t) * r, y, Math.sin(t) * r, 0.35 + Math.max(0, y)]; });
  const sum = ways.reduce((s, q) => s + q[3], 0);
  for (const lod of levels) {
    lod.a = new Float32Array(lod.n);
    for (let j = 0; j < lod.n; j++) {
      let light = 0;
      for (const [dx, dy, dz, k] of ways) {
        let thick = 0;
        // The first step leaves the leaf itself behind.
        for (let s = 1.3; s < 26; s += s < 6 ? 1 : 2) {
          const x = Math.floor((lod.p[j * 3] + lod.o[j * 3] * cell * 0.5 - lo[0]) / cell + dx * s), y = Math.floor((lod.p[j * 3 + 1] + lod.o[j * 3 + 1] * cell * 0.5 - lo[1]) / cell + dy * s), z = Math.floor((lod.p[j * 3 + 2] + lod.o[j * 3 + 2] * cell * 0.5 - lo[2]) / cell + dz * s);
          if (y < 0) { thick += 2; break; }
          if (x < 0 || z < 0 || x >= dim[0] || y >= dim[1] || z >= dim[2]) break;
          thick += full[(z * dim[1] + y) * dim[0] + x] * (s < 6 ? 1 : 2);
          if (thick > 6) break;
        }
        light += k * Math.exp(-thick * much);
      }
      lod.a[j] = light / sum;
    }
    // The freest corner has all the light there is.
    const top = [...lod.a].sort((a, b) => b - a)[Math.floor(lod.n * 0.03)] || 1;
    for (let j = 0; j < lod.n; j++) lod.a[j] = clamp(lod.a[j] / top, 0.04, 1);
  }
}

/* ---- one plant */
/** Boughs of a conifer stand in tiers with air between them, and their ends hang. [metres from tier to tier, how close together, how much they hang] */
function storeys(m, [far, close, hang]) {
  for (let j = 0; j < m.n; j++) {
    const [x, y, z] = [m.p[j * 3], m.p[j * 3 + 1], m.p[j * 3 + 2]], r = Math.hypot(x, z);
    const out = clamp((r - 0.35) / 0.9, 0, 1), turn = Math.atan2(z, x);
    // No tier is a perfect ring.
    const at = (y / far + 0.13 * Math.sin(turn * 2 + y * 0.6) + 0.07 * Math.sin(turn * 5 + 1.7)) * Math.PI * 2;
    m.p[j * 3 + 1] = y - out * (close * far * Math.sin(at) / (Math.PI * 2) + hang * r * r);
  }
}
/** Needles have no face of their own: every shoot of a conifer is lit from above and from outside of its tier. */
function tiered(m) {
  for (let j = 0; j < m.n; j++) if (m.k[j] === LEAF) {
    const r = Math.hypot(m.p[j * 3], m.p[j * 3 + 2]) || 1, s = m.o[j * 3 + 1] < 0 ? -1 : 1;
    const q = [m.p[j * 3] / r * 0.62 + m.o[j * 3] * s * 0.35, 0.72, m.p[j * 3 + 2] / r * 0.62 + m.o[j * 3 + 2] * s * 0.35], k = Math.hypot(...q);
    for (let a = 0; a < 3; a++) m.o[j * 3 + a] = q[a] / k;
  }
}
function rounded(m, much, crown) {
  if (!much) return;
  let [x, y, z, n] = [0, 0, 0, 0], low = 1e9;
  for (let j = 0; j < m.n; j++) if (!crown || m.k[j] === LEAF) { x += m.p[j * 3]; y += m.p[j * 3 + 1]; z += m.p[j * 3 + 2]; low = Math.min(low, m.p[j * 3 + 1]); n++; }
  if (!n) return;
  x /= n; z /= n; y = low + (y / n - low) * (crown ? 0.45 : -0.4);
  for (let j = 0; j < m.n; j++) {
    if (crown && m.k[j] !== LEAF) continue;
    const d = [m.p[j * 3] - x, m.p[j * 3 + 1] - y, m.p[j * 3 + 2] - z];
    const l = Math.hypot(...d) || 1;
    // A leaf looks to the side the light comes from, whichever side the library has given it.
    const s = d[0] * m.o[j * 3] + d[1] * m.o[j * 3 + 1] + d[2] * m.o[j * 3 + 2] < 0 ? -1 : 1;
    const q = [0, 1, 2].map((a) => m.o[j * 3 + a] * s * (1 - much) + (d[a] / l) * much);
    const k = Math.hypot(...q) || 1;
    for (let a = 0; a < 3; a++) m.o[j * 3 + a] = q[a] / k;
  }
}
const toned = ([sat, light, r, g, b], c) => { const grey = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return [r, g, b].map((k, a) => clamp((grey + (c[a] - grey) * sat) * light * k, 0, 1)); };
const partsOf = (group) => { const [bark, leaf] = group.children; return [bark?.geometry.index?.count ? bark : null, leaf?.geometry.index?.count ? leaf : null]; };

function grown(name, r) {
  const skins = {};
  let levels;
  if (r.kind === 'wall') {
    const { boxes, ...o } = r.wall;
    const wall = boxes.flatMap(([w, h, d, x, y, z]) => Array.from(new BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed().attributes.position.array));
    const mesh = createHangingPlants(o, createSurface(new Float32Array(wall)));
    const m = read(mesh.geometry, LEAF);
    m.c.fill(1);
    skins.leaf = mesh.material;
    const w = mesh.geometry.attributes._hang ?? mesh.geometry.attributes._wind;
    // Its wall ends where the picture of ours begins.
    for (let j = 0; j < m.n; j++) { m.p[j * 3 + 2] -= 0.3; if (w) m.w.set([Math.min(1, Math.abs(w.getX(j))), Math.abs(w.getY(j)) % 1], j * 2); }
    levels = r.tris.map((t) => fewer(m, t));
  } else if (r.kind === 'herb') {
    const t = createTree(r.make);
    const [bark, leaf] = partsOf(t);
    const group = joined([bark && read(bark.geometry, FINE), leaf && read(leaf.geometry, FINE)].filter(Boolean));
    const m = r.solo ? alone(group) : group;
    if (r.make.detail === 'closeup' && t.recipe.asset !== 'nature') for (let j = 0; j < m.n; j++) if (m.u[j * 2] > 0.5 && m.u[j * 2 + 1] > 0.5) m.u[j * 2 + 1] -= 0.5;
    levels = r.tris.map((n) => fewer(m, n));
    skins.fine = leaf?.material;
  } else {
    const t = createTree(r.make);
    const near = createMeshLOD(t, r.leaf ?? 0.1);
    let far = t, sprays = false;
    if (r.sprays !== false) try { const s = createTree({ ...r.make, branchCards: 'single' }); if (s.children[1]?.geometry.userData.branchCards) { far = s; sprays = true; } } catch (e) { console.log(name, 'has no sprays:', e.message); }
    const woods = (g, n) => { const [bark] = partsOf(g); return bark ? [fewer(read(bark.geometry, BARK), n)] : []; };
    const crown = (g) => { const [, leaf] = partsOf(g); return leaf ? [packed(read(leaf.geometry, LEAF), leaf.geometry.index.array)] : []; };
    const one = r.one !== false && sprays && !NEEDLES.has(t.recipe.shape);
    // Below a certain share of leaves the library makes the bark coarser, too: near by it stays fine.
    // A conifer is made of whole boughs at every distance: grove_pack.py puts their pictures together out of single shoots.
    const boughs = r.conifer && sprays;
    levels = [boughs ? createMeshLOD(far, r.leaf) : near, createMeshLOD(far, r.far?.[0] ?? (sprays ? 0.3 : (r.leaf ?? 0.1) * 0.3)), createMeshLOD(far, r.far?.[1] ?? (sprays ? 0.012 : (r.leaf ?? 0.1) * 0.08))].map((g, l) => joined([...woods(l || (r.leaf ?? 1) >= 0.036 ? g : createMeshLOD(t, 0.036), r.tris[l]), ...crown(g)]));
    // Near by it is single leaves: the first of the four pictures of the sprays is one, too.
    if (one) for (let j = 0; j < levels[0].n; j++) if (levels[0].k[j] === LEAF) { levels[0].u[j * 2] %= 0.5; levels[0].u[j * 2 + 1] %= 0.5; }
    const [bark, leaf] = partsOf(t);
    skins.bark = bark?.material;
    if (leaf) skins.leaf = one ? partsOf(far)[1].material : leaf.material;
    if (leaf && boughs) skins.shoot = leaf.material;
    else if (leaf && sprays && !one) skins.spray = partsOf(far)[1].material;
    console.log(name, sprays ? (one ? 'leaves and sprays' : 'two pictures') : 'one crown', t.recipe.shape);
  }
  if (r.conifer?.length) for (const l of levels) storeys(l, r.conifer);
  const m = levels[0];
  let [low, high] = [1e9, -1e9];
  for (let j = 0; j < m.n; j++) { low = Math.min(low, m.p[j * 3 + 1]); high = Math.max(high, m.p[j * 3 + 1]); }
  const size = r.foot ? r.foot / (high - Math.max(low, -1e9)) : 1;
  if (size !== 1) for (const l of levels) for (let j = 0; j < l.p.length; j++) l.p[j] *= size;
  // What hangs is held at its upper end.
  if (r.hangs) for (const l of levels) for (let j = 1; j < l.p.length; j += 3) l.p[j] -= high * size;
  shaded(levels, r.kind === 'tree' ? 0.55 : 0.5);
  // No ground is as even as the one it has grown on: whatever touches it goes on below it.
  if (r.kind === 'tree' && !r.make.rootSite) for (const l of levels) for (let j = 0; j < l.n; j++) if (l.k[j] === BARK) { const t = clamp(1 - l.p[j * 3 + 1] / 0.35, 0, 1); l.p[j * 3 + 1] -= 0.9 * t * t * (3 - 2 * t); }
  for (const l of levels) {
    if (r.conifer) tiered(l); else rounded(l, r.round, r.kind === 'tree');
    for (let j = 0; j < l.n; j++) if (l.k[j] === FINE) l.c.set(toned(r.tone, [l.c[j * 3], l.c[j * 3 + 1], l.c[j * 3 + 2]]), j * 3); else for (let a = 0; a < 3; a++) l.c[j * 3 + a] = clamp(l.c[j * 3 + a], 0, 1);
  }
  return { levels, skins };
}

/* ---- a crown as a list of leaves: twenty bytes for each, and stage/grove/crown.ts makes shapes of them again */
const FIELDS = 20;
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function folded(v) {
  const s = Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) || 1;
  let [x, y] = [v[0] / s, v[2] / s];
  if (v[1] < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  return [Math.round((x * 0.5 + 0.5) * 255), Math.round((y * 0.5 + 0.5) * 255)];
}
function leavesOf(m) {
  const root = new Int32Array(m.n).map((_, j) => j);
  const find = (v) => { while (root[v] !== v) v = root[v] = root[root[v]]; return v; };
  const tris = [];
  for (let j = 0; j < m.i.length; j += 3) if (m.k[m.i[j]] === LEAF) { root[find(m.i[j + 1])] = find(m.i[j]); root[find(m.i[j + 2])] = find(m.i[j]); tris.push(m.i[j]); }
  const own = new Map();
  for (let j = 0; j < m.n; j++) if (m.k[j] === LEAF) { const r = find(j); let q = own.get(r); if (!q) own.set(r, (q = [])); q.push(j); }
  const list = [];
  const inset = [9, -9, 9, -9];
  for (const q of own.values()) {
    if (q.length < 4) continue;
    const us = q.map((j) => m.u[j * 2]), vs = q.map((j) => m.u[j * 2 + 1]);
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const corner = (u, v) => q.reduce((a, b) => (Math.abs(m.u[b * 2] - u) + Math.abs(m.u[b * 2 + 1] - v) < Math.abs(m.u[a * 2] - u) + Math.abs(m.u[a * 2 + 1] - v) ? b : a));
    const c = [corner(u0, v0), corner(u1, v0), corner(u0, v1), corner(u1, v1)];
    // It is held where the wind moves it least.
    const down = m.w[c[0] * 2] + m.w[c[1] * 2] > m.w[c[2] * 2] + m.w[c[3] * 2];
    const [a, b, d, e] = (down ? [c[2], c[3], c[0], c[1]] : c).map((j) => [m.p[j * 3], m.p[j * 3 + 1], m.p[j * 3 + 2]]);
    const base = a.map((x, s) => (x + b[s]) / 2), tip = d.map((x, s) => (x + e[s]) / 2);
    const axis = tip.map((x, s) => x - base[s]);
    const side = b.map((x, s) => (x - a[s] + e[s] - d[s]) / 4);
    const mean = (arr, w, s) => q.reduce((t, j) => t + arr[j * w + s], 0) / q.length;
    const cell = Math.min(1, Math.floor((u0 + u1) )) + 2 * Math.min(1, Math.floor((v0 + v1)));
    const at = [u0 - (cell & 1) * 0.5, u1 - (cell & 1) * 0.5, v0 - (cell >> 1) * 0.5, v1 - (cell >> 1) * 0.5];
    inset[0] = Math.min(inset[0], at[0]); inset[1] = Math.max(inset[1], at[1]); inset[2] = Math.min(inset[2], at[2]); inset[3] = Math.max(inset[3], at[3]);
    list.push({ base, axis, side, normal: unit([0, 1, 2].map((s) => mean(m.o, 3, s))), c: [0, 1, 2].map((s) => clamp(mean(m.c, 3, s), 0, 1)), a: q.reduce((t, j) => t + m.a[j], 0) / q.length, w: Math.max(...q.map((j) => m.w[j * 2])), ph: m.w[q[0] * 2 + 1], cell: cell | (down ? 4 : 0) });
  }
  return { list, inset };
}
/** Of a frond the library drops no leaflet however far away it is. Here every so-many-th pair stays, and is as much wider. */
function sparse(found, many) {
  if (many > 1) {
    found.list = found.list.filter((_, j) => (j >> 1) % many === 0);
    for (const q of found.list) q.side = q.side.map((v) => v * many * 0.85);
  }
  return found;
}
function crownFile(levels, every = [1, 1, 1]) {
  const found = levels.map((l, k) => sparse(leavesOf(l), every[k]));
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  let [long, wide] = [0, 0];
  for (const { list } of found) for (const q of list) { for (let s = 0; s < 3; s++) { lo[s] = Math.min(lo[s], q.base[s]); hi[s] = Math.max(hi[s], q.base[s]); } long = Math.max(long, Math.hypot(...q.axis)); wide = Math.max(wide, Math.hypot(...q.side)); }
  const counts = found.map((f) => f.list.length);
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const bytes = new Uint8Array(total * FIELDS);
  let j = 0;
  for (const { list } of found) {
    // Neighbours beside each other pack better, and a crown that is drawn in part stays whole.
    for (const q of list) {
      const put = (f, v) => { bytes[f * total + j] = clamp(Math.round(v), 0, 255); };
      for (let s = 0; s < 3; s++) { const v = Math.round((q.base[s] - lo[s]) / Math.max(1e-6, hi[s] - lo[s]) * 65535); put(s * 2, v >> 8); put(s * 2 + 1, v & 255); }
      const axis = unit(q.axis);
      const [ax, ay] = folded(axis);
      put(6, ax); put(7, ay); put(8, Math.hypot(...q.axis) / long * 255);
      const ref = unit(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
      const third = cross(axis, ref);
      put(9, ((Math.atan2(dot(q.side, third), dot(q.side, ref)) / (Math.PI * 2)) + 1) % 1 * 255); put(10, Math.hypot(...q.side) / wide * 255);
      const [nx, ny] = folded(q.normal);
      put(11, nx); put(12, ny);
      for (let s = 0; s < 3; s++) put(13 + s, Math.sqrt(q.c[s]) * 255);
      put(16, q.a * 255); put(17, q.w * 255); put(18, q.ph * 255); put(19, q.cell);
      j++;
    }
  }
  return { bytes: deflateSync(bytes, { level: 9 }), about: { n: counts, lo: lo.map((v) => +v.toFixed(3)), hi: hi.map((v) => +v.toFixed(3)), long: +long.toFixed(4), wide: +wide.toFixed(4), cell: found.map((f) => f.inset.map((v) => +v.toFixed(4))) } };
}

const [out, ...names] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
await Fewer.ready;
Fewer.useExperimentalFeatures = true;
for (const name of names.length ? names : Object.keys(GROVE)) {
  const r = GROVE[name];
  if (!r) throw Error(`no plant called ${name}`);
  const from = performance.now();
  const { levels, skins } = grown(name, r);
  const head = { name, kind: r.kind, skin: r.skin ?? name, bark: r.bark ?? r.skin ?? name, skins: Object.keys(skins).filter((k) => skins[k] && k !== 'shoot'), lods: [] };
  const crown = r.kind === 'tree' ? crownFile(levels, r.every) : null;
  if (crown) { head.crown = crown.about; writeFileSync(`${out}/${name}.leaf`, crown.bytes); }
  const all = [];
  let at = 0;
  const add = (a) => { all.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); const o = at; at += a.byteLength; return o; };
  for (const whole of levels) {
    let l = whole;
    if (crown) { const i = []; for (let j = 0; j < whole.i.length; j += 3) if (whole.k[whole.i[j]] !== LEAF) i.push(whole.i[j], whole.i[j + 1], whole.i[j + 2]); const a = whole.a; l = packed(whole, i); const at = new Int32Array(whole.n).fill(-1); let q = 0; l.a = new Float32Array(l.n); for (const v of i) if (at[v] < 0) { at[v] = q; l.a[q++] = a[v]; } }
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let j = 0; j < l.p.length; j++) { lo[j % 3] = Math.min(lo[j % 3], l.p[j]); hi[j % 3] = Math.max(hi[j % 3], l.p[j]); }
    const c = new Float32Array(l.n * 4), w = new Float32Array(l.n * 2);
    for (let j = 0; j < l.n; j++) { c.set([l.c[j * 3], l.c[j * 3 + 1], l.c[j * 3 + 2], l.a[j]], j * 4); w.set([clamp(l.w[j * 2], 0, 1), (l.k[j] + clamp(l.w[j * 2 + 1], 0, 1) * 0.94 + 0.03) / 3], j * 2); }
    head.lods.push({ n: l.n, t: l.i.length / 3, lo, hi, p: add(l.p), o: add(l.o), u: add(l.u), c: add(c), w: add(w), i: add(l.i) });
  }
  writeFileSync(`${out}/${name}.bin`, Buffer.concat(all));
  writeFileSync(`${out}/${name}.json`, JSON.stringify(head));
  if (!r.skin || r.skin === name) for (const [what, m] of Object.entries(skins)) {
    if (!m || (what === 'bark' && r.bark)) continue;
    for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) { const i = m[k]?.image; if (i?.data && i.width > 8) writeFileSync(`${out}/${name}-${what}-${k}.rgba`, i.data); }
    writeFileSync(`${out}/${name}-${what}.json`, JSON.stringify({ w: m.map.image.width, h: m.map.image.height, tone: r.tone }));
  }
  console.log(`${name} ${head.lods.map((l) => l.t).join(' / ')} tris${crown ? `, leaves ${crown.about.n.join(' / ')} in ${(crown.bytes.length / 1024).toFixed(0)} KB, cells ${crown.about.cell[0].join(' ')} | ${crown.about.cell[1].join(' ')}` : ''}, ${(head.lods[0].hi[1]).toFixed(2)} m high, ${((performance.now() - from) / 1000).toFixed(1)} s`);
}
