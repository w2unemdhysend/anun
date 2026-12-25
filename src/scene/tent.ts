import { BufferGeometry, Color, Float32BufferAttribute, InstancedMesh, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { blocky, cast, inky } from './blockPaint';
import { GRID } from './brush';
import { lit, type Kit, type Oval } from './furniture';
import { halo, many, pools } from './lamps';
import { solid, type Shared } from './meadow';
import { Blocks } from './voxels';

/**
 * A ridge tent for two, with a lamp inside: two poles crossed at either end, cloth that sags between its pegs, a door tied
 * back. In the pixel world it is built from blocks as large as the pixels of the pictures behind it; without that world it is
 * a smooth one of the same size and the same colours.
 */

const SIDE = 1 / GRID;
/** Half as wide and half as long as it is, how high the ridge is, how high and how wide the door: in blocks. */
export const TENT = { w: 24, d: 24, h: 34, door: 28, gate: 10 } as const;
/** Where the lamp stands. */
const LAMP = { x: 4, y: 5, z: 13 };
/** How far the ropes reach to the sides, and where along the tent they are tied. */
const GUY = { side: 7, at: [-13, 13] } as const;
const [W, D, H] = [TENT.w * SIDE, TENT.d * SIDE, TENT.h * SIDE];
/** Everything that belongs to it, pegs and all, lies within this circle. */
export const ROOM = Math.hypot(W + GUY.side * SIDE, 13 * SIDE);

/**
 * Where it stands, and which way its door looks: beside the table, where nobody's cards or portrait are in front of it. With
 * many players the table is a flat oval and their portraits reach down its sides, so it stands farther back; on an upright screen
 * there is only room behind the table.
 */
export function pitchOf({ x, z }: Oval, drop: number): { p: Vector3; turn: number } {
  const a = x < z * 0.93 ? -1.3 : z > 3.7 ? -0.12 : x < z * 1.6 ? -0.56 : -0.36;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const [nx, nz] = [c / x, s / z];
  const out = 2.6 / Math.hypot(nx, nz);
  return { p: new Vector3(x * c + nx * out, -drop, z * s + nz * out), turn: -0.3 };
}

/** Half the width of the cloth at a height from 0 to 1: it sags between the ridge and the ground. */
const slope = (v: number): number => (1 - v) * (1 - 0.16 * Math.sin(v * Math.PI));
/** Half the width of the door at a height in blocks. */
const doorAt = (y: number): number => (y >= TENT.door ? 0 : TENT.gate * (1 - y / TENT.door) ** 0.75);

/* ------------------------------------------------------------ in blocks */

/** Five tones of one cloth, from its folds to where the light falls: the shadows lean to violet, the lights to yellow. */
const CLOTH = ['#5c2438', '#8f3c34', '#c2562f', '#dd7638', '#f29a52'] as const;
const CREAM = ['#a07a68', '#d8b488', '#f4e0b4'] as const;
const [WOOD, WOOD2, CORD] = ['#6e4230', '#96613e', '#c4ac88'];

/** A straight row of blocks. */
function row(b: Blocks, from: readonly [number, number, number], to: readonly [number, number, number], hue: string): void {
  const n = Math.max(...from.map((v, i) => Math.abs(to[i]! - v)));
  for (let i = 0; i <= n; i++) b.set(...(from.map((v, k) => Math.round(v + ((to[k]! - v) * i) / n)) as [number, number, number]), hue);
}

/** One tone of the roof: `s` is its side, `z` runs from the back to the front, `v` from the ground to the ridge. */
function roof(s: number, z: number, v: number): string {
  // Four pegs hold the cloth, and from each a fold runs up: bright where it catches the light, dark behind it.
  const bay = ((z + TENT.d) / (2 * TENT.d)) * 3;
  const off = (bay - Math.round(bay)) * 16;
  const wide = 0.8 + 3.6 * (1 - v);
  const fold = Math.abs(off) < 0.7 ? 1 : off < 0 && off > -wide ? -1 : 0;
  if (v > 0.84) return CREAM[s > 0 ? 0 : fold < 0 ? 1 : 2]!;
  if (v > 0.8) return CLOTH[s > 0 ? 0 : 1]!;
  // The lamp shines through.
  const warm = Math.hypot((v * TENT.h - LAMP.y - 3) / 9, (z - LAMP.z) / 12) < 1 ? 1 : 0;
  return CLOTH[Math.max(0, Math.min(4, (s > 0 ? 1 : 2) + fold + warm - (v < 0.08 ? 1 : 0)))]!;
}

/** Its roof is one even cloth, whatever steps its blocks go up in; all the rest has sides that the light tells apart. */
export function tentBlocks(): { cloth: Blocks; body: Blocks; ropes: Blocks } {
  const { w, d, h, door } = TENT;
  const [cloth, b, ropes] = [new Blocks(), new Blocks(), new Blocks()];
  const half = (y: number, top: number): number => Math.round(w * slope(Math.min(1, y / top)));
  for (let z = -d; z <= d; z++) {
    const top = h - Math.round(2 * Math.sin(((z + d) / (2 * d)) * Math.PI));
    // Between two pegs the hem hangs a little above the ground.
    const bay = ((z + d) / (2 * d)) * 3;
    const hem = Math.abs(bay - Math.round(bay)) > 0.2 ? 1 : 0;
    for (let y = hem; y <= top; y++) for (let x = Math.max(half(y + 1, top) - 1, 0); x <= half(y, top); x++) for (const s of [-1, 1]) cloth.set(s * x, y, z, roof(s, z, y / top));
  }
  // The ground sheet with the light of the lamp on it.
  for (let z = -d + 1; z < d + 3; z++) for (let x = -w + 2; x <= w - 2; x++) {
    if (z >= d && Math.abs(x) > TENT.gate + 1) continue;
    const far = Math.hypot(x - LAMP.x, (z - LAMP.z) * 0.8);
    b.set(x, 0, z, far < 7 ? '#ffd48a' : far < 12 ? '#f0a35c' : far < 17 ? '#b8653f' : '#5e3048', far < 12);
  }
  // The back, and the front with its door tied open.
  for (let y = 1; y < h - 1; y++) {
    for (let x = 0; x < half(y, h); x++) for (const s of [-1, 1]) {
      cloth.set(s * x, y, -d, CLOTH[1]);
      const from = doorAt(y);
      if (y >= door || x > from) cloth.set(s * x, y, d, CLOTH[y >= door || x < from + 2.2 ? 1 : x > half(y, h) - 3 || y < 3 ? 2 : 3]!);
    }
    // The door is rolled up along its own edge.
    if (y < door) for (const s of [-1, 1]) for (const k of [0, 1]) b.set(s * Math.round(doorAt(y) + k), y, d + 1, y === 11 || y === 12 ? CLOTH[0] : CREAM[k ? 0 : 1]!);
  }
  // Poles, crossed over the ridge.
  for (const e of [-1, 1]) for (const s of [-1, 1]) for (const k of [0, 1]) row(ropes, [s * (w + 1), 0, e * (d + 1 + k)], [s * -4, h + 5, e * (d + 1 + k)], k ? WOOD : WOOD2);
  // A roll of blankets, and the lamp.
  for (let x = -5; x <= 13; x++) for (let y = 0; y <= 5; y++) for (let z = -3; z <= 3; z++) if (Math.hypot(y - 2.5, z) < 3.1) b.set(x, y + 1, z, x === 0 || x === 8 ? CREAM[1] : '#3f8a8c');
  for (let y = -4; y <= 4; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
    if (Math.abs(x) === 2 && Math.abs(z) === 2) continue;
    const lid = Math.abs(y) === 4;
    b.set(LAMP.x + x, LAMP.y + y, LAMP.z + z, lid ? '#4a2c38' : Math.abs(x) + Math.abs(z) > 2 ? '#ffc86c' : '#fff2c0', !lid);
  }
  // Ropes to their pegs, two to each side.
  const peg = (x: number, z: number, dx: number, dz: number): void => {
    for (let y = 0; y < 5; y++) b.set(x + Math.round((dx * y) / 4), y, z + Math.round((dz * y) / 4), y > 3 ? WOOD2 : WOOD);
  };
  for (const s of [-1, 1]) for (const z of GUY.at) {
    // Each is sewn on with a patch.
    for (let y = 15; y <= 19; y++) for (const k of [-2, -1, 0, 1, 2]) cloth.set(s * half(y, h - Math.round(2 * Math.sin(((z + d) / (2 * d)) * Math.PI))), y, z + k, CREAM[s > 0 ? 0 : y === 15 || k === 2 ? 1 : 2]!);
    row(ropes, [s * (half(17, h) + 1), 17, z], [s * (w + GUY.side), 3, z], CORD);
    peg(s * (w + GUY.side), z, s, 0);
  }
  return { cloth, body: b, ropes };
}

/** The dark line around it. It leaves the steps of the roof alone: seen from above it would fill every one of them. */
function inkOf(cloth: Blocks, all: Blocks): Blocks {
  const ink = new Blocks();
  for (const { x, y, z, hue } of all.around().list()) {
    const step = Math.abs(z) < TENT.d && y > 1 && y < TENT.h - 1 && !all.has(x, y, z) && (cloth.has(x - Math.sign(x), y, z) || cloth.has(x, y - 1, z));
    if (!step) ink.set(x, y, z, hue);
  }
  return ink;
}

/** Its shapes: the roof, what is in and around it, the ropes and poles, and the line around everything. */
function shapes(): BufferGeometry[] {
  const { cloth: sheet, body, ropes } = tentBlocks();
  const [roofed, line] = [sheet.build(SIDE, { shade: false }), inkOf(sheet, sheet.with(body).with(ropes)).build(SIDE, { shade: false })];
  // The table and the fire light the roof as the slope it is.
  const [at, nor] = [roofed.getAttribute('position'), roofed.getAttribute('normal')];
  const long = Math.hypot(H, W);
  for (let i = 0; i < at.count; i++) if (!nor.getZ(i)) nor.setXYZ(i, (Math.sign(at.getX(i)) * H) / long, W / long, 0);
  return [roofed, body.build(SIDE, { light: { ...LAMP, reach: 30, hue: '#ffb45c' } }), ropes.build(SIDE, { shade: false }), line];
}

/* ------------------------------------------------------------ smooth */

type P3 = readonly [number, number, number];

/** Round sticks from point to point. `uv.x` tells what they are made of. */
function sticks(list: readonly (readonly [from: P3, to: P3, r: number, kind: number])[]): BufferGeometry {
  const [pos, nor, uv]: [number[], number[], number[]] = [[], [], []];
  const n = 8;
  for (const [from, to, r, kind] of list) {
    const [a, b] = [new Vector3(...from), new Vector3(...to)];
    const way = b.clone().sub(a).normalize();
    const side = new Vector3(Math.abs(way.y) > 0.9 ? 1 : 0, Math.abs(way.y) > 0.9 ? 0 : 1, 0).cross(way).normalize();
    const up = way.clone().cross(side);
    const at = (i: number): Vector3 => side.clone().multiplyScalar(Math.cos((i / n) * 6.2832)).addScaledVector(up, Math.sin((i / n) * 6.2832));
    for (let i = 0; i < n; i++) {
      const [p, q] = [at(i), at(i + 1)];
      for (const [c, m] of [[a, p], [b, p], [b, q], [a, p], [b, q], [a, q]] as const) (pos.push(c.x + m.x * r, c.y + m.y * r, c.z + m.z * r), nor.push(m.x, m.y, m.z), uv.push(kind, c === a ? 0 : 1));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}

/** The cloth: a roof of two sides, a back, and a front with a door in it. `uv.x` runs from the back to the front, and on over the front from 2. */
function cloth(): BufferGeometry {
  const [pos, uv]: [number[], number[]] = [[], []];
  const [n, m] = [36, 16];
  const quad = (at: (u: number, v: number) => P3, map: (u: number, v: number) => readonly [number, number], nu: number, nv: number): void => {
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]] as const) (pos.push(...at(a / nu, b / nv)), uv.push(...map(a / nu, b / nv)));
  };
  for (const s of [-1, 1]) {
    quad((u, v) => {
      // Tight above every peg, loose in between, and there its hem lifts off the ground.
      const loose = Math.sin(u * 3 * Math.PI) ** 2;
      return [s * W * (slope(v) - loose * 0.05 * Math.sin(v * Math.PI)), H * v - 0.08 * Math.sin(u * Math.PI) * v + 0.05 * loose * (1 - v) ** 3, (u * 2 - 1) * D];
    }, (u, v) => [u, v], n, m);
    // From the door to the edge of the roof.
    quad((u, v) => [s * (doorAt(v * TENT.h) * SIDE * (1 - u) + W * slope(v) * u), H * v, D - 0.01], (u, v) => [2 + u, v], 6, m);
    quad((u, v) => [s * W * slope(v) * u, H * v, 0.01 - D], (_, v) => [0, v], 2, m);
  }
  // The sheet on the ground.
  quad((u, v) => [(u * 2 - 1) * W * 0.94, 0.04, D - v * 2 * D], () => [9, 0], 8, 8);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function smooth(open: Shared, at: readonly { p: Vector3; turn: number }[], lamp: Vector3): InstancedMesh[] {
  const guy = (list: readonly (readonly [P3, P3])[]): (readonly [P3, P3, number, number])[] => list.map(([a, b]) => [a, b, 0.012, 1]);
  const side = W + GUY.side * SIDE;
  const poles: (readonly [P3, P3, number, number])[] = [];
  const cords: (readonly [P3, P3])[] = [];
  const pegs: (readonly [P3, P3, number, number])[] = [];
  const roll: (readonly [P3, P3, number, number])[] = [];
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) poles.push([[s * (W + 0.04), 0, e * (D + 0.05)], [-s * 0.17, H + 0.2, e * (D + 0.05)], 0.032, 0]);
    for (const z of GUY.at.map((v) => v * SIDE)) {
      cords.push([[s * W * slope(0.5), H * 0.5, z], [s * side, 0.12, z]]);
      pegs.push([[s * (side - 0.02), 0, z], [s * (side + 0.05), 0.2, z], 0.026, 0]);
    }
    // The door, rolled up along its own edge.
    for (let k = 0; k < 7; k++) {
      const [a, b] = [k * 3.8, (k + 1) * 3.8];
      roll.push([[s * (doorAt(a) * SIDE + 0.03), a * SIDE, D + 0.04], [s * (doorAt(b) * SIDE + 0.03), b * SIDE, D + 0.04], 0.05, 2]);
    }
  }
  return [
    many(
      cloth(),
      solid(
        open,
        `float bay = vU.x * 3.0, off = bay - floor(bay + 0.5), front = step(1.5, vU.x), low = 1.0 - vU.y;
        // A fold runs up from every peg and gets lost on the way.
        float fold = exp(-abs(off) * mix(9.0, 26.0, vU.y)) * low * (1.0 - front), crease = noise(vec2(vU.x * 26.0 + vU.y * 3.0, vU.y * 2.4)) - 0.5;
        h = fold * 0.07 + crease * 0.028 * (0.4 + low);
        float seam = (1.0 - smoothstep(0.012, 0.02, abs(off))) * (1.0 - front), band = smoothstep(0.835, 0.84, vU.y);
        tone = mix(vec3(0.6, 0.18, 0.05), vec3(0.78, 0.62, 0.38), band) * (0.94 + 0.1 * noise(vU * vec2(160.0, 90.0)));
        // The patches the ropes are sewn on with.
        vec2 sewn = abs(vec2(abs(abs(vU.x - 0.5) - ${(GUY.at[1] / 2 / TENT.d).toFixed(3)}), vU.y - 0.5)) - vec2(0.03, 0.05);
        band = max(band, (1.0 - smoothstep(0.0, 0.004, max(sewn.x, sewn.y))) * (1.0 - front)); tone = mix(tone, vec3(0.78, 0.62, 0.38), band * 0.9);
        tone *= 1.0 - 0.35 * seam - 0.4 * (1.0 - smoothstep(0.0, 0.008, abs(vU.y - 0.835)));
        dark = 0.45 + 0.55 * smoothstep(0.0, 0.32, vAt.y + uDrop);
        if (vU.x > 5.0) { tone = vec3(0.3, 0.16, 0.08); dark = 1.0; h = 0.0; }
        // The lamp inside: bright on what looks at it, a warm patch where it shines through.
        vec3 to = uLamp - vAt; float near = 1.0 / (0.3 + dot(to, to) * 2.4), in1 = step(0.0, dot(n, to));
        self = vec3(1.0, 0.5, 0.17) * tone * near * mix(0.34, 1.5, in1) * (0.45 + 0.55 * uGlowK) * (1.0 + 0.04 * sin(uT * 3.0) * (1.0 - uCalm));`,
        { uLamp: { value: new Color(lamp.x, lamp.y, lamp.z) } },
        0.2,
      ),
      at,
    ),
    many(
      sticks([...poles, ...pegs, ...guy(cords), ...roll]),
      solid(open, `tone = vU.x < 0.5 ? vec3(0.44, 0.25, 0.12) * (0.8 + 0.4 * noise(vAt.xy * 30.0)) : vU.x < 1.5 ? vec3(0.62, 0.54, 0.38) : vec3(0.7, 0.55, 0.34); dark = 0.6 + 0.4 * smoothstep(0.0, 0.3, vAt.y + uDrop);`),
      at,
    ),
  ];
}

