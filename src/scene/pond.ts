import { PlaneGeometry, ShaderMaterial, Vector3, type BufferGeometry, type Mesh } from 'three';
import { blocky, cast, inky, rgb } from './blockPaint';
import { GRID } from './brush';
import type { Kit, Oval } from './furniture';
import { FLOAT } from './lake';
import { many } from './lamps';
import { dice, OPEN, strewn, type Shared } from './meadow';
import { along, stretchOf } from './scenery';
import { shoreOf } from './shore';
import { PUNTS } from './vistas';
import { Blocks } from './voxels';

/** What floats on the water of the pixel world: lily pads, lotus and lanterns on the grid of the pictures behind them. */

const SIDE = 1 / GRID;

/**
 * Lily pads, pixel by pixel. They are not turned with their notch, or the pixels would be turned as well. `at` holds x, z, where
 * the notch is, and the radius.
 */
export function discs(at: Float32Array, open: Shared): Mesh {
  const g = new PlaneGeometry(2, 2);
  g.rotateX(-Math.PI / 2);
  const m = new ShaderMaterial({
    transparent: true,
    uniforms: { ...open },
    vertexShader: `attribute vec4 iAt; varying vec2 q; varying vec3 vL; ${OPEN}
      void main() {
        vec2 c = floor(iAt.xy * ${GRID}.0 + 0.5) / ${GRID}.0; q = position.xz * (iAt.w + 0.25) * ${GRID}.0; vL = vec3(floor(iAt.w * ${GRID}.0), iAt.z, fract(iAt.w * 91.0));
        float d = length(iAt.xy - uOrigin) - uWave, lift = exp(-d * d * 0.7) * uPower * 0.16 * (1.0 - uCalm) * (1.0 - smoothstep(9.0, 18.0, uWave));
        gl_Position = projectionMatrix * viewMatrix * vec4(c.x + q.x / ${GRID}.0, 0.05 - uDrop + lift, c.y + q.y / ${GRID}.0, 1.0);
      }`,
    fragmentShader: `varying vec2 q; varying vec3 vL; ${OPEN}
      bool on(vec2 c) {
        float d = length(c), a = atan(c.y, c.x), off = abs(mod(a - vL.y + 3.1416, 6.2832) - 3.1416);
        return d < vL.x * (1.0 + 0.025 * sin(a * 7.0 + vL.z * 20.0)) && !(off * d < 0.8 + d * 0.17 && d > vL.x * 0.16);
      }
      void main() {
        vec2 c = floor(q) + 0.5; float d = length(c), a = atan(c.y, c.x);
        vec3 tones[4]; tones[0] = ${rgb('#34463c')}; tones[1] = ${rgb('#58703c')}; tones[2] = ${rgb('#849444')}; tones[3] = ${rgb('#b8b458')};
        vec3 tone; float solid = 1.0;
        if (on(c)) {
          // Between two ribs the leaf bulges: its left half looks at the light. A rib is one pixel wide.
          float cell = fract((a - vL.y) * 1.4324 + 0.5), side = dot(c / vL.x, vec2(-0.55, -0.5));
          float k = 1.5 + side * 1.3 + (cell - 0.5) * 1.1 * step(4.0, d) + (vL.z - 0.5) * 0.5;
          if (min(cell, 1.0 - cell) * d * 0.698 < 0.5 && d > 2.5 && d < vL.x * 0.84) k += 1.0;
          tone = tones[int(clamp(floor(k + 0.5), 0.0, 3.0))];
          // The sun has reddened the edge.
          if (!(on(c + vec2(1.0, 0.0)) && on(c - vec2(1.0, 0.0)) && on(c + vec2(0.0, 1.0)) && on(c - vec2(0.0, 1.0)))) tone = side > 0.1 ? ${rgb('#d8905c')} : side > -0.3 ? ${rgb('#a85c4c')} : ${rgb('#6c3844')};
          if (d < 1.6) tone = ${rgb('#d4cc74')};
        } else if (on(c - vec2(0.0, 1.0))) tone = ${rgb('#1c2838')};
        // Its shadow on the water.
        else if (on(c - vec2(1.0, 3.0)) || on(c - vec2(0.0, 2.0))) { tone = ${rgb('#0c1c30')}; solid = 0.45; }
        else discard;
        vec3 l = tone * (0.86 + 0.14 * uGlowK) * (1.0 - 0.2 * uCalm);
        gl_FragColor = vec4(l, solid);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = strewn(g, at, m);
  mesh.renderOrder = 3;
  return mesh;
}

/** A lotus: two rings of petals that rise around a yellow heart. */
export function lotusBlocks(): Blocks {
  const b = new Blocks();
  for (const [n, from, to, low, high, from1, hues] of [
    [8, 2, 8, 0, 2, 0, ['#c04a80', '#e8709c', '#ffa8c4']],
    [7, 1, 5, 1, 5, 0.4, ['#e0709c', '#ff9cbc', '#ffc8dc']],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const a = from1 + (i / n) * 6.2832;
      for (let r = from; r <= to; r += 0.5) {
        const t = (r - from) / (to - from);
        const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
        // A petal is widest in its middle.
        const wide = Math.sin(t * 2.6 + 0.4) * 1.5;
        for (let w = -wide; w <= wide; w += 0.5) b.set(Math.round(x - Math.sin(a) * w), Math.round(low + (high - low) * t), Math.round(z + Math.cos(a) * w), hues[Math.min(2, Math.floor(t * 3))]!);
      }
    }
  }
  b.disc(0, 0, 0, 3, '#b04474');
  b.disc(0, 1, 0, 1.6, '#ffc048');
  b.disc(0, 2, 0, 1, '#ffe488');
  b.keep(0, 0, 0);
  return b;
}

/** A paper lantern: brightest where the flame is, with ribs of cane, on a little raft of its own. */
export function lanternBlocks(): Blocks {
  const b = new Blocks();
  for (let y = 1; y <= 12; y++) {
    const r = [4, 5, 5, 6, 6, 6, 6, 6, 5, 5, 5, 4][y - 1]!;
    b.disc(0, y, 0, r, (x, z) => {
      const rib = Math.floor(((Math.atan2(z, x) + Math.PI) / 6.2832) * 8 + 0.5) % 2;
      const k = Math.abs(y - 4.5) + rib * 1.2;
      return y === 1 || y === 12 ? '#7c3c30' : k < 2 ? '#fff0b8' : k < 3.6 ? '#ffd078' : k < 5.6 ? '#ffa24c' : '#ee7838';
    });
    // All of the paper shines.
    if (y > 1 && y < 12) for (const v of b.list()) if (v.y === y) b.set(v.x, y, v.z, v.hue, true);
  }
  b.disc(0, 13, 0, 2.4, '#4c2430');
  b.plate(0, 0, 0, 6, '#6c4030');
  return b;
}

/** A shape of blocks, with its dark line or without one. */
function cut(name: string, make: () => Blocks, line = true): BufferGeometry[] {
  return cast(name, () => {
    const b = make();
    return line ? [b.build(SIDE), b.around().build(SIDE, { shade: false })] : [b.build(SIDE)];
  });
}

/**
 * A boat for whoever stands on the lake: its floor, two benches and its sides. The near side is painted as well, in front of
 * this one, and alone it would be a board standing on the water. The middle of the painted side is at 0, 0, 0.
 */
export function puntBlocks(): Blocks {
  const b = new Blocks();
  const [half, wide] = [33, 13];
  const deep = (x: number): number => Math.max(0, Math.round(wide * (1 - (Math.abs(x) / half) ** 2.6)));
  const top = (x: number): number => 7 + Math.round(5 * (Math.abs(x) / half) ** 4);
  for (let x = -half; x <= half; x++) {
    const [d, next] = [deep(x), deep(x + Math.sign(x || 1))];
    for (let z = 0; z <= d; z++) b.set(x, 2, -z, z % 4 === 3 ? '#4c2c28' : (Math.floor(z / 4) + (x + 40 > 34 ? 1 : 0)) % 2 ? '#8c5c40' : '#7c4e38');
    // The side goes round without a gap, however quickly it bends.
    for (let z = Math.min(d, next); z <= d; z++) for (let y = 2; y <= top(x); y++) b.set(x, y, -z, y === top(x) ? '#c08a58' : y === top(x) - 1 ? '#a87048' : (y + 1) % 3 ? '#6c4234' : '#54302c');
    if (Math.abs(x) < half - 2) for (let y = 0; y <= top(x); y++) b.set(x, y, 0, y === top(x) ? '#c08a58' : x % 7 ? '#7a4c34' : '#54302c');
    if (Math.abs(Math.abs(x) - 24) < 2) for (let z = 0; z <= d; z++) b.set(x, 5, -z, '#a87850');
  }
  return b;
}

/** Reeds with their brown heads, in a bed as wide as the gap between two boats. */
export function reedBlocks(): Blocks {
  const b = new Blocks();
  const rnd = dice(12);
  for (let i = 0; i < 18; i++) {
    const [x, z, high, lean] = [(rnd() - 0.5) * 24, (rnd() - 0.5) * 10, 9 + Math.round(18 * rnd()), (rnd() - 0.5) * 12];
    const at1 = (y: number): number => Math.round(x + lean * (y / 28) ** 2);
    for (let y = 0; y <= high; y++) b.set(at1(y), y, Math.round(z), ['#36442f', '#4c5c36', '#6a7440'][i % 3]!);
    if (i % 3 === 0) for (let y = high - 5; y <= high; y++) for (const [u, w] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) b.set(at1(high) + u, y, Math.round(z) + w, y === high ? '#a86c48' : '#6c3c2c');
  }
  return b;
}
/** Where they grow: between the boats. */
const BEDS = [-12.05, -7.75, 4.85, 9.15, 13] as const;

/** Boats and reeds along the line of the near picture. */
export function moored(oval: Oval, drop: number, open: Shared, kit: Kit): Mesh[] {
  const line = shoreOf(oval, []);
  const end = stretchOf(line) - 1;
  const stand = (list: readonly number[], back: number): { p: Vector3; turn: number }[] =>
    list.filter((s) => Math.abs(s) < end).map((s) => {
      const [{ x, z }, a, b] = [along(line, s), along(line, s - 0.4), along(line, s + 0.4)];
      const turn = -Math.atan2(b.z - a.z, b.x - a.x);
      return { p: new Vector3(x - Math.sin(turn) * back, -drop, z - Math.cos(turn) * back), turn };
    });
  const [paint, ink] = [blocky(open, kit), inky(open)];
  const [punt, edge] = cut('punt', puntBlocks);
  const [bed] = cut('reeds', reedBlocks, false);
  const [boats, beds] = [stand(PUNTS, 0.06), stand(BEDS, 0.1)];
  return [many(punt!, paint, boats), many(edge!, ink, boats), many(bed!, paint, beds)];
}

/** They lie still on their pads. */
export function lotus(at: Float32Array, open: Shared, kit: Kit): Mesh[] {
  const still = `vec3 floatAt(vec4 s) { float d = length(s.xy - uOrigin) - uWave; return vec3(s.x, 0.09 - uDrop + exp(-d * d * 0.7) * uPower * 0.16 * (1.0 - uCalm) * (1.0 - smoothstep(9.0, 18.0, uWave)), s.y); }`;
  return cut('lotus', lotusBlocks, false).map((g) => strewn(g, at, blocky(open, kit, still)));
}

/** They drift as the smooth ones do, and the light around them goes with them. */
export function boxes(at: Float32Array, open: Shared, kit: Kit): Mesh[] {
  const [body, line] = cut('lantern', lanternBlocks);
  return [strewn(body!, at, blocky(open, kit, FLOAT(null))), strewn(line!, at, inky(open, FLOAT(null)))];
}