/* ------------------------------------------------------------ both */

/** The shade it stands in. Among pixels it comes in steps, and in squares as large as they are. */
function shade(at: readonly { p: Vector3; turn: number }[], pixels: boolean): InstancedMesh {
  const g = new PlaneGeometry(2, 2);
  g.rotateX(-Math.PI / 2);
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 q; void main() { q = position.xz * ${(W * 1.75).toFixed(2)}; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(q.x, 0.03, q.y, 1.0); }`,
    fragmentShader: `varying vec2 q;
      void main() {
        vec2 p = ${pixels ? `(floor(q * ${GRID}.0) + 0.5) / ${GRID}.0` : 'q'};
        // Longer to the right: the light comes from the left.
        p.x -= 0.1; float d = length(max(abs(p) - vec2(${(W - 0.1).toFixed(2)}, ${(D - 0.1).toFixed(2)}), 0.0)), a = 1.0 - smoothstep(0.0, 0.55, d);
        ${pixels ? 'a = floor(a * 3.0 + 0.5) / 3.0;' : ''}
        if (a < 0.01) discard;
        gl_FragColor = vec4(0.008, 0.012, 0.02, a * 0.62);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = many(g, m, at);
  mesh.renderOrder = 3;
  return mesh;
}

/** A tent beside the table, and the middle of its light. */
export function tent(oval: Oval, drop: number, open: Shared, kit: Kit, clock: { value: number }): { parts: InstancedMesh[]; lamp: Vector3; door: Vector3 } {
  const { p, turn } = pitchOf(oval, drop);
  const at = [{ p, turn }];
  const out = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).applyAxisAngle(new Vector3(0, 1, 0), turn).add(p);
  const lamp = out(LAMP.x * SIDE, LAMP.y * SIDE, LAMP.z * SIDE);
  const door = out(0, 0.05, D + 0.45);
  const pixels = kit.plan.scenery > 0;
  const parts: InstancedMesh[] = [shade(at, pixels), pools([door], '#ff9a48', 2.1, 0.3)];
  if (pixels) {
    const [paint, ink] = [blocky(open, kit), inky(open)];
    parts.push(...cast('tent', shapes).map((g, i) => many(g, i < 3 ? paint : ink, at)));
  } else {
    const bulb = new SphereGeometry(0.1, 14, 10).scale(1, 1.5, 1);
    parts.push(...smooth(open, at, lamp), halo([lamp], '#ff9a48', 1.8, 0.2, clock, 0.2), many(bulb, lit({ value: new Color('#ffd890') }, 0.7, 0.6), [{ p: lamp }]));
  }
  return { parts, lamp, door };
}
