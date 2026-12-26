import { at, blob, box, oval, shape } from './shapes';
import type { Pen } from '../letters';
import { chance, clamp01, easeBoth, easeIn, easeOut, glow, heat, lay, mix, span, sparks, spring, type Box, type Forge, type Scene } from './kit';

const TAU = Math.PI * 2;
type P = readonly [x: number, y: number];
type Key = readonly [at: number, value: number, way?: (k: number) => number];

const even = (k: number): number => k;
const smooth = (k: number): number => k * k * (3 - 2 * k);
/** A value that goes from key to key. The easing written at a key is the way to that key. */
function track(p: number, ...keys: Key[]): number {
  const i = keys.findIndex((k) => k[0] > p);
  if (i < 0) return keys[keys.length - 1]![1];
  if (!i) return keys[0]![1];
  const [a, b] = [keys[i - 1]!, keys[i]!];
  return mix(a[1], b[1], (b[2] ?? smooth)(span(p, a[0], b[0])));
}
/** Up and down again between two moments. */
const hump = (p: number, from: number, to: number): number => Math.sin(Math.PI * span(p, from, to));
/** A blow: at once at `at`, then it dies away. */
const ring = (p: number, at: number, long: number): number => (p < at ? 0 : (1 - span(p, at, at + long)) ** 2);

const middle = (b: Box): P => [b.x + b.w / 2, b.y + b.h / 2];
/** A box of the meme's shape around a point. */
const around = (b: Box, x: number, y: number, k: number): Box => ({ x: x - (b.w * k) / 2, y: y - (b.h * k) / 2, w: b.w * k, h: b.h * k });
const between = (a: Box, b: Box, k: number): Box => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), w: mix(a.w, b.w, k), h: mix(a.h, b.h, k) });

function trace(g: Pen, pts: readonly P[]): void {
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}
function poly(g: Pen, fill: string | CanvasGradient, ...pts: P[]): void {
  g.beginPath();
  trace(g, pts);
  g.fillStyle = fill;
  g.fill();
}

/** Lies over everything that is painted in this box. */
function wash(g: Pen, b: Box, color: string, alpha: number, how: GlobalCompositeOperation = 'lighter'): void {
  if (alpha <= 0) return;
  g.save();
  g.globalCompositeOperation = how;
  g.globalAlpha *= clamp01(alpha);
  g.fillStyle = color;
  g.fillRect(b.x, b.y, b.w, b.h);
  g.restore();
}
/** Three coats turn a picture into the same picture in hot steel: first only the hue, then the depth, then the light. */
function redden(paint: (color: string, alpha: number, how: GlobalCompositeOperation) => void, k: number): void {
  if (k <= 0) return;
  paint('#ff6d14', Math.min(1, k * 1.5), 'color');
  paint(heat(0.5 + k * 0.5), Math.min(1, k * 1.2), 'multiply');
  paint(heat(k * 0.9), k * 0.5, 'lighter');
}
/** The meme while it is hot: its own picture in the colour of the heat. At 0 it is the plain meme. */
function hot(s: Scene, b: Box, k: number): void {
  lay(s, b);
  redden((color, alpha, how) => wash(s.g, b, color, alpha, how), k);
}

// ---------------------------------------------------------------- runes

/** Signs of no language, strokes on a grid of 4 by 6. */
const SIGNS: readonly (readonly (readonly number[])[])[] = [
  [[2, 0, 4, 2, 2, 4, 0, 2, 2, 0], [2, 4, 2, 6], [0.8, 6, 3.2, 6]],
  [[0, 0, 4, 0], [0, 2, 2, 4, 4, 2], [0, 4, 2, 6, 4, 4]],
  [[0, 6, 0, 3.4, 2, 3.4, 2, 0.6, 4, 0.6], [3, 6, 4, 4.6, 3, 3.4]],
  [[0, 5, 2, 0, 4, 5, 0, 5], [2, 3, 2, 6]],
  [[0, 0, 4, 3, 0, 6], [0, 3, 1.8, 3]],
  [[0, 0, 0, 4, 4, 6, 4, 2, 0, 0], [2, 2.4, 2, 3.8]],
  [[0, 0, 0, 6, 4, 6], [1.7, 0, 4, 2.1, 1.7, 4.2]],
  [[0, 1, 4, 1], [2, 1, 0, 3.6, 4, 3.6, 2, 6]],
  [[0, 0, 4, 1.6], [0, 2.2, 4, 3.8, 4, 6], [0, 4.4, 2.4, 5.4]],
  [[0, 6, 0, 1.6, 4, 0, 4, 4.4], [2, 3, 2, 6]],
  [[0, 0, 2, 1.7, 4, 0], [0, 3, 4, 3], [0, 6, 2, 4.3, 4, 6]],
];
/** How the slab breaks: 14 rays from the signs meet in pairs on a ring, the ring is broken into three. */
const RAYS = 14;
const KNOTS = RAYS / 2;

interface Shard {
  pts: P[];
  mid: P;
}
interface Slab {
  signs: { at: P; turn: number }[];
  /** Cracks in the order they open: from and to are moments 0..1 of the cracking. */
  cracks: { pts: P[]; from: number; to: number; thick: number }[];
  shards: Shard[];
}

/** A crack from a to b, always the same one, whichever of its two sides asks. */
function jagged(a: P, b: P, seed: number, u: number): P[] {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(2, Math.round(long / (u * 0.07)));
  return Array.from({ length: n + 1 }, (_, i) => {
    const k = i / n;
    const off = i && i < n ? (chance(i, seed) - 0.5) * u * 0.055 : 0;
    const slip = i && i < n ? (chance(i, seed + 5) - 0.5) * 0.5 : 0;
    const q = k + slip / n;
    return [mix(a[0], b[0], q) - ((b[1] - a[1]) / long) * off, mix(a[1], b[1], q) + ((b[0] - a[0]) / long) * off] as const;
  });
}

/** The slab for a box: where its signs, cracks and pieces are. */
function slabOf(o: Box, band: number, u: number): Slab {
  const c: P = [o.x + o.w * 0.52, o.y + o.h * 0.47];
  // A place on the edge of a box, k goes once around from the upper left corner.
  const edge = (b: Box, k: number): P => {
    let d = (((k % 1) + 1) % 1) * 2 * (b.w + b.h);
    if (d < b.w) return [b.x + d, b.y];
    if ((d -= b.w) < b.h) return [b.x + b.w, b.y + d];
    if ((d -= b.h) < b.w) return [b.x + b.w - d, b.y + b.h];
    return [b.x, b.y + b.h - (d - b.w)];
  };
  const inner: Box = { x: o.x + band / 2, y: o.y + band / 2, w: o.w - band, h: o.h - band };
  const deep: Box = { x: o.x + band, y: o.y + band, w: o.w - band * 2, h: o.h - band * 2 };
  const around2 = 2 * (o.w + o.h);
  const spot = (i: number): number => (i + 0.5) / RAYS;
  const signs = Array.from({ length: RAYS }, (_, i) => ({ at: edge(inner, spot(i)), turn: (chance(i, 4) - 0.5) * 0.12 }));
  const starts = Array.from({ length: RAYS }, (_, i) => edge(deep, spot(i)));
  const outs = Array.from({ length: RAYS }, (_, i) => edge(o, spot(i)));
  const knots = Array.from({ length: KNOTS }, (_, j): P => {
    const e = edge(o, spot(j * 2 + 0.5));
    const k = 0.36 + chance(j, 9) * 0.2;
    return [mix(c[0], e[0], k), mix(c[1], e[1], k)];
  });
  const ray = Array.from({ length: RAYS }, (_, i) => jagged(starts[i]!, knots[i >> 1]!, i + 20, u));
  const tail = Array.from({ length: RAYS }, (_, i) => jagged(outs[i]!, starts[i]!, i + 50, u));
  const hoop = Array.from({ length: KNOTS }, (_, j) => jagged(knots[j]!, knots[(j + 1) % KNOTS]!, j + 80, u));
  const spokes = [0, 2, 5].map((j) => ({ j, pts: jagged(knots[j]!, c, j + 95, u) }));
  const cracks = [
    ...ray.map((pts, i) => ({ pts, from: chance(i, 31) * 0.15, to: 0.5 + chance(i, 32) * 0.12, thick: 1 })),
    ...hoop.map((pts, j) => ({ pts, from: 0.55 + chance(j, 33) * 0.1, to: 0.85, thick: 0.8 })),
    ...spokes.map(({ pts }) => ({ pts, from: 0.6, to: 0.92, thick: 0.9 })),
    ...tail.map((pts, i) => ({ pts: [...pts].reverse(), from: 0.62 + chance(i, 34) * 0.1, to: 0.95, thick: 0.8 })),
  ];
  const back = (pts: P[]): P[] => [...pts].reverse();
  // The rim between two rays, with chips and with the corner of the slab when there is one.
  const rim = (i: number): P[] => {
    const [a, b] = [spot(i), spot(i + 1)];
    const corners = [0, o.w / around2, (o.w + o.h) / around2, (o.w * 2 + o.h) / around2, 1].filter((k) => k > a && k < b);
    const chip = Array.from({ length: 3 }, (_, n) => mix(a, b, (n + 1) / 4 + (chance(n + i * 3, 61) - 0.5) * 0.14));
    const near = (k: number): boolean => corners.some((q) => Math.abs(q - k) * around2 < u * 0.05);
    const at2 = (k: number, d: number): P => {
      const [x, y] = edge(o, k);
      const dx = x <= o.x + 0.01 ? d : x >= o.x + o.w - 0.01 ? -d : 0;
      const dy = y <= o.y + 0.01 ? d : y >= o.y + o.h - 0.01 ? -d : 0;
      return [x + dx, y + dy];
    };
    // A corner is cut off, not sharp.
    return [...chip.filter((k) => !near(k)).map((k, n) => ({ k, d: chance(n + i * 5, 62) * u * 0.018 })), ...corners.flatMap((q) => [{ k: q - (u * 0.035) / around2, d: 0 }, { k: q + (u * 0.03) / around2, d: 0 }])].sort((x, y) => x.k - y.k).map(({ k, d }) => at2(k, d));
  };
  const shard = (...parts: P[][]): Shard => {
    const pts = parts.flat();
    return { pts, mid: [pts.reduce((v, q) => v + q[0], 0) / pts.length, pts.reduce((v, q) => v + q[1], 0) / pts.length] };
  };
  const shards: Shard[] = [];
  for (let j = 0; j < KNOTS; j++) {
    const [a, b, n] = [j * 2, j * 2 + 1, (j * 2 + 2) % RAYS];
    shards.push(shard(rim(a), tail[b]!, ray[b]!, back(ray[a]!), back(tail[a]!)));
    shards.push(shard(rim(b), tail[n]!, ray[n]!, back(hoop[j]!), back(ray[b]!), back(tail[b]!)));
  }
  const spoke = (j: number): P[] => spokes.find((q) => q.j === j)!.pts;
  for (const [a, b] of [[0, 2], [2, 5], [5, 7]] as const) shards.push(shard(...Array.from({ length: b - a }, (_, i) => hoop[a + i]!), spoke(b % KNOTS), back(spoke(a))));
  return { signs, cracks, shards };
}

/** One sign: cut into the stone, and lit from its beginning to its end. */
function sign(g: Pen, i: number, [x, y]: P, size: number, turn: number, lit: number, over: number): void {
  const lines = SIGNS[i % SIGNS.length]!;
  const u = size / 6;
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.translate(-2 * u, -3 * u);
  g.lineCap = g.lineJoin = 'round';
  const run = (from: number, to: number): void => {
    g.beginPath();
    let gone = 0;
    const all = lines.reduce((v, l) => v + l.length / 2 - 1, 0);
    for (const l of lines) {
      for (let q = 2; q < l.length; q += 2) {
        const k = clamp01(to * all - gone++);
        if (k <= 0 || gone <= from * all) continue;
        g.moveTo(l[q - 2]! * u, l[q - 1]! * u);
        g.lineTo(mix(l[q - 2]!, l[q]!, k) * u, mix(l[q - 1]!, l[q + 1]!, k) * u);
      }
    }
  };
  if (lit < 1) {
    run(0, 1);
    g.save();
    g.translate(u * 0.28, u * 0.34);
    g.strokeStyle = '#a49cb8';
    g.lineWidth = u * 0.95;
    g.stroke();
    g.restore();
    g.strokeStyle = '#2a2334';
    g.lineWidth = u * 1.05;
    g.stroke();
  }
  if (lit > 0) {
    run(0, lit);
    g.strokeStyle = '#0f8f86';
    g.lineWidth = u * 1.5;
    g.stroke();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = '#19c7b0';
    for (const [w, a] of [[4.6, 0.12], [2.8, 0.22]] as const) {
      g.globalAlpha = a * (1 + over);
      g.lineWidth = u * w;
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = over > 0.3 ? '#ffffff' : '#c8fff0';
    g.lineWidth = u * (0.85 + over * 0.5);
    g.stroke();
  }
  g.restore();
}

/** The first part of a line, 0..1. */
function part(pts: readonly P[], k: number): P[] {
  const last = (pts.length - 1) * k;
  const n = Math.max(1, Math.ceil(last));
  const [a, b] = [pts[n - 1]!, pts[n]!];
  return [...pts.slice(0, n), [mix(a[0], b[0], last - n + 1), mix(a[1], b[1], last - n + 1)]];
}

/** A strip along a crack, wide where it began. All strips turn the same way round, so together they are one outline. */
function gash(g: Pen, pts: P[], k: number, wide: number): void {
  if (k <= 0 || wide <= 0) return;
  const line = part(pts, k);
  const n = line.length - 1;
  const side = (i: number, dir: number): P => {
    const [p, q] = [line[Math.max(0, i - 1)]!, line[Math.min(n, i + 1)]!];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const w = (wide / 2) * (k < 1 ? 1 - (i / n) ** 2 * 0.95 : 1) * (0.7 + chance(i, pts.length) * 0.6) * dir;
    return [line[i]![0] - ((q[1] - p[1]) / long) * w, line[i]![1] + ((q[0] - p[0]) / long) * w];
  };
  trace(g, [...line.map((_, i) => side(i, 1)), ...line.map((_, i) => side(n - i, -1))]);
}

function stone(g: Pen, o: Box, band: number, u: number): void {
  g.fillStyle = '#6d6580';
  g.fillRect(o.x, o.y, o.w, o.h);
  // Flat planes, as a mason leaves them, with the light from the upper left.
  const at2 = (x: number, y: number): P => [o.x + o.w * x, o.y + o.h * y];
  poly(g, '#7f7794', at2(0, 0), at2(1, 0), at2(0.62, 0.3), at2(0, 0.74));
  poly(g, '#8e86a4', at2(0, 0), at2(0.46, 0), at2(0.2, 0.36), at2(0, 0.42));
  poly(g, '#5b536d', at2(1, 0.26), at2(1, 1), at2(0.34, 1), at2(0.7, 0.62));
  poly(g, '#4c455d', at2(1, 0.62), at2(1, 1), at2(0.68, 1));
  // The sunk field inside the band of signs.
  const f: Box = { x: o.x + band, y: o.y + band, w: o.w - band * 2, h: o.h - band * 2 };
  const c = u * 0.05;
  const field = (d: number): P[] => [[f.x + c, f.y + d], [f.x + f.w - c, f.y + d], [f.x + f.w - d, f.y + c], [f.x + f.w - d, f.y + f.h - c], [f.x + f.w - c, f.y + f.h - d], [f.x + c, f.y + f.h - d], [f.x + d, f.y + f.h - c], [f.x + d, f.y + c]];
  g.save();
  g.globalAlpha *= 0.42;
  poly(g, '#2c2638', ...field(0));
  g.restore();
  g.lineWidth = u * 0.012;
  g.beginPath();
  trace(g, field(0));
  g.strokeStyle = '#2f293b';
  g.stroke();
  g.beginPath();
  const low = field(-u * 0.011);
  g.moveTo(...low[2]!);
  for (const q of low.slice(3, 7)) g.lineTo(...q);
  g.strokeStyle = '#a098b5';
  g.lineWidth = u * 0.007;
  g.stroke();
}

const runes: Forge = {
  ms: 2900,
  still: 0.655,
  cues: [[0.075, 'stamp'], [0.12, 'magic'], [0.27, 'magic'], [0.4, 'magic'], [0.54, 'zap'], [0.66, 'latch'], [0.745, 'boom'], [0.9, 'ding']],
  draw(s) {
    const { g, p, rest, calm, h } = s;
    const u = Math.min(rest.w, rest.h);
    const pad = u * 0.045;
    const o: Box = { x: rest.x - pad, y: rest.y - pad, w: rest.w + pad * 2, h: rest.h + pad * 2 };
    const band = u * 0.17;
    const { signs, cracks, shards } = slabOf(o, band, u);
    const broken = 0.745;
    const litAt = (i: number): number => 0.11 + 0.37 * (i / (RAYS - 1)) ** 0.82;
    // The slab comes up from below, heavy, and settles.
    const up = track(p, [0, h * 0.5], [0.075, -u * 0.012, easeOut], [0.11, 0]);
    const shiver = calm ? 0 : Math.sin(p * 900) * u * 0.004 * span(p, 0.54, 0.73) * (p < broken ? 1 : 0);
    const mint = calm ? 0.3 : 0.45;

    g.save();
    g.globalAlpha = span(p, 0, 0.05);
    g.translate(shiver, up);
    if (p >= 0.5) {
      lay(s);
      wash(g, rest, '#8ffbe0', mint * (1 - span(p, broken, 0.92)) ** 1.4);
    }
    const lights = (): void => {
      for (const [i, { at: q, turn }] of signs.entries()) {
        const lit = span(p, litAt(i), litAt(i) + 0.045);
        // All of them breathe in once before the stone gives way.
        const over = (calm ? 0.4 : 1) * Math.max(ring(p, litAt(i) + 0.04, 0.08), hump(p, 0.48, 0.58) * 0.8);
        sign(g, i, q, band * 0.62, turn, lit, over);
      }
    };
    const all = (): void => {
      g.beginPath();
      for (const q of shards) trace(g, q.pts);
    };
    if (p < broken) {
      g.save();
      g.translate(0, u * 0.03);
      all();
      g.fillStyle = '#2b2436';
      g.fill();
      g.restore();
      g.save();
      all();
      g.clip();
      stone(g, o, band, u);
      for (let i = 0; i < RAYS; i++) glow(g, ...signs[i]!.at, band * 1.5, '#0c8f86', 0.5 * span(p, litAt(i), litAt(i) + 0.06));
      g.restore();
      lights();
    }
    const open = span(p, 0.54, 0.73);
    const wide = u * (0.012 + 0.026 * easeIn(open));
    const cut = (more: number): void => {
      g.beginPath();
      for (const c of cracks) gash(g, c.pts, easeOut(span(open, c.from, c.to)), wide * c.thick * more);
    };
    if (p >= broken) {
      shards.forEach((q, i) => {
        const dx = (q.mid[0] - (o.x + o.w / 2)) / o.w;
        const dy = (q.mid[1] - o.y) / o.h;
        // What holds the rest goes first: the lower pieces, then those above them.
        const start = broken + 0.012 + 0.045 * (1 - dy) + chance(i, 71) * 0.015;
        const k = span(p, broken, start);
        const fall = span(p, start, start + 0.115);
        if (fall >= 1) return;
        g.save();
        g.globalAlpha *= 1 - easeIn(fall);
        g.translate(q.mid[0] + dx * u * (0.04 * k + 0.5 * fall), q.mid[1] + (dy - 0.5) * u * 0.05 * k + h * 0.85 * fall * fall - u * 0.05 * Math.sin(Math.PI * Math.min(1, fall * 2)));
        g.rotate((chance(i, 72) - 0.5) * 2.2 * fall + dx * fall);
        // The gaps between the pieces are the cracks that were there before.
        g.scale(0.95 - fall * 0.12, (0.95 - fall * 0.12) * (1 - 0.35 * fall));
        g.translate(-q.mid[0], -q.mid[1]);
        g.save();
        g.translate(0, u * 0.03);
        g.beginPath();
        trace(g, q.pts);
        g.fillStyle = '#2b2436';
        g.fill();
        g.restore();
        g.beginPath();
        trace(g, q.pts);
        g.strokeStyle = '#a7f7e6';
        g.lineWidth = u * (0.012 + 0.03 * (1 - span(p, broken, broken + 0.04)));
        g.stroke();
        g.clip();
        stone(g, o, band, u);
        for (let n = 0; n < RAYS; n++) if (Math.hypot(signs[n]!.at[0] - q.mid[0], signs[n]!.at[1] - q.mid[1]) < u * 0.42) sign(g, n, signs[n]!.at, band * 0.62, signs[n]!.turn, 1, 0);
        g.restore();
      });
      // Crumbs from the cracks.
      for (let i = 0; i < (calm ? 9 : 20); i++) {
        const c = cracks[i % cracks.length]!.pts;
        const [x, y] = c[Math.floor(chance(i, 75) * c.length)]!;
        const k = span(p, broken + chance(i, 76) * 0.05, 0.86 + chance(i, 77) * 0.06);
        if (k <= 0 || k >= 1) continue;
        const r = u * (0.008 + chance(i, 78) * 0.016) * (1 - k * 0.5);
        g.save();
        g.translate(x + (chance(i, 79) - 0.5) * u * 0.6 * k, y - u * 0.16 * k + h * 0.7 * k * k);
        g.rotate(k * 9 * (chance(i, 80) - 0.5));
        poly(g, i % 2 ? '#8e86a4' : '#4c455d', [-r, r * 0.6], [r * 0.2, -r], [r, r * 0.7]);
        g.restore();
      }
    }
    // The light of the cracks goes out as the pieces move apart.
    const shine = 1 - span(p, broken, broken + 0.03);
    if (open > 0 && shine > 0) {
      g.save();
      g.globalAlpha *= shine;
      // The dark lip of the crack, then the light, and in it the meme.
      cut(1.9);
      g.fillStyle = '#0d5a5a';
      g.fill();
      g.save();
      all();
      g.clip();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = g.lineJoin = 'round';
      g.strokeStyle = '#0c7c74';
      g.beginPath();
      for (const c of cracks) {
        const k = easeOut(span(open, c.from, c.to));
        if (k > 0) part(c.pts, k).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      }
      for (const [w, a] of [[9, 0.16], [5, 0.24]] as const) {
        g.globalAlpha = a * shine;
        g.lineWidth = wide * w;
        g.stroke();
      }
      g.restore();
      g.save();
      cut(1.25);
      g.clip();
      lay(s);
      wash(g, o, '#8ffbe0', mint);
      g.restore();
      g.restore();
    }
    g.restore();
  },
};

// ---------------------------------------------------------------- folds

type Rgb = readonly [number, number, number];
/** A colour on the way from cold to white hot, made lighter (light above .5) or darker. */
function ramp(stops: readonly Rgb[], k: number, light = 0.5, depth = 0.66): string {
  const v = clamp01(k) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(v));
  const to = light > 0.5 ? [255, 233, 216] : [18, 6, 15];
  return `rgb(${[0, 1, 2].map((c) => Math.round(mix(mix(stops[i]![c]!, stops[i + 1]![c]!, v - i), to[c]!, Math.abs(light - 0.5) * depth))).join(' ')})`;
}
const STEEL: readonly Rgb[] = [[62, 70, 92], [112, 42, 40], [208, 62, 20], [244, 138, 30], [255, 218, 142]];
const STEEL_LIT: readonly Rgb[] = [[176, 190, 212], [190, 92, 62], [246, 116, 38], [255, 192, 74], [255, 248, 216]];

/** Where a place of a flat piece, 0..1 across and down, is on the stage. */
type Plane = (u: number, v: number) => P;
const flat = (b: Box): Plane => (u, v) => [b.x + b.w * u, b.y + b.h * v];

function face(g: Pen, at2: Plane, color: string, alpha = 1, how: GlobalCompositeOperation = 'source-over'): void {
  if (alpha <= 0) return;
  g.save();
  g.globalCompositeOperation = how;
  g.globalAlpha *= clamp01(alpha);
  poly(g, color, at2(0, 0), at2(1, 0), at2(1, 1), at2(0, 1));
  g.restore();
}

/** The pattern that folding leaves in steel: bands that run in waves, off the edge and back. */
function damask(g: Pen, at2: Plane, bands: number, color: string, seed: number, alpha = 1): void {
  if (alpha <= 0) return;
  const line = (i: number): P[] =>
    Array.from({ length: 25 }, (_, n) => {
      const u = n / 24;
      const v = -0.25 + (1.5 * i) / (bands * 2);
      const big = 0.13 * Math.sin(u * 8.2 + seed + v * 2.6) * (0.75 + 0.5 * Math.sin(v * 5 + seed * 1.7));
      return at2(u, clamp01(v + big + 0.05 * Math.sin(u * 19 + seed * 3 - v * 9) + 0.014 * Math.sin(u * 41 + v * 23)));
    });
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < bands; i++) {
    const w = 0.24 + 0.26 * chance(i, seed);
    trace(g, [...line(i * 2 + 1 - w), ...line(i * 2 + 1 + w).reverse()]);
  }
  g.fill();
  g.restore();
}
/** Polished steel has flat lights across it. */
function sheen(g: Pen, at2: Plane, alpha: number): void {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha *= alpha;
  poly(g, '#eaf1ff', at2(0.1, 0), at2(0.3, 0), at2(0.2, 1), at2(0, 1));
  poly(g, '#eaf1ff', at2(0.35, 0), at2(0.39, 0), at2(0.29, 1), at2(0.25, 1));
  poly(g, '#eaf1ff', at2(0.72, 0), at2(0.9, 0), at2(0.8, 1), at2(0.62, 1));
  g.restore();
}

/** The near side of a piece that lies: every fold doubles the layers. */
function layers(g: Pen, b: Box, thick: number, n: number, k: number): void {
  if (thick <= 0) return;
  g.fillStyle = ramp(STEEL, k * 0.72);
  g.fillRect(b.x, b.y + b.h - 0.5, b.w, thick + 0.5);
  g.fillStyle = ramp(STEEL_LIT, k * 0.62);
  g.globalAlpha *= 0.55;
  for (let i = 0; i < n; i++) g.fillRect(b.x, b.y + b.h + (thick * (i + 0.2)) / n, b.w, (thick * 0.36) / n);
  g.globalAlpha /= 0.55;
}

/** A piece that turns around a line. `hinge` is one end of it, `out` the way it reaches when it lies open; turn 0 is open, 1 lies on its neighbour. */
function turning(hinge: P, along: P, out: P, turn: number, eye: P, far: number): Plane {
  const a = Math.PI * turn;
  const [c, z0] = [Math.cos(a), Math.sin(a)];
  const long = Math.hypot(...out);
  return (u, v) => {
    const z = long * v * z0;
    const f = 1 / (1 - z / far);
    const x = hinge[0] + along[0] * u + out[0] * v * c;
    const y = hinge[1] + along[1] * u + out[1] * v * c;
    return [eye[0] + (x - eye[0]) * f, eye[1] + (y - eye[1]) * f - z * 0.42];
  };
}

/** A forging hammer, its face at (0, 0), the handle to the right. */
function sledge(g: Pen, u: number): void {
  g.save();
  g.scale(u / 100, u / 100);
  shape(g, 'M8-34L150-58 152-46 8-20Z', { fill: '#5b3417' });
  shape(g, 'M8-34L150-58 151-52 8-28Z', { fill: '#9a6330' });
  shape(g, 'M-17-4L-20-46-14-56H15L21-46 18-4 12 0H-12Z', { fill: '#2b0d14' });
  shape(g, 'M-14-5L-16-45-11-52H12L17-45 15-5Z', { fill: '#a80f1e' });
  shape(g, 'M-14-5L-16-45-11-52H3L-2-5Z', { fill: '#e5232b' });
  shape(g, 'M-16-45L-11-52H12L17-45Z', { fill: '#ff7a66' });
  shape(g, 'M-15-10H16L15-4 11-1H-11L-14-4Z', { fill: '#c9ccd6' });
  shape(g, 'M2-10H16L15-4 11-1H1Z', { fill: '#7e8494' });
  g.restore();
}

const BLOWS = [0.265, 0.325, 0.5, 0.56] as const;
const folds: Forge = {
  ms: 3100,
  still: 0.705,
  cues: [[0.03, 'swish'], [0.205, 'fold'], [0.265, 'hammer'], [0.325, 'hammer'], [0.45, 'fold'], [0.5, 'hammer'], [0.56, 'bighammer'], [0.645, 'paper'], [0.72, 'fold'], [0.82, 'fold'], [0.9, 'ding']],
  draw(s) {
    const { g, p, rest, calm } = s;
    const u = Math.min(rest.w, rest.h);
    const [cx, cy] = middle(rest);
    const eye: P = [cx, cy];
    const far = Math.max(rest.w, rest.h) * 1.9;
    // Outside it is steel again soon. Inside, where the picture is, the heat stays longer.
    const k = track(p, [0, 1], [0.2, 0.92], [0.45, 0.74], [0.56, 0.6], [0.65, 0]);
    const core = track(p, [0.63, 0.86], [0.76, 0.7], [0.93, 0]);
    const [low, lit] = [ramp(STEEL, k), ramp(STEEL_LIT, k)];
    const jolt = calm ? 0 : BLOWS.reduce<number>((v, b) => v + ring(p, b, 0.03), 0) * u * 0.008 * Math.sin(p * 700);
    g.save();
    g.translate(0, jolt);
    g.globalAlpha = span(p, 0, 0.05);

    // Every blow makes the billet longer and thinner.
    const third = rest.h / 3;
    const W = rest.w;
    const pushed = (at2: number): number => easeOut(span(p, at2, at2 + 0.035));
    const [b1, b2, b3, b4] = BLOWS.map(pushed) as [number, number, number, number];
    const first = p < 0.38;
    const wide = first ? W * (0.31 + 0.14 * b1 + 0.17 * b2) : W * (0.31 + 0.27 * b3 + 0.42 * b4);
    const high = first ? u * 0.27 : mix(mix(u * 0.27, third * 0.9, b3), third, b4);
    const thick = u * (first ? 0.1 - 0.025 * b1 - 0.025 * b2 : 0.1 - 0.025 * b3 - 0.03 * b4);
    const bands = first ? (b2 > 0 ? 6 : 4) : b4 > 0 ? 13 : 9;

    if (p < 0.62) {
      const come = track(p, [0, -s.w * 0.5], [0.075, u * 0.03, easeOut], [0.1, 0]);
      const second = !first;
      const [from, till] = second ? [0.365, 0.45] : [0.115, 0.205];
      const turn = easeIn(span(p, from, till)) * 0.35 + smooth(span(p, from, till)) * 0.65;
      const folded = p >= till;
      // The two halves: one lies, the other comes over it. Then the folded piece moves to the middle.
      const half = folded ? wide : W * 0.31;
      const shift = (second ? 1 : -1) * (W * 0.155) * (1 - easeBoth(span(p, till, till + 0.045))) + come;
      const b: Box = { x: cx - half / 2 + shift, y: cy - high / 2, w: half, h: high };
      const t2 = folded ? thick : u * 0.05;
      glow(g, b.x + b.w / 2, cy, Math.max(b.w, u * 0.5), '#ff7a1e', 0.5 * k * (calm ? 0.6 : 1));
      // A shadow, so that it lies on something.
      oval(g, b.x + b.w / 2, b.y + b.h + t2, b.w * 0.56, u * 0.03, { fill: 'rgb(0 0 0 / .35)' });
      layers(g, b, t2, folded ? (second ? 8 : 4) : second ? 4 : 2, k);
      face(g, flat(b), low);
      damask(g, flat(b), bands, lit, second ? 7 : 3);
      rims(g, b, u, k);
      if (!folded) {
        const right = second ? -1 : 1;
        const hx = right > 0 ? b.x + b.w : b.x;
        const flap = turning([hx, b.y], [0, b.h], [right * half, 0], turn, eye, far);
        const plane: Plane = (a, v) => flap(v, a);
        if (turn < 0.5) layersOf(g, plane, t2 * Math.cos(Math.PI * turn), k);
        face(g, plane, low);
        damask(g, plane, bands, lit, second ? 9 : 5);
        // It loses the light while it stands.
        face(g, plane, '#2b0d14', 0.3 * Math.sin(Math.PI * turn));
        if (turn > 0.5) layersOf(g, plane, -t2 * Math.cos(Math.PI * turn), k);
      }
      if (second && p > till && p < 0.62) face(g, flat(b), '#fff4c4', 0.35 * ring(p, till, 0.05));
      const snap = first ? 0.205 : 0.45;
      sparks(g, cx + shift, cy, span(p, snap, snap + 0.11), { n: calm ? 8 : 16, reach: u * 0.45, seed: second ? 12 : 11, up: 0.5 });
      BLOWS.forEach((at2, i) => sparks(g, cx, cy, span(p, at2, at2 + 0.13), { n: calm ? 12 : 26, reach: u * (i === 3 ? 0.85 : 0.65), seed: 20 + i, up: 0.7 }));
      // The hammer: up, a short wait, down, and it jumps off the steel.
      const lift = track(p, [0.205, 1.5], [0.24, 0.9], [0.247, 0.94], [0.265, 0, easeIn], [0.29, 0.6, easeOut], [0.302, 0.64], [0.325, 0, easeIn], [0.38, 1.6, easeOut], [0.44, 1.5], [0.474, 0.9], [0.481, 0.95], [0.5, 0, easeIn], [0.526, 0.72, easeOut], [0.537, 0.76], [0.56, 0, easeIn], [0.62, 1.7, easeOut]);
      if (p > 0.205 && lift < 1.6) {
        const size = u * 0.8;
        g.save();
        g.globalAlpha *= 1 - span(lift, 1.2, 1.6);
        g.translate(cx + size * 1.3, cy - size * 0.36);
        g.rotate(lift * 0.62);
        g.translate(-size * 1.3, size * 0.36);
        sledge(g, size);
        g.restore();
      }
    }

    // The letter: the upper third lies on top, so it opens first.
    if (p >= 0.6) {
      const on = span(p, 0.6, 0.62);
      const press = hump(p, 0.6, 0.64) * 0.05;
      const top = track(p, [0.63, 1], [0.725, 0, (q) => easeBoth(q) * 0.5 + q * q * 0.5], [0.745, 0.05, easeOut], [0.765, 0, easeIn]);
      const under = track(p, [0.73, 1], [0.82, 0, (q) => easeBoth(q) * 0.5 + q * q * 0.5], [0.838, 0.05, easeOut], [0.856, 0, easeIn]);
      const cool = 1 - span(p, 0.8, 0.93);
      const y0 = rest.y + third;
      const y1 = rest.y + third * 2;
      const depth = u * 0.045 * cool;
      g.save();
      g.globalAlpha *= on;
      g.translate(0, press * u * 0.3);
      glow(g, cx, cy, Math.max(rest.w, rest.h) * 0.6, '#ff7a1e', 0.4 * k * (calm ? 0.6 : 1));
      const lying: Box = { x: rest.x, y: y0, w: rest.w, h: third };
      layers(g, lying, depth, 8, k);
      const edge = (b: Box, a: number): void => {
        g.save();
        g.globalAlpha *= a;
        rims(g, b, u, k);
        g.restore();
      };
      const panel = (plane: Plane, from: number, turn: number, seed: number): void => {
        const back = turn > 0.5;
        if (back) {
          face(g, plane, low);
          damask(g, plane, 13, lit, seed);
          sheen(g, plane, 0.2 * (1 - k));
        } else {
          strips(s, plane, from);
          redden((color, alpha, how) => face(g, plane, color, alpha, how), core);
          damask(g, plane, 13, ramp(STEEL_LIT, core), seed, 0.3 * Math.min(1, cool * 1.6));
        }
        face(g, plane, '#2b0d14', 0.34 * Math.sin(Math.PI * turn));
      };
      if (p >= 0.856) {
        // All open: one whole picture again.
        layers(g, { x: rest.x, y: y1, w: rest.w, h: third }, depth, 4, k);
        lay(s);
        redden((color, alpha, how) => wash(g, rest, color, alpha, how), core);
        for (const [i, seed] of [7, 7, 15].entries()) damask(g, flat({ x: rest.x, y: rest.y + third * i, w: rest.w, h: third }), 13, ramp(STEEL_LIT, core), seed, 0.3 * Math.min(1, cool * 1.6));
      } else {
        if (top < 1 || under < 1) panel(flat(lying), 1, 0, 7);
        // The lower third.
        if (under < 1 || top < 1) {
          const plane = turning([rest.x, y1], [rest.w, 0], [0, third], under, eye, far);
          if (under < 0.02) layers(g, { x: rest.x, y: y1, w: rest.w, h: third }, depth, 4, k);
          face(g, flat(lying), '#000', 0.34 * Math.max(0, Math.sin(Math.PI * under)) * (under > 0.5 ? 1 : 0.4));
          panel(plane, 2, under, 15);
        }
        const plane = turning([rest.x, y0], [rest.w, 0], [0, -third], top, eye, far);
        if (top > 0.5) face(g, flat(lying), '#000', 0.34 * Math.sin(Math.PI * top));
        panel(plane, 0, top, 7);
        if (top > 0.97) edge(lying, 1);
      }
      // The creases stay for a while.
      for (const [y, on2] of [[y0, 1 - top], [y1, 1 - under]] as const) {
        if (on2 < 0.9) continue;
        g.globalAlpha = 0.55 * cool;
        g.fillStyle = '#4a1410';
        g.fillRect(rest.x, y - u * 0.003, rest.w, u * 0.006);
        g.fillStyle = heat(0.5 + core * 0.5);
        g.fillRect(rest.x, y + u * 0.003, rest.w, u * 0.003);
      }
      g.restore();
      sparks(g, cx, y0, span(p, 0.722, 0.84), { n: calm ? 7 : 16, reach: u * 0.4, seed: 31 });
      sparks(g, cx, y1, span(p, 0.818, 0.93), { n: calm ? 7 : 16, reach: u * 0.4, seed: 32 });
    }
    g.restore();
  },
};

/** The long edges of a piece catch the light. */
function rims(g: Pen, b: Box, u: number, k: number): void {
  const d = u * 0.012;
  poly(g, ramp(STEEL_LIT, k + 0.22 * Math.min(1, k * 4)), [b.x, b.y], [b.x + b.w, b.y], [b.x + b.w - d, b.y + d], [b.x + d, b.y + d]);
  poly(g, ramp(STEEL_LIT, k + 0.1 * Math.min(1, k * 4)), [b.x, b.y], [b.x + d, b.y + d], [b.x + d, b.y + b.h - d], [b.x, b.y + b.h]);
  poly(g, ramp(STEEL, k * 0.8), [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x + b.w - d, b.y + b.h - d], [b.x + b.w - d, b.y + d]);
}
/** The near side of a piece in the air. */
function layersOf(g: Pen, at2: Plane, thick: number, k: number): void {
  const [a, b] = [at2(0, 1), at2(1, 1)];
  poly(g, ramp(STEEL, k * 0.72), a, b, [b[0], b[1] + thick], [a[0], a[1] + thick]);
}
/** A third of the meme on a piece that turns around a level line: narrow rows, each as wide as it is there. */
function strips({ g, meme }: Scene, at2: Plane, from: number): void {
  const n = 14;
  const row = meme.height / 3 / n;
  g.save();
  g.beginPath();
  trace(g, [at2(0, 0), at2(1, 0), at2(1, 1), at2(0, 1)]);
  g.clip();
  for (let i = 0; i < n; i++) {
    // The upper third is measured from its hinge upwards.
    const [v0, v1] = from ? [i / n, (i + 1) / n] : [1 - i / n, 1 - (i + 1) / n];
    const [a, b, c] = [at2(0, v0), at2(1, v0), at2(0, v1)];
    if (c[1] - a[1] > 0.05) g.drawImage(meme, 0, (meme.height / 3) * from + row * i, meme.width, row, Math.min(a[0], c[0]) - 1, a[1], b[0] - a[0] + Math.abs(a[0] - c[0]) * 2 + 2, c[1] - a[1] + 0.7);
  }
  g.restore();
}

// ---------------------------------------------------------------- fire

/** A place along the fire, 0 where it begins and 1 at its tip, and so far to the side. */
type Stream = (k: number, off: number) => P;
interface Fire {
  /** Half its width along the way. */
  wide: (k: number) => number;
  /** How many tongues each side has, and how far they have moved: 1 is one tongue further. */
  tongues: number;
  time: number;
  /** How far a tongue stands out, 0..1 of the width, and how far it leans along the fire. */
  out: number;
  lean: number;
  /** How round it is where it begins. */
  cap?: number;
}
/** A fire with a shape: one body whose sides are large tongues that move along it, each with a sharp tip. */
function flame(g: Pen, at2: Stream, { wide, tongues, time, out, lean, cap = 0 }: Fire, color: string | CanvasGradient, size = 1): void {
  const curve = (c: P, e: P): void => g.quadraticCurveTo(c[0], c[1], e[0], e[1]);
  const w = (k: number): number => wide(clamp01(k)) * size;
  const ends = (shift: number): number[] => {
    const f = (((time + shift) % 1) + 1) % 1;
    return Array.from({ length: tongues + 1 }, (_, j) => (j + f) / tongues).filter((k) => k > 0.04 && k < 0.93);
  };
  // Tongues are not all as long as each other, and keep their length while they move.
  const long = (k: number, shift: number): number => out * (0.65 + 0.7 * chance(Math.round(k * tongues - time - shift), 3 + shift * 8));
  g.beginPath();
  g.moveTo(...at2(0, w(0)));
  let a = 0;
  for (const b of ends(0)) {
    const m = mix(a, b, 0.6);
    curve(at2(m, w(m) * 1.06), at2(b + lean, w(b) * (1 + long(b, 0))));
    curve(at2(b + lean * 0.15, w(b) * (1 + long(b, 0) * 0.25)), at2(b, w(b) * 0.8));
    a = b;
  }
  curve(at2(mix(a, 1, 0.6), w(mix(a, 1, 0.5)) * 0.9), at2(1 + lean * 0.5, 0));
  const low = ends(0.5).reverse();
  low.forEach((b, i) => {
    const m = mix(b, i ? low[i - 1]! : 1, 0.45);
    curve(at2(m, -w(m)), at2(b, -w(b) * 0.8));
    curve(at2(b + lean * 0.15, -w(b) * (1 + long(b, 0.5) * 0.25)), at2(b + lean, -w(b) * (1 + long(b, 0.5))));
  });
  curve(at2((low[low.length - 1] ?? 1) * 0.5, -w(0.2) * 1.06), at2(0, -w(0)));
  if (cap) g.bezierCurveTo(...at2(-cap, -w(0)), ...at2(-cap, w(0)), ...at2(0, w(0)));
  g.closePath();
  g.fillStyle = color;
  g.fill();
}
const FIRE = ['#b3201a', '#f0521a', '#ff9a24', '#ffd75a'] as const;

// ---------------------------------------------------------------- meteor

/** The stone from the sky, on a circle of radius 1: its upper and its lower outline from left to right. */
const LID: readonly P[] = [[-1, 0], [-1.04, 0.36], [-0.66, 0.66], [-0.34, 0.99], [0.22, 0.93], [0.6, 0.72], [0.82, 0.3], [1, 0]];
const BOWL: readonly P[] = [[-1, 0], [-0.8, 0.5], [-0.38, 0.72], [0.02, 0.98], [0.52, 0.86], [0.86, 0.5], [1, 0]];
const SEAM = [0, 0.05, -0.06, 0.04, -0.05, 0.06, -0.03, 0.05, 0];
const ROCK: readonly Rgb[] = [[60, 50, 72], [104, 44, 48], [206, 66, 26], [250, 156, 44], [255, 232, 170]];

/** A piece of rock: a plane in the middle and flat facets around it, each with a light of its own. */
function facets(g: Pen, heart: P, pts: readonly P[], k: number, seed: number): void {
  const inner = pts.map(([x, y], i): P => {
    const z = 0.42 + chance(i, seed) * 0.26;
    return [mix(heart[0], x, z), mix(heart[1], y, z)];
  });
  g.lineJoin = 'round';
  // Closes the hairline between two facets.
  g.lineWidth = 0.014;
  const plane = (lit: number, ...q: P[]): void => {
    g.beginPath();
    trace(g, q);
    g.fillStyle = g.strokeStyle = ramp(ROCK, k * (0.75 + lit * 0.3), lit);
    g.fill();
    g.stroke();
  };
  pts.forEach((a, i) => {
    const n = (i + 1) % pts.length;
    const b = pts[n]!;
    // Light from the upper left, a little by chance.
    const side = Math.atan2((a[1] + b[1]) / 2 - heart[1], (a[0] + b[0]) / 2 - heart[0]);
    const lit = 0.5 + 0.46 * Math.cos(side + 2.2);
    plane(clamp01(lit + (chance(i, seed + 1) - 0.5) * 0.3), a, b, inner[i]!);
    plane(clamp01(lit * 0.8 + 0.12 + (chance(i, seed + 2) - 0.5) * 0.24), b, inner[n]!, inner[i]!);
  });
  plane(0.62, ...inner);
}

const HIT = 0.335;
const meteor: Forge = {
  ms: 3200,
  still: 0.735,
  cues: [[0.1, 'fall'], [HIT, 'boom'], [0.5, 'latch'], [0.555, 'latch'], [0.61, 'zap'], [0.665, 'magic'], [0.78, 'swish'], [0.9, 'ding']],
  draw(s) {
    const { g, p, w, h, rest, calm, table } = s;
    const u = Math.min(rest.w, rest.h);
    const [cx, cy] = middle(rest);
    // It falls on a hill at night, or on the table that is there.
    const ground = cy + u * 0.32;
    const r = u * 0.34;
    const world = span(p, 0, 0.07) * (1 - span(p, 0.8, 0.91));
    const jolt = calm ? 0 : Math.sin(p * 800) * u * (0.03 * ring(p, HIT, 0.1) + 0.006 * (ring(p, 0.5, 0.03) + ring(p, 0.555, 0.03) + ring(p, 0.61, 0.04)));
    const landed = p >= HIT;

    g.save();
    g.translate(jolt * 0.6, jolt);
    g.globalAlpha = world;
    if (world > 0 && !table) {
      // The night: it has no edges, so it lies on any page.
      const sky = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.62);
      sky.addColorStop(0, '#1c2350');
      sky.addColorStop(0.55, 'rgb(18 20 52 / .85)');
      sky.addColorStop(1, 'rgb(18 20 52 / 0)');
      g.fillStyle = sky;
      g.fillRect(-u, -u, w + u * 2, h + u * 2);
      for (let i = 0; i < 26; i++) {
        const [x, y] = [chance(i, 41) * w, chance(i, 42) * (ground - u * 0.1)];
        const z = u * (0.006 + chance(i, 43) * 0.012) * (0.75 + 0.25 * Math.sin(p * 20 + i * 2));
        poly(g, i % 4 ? '#b9c6f2' : '#ffe6b0', [x, y - z * 1.6], [x + z * 0.5, y], [x, y + z * 1.6], [x - z * 0.5, y]);
      }
    }

    // Where it comes from, and the way down: slow and far, then very near.
    const from: P = [cx + Math.min(w * 0.44, u * 1.15), cy - Math.min(h * 0.46, u * 0.95)];
    const way = (k: number): P => [mix(from[0], cx, k) + Math.sin(k * Math.PI) * u * 0.06, mix(from[1], ground - r * 0.45, k) - Math.sin(k * Math.PI) * u * 0.05];
    const fallen = span(p, 0.05, HIT) ** 2.6;
    const [sx, sy] = way(fallen);

    // The ground: a low hill that ends in the dark.
    if (world > 0) {
      const wideG = Math.max(w, u * 2.4) / 2;
      const fade = (color: string, side: string): CanvasGradient => {
        const f = g.createLinearGradient(cx - wideG, 0, cx + wideG, 0);
        f.addColorStop(0, side);
        f.addColorStop(0.25, color);
        f.addColorStop(0.75, color);
        f.addColorStop(1, side);
        return f;
      };
      if (!table) {
        const [top, body, deep] = [fade('#6b4663', 'rgb(107 70 99 / 0)'), fade('#472b49', 'rgb(71 43 73 / 0)'), fade('#2d1a33', 'rgb(45 26 51 / 0)')];
        const hill = (d: number): P[] => [[cx - wideG, ground + u * (0.1 + d)], [cx - u * 0.95, ground + u * (0.02 + d)], [cx - u * 0.4, ground + u * (0.035 + d)], [cx + u * 0.15, ground - u * (0.015 - d)], [cx + u * 0.8, ground + u * (0.03 + d)], [cx + wideG, ground + u * (0.08 + d)]];
        poly(g, top, ...hill(0), [cx + wideG, h + u], [cx - wideG, h + u]);
        poly(g, body, ...hill(0.055), [cx + wideG, h + u], [cx - wideG, h + u]);
        poly(g, deep, [cx - wideG, ground + u * 0.32], [cx - u * 0.5, ground + u * 0.22], [cx + u * 0.1, ground + u * 0.3], [cx + u * 0.75, ground + u * 0.2], [cx + wideG, ground + u * 0.3], [cx + wideG, h + u], [cx - wideG, h + u]);
      }
      // What is coming lights the ground before it is there.
      if (!landed) {
        g.save();
        g.globalAlpha *= easeIn(fallen) * 0.7;
        g.scale(1, 0.22);
        glow(g, cx, (ground + u * 0.03) / 0.22, u * 0.8, '#ff8a2a');
        g.restore();
      }
    }

    if (!landed) {
      const size = u * (0.012 + 0.27 * fallen ** 1.3);
      const back = way(Math.max(0, fallen - 0.02));
      const a = fallen > 0.001 ? Math.atan2(sy - back[1], sx - back[0]) : 2.4;
      const long = size * 1.5 + u * 0.95 * Math.min(1, fallen * 2.4);
      const time = p * 26;
      const tail = (more: number): Stream => (k, off) => {
        const x = -k * long * more + size * 0.15;
        const y = off + Math.sin(k * 5 - time * 0.9) * size * 0.16 * k;
        return [sx + Math.cos(a) * x - Math.sin(a) * y, sy + Math.sin(a) * x + Math.cos(a) * y];
      };
      glow(g, sx, sy, size * 5 + u * 0.09, '#ffb45a', (calm ? 0.4 : 0.7) * span(p, 0.03, 0.09));
      const shape2 = { tongues: 4, time, out: 0.42, lean: 0.12, cap: (size * 1.5) / long };
      flame(g, tail(1), { ...shape2, wide: (k) => size * 1.32 * (1 - k) ** 0.75 }, FIRE[0]);
      flame(g, tail(0.8), { ...shape2, wide: (k) => size * 1.2 * (1 - k) ** 0.8, time: time + 0.3 }, FIRE[1]);
      flame(g, tail(0.6), { ...shape2, wide: (k) => size * 1.1 * (1 - k) ** 0.9, time: time + 0.6 }, FIRE[2]);
      flame(g, tail(0.4), { ...shape2, wide: (k) => size * 1.0 * (1 - k), time: time + 0.1, out: 0.25 }, FIRE[3]);
      if (size > u * 0.03) {
        g.save();
        g.translate(sx, sy);
        g.rotate(p * 14);
        g.scale(size, size);
        facets(g, [-0.1, 0.1], [...LID.slice(1, -1), ...[...BOWL].slice(1, -1).reverse().map(([x, y]): P => [x, -y])].map(([x, y]): P => [x * 0.9, -y * 0.9]), 0.72, 5);
        g.restore();
      }
      if (fallen < 0.02) {
        // At first it is only a star that is brighter than the others.
        const z = u * 0.05 * span(p, 0.02, 0.08) * (1 - fallen * 40);
        poly(g, '#fff6dc', [sx, sy - z], [sx + z * 0.14, sy - z * 0.14], [sx + z, sy], [sx + z * 0.14, sy + z * 0.14], [sx, sy + z], [sx - z * 0.14, sy + z * 0.14], [sx - z, sy], [sx - z * 0.14, sy - z * 0.14]);
      }
      g.restore();
      return;
    }

    // ---- it has landed
    const since = span(p, HIT, HIT + 0.05);
    const open = easeOut(since);
    const heatK = track(p, [HIT, 1], [0.47, 0.5], [0.62, 0.36], [0.68, 0.3], [0.8, 0.15]);
    const sink = easeIn(span(p, 0.8, 0.92)) * u * 0.25;
    const [rx, ry] = [u * 0.6 * open, u * 0.15 * open];
    const lipY = ground + u * 0.06;
    const lip = (k: number, seed: number): P[] => Array.from({ length: 18 }, (_, i) => [cx + Math.cos((i / 18) * TAU) * rx * k * (0.94 + chance(i, seed) * 0.12), lipY + Math.sin((i / 18) * TAU) * ry * k * (0.92 + chance(i, seed) * 0.2) - (i > 9 ? u * 0.012 : 0)]);
    // The trail stays in the sky for a moment.
    if (p < 0.5) {
      g.save();
      g.globalAlpha *= 0.5 * (1 - span(p, HIT, 0.5)) ** 2;
      const n = 12;
      g.beginPath();
      trace(g, [...Array.from({ length: n }, (_, i): P => { const [x, y] = way(i / n); return [x - u * 0.004 * i, y - u * 0.004 * i]; }), ...Array.from({ length: n }, (_, i): P => { const [x, y] = way(1 - (i + 1) / n); return [x + u * 0.004 * (n - i), y + u * 0.004 * (n - i)]; })]);
      g.fillStyle = '#ffb066';
      g.fill();
      g.restore();
    }
    if (world > 0) {
      const back = lip(1.17, 51);
      // Earth is thrown up, cloth is burnt.
      const [high, low, edge] = table ? ['#5a2a1e', '#2a1013', '#7a3a22'] : ['#7d5470', '#4a2d4a', '#8d6079'];
      poly(g, high, ...back);
      poly(g, low, ...back.map(([x, y]): P => [x, y + u * 0.022]));
      poly(g, edge, ...lip(1.04, 52));
      poly(g, '#1d0f22', ...lip(0.96, 52));
      g.save();
      g.beginPath();
      trace(g, lip(0.96, 52));
      g.clip();
      g.translate(0, lipY);
      g.scale(1, 0.35);
      glow(g, cx, 0, rx * 1.1, '#ff6a1c', 0.35 + heatK * 0.6);
      g.restore();
    }

    // The stone. Its lid turns around the far edge, as a shell does.
    const rock = calm ? 0 : (ring(p, 0.5, 0.05) - ring(p, 0.555, 0.05) + ring(p, 0.61, 0.05)) * 0.05 * Math.sin(p * 260);
    const lift = track(p, [0.61, 0], [0.645, -0.05], [0.72, 1.18, easeOut], [0.76, 1.05], [0.8, 1.1]);
    const turn = Math.max(0, lift) * (Math.PI / 2);
    const mid: P = [cx, ground - r * 0.42 + sink + Math.min(0, lift) * -u * 0.12 + (1 - open) * u * 0.05];
    const tilt = 0.3;
    const stoneAlpha = world;
    const seamY = (x: number): number => Math.sqrt(Math.max(0, 1 - x * x)) * tilt;
    const front = SEAM.map((d, i): P => [-1 + (2 * i) / (SEAM.length - 1), seamY(-1 + (2 * i) / (SEAM.length - 1)) + d]);
    // The far edge is the hinge, the near edge goes up and over.
    const far = -tilt;
    const near = far + 2 * (Math.cos(turn) * tilt - Math.sin(turn) * 0.96);
    const lidMid = (far + near) / 2;
    const lidHigh = (near - far) / 2;
    const lidUp = Math.cos(turn) * 0.96 + Math.sin(turn) * tilt;
    const inner = (z: number, seed: number): P[] => Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * TAU) * z, lidMid + Math.sin((i / 16) * TAU) * Math.abs(lidHigh) * z + (chance(i, seed) - 0.5) * 0.06]);
    const outer = LID.map(([x, y]): P => [x * (1 + 0.06 * Math.sin(turn)), lidMid - y * lidUp]);
    const inShell = (draw: () => void): void => {
      g.save();
      g.globalAlpha *= stoneAlpha;
      at(g, mid[0], mid[1], draw, rock, r);
      g.restore();
    };
    const glowIn = span(p, 0.64, 0.7) * (1 - span(p, 0.8, 0.92));
    const shut = turn < 0.32;
    g.globalAlpha = 1;
    if (!shut) {
      inShell(() => {
        facets(g, [-0.1, lidMid - lidUp * 0.4], [...outer, [0.7, lidMid], [-0.7, lidMid]], heatK, 7);
        poly(g, '#3b2233', ...inner(1.04, 56));
        poly(g, '#7a2419', ...inner(0.92, 57));
        // Crystals grow in the hollow.
        const spot = (a: number, z: number): P => [Math.cos(a) * z, lidMid + Math.sin(a) * z * Math.abs(lidHigh)];
        for (let i = 0; i < 13; i++) {
          const a = (i / 13) * TAU + 0.2;
          const tip = spot(a + (chance(i, 58) - 0.5) * 0.3, 0.3 + chance(i, 59) * 0.32);
          const foot = spot(a, 0.93);
          poly(g, '#ffc45e', spot(a - 0.25, 0.9), foot, tip);
          poly(g, '#e0601c', foot, spot(a + 0.25, 0.9), tip);
        }
      });
    }
    if (turn > 0) {
      // The hollow of the lower half, and the light out of it.
      inShell(() => {
        poly(g, '#8a2f1e', ...Array.from({ length: 16 }, (_, i): P => [Math.cos((i / 16) * TAU), Math.sin((i / 16) * TAU) * tilt]));
        poly(g, '#ffb347', ...Array.from({ length: 16 }, (_, i): P => [Math.cos((i / 16) * TAU) * 0.82, Math.sin((i / 16) * TAU) * tilt * 0.8]));
      });
      glow(g, mid[0], mid[1] - r * 0.3, u * 0.9, '#ff9a3a', (calm ? 0.35 : 0.65) * glowIn);
    }

    // The meme rises out of the shell, then comes forward to its place.
    const small = Math.min((r * 1.3) / rest.w, (r * 1.15) / rest.h);
    const rise = easeOut(span(p, 0.655, 0.765));
    const come = easeBoth(span(p, 0.765, 0.9));
    const cradle = around(rest, cx, mid[1] + r * 0.2 - (r * 0.62 + (rest.h * small) / 2) * rise, small * (0.8 + 0.2 * rise));
    const m = between(cradle, rest, come);
    const hotness = track(p, [0.66, 0.95], [0.78, 0.68], [0.925, 0]);
    const free = p >= 0.755;
    if (turn > 0 && !free) hot(s, m, hotness);
    inShell(() => {
      if (turn <= 0) return facets(g, [-0.08, -0.04], [...LID.map(([x, y]): P => [x, -y * 0.96]), ...[...BOWL].slice(1, -1).reverse()], heatK, 6);
      if (shut) facets(g, [-0.15, lidMid - 0.45], [...outer, ...[...front].reverse().slice(1, -1).map(([x, y]): P => [x, lidMid + (y / tilt) * lidHigh])], heatK, 6);
      const bowl = [...front, ...[...BOWL].slice(1, -1).reverse()];
      facets(g, [0.12, 0.55], bowl, heatK * 0.92, 8);
      if (turn > 0) {
        g.beginPath();
        front.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.strokeStyle = '#ffd27a';
        g.lineWidth = 0.035;
        g.stroke();
      }
    });

    // Three jolts from inside, and each of them opens the cracks further.
    const crack = track(p, [0.495, 0], [0.525, 0.35, easeOut], [0.552, 0.38], [0.58, 0.7, easeOut], [0.606, 0.72], [0.636, 1, easeOut]);
    if (crack > 0 && turn <= 0.02) {
      const place = (x: number, y: number): P => [mid[0] + x * r, mid[1] + y * r];
      const seam = front.map(([x, y]) => place(x, y));
      const half = seam.length >> 1;
      const lines: readonly (readonly [P[], number])[] = [
        [seam.slice(half), 0],
        [seam.slice(0, half + 1).reverse(), 0],
        [jagged(seam[half]!, place(-0.18, -0.86), 7, r * 1.6), 0.3],
        [jagged(seam[2]!, place(-0.82, -0.4), 8, r * 1.6), 0.45],
        [jagged(seam[6]!, place(0.72, -0.5), 9, r * 1.6), 0.4],
        [jagged(seam[3]!, place(-0.36, 0.8), 10, r * 1.6), 0.35],
        [jagged(seam[5]!, place(0.5, 0.74), 11, r * 1.6), 0.5],
      ];
      const cut = (wide: number): void => {
        g.beginPath();
        for (const [pts, late] of lines) gash(g, pts, span(crack, late * 0.8, 0.5 + late), wide);
      };
      g.save();
      cut(r * (0.05 + 0.09 * crack));
      g.fillStyle = '#5a1410';
      g.fill();
      cut(r * (0.03 + 0.07 * crack));
      g.clip();
      hot(s, around(rest, mid[0], mid[1], Math.max((r * 2.1) / rest.w, (r * 2.1) / rest.h)), 0.9);
      g.restore();
      glow(g, mid[0], mid[1], r * 1.6, '#ff8a2a', (calm ? 0.2 : 0.4) * crack);
    }

    // The near lip of the crater lies before the stone.
    if (world > 0) {
      g.save();
      g.globalAlpha = world;
      const rim = lip(1.04, 52).slice(0, 10);
      const outside = lip(1.17, 51).slice(0, 10);
      const inside = lip(0.86, 53).slice(0, 10);
      poly(g, '#4a2d4a', ...inside.map(([x, y]): P => [x, y + u * 0.02]), ...[...outside].reverse().map(([x, y]): P => [x, y + u * 0.022]));
      poly(g, '#8d6079', ...rim, ...[...outside].reverse());
      poly(g, '#5d3a58', ...inside.map(([x, y]): P => [x, y + u * 0.02]), ...[...rim].reverse());
      g.restore();
    }

    // Earth and dust of the blow.
    const burst = span(p, HIT, HIT + 0.2);
    if (burst > 0 && burst < 1) {
      g.save();
      g.globalAlpha = 1;
      for (let i = 0; i < (calm ? 7 : 11); i++) {
        // Dust is a few large flat puffs that lean outwards.
        const side = i % 2 ? 1 : -1;
        const q = easeOut(burst);
        const d = 0.25 + chance(i, 91) * 0.75;
        const [x, y] = [cx + side * u * (0.18 + d * 0.62 * q), ground - u * (0.05 + (1 - d) * 0.5 * q)];
        const z = u * (0.09 + 0.13 * chance(i, 92)) * (0.5 + q);
        g.globalAlpha = 0.62 * (1 - burst) ** 1.3;
        poly(g, i % 3 ? '#8d6079' : '#b98a86', ...Array.from({ length: 7 }, (_, n): P => [x + Math.cos((n / 7) * TAU + i) * z * (0.8 + chance(n + i * 7, 93) * 0.4), y + Math.sin((n / 7) * TAU + i) * z * 0.72]));
      }
      for (let i = 0; i < (calm ? 10 : 22); i++) {
        const q = clamp01(burst / (0.6 + chance(i, 94) * 0.4));
        if (q >= 1) continue;
        const a = -Math.PI * (0.12 + 0.76 * chance(i, 95));
        const v = u * (0.6 + chance(i, 96) * 0.8);
        const [x, y] = [cx + Math.cos(a) * v * q, ground + Math.sin(a) * v * q * 1.25 + v * 1.35 * q * q];
        const z = u * (0.012 + chance(i, 97) * 0.028) * (1 - q * 0.4);
        g.globalAlpha = 1 - q ** 3;
        g.save();
        g.translate(x, y);
        g.rotate(q * 8 * (chance(i, 98) - 0.5));
        poly(g, i % 3 ? '#5d3a58' : heat(0.9 - q * 0.5), [-z, z * 0.6], [-z * 0.4, -z], [z, -z * 0.3], [z * 0.5, z]);
        g.restore();
      }
      g.restore();
      if (!calm) {
        g.save();
        g.globalAlpha = 0.85 * (1 - span(p, HIT, HIT + 0.05)) ** 2;
        g.translate(cx, ground);
        g.scale(1, 0.6);
        glow(g, 0, 0, u * 1.9, '#fff0c8');
        g.restore();
      }
      g.save();
      g.globalAlpha = 0.7 * (1 - span(p, HIT, HIT + 0.1));
      g.strokeStyle = '#ffd9a0';
      g.lineWidth = u * 0.02 * (1 - span(p, HIT, HIT + 0.1));
      g.beginPath();
      g.ellipse(cx, ground + u * 0.03, u * (0.5 + 0.9 * easeOut(span(p, HIT, HIT + 0.1))), u * (0.12 + 0.2 * easeOut(span(p, HIT, HIT + 0.1))), 0, 0, TAU);
      g.stroke();
      g.restore();
    }
    sparks(g, cx, ground - r * 0.4, span(p, 0.65, 0.84), { n: calm ? 9 : 22, reach: u * 0.75, seed: 61, up: 0.9 });
    if (free) {
      glow(g, m.x + m.w / 2, m.y + m.h / 2, Math.max(m.w, m.h) * 0.75, '#ff9a3a', 0.5 * hotness);
      hot(s, m, hotness);
    }
    g.restore();
  },
};

// ---------------------------------------------------------------- seal

const LETTER = { flap: '#fff6e4', left: '#f3e4ca', right: '#d9c3a2', low: '#eddcbf', lowDark: '#dcc7a6', edge: '#b99a75', lining: '#a80f1e', liningDark: '#7d0a18' } as const;
const WAX = { base: '#d81e2a', light: '#ff6a5a', dark: '#8f0c1a', deep: '#55060f' } as const;

/** The outline of wax that ran where it wanted. */
const puddle = (r: number, seed: number, squash = 1): P[] => Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * TAU;
  const z = r * (1 + 0.1 * Math.sin(a * 3 + seed) + 0.07 * Math.sin(a * 5 + seed * 2)) * (Math.sin(a) > 0.4 ? 1.08 : 1);
  return [Math.cos(a) * z, Math.sin(a) * z * squash];
});

/** The mark in the wax: a hammer in a ring. `half` paints only the left or the right piece of a broken seal. */
function wax(g: Pen, r: number, pressed: number, warm: number, half = 0): void {
  if (r <= 0) return;
  g.save();
  if (half) {
    g.beginPath();
    trace(g, [[half * r * 1.6, -r * 1.6], [half * -r * 0.05, -r * 1.6], [half * r * 0.12, -r * 0.7], [half * -r * 0.14, -r * 0.2], [half * r * 0.1, r * 0.3], [half * -r * 0.08, r * 0.8], [half * r * 0.05, r * 1.6], [half * r * 1.6, r * 1.6]]);
    g.clip();
  }
  at(g, 0, r * 0.1, () => blob(g, puddle(r * 1.02, 2), { fill: WAX.deep }));
  blob(g, puddle(r, 2), { fill: WAX.base });
  at(g, -r * 0.05, -r * 0.07, () => blob(g, puddle(r * 0.86, 2), { fill: WAX.light }), 0, 1, 1);
  at(g, r * 0.03, r * 0.04, () => blob(g, puddle(r * 0.86, 2), { fill: WAX.base }));
  if (pressed > 0) {
    g.globalAlpha *= pressed;
    oval(g, 0, 0, r * 0.74, r * 0.74, { fill: WAX.dark });
    oval(g, r * 0.03, r * 0.04, r * 0.68, r * 0.68, { fill: '#b8141f' });
    at(g, 0, 0, () => {
      const hammer = (color: string): void => {
        poly(g, color, [-0.08, -0.2], [0.08, -0.2], [0.09, 0.5], [-0.09, 0.5]);
        poly(g, color, [-0.36, -0.42], [0.26, -0.42], [0.4, -0.3], [0.26, -0.12], [-0.36, -0.12]);
      };
      at(g, 0.035, 0.045, () => hammer(WAX.deep));
      hammer(WAX.light);
    }, 0.6, r);
  }
  g.restore();
  if (warm > 0) glow(g, 0, 0, r * 2.4, '#ff6a1c', warm);
}

/** A brass stamp on a turned handle, its face at (0, 0). */
function stamp(g: Pen, u: number): void {
  g.save();
  g.scale(u / 100, u / 100);
  shape(g, 'M-13-1L-11 4 0 6 11 4 13-1V-9L10-13H5L4-19C6-26 11-30 11-40 11-51 6-57 0-57S-11-51-11-40C-11-30-6-26-4-19L-5-13H-10L-13-9Z', { fill: '#2b0d14', line: '#2b0d14', w: 3 });
  shape(g, 'M-4-19C-6-26-11-30-11-40-11-51-6-57 0-57S11-51 11-40C11-30 6-26 4-19Z', { fill: '#7c4a20' });
  shape(g, 'M-4-19C-6-26-11-30-11-40-11-51-6-57 0-57-3-50-4-44-4-38-4-30-1-26-1-19Z', { fill: '#b9793a' });
  shape(g, 'M4-19C6-26 11-30 11-40 11-46 9-51 6-54 7-46 6-38 4-32 2-27 2-23 2-19Z', { fill: '#54300f' });
  shape(g, 'M-5-19H5L6-13H-6Z', { fill: '#ffe15a' });
  shape(g, 'M-13-9L-10-13H10L13-9V-1H-13Z', { fill: '#e6ab00' });
  shape(g, 'M-13-9L-10-13H0L-3-1H-13Z', { fill: '#ffe15a' });
  shape(g, 'M-13-1H13L11 4 0 6-11 4Z', { fill: '#8f6500' });
  g.restore();
}

/** A stick of sealing wax that burns at its end, the end at (0, 0). */
function stick(g: Pen, u: number, time: number): void {
  g.save();
  g.scale(u / 100, u / 100);
  g.rotate(0.62);
  shape(g, 'M-5-6L-4 0 0 3 4 1 6-6V-78H-6Z', { fill: WAX.base, line: '#2b0d14', w: 3 });
  shape(g, 'M-6-78H-2V-4L-4 0-5-6Z', { fill: WAX.light });
  shape(g, 'M3-78H6V-6L4 1 3 0Z', { fill: WAX.dark });
  g.rotate(-0.62);
  const up: Stream = (k, off) => [off + Math.sin(k * 4 + time * 5) * 2 * k + 1, -2 - k * 26];
  flame(g, up, { wide: (k) => 7 * (1 - k) ** 0.8 * (0.6 + k * 1.4), tongues: 2, time, out: 0.3, lean: 0.08, cap: 0.14 }, FIRE[2]);
  flame(g, (k, off) => up(k * 0.6, off), { wide: (k) => 4 * (1 - k), tongues: 1, time, out: 0.1, lean: 0.05, cap: 0.2 }, FIRE[3]);
  g.restore();
}

const seal: Forge = {
  ms: 3200,
  still: 0.52,
  cues: [[0.05, 'paper'], [0.225, 'fold'], [0.29, 'pour'], [0.42, 'stamp'], [0.44, 'hiss'], [0.575, 'swish'], [0.725, 'latch'], [0.785, 'paper'], [0.8, 'magic'], [0.91, 'ding']],
  draw(s) {
    const { g, p, rest, calm, w, h } = s;
    const u = Math.min(rest.w, rest.h);
    const [cx, cy] = middle(rest);
    const small = 0.58;
    const m: Box = { x: (-rest.w * small) / 2, y: (-rest.h * small) / 2, w: rest.w * small, h: rest.h * small };
    const E: Box = { x: m.x - u * 0.045, y: m.y - u * 0.04, w: m.w + u * 0.09, h: m.h + u * 0.085 };
    const [L, R, T, B] = [E.x, E.x + E.w, E.y, E.y + E.h];
    // Where the points of the flaps meet.
    const tip = T + E.h * 0.6;
    const HITS = { in: 0.155, press: 0.42, land: 0.725, burst: 0.785 };

    // The journey: away to the right, small and far, and back from the left.
    const q = track(p, [0.575, 0], [HITS.land, 1, (k) => k * 0.35 + easeBoth(k) * 0.65]);
    const away = Math.sin(Math.PI * q);
    const reach: P = [Math.min(w * 0.4, u * 1.05), Math.min(h * 0.4, u * 0.62)];
    const route = (k: number): P => [cx + Math.sin(k * TAU) * reach[0], cy - ((1 - Math.cos(k * TAU)) / 2) * reach[1]];
    const [fx, fy] = route(q);
    const sit = track(p, [0, u * 0.7], [0.06, u * 0.14, easeOut], [0.17, u * 0.16], [0.26, u * 0.09], [0.5, u * 0.05], [0.56, u * 0.06], [0.585, 0]);
    // It crouches before it flies, and something inside wants to get out.
    const crouch = hump(p, 0.52, 0.585);
    const knock = calm ? 0 : ring(p, 0.745, 0.02) + ring(p, 0.765, 0.02);
    const flat2 = 0.05 * ring(p, HITS.in, 0.05) + 0.05 * ring(p, HITS.press, 0.07) + 0.1 * crouch + 0.13 * ring(p, HITS.land, 0.04) - 0.06 * knock;
    const lean = track(p, [0, 0.12], [0.07, -0.02], [0.52, -0.02], [0.565, 0.1], [0.6, -0.3, easeOut], [0.65, 0.12], [0.7, 0.2], [HITS.land, -0.03], [0.75, 0]) + knock * 0.03 * Math.sin(p * 600);
    const size = 1 - 0.7 * away;
    const burst = span(p, HITS.burst, 0.92);
    const flown = p > 0.575 && p < 0.78;

    // The way it took, dash by dash.
    if (flown) {
      g.save();
      g.strokeStyle = '#ffe9c8';
      g.lineCap = 'round';
      for (let i = 1; i < 26; i++) {
        const k = i / 26;
        if (k > q - 0.05) break;
        const age = q - k + span(p, HITS.land, 0.78);
        g.globalAlpha = 0.6 * clamp01(1 - age * 1.25);
        g.lineWidth = u * 0.012 * (1 - 0.6 * Math.sin(Math.PI * k));
        g.beginPath();
        g.moveTo(...route(k));
        g.lineTo(...route(k + 0.02));
        g.stroke();
      }
      g.restore();
    }

    const inEnvelope = (draw: () => void): void => {
      g.save();
      g.translate(fx, fy + sit + E.h * 0.5 * flat2);
      g.rotate(lean);
      g.scale(size * (1 + flat2 * 0.7), size * (1 - flat2));
      draw();
      g.restore();
    };
    const appear = span(p, 0, 0.045);
    const open = p < 0.17 ? -1 : track(p, [0.17, -1], [0.205, 0, easeIn], [0.23, 1, easeOut]);
    const lid = (k: number): void => {
      // The flap, 1 closed, -1 open. Open, it shows its lining.
      const y = (v: number): number => T + (v - T) * k;
      const c = E.w * 0.055;
      const shape2 = (d: number): P[] => [[L + d, T], [R - d, T], [c, y(tip) - (E.h * 0.05 * k)], [0, y(tip)], [-c, y(tip) - (E.h * 0.05 * k)]];
      if (k < 0) {
        poly(g, LETTER.edge, ...shape2(0));
        poly(g, LETTER.liningDark, ...shape2(E.w * 0.035).map(([x, yy]): P => [x, T + (yy - T) * 0.94]));
        poly(g, LETTER.lining, [L + E.w * 0.035, T], [E.w * 0.1, T], [-c, T + (y(tip) - T) * 0.9]);
      } else if (k > 0) {
        g.save();
        g.globalAlpha *= 0.28;
        g.translate(0, u * 0.016);
        poly(g, '#4a1410', ...shape2(0));
        g.restore();
        poly(g, LETTER.edge, ...shape2(0));
        poly(g, LETTER.flap, ...shape2(0).map(([x, yy]): P => [x, yy - u * 0.007]));
        poly(g, '#efe0c6', [R, T], [c, y(tip) - E.h * 0.05 * k - u * 0.007], [0, y(tip) - u * 0.007], [E.w * 0.06, T]);
      }
    };
    const pocketL = (): void => poly(g, LETTER.left, [L, T], [0, tip * 0.4 + B * 0.1], [L, B]);
    const pocketR = (): void => poly(g, LETTER.right, [R, T], [0, tip * 0.4 + B * 0.1], [R, B]);
    const top = B - E.h * 0.56;
    const pocketB = (): void => {
      poly(g, LETTER.edge, [L, B], [-E.w * 0.05, top - u * 0.006], [E.w * 0.05, top - u * 0.006], [R, B]);
      poly(g, LETTER.low, [L, B], [-E.w * 0.05, top], [E.w * 0.05, top], [R, B]);
      poly(g, LETTER.lowDark, [R, B], [E.w * 0.05, top], [E.w * 0.01, top], [E.w * 0.12, B]);
    };
    const seat: P = [0, tip - E.h * 0.07];
    const drops = [0.3, 0.33, 0.355] as const;
    const spread = drops.reduce<number>((v, d, i) => v + easeOut(span(p, d, d + 0.03)) * [0.045, 0.02, 0.014][i]!, 0);
    const pressed = span(p, HITS.press - 0.004, HITS.press + 0.006);
    const waxR = u * (spread + 0.034 * easeOut(span(p, HITS.press - 0.004, HITS.press + 0.03)));
    const warm = (calm ? 0.35 : 0.6) * track(p, [0.3, 0], [0.33, 0.8], [HITS.press, 0.9], [0.56, 0]);

    if (p < HITS.burst) {
      const down = track(p, [0, -u * 0.95], [0.05, -u * 0.62, easeOut], [0.075, -u * 0.66], [HITS.in, 0, easeIn]);
      const swing = track(p, [0, 0.16], [0.06, -0.05], [0.11, 0.03], [HITS.in, 0]);
      g.save();
      g.globalAlpha = appear;
      inEnvelope(() => {
        at(g, 0, u * 0.03, () => box(g, L, T, E.w, E.h, u * 0.012, { fill: 'rgb(0 0 0 / .3)' }));
        if (open < 0) lid(open);
        box(g, L, T, E.w, E.h, u * 0.01, { fill: LETTER.edge });
        poly(g, LETTER.liningDark, [L + u * 0.01, T], [R - u * 0.01, T], [R - u * 0.01, B], [L + u * 0.01, B]);
        poly(g, LETTER.lining, [L + u * 0.01, T], [E.w * 0.1, T], [L + u * 0.01, B * 0.6]);
        // The meme goes in.
        at(g, 0, down, () => {
          glow(g, 0, 0, u * 0.6, '#ffb45a', 0.3 * (1 - span(p, 0.1, HITS.in)));
          lay(s, m);
        }, swing);
        pocketL();
        pocketR();
        pocketB();
        if (open >= 0) lid(open);
        // Thin paper: the picture shows through a little.
        g.save();
        g.globalCompositeOperation = 'multiply';
        const seen = 0.2 * span(p, 0.2, 0.26);
        if (seen > 0) lay(s, m, seen);
        g.restore();
        at(g, ...seat, () => wax(g, waxR, pressed, warm));
      });
      g.restore();

      // The wax stick comes, drips three times and goes.
      const at3 = (dx: number, dy: number): P => [cx + dx, cy + sit + seat[1] + dy];
      const stickIn = track(p, [0.232, 1], [0.275, 0, easeOut], [0.36, 0], [0.4, 1.1, easeIn]);
      if (stickIn < 1) {
        for (const [i, d] of drops.entries()) {
          const fill = span(p, d - 0.05, d - 0.022);
          const fall = easeIn(span(p, d - 0.022, d));
          if (fill <= 0 || p >= d) continue;
          const [x, y] = at3(0, -u * 0.2 + fall * u * 0.19);
          const z = u * (0.017 - i * 0.002) * (0.4 + 0.6 * fill);
          glow(g, x, y, z * 4, '#ff7a1e', 0.5);
          shapeDrop(g, x, y, z, fall);
        }
        const [x, y] = at3(stickIn * u * 0.8, -u * 0.22 - stickIn * u * 0.5);
        glow(g, x, y - u * 0.08, u * 0.35, '#ff9a3a', (calm ? 0.3 : 0.5) * (1 - stickIn));
        at(g, x, y, () => stick(g, u, p * 30), Math.sin(p * 60) * 0.02);
      }
      // The stamp: it waits a moment above the wax, then all its weight.
      const high = track(p, [0.372, 1.2], [0.4, 0.24, easeOut], [0.408, 0.27], [HITS.press, 0, easeIn], [0.475, 0], [0.49, 0.03], [0.535, 1.3, easeIn]);
      if (high < 1.2) {
        const [x, y] = at3(high * u * 0.06, -high * u * 0.8);
        at(g, x, y - u * 0.01, () => stamp(g, u * 1.25), track(p, [0.395, 0.1], [HITS.press, 0], [0.445, -0.05], [0.475, 0.05], [0.53, 0.2]));
      }
      sparks(g, ...at3(0, 0), span(p, HITS.press, HITS.press + 0.1), { n: calm ? 7 : 14, reach: u * 0.3, seed: 81, color: '#ff8a5a' });
      // It lands: short lines of dust on both sides.
      const thud = span(p, HITS.land, HITS.land + 0.06);
      if (thud > 0 && thud < 1) {
        g.save();
        g.globalAlpha = 1 - thud;
        for (let i = 0; i < 6; i++) {
          const side = i % 2 ? 1 : -1;
          const x = cx + side * (E.w / 2 + u * (0.03 + 0.16 * easeOut(thud)));
          const y = cy + B - u * 0.05 * (i >> 1);
          const z = u * 0.05 * (1 - thud) * (1 - (i >> 1) * 0.25);
          poly(g, '#e9cfae', [x, y - z * 0.3], [x + side * z * 1.6, y - z * (0.2 + (i >> 1) * 0.5)], [x, y + z * 0.3]);
        }
        g.restore();
      }
    } else {
      // Everything that was closed flies apart, and the meme springs to its size.
      const k = spring(span(p, HITS.burst, 0.905));
      const f = burst;
      const gone = 1 - easeIn(f);
      const fly = (dx: number, dy: number, turn: number, x: number, y: number, draw: () => void): void => {
        g.save();
        g.globalAlpha = gone;
        g.translate(cx + x + dx * u * easeOut(f), cy + y + dy * u * easeOut(f) + u * 0.95 * f * f);
        g.rotate(turn * f);
        g.scale(1, 1 - 0.3 * Math.sin(f * 5) * f);
        g.translate(-x, -y);
        draw();
        g.restore();
      };
      const now = (from: number, to: number): number => mix(from, to, k);
      const box2 = around(rest, cx, cy, now(small, 1));
      if (p < 0.93) {
        g.save();
        g.globalAlpha = 1 - span(p, 0.8, 0.86);
        g.translate(cx, cy);
        const wide = 1 + 0.2 * f;
        g.scale(wide, wide);
        lid(-easeOut(span(p, HITS.burst - 0.01, 0.805)));
        box(g, L, T, E.w, E.h, u * 0.01, { fill: LETTER.lining });
        g.restore();
        glow(g, cx, cy, Math.max(box2.w, box2.h) * 0.85, '#ffc46a', (calm ? 0.3 : 0.7) * (1 - span(p, 0.8, 0.92)));
      }
      lay(s, box2);
      wash(g, box2, '#ffe2b0', (calm ? 0.15 : 0.4) * (1 - span(p, HITS.burst, 0.88)) ** 2);
      if (p < 0.93) {
        fly(-0.75, -0.1, -1.6, L * 0.6, 0, pocketL);
        fly(0.75, -0.14, 1.8, R * 0.6, 0, pocketR);
        fly(-0.08, 0.3, 0.5, 0, B * 0.6, pocketB);
        fly(-0.4, -0.4, -4, seat[0] - waxR * 0.5, seat[1], () => at(g, ...seat, () => wax(g, waxR, 1, 0, -1)));
        fly(0.46, -0.34, 5, seat[0] + waxR * 0.5, seat[1], () => at(g, ...seat, () => wax(g, waxR, 1, 0, 1)));
        for (let i = 0; i < (calm ? 7 : 16); i++) {
          const a = chance(i, 85) * TAU;
          const v = 0.4 + chance(i, 86) * 0.6;
          const z = u * (0.012 + chance(i, 87) * 0.02);
          fly(Math.cos(a) * v, Math.sin(a) * v * 0.7 - 0.25, (chance(i, 88) - 0.5) * 14, Math.cos(a) * E.w * 0.2, Math.sin(a) * E.h * 0.2, () => at(g, Math.cos(a) * E.w * 0.2, Math.sin(a) * E.h * 0.2, () => poly(g, i % 3 ? LETTER.flap : LETTER.lining, [-z, -z * 0.5], [z * 0.6, -z], [z, z * 0.7])));
        }
      }
    }
  },
};
/** A drop: long while it falls. */
function shapeDrop(g: Pen, x: number, y: number, r: number, fall: number): void {
  const long = r * (1.6 + 2 * fall * (1 - fall) * 2);
  g.beginPath();
  g.moveTo(x, y - long);
  g.bezierCurveTo(x + r * 0.3, y - long * 0.4, x + r, y - r * 0.4, x + r, y + r * 0.2);
  g.arc(x, y + r * 0.2, r, 0, Math.PI);
  g.bezierCurveTo(x - r, y - r * 0.4, x - r * 0.3, y - long * 0.4, x, y - long);
  g.fillStyle = WAX.base;
  g.fill();
  oval(g, x - r * 0.35, y, r * 0.22, r * 0.4, { fill: WAX.light });
}

// ---------------------------------------------------------------- dragon

const SKIN = { base: '#1f8062', light: '#4fc393', pale: '#8fe3b4', dark: '#125243', deep: '#0a2d29', belly: '#f0cf8d', bellyDark: '#c4985a', horn: '#f6e6c4', hornDark: '#b2905f', web: '#e5482e', webDark: '#9c1f1f' } as const;

interface Mood {
  /** How far the jaw is open, in radians. */
  jaw: number;
  /** 0 the eye is wide open, 1 it is closed. */
  lid: number;
  /** How far the crest behind the cheek is spread, 0..1. */
  crest: number;
  /** Light of the fire on the face, 0..1. */
  fire: number;
  /** Light in the throat, 0..1. */
  throat: number;
}

/** A stroke of a brush: thin at both ends. */
function streak(g: Pen, line: (z: number) => P, wide: number, color: string): void {
  const n = 9;
  const pts = Array.from({ length: n + 1 }, (_, i) => line(i / n));
  const side = (i: number, dir: number): P => {
    const [a, b] = [pts[Math.max(0, i - 1)]!, pts[Math.min(n, i + 1)]!];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const z = (wide / 2) * Math.sin((Math.PI * i) / n) * dir;
    return [pts[i]![0] - ((b[1] - a[1]) / long) * z, pts[i]![1] + ((b[0] - a[0]) / long) * z];
  };
  poly(g, color, ...pts.map((_, i) => side(i, 1)), ...pts.map((_, i) => side(n - i, -1)));
}

/** The head from the side, looking right. (0, 0) is the joint of the jaw, the nose is at (98, -8). */
function dragonHead(g: Pen, { jaw, lid, crest, fire, throat }: Mood): void {
  const turn = (x: number, y: number, a: number, draw: () => void): void => at(g, x, y, draw, a);
  // The horn of the far side.
  shape(g, 'M2-38C-14-60-34-72-64-74-44-62-34-52-24-36Z', { fill: SKIN.hornDark });
  // The crest: skin between spikes, it opens when the dragon breathes in.
  turn(-14, 6, -0.18 * crest + 0.1, () => {
    g.save();
    g.scale(0.8 + crest * 0.3, 0.72 + crest * 0.4);
    shape(g, 'M6-14L-50-34-40-16-64-8-42 4-58 20-34 18-36 36-8 20Z', { fill: SKIN.webDark });
    shape(g, 'M6-14L-50-34-42-19-8-2ZM-4 0L-64-8-44 2-6 8ZM-4 8L-58 20-36 16-4 14Z', { fill: SKIN.web });
    g.restore();
  });
  // The hollow of the mouth between the two jaws.
  g.save();
  const [c, z] = [Math.cos(jaw), Math.sin(jaw)];
  const low = (x: number, y: number): P => [2 + x * c - y * z, 6 + x * z + y * c];
  poly(g, '#5a0b18', [-4, 0], [30, -2], [84, -4], low(82, -2), low(40, 4), low(4, 6));
  poly(g, '#8f1a22', [2, 2], [40, 0], [74, -1], low(40, 3), low(8, 4));
  if (throat > 0) {
    g.globalAlpha *= throat;
    poly(g, '#ff7a1e', [-4, 0], [44, 0], low(44, 3), low(2, 6));
    poly(g, '#ffd75a', [-4, 3], [26, 2], low(26, 2), low(0, 5));
    g.globalAlpha /= throat;
  }
  // The tongue lies in the lower jaw and lifts its tip.
  g.fillStyle = '#e8536a';
  g.beginPath();
  g.moveTo(...low(6, 5));
  g.quadraticCurveTo(...low(34, -4 - jaw * 7), ...low(62, 1 - jaw * 10));
  g.quadraticCurveTo(...low(40, 4), ...low(10, 8));
  g.fill();
  g.restore();

  turn(2, 6, jaw, () => {
    shape(g, 'M38 3L41-6 46 3ZM51 3L54-6 59 2ZM66 2L71-12 76 1Z', { fill: SKIN.horn });
    shape(g, 'M-10-6L10 3 44 5 72 2 86-5 90 3 80 14 56 17 28 19 4 17-12 10Z', { fill: SKIN.dark });
    shape(g, 'M-10-6L10 3 44 5 72 2 86-5 88 1 72 8 40 11 8 10Z', { fill: SKIN.base });
    shape(g, 'M8 10L40 11 72 8 80 14 56 17 28 19 4 17Z', { fill: SKIN.bellyDark });
    // Spikes under the chin.
    shape(g, 'M74 14L70 32 60 16ZM52 17L46 31 38 18Z', { fill: SKIN.hornDark });
    if (fire > 0) {
      g.globalAlpha *= fire * 0.75;
      shape(g, 'M10 3L44 5 72 2 86-5 88 1 72 5 40 8Z', { fill: '#ffb04a' });
      g.globalAlpha /= fire * 0.75;
    }
  });

  // Upper teeth, behind the lip.
  shape(g, 'M28-1L33 10 38-2ZM42-2L46 8 51-2ZM56-3L60 7 65-2ZM74-3L82 15 88-3Z', { fill: SKIN.horn });
  // The skull: the side, then the planes that catch the light, then the shaded ones.
  shape(g, 'M-34-24L-16-40 6-44 24-39 37-27 54-24 70-25 80-33 91-26 99-13 97 5 88-1 70 0 50-3 32 1 14 9-4 18-28 16Z', { fill: SKIN.base });
  shape(g, 'M-34-24L-16-40 6-44 24-39 6-30-14-26Z', { fill: SKIN.light });
  shape(g, 'M24-39L37-27 54-24 70-25 80-33 91-26 74-17 52-15 36-17 6-30Z', { fill: SKIN.light });
  shape(g, 'M80-33L91-26 99-13 90-14 80-22Z', { fill: SKIN.pale });
  shape(g, 'M99-13L97 5 88-1 70 0 50-3 32 1 40-7 62-9 82-9Z', { fill: SKIN.dark });
  shape(g, 'M-34-24L-14-26-6-6-4 18-28 16Z', { fill: SKIN.dark });
  // The plate of the cheek.
  shape(g, 'M-6-14L16-10 24 2 14 9-4 18-14 4Z', { fill: SKIN.light });
  shape(g, 'M24 2L14 9-4 18-14 4 4 4Z', { fill: SKIN.base });
  shape(g, 'M86-20L92-16 86-13Z', { fill: SKIN.deep });

  // The eye lies deep under the brow.
  shape(g, 'M12-26L38-20 36-12 22-10 12-16Z', { fill: SKIN.deep });
  {
    g.save();
    g.beginPath();
    trace(g, [[15, -24], [37, -19], [35, -13], [22, -12]]);
    g.clip();
    poly(g, '#ffd23f', [12, -26], [40, -22], [38, -10], [14, -10]);
    poly(g, '#fff3b0', [12, -26], [24, -24], [20, -10], [12, -10]);
    poly(g, '#2b0d14', [27.5, -24], [30, -17.5], [27.5, -10], [25.4, -17.5]);
    // The lid comes down from the brow.
    if (lid > 0) poly(g, SKIN.base, [10, -30], [42, -24], [40, -20 + lid * 10], [12, -25 + lid * 14]);
    g.restore();
    if (lid > 0.7) shape(g, 'M15-17L23-12 35-13', { line: SKIN.deep, w: 1.6 });
  }
  shape(g, 'M2-34L24-33 42-20 38-17 20-24 4-26Z', { fill: SKIN.dark });
  shape(g, 'M2-34L24-39 42-22 24-31Z', { fill: SKIN.pale });

  if (fire > 0) {
    g.globalAlpha *= fire * 0.8;
    shape(g, 'M99-13L97 5 88-1 70 0 50-3 32 1 52-5 80-5 90-14Z', { fill: '#ffb04a' });
    shape(g, 'M24 2L14 9-4 18 8 6Z', { fill: '#ffb04a' });
    shape(g, 'M42-22L54-21 74-20 60-17 44-17Z', { fill: '#ffd98a' });
    g.globalAlpha /= fire * 0.8;
  }
  // The near horn, with rings.
  shape(g, 'M8-40C-8-62-34-80-76-80-90-80-98-76-104-70-80-72-60-66-44-54-34-46-28-38-22-28L-6-26Z', { fill: SKIN.horn });
  shape(g, 'M-104-70C-80-72-60-66-44-54-34-46-28-38-22-28L-6-26C-14-44-34-62-60-70-76-75-92-74-104-70Z', { fill: SKIN.hornDark });
  shape(g, 'M-18-33L-4-46M-30-46L-18-60M-46-57L-38-71M-64-66L-60-78', { line: '#8a6a40', w: 2 });
  shape(g, 'M-22-28L-20-38 8-42 14-36-4-24Z', { fill: SKIN.dark });
}

const dragon: Forge = {
  ms: 3200,
  still: 0.44,
  cues: [[0.04, 'swish'], [0.2, 'hiss'], [0.315, 'roar'], [0.33, 'fire'], [0.46, 'fire'], [0.695, 'hiss'], [0.81, 'swish'], [0.915, 'ding']],
  draw(s) {
    const { g, p, rest, calm, w, h } = s;
    const u = Math.min(rest.w, rest.h);
    const [cx, cy] = middle(rest);
    // On an upright stage the head comes from above, so that there is room for both.
    const tall = clamp01((h / w - 0.75) / 0.8);
    const k0 = 0.6;
    const [pw, ph] = [rest.w * k0, rest.h * k0];
    const Q: P = [Math.max(cx, Math.min(cx + u * 0.6, w - pw / 2 - u * 0.04)), cy + u * mix(0.02, 0.4, tall)];
    const aim = mix(0.05, 0.82, tall);
    const d: P = [Math.cos(aim), Math.sin(aim)];
    const size = u * 0.0049;
    const reach = Math.min(pw / 2 / Math.max(0.05, d[0]), ph / 2 / Math.max(0.05, d[1])) + u * 0.07 + 96 * size;

    // The body acts first, the head follows. It comes from beyond the edge, however wide the stage is.
    const away = Math.max(1.9, (Q[0] - d[0] * reach + 125 * size) / d[0] / u);
    const push = track(p, [0.02, -away], [0.125, 0.05, easeOut], [0.16, 0], [0.19, 0.01], [0.3, -0.2], [0.315, -0.21], [0.34, 0.06, easeOut], [0.55, 0.03], [0.6, -0.05], [0.66, -0.05], [0.69, -0.1], [0.715, 0.04, easeOut], [0.77, 0.03], [0.8, 0.05], [0.9, -away - 0.1, easeIn]);
    const nod = track(p, [0.02, 0.3], [0.12, -0.08, easeOut], [0.16, 0.03], [0.19, 0.04], [0.3, -0.3], [0.315, -0.32], [0.34, 0.07, easeOut], [0.55, 0.02], [0.6, -0.04], [0.63, 0.1], [0.66, 0.1], [0.69, -0.03], [0.715, 0.05, easeOut], [0.77, 0.04], [0.81, -0.22], [0.9, -0.3]);
    const jaw = track(p, [0.18, 0.05], [0.3, 0.42], [0.315, 0.46], [0.335, 0.72, easeOut], [0.54, 0.62], [0.59, 0.03], [0.66, 0.03], [0.69, 0.15], [0.76, 0.17], [0.79, 0.03]);
    const lid = Math.max(hump(p, 0.145, 0.175), track(p, [0.19, 0.1], [0.3, 0], [0.33, 0.45], [0.55, 0.5], [0.61, 0.05], [0.69, 0.1], [0.72, 0.5], [0.78, 0.2], [0.81, 1]));
    const crest = track(p, [0.1, 0.1], [0.14, 0.4], [0.19, 0.2], [0.3, 1], [0.34, 0.5, easeOut], [0.56, 0.7], [0.62, 0.2], [0.69, 0.45], [0.74, 0.2], [0.8, 0.5]);
    const fire = span(p, 0.325, 0.345) * (1 - span(p, 0.55, 0.6));
    const shake = calm ? 0 : fire * u * 0.005;
    const J: P = [Q[0] - d[0] * reach + d[0] * push * u + Math.sin(p * 700) * shake, Q[1] - d[1] * reach + d[1] * push * u - u * 0.035 + Math.cos(p * 810) * shake];
    const angle = aim + nod;
    const face2 = (x: number, y: number): P => [J[0] + (x * Math.cos(angle) - y * Math.sin(angle)) * size, J[1] + (x * Math.sin(angle) + y * Math.cos(angle)) * size];

    // ---- the blank on its ledge
    const come = easeBoth(span(p, 0.795, 0.915));
    const drop = track(p, [0, -u * 0.12], [0.06, 0, easeIn], [0.08, -u * 0.012, easeOut], [0.1, 0, easeIn]);
    const b = between(around(rest, Q[0], Q[1] + drop, k0), rest, come);
    const seen = track(p, [0.35, 0], [0.5, 1], [1, 1]);
    const heatK = track(p, [0.34, 0], [0.45, 0.55], [0.56, 0.7], [0.6, 0.82], [0.7, 0.72], [0.79, 0.1], [0.9, 0]);
    const there = span(p, 0, 0.05);
    const ledge = there * (1 - span(p, 0.78, 0.86));
    if (ledge > 0) {
      g.save();
      g.globalAlpha = ledge;
      const y = Q[1] + ph / 2;
      const [l, r] = [Q[0] - pw * 0.6, Q[0] + pw * 0.6];
      poly(g, '#2a1a26', [l, y + u * 0.015], [r, y + u * 0.01], [r - u * 0.05, y + u * 0.12], [r - u * 0.16, y + u * 0.16], [l + u * 0.12, y + u * 0.15], [l + u * 0.02, y + u * 0.08]);
      poly(g, '#574055', [l, y + u * 0.015], [l + u * 0.06, y - u * 0.02], [r - u * 0.04, y - u * 0.022], [r, y + u * 0.01], [r - u * 0.1, y + u * 0.04], [l + u * 0.09, y + u * 0.045]);
      poly(g, '#3d2a3c', [l, y + u * 0.015], [l + u * 0.09, y + u * 0.045], [l + u * 0.12, y + u * 0.15], [l + u * 0.02, y + u * 0.08]);
      if (heatK > 0) {
        g.translate(0, y);
        g.scale(1, 0.2);
        glow(g, Q[0], 0, pw * 0.6, '#ff7a1e', heatK * 0.5);
      }
      g.restore();
    }

    // ---- the fire: it leaves the mouth, wraps the blank, and its end lets go of the mouth
    const M = face2(84, 5 + jaw * 25);
    const from = easeBoth(span(p, 0.54, 0.6)) * 0.55;
    const to = easeOut(span(p, 0.325, 0.4)) * (1 - 0.1 * span(p, 0.56, 0.62));
    const fade = 1 - span(p, 0.565, 0.62);
    const far: P = [Q[0] + d[0] * reach * 0.52, Q[1] + d[1] * reach * 0.3 - u * 0.03];
    const dist = Math.hypot(far[0] - M[0], far[1] - M[1]);
    const dir: P = [(far[0] - M[0]) / dist, (far[1] - M[1]) / dist];
    const time = p * (calm ? 13 : 22);
    const stream = (more: number): Stream => (k, off) => {
      const q = mix(from, to * more, k);
      const bend = Math.sin(q * 5 - time * 1.1) * u * 0.025 * q - Math.sin(q * Math.PI * 0.8) * u * 0.03;
      return [M[0] + dir[0] * dist * q - dir[1] * (off + bend), M[1] + dir[1] * dist * q + dir[0] * (off + bend)];
    };
    const broad = Math.max(ph * 0.56, pw * 0.4 * tall);
    const wide = (k: number): number => {
      const q = mix(from, to, k);
      return (mix(u * 0.06, broad, smooth(clamp01(q * 1.25))) * (1 - k ** 5 * 0.75) + u * 0.01) * (0.5 + 0.5 * Math.min(1, to * 1.4)) * (from > 0 ? Math.min(1, k * 4 + (1 - from * 1.6)) * (1 - 0.7 * span(p, 0.56, 0.62)) : 1);
    };
    const burn = p > 0.325 && fade > 0;
    const base: Omit<Fire, 'time'> = { wide, tongues: 4, out: 0.3, lean: 0.17, cap: from > 0 ? 0.05 : 0 };
    g.save();
    g.globalAlpha = fade;
    if (burn) {
      glow(g, Q[0], Q[1], u * 1.1 * to, '#ff7a1e', calm ? 0.35 : 0.6);
      flame(g, stream(1.06), { ...base, time: time + 0.5 }, FIRE[0], 1.24);
      flame(g, stream(1.02), { ...base, time: time + 0.2 }, FIRE[1], 1.06);
    }
    g.restore();

    if (there > 0) {
      g.save();
      g.globalAlpha = there;
      if (come < 1) {
        // Its thickness.
        const t = u * 0.028 * (1 - come);
        poly(g, ramp(STEEL, heatK * 0.7, 0.3), [b.x + b.w, b.y], [b.x + b.w + t, b.y - t * 0.6], [b.x + b.w + t, b.y + b.h - t * 0.6], [b.x + b.w, b.y + b.h]);
        poly(g, ramp(STEEL, heatK * 0.85, 0.85), [b.x, b.y], [b.x + t, b.y - t * 0.6], [b.x + b.w + t, b.y - t * 0.6], [b.x + b.w, b.y]);
      }
      if (seen > 0) lay(s, b);
      if (seen < 1) {
        // A dark blank: of the picture there is only a trace.
        wash(g, b, '#37323f', 1 - seen * 0.98, 'source-over');
        g.save();
        g.globalAlpha *= 1 - seen;
        poly(g, '#4b4556', [b.x, b.y], [b.x + b.w * 0.55, b.y], [b.x + b.w * 0.2, b.y + b.h], [b.x, b.y + b.h]);
        poly(g, '#524b5e', [b.x + b.w * 0.62, b.y], [b.x + b.w * 0.72, b.y], [b.x + b.w * 0.37, b.y + b.h], [b.x + b.w * 0.27, b.y + b.h]);
        lay(s, b, 0.1);
        g.restore();
      }
      redden((color, alpha, how) => wash(g, b, color, alpha, how), heatK * Math.min(1, seen * 2));
      g.restore();
    }

    if (burn) {
      g.save();
      g.globalAlpha = fade * 0.94;
      flame(g, stream(1), { ...base, time }, FIRE[1], 0.86);
      flame(g, stream(0.94), { ...base, time: time + 0.4 }, FIRE[2], 0.7);
      flame(g, stream(0.82), { ...base, time: time + 0.7, out: 0.36 }, FIRE[3], 0.5);
      flame(g, stream(0.55), { ...base, time: time + 0.1, out: 0.25, tongues: 3 }, '#fff3c4', 0.34);
      // The picture shows through the flames.
      if (seen > 0) {
        g.save();
        g.globalCompositeOperation = 'luminosity';
        lay(s, b, 0.5 * seen);
        g.restore();
        // White fire would leave it grey.
        wash(g, b, '#ff9a24', 0.6 * seen, 'color');
      }
      g.restore();
      for (let i = 0; i < (calm ? 7 : 16); i++) {
        // Embers rise off the blank.
        const k = (chance(i, 101) + p * 3.2) % 1;
        const [x, y] = [Q[0] + (chance(i, 102) - 0.4) * pw * 1.2 + Math.sin(k * 6 + i) * u * 0.03, Q[1] + ph * 0.3 - k * u * 0.8];
        const z = u * 0.011 * (1 - k) * (0.6 + chance(i, 103));
        g.save();
        g.globalAlpha = fade * to * (1 - k);
        poly(g, i % 2 ? '#ffd75a' : '#ff9a24', [x, y - z * 1.7], [x + z, y], [x, y + z * 1.7], [x - z, y]);
        g.restore();
      }
    }

    // ---- the breath in: short strokes that run together at the mouth
    if (p > 0.19 && p < 0.32) {
      for (let i = 0; i < 9; i++) {
        const k = span(p, 0.19 + i * 0.008, 0.245 + i * 0.008);
        if (k <= 0 || k >= 1) continue;
        const q = 1 - k * k;
        const side = (((i * 4) % 9) - 4) * 0.1;
        const line = (z: number): P => {
          const v = Math.max(0, q + (z - 0.5) * 0.3);
          const off = side * u * v ** 1.5 + Math.sin(v * 6 + i) * u * 0.02;
          return [M[0] + dir[0] * v * u * 0.62 - dir[1] * off, M[1] + dir[1] * v * u * 0.62 + dir[0] * off];
        };
        g.save();
        g.globalAlpha = 0.65 * Math.sin(Math.PI * k);
        streak(g, line, u * 0.014, '#ffd9b0');
        g.restore();
      }
    }

    // ---- the dragon
    if (p > 0.02 && p < 0.905) {
      const nape = face2(-22, -5);
      const back2: P = [Math.cos(angle), Math.sin(angle)];
      const root: P = [Math.min(-u * 0.25, J[0] - u * 1.25), J[1] + u * mix(0.62, -0.75, tall)];
      const c1: P = [mix(root[0], nape[0], 0.5), root[1] + u * mix(0.12, -0.1, tall)];
      const c2: P = [nape[0] - back2[0] * u * 0.36, nape[1] - back2[1] * u * 0.36 - u * 0.05];
      const n = 15;
      const spine = Array.from({ length: n + 1 }, (_, i): { at: P; nx: number; ny: number; r: number } => {
        const t = i / n;
        const q = 1 - t;
        const pt = (z: 0 | 1): number => q ** 3 * root[z] + 3 * q * q * t * c1[z] + 3 * q * t * t * c2[z] + t ** 3 * nape[z];
        const dv = (z: 0 | 1): number => 3 * q * q * (c1[z] - root[z]) + 6 * q * t * (c2[z] - c1[z]) + 3 * t * t * (nape[z] - c2[z]);
        const long = Math.hypot(dv(0), dv(1)) || 1;
        // The breath swells the neck, and its glow runs up to the throat.
        const swell = 0.035 * hump(p, 0.2, 0.34) * Math.exp(-(((t - 0.62) / 0.22) ** 2));
        return { at: [pt(0), pt(1)], nx: -dv(1) / long, ny: dv(0) / long, r: u * (mix(0.17, 0.082, t ** 0.7) + swell) };
      });
      const side = (i: number, k: number): P => {
        const q = spine[i]!;
        return [q.at[0] + q.nx * q.r * k, q.at[1] + q.ny * q.r * k];
      };
      const ember = track(p, [0.2, 0.15], [0.32, 1.05, even]);
      for (let i = 0; i < n; i++) {
        // Spikes on the back lean away from the head.
        const [a, c] = [side(i, -0.92), side(i + 1, -0.92)];
        const q = spine[i]!;
        const z = q.r * 0.62;
        poly(g, i % 2 ? SKIN.web : SKIN.webDark, a, [a[0] - q.nx * z - (c[0] - a[0]) * 0.55, a[1] - q.ny * z - (c[1] - a[1]) * 0.55], c);
      }
      for (let i = 0; i < n; i++) {
        const j = i + 1;
        poly(g, SKIN.base, side(i, -1), side(j, -1), side(j, 1), side(i, 1));
        poly(g, i % 2 ? SKIN.light : '#3aa87c', side(i, -1), side(j, -1), side(j, -0.45), side(i, -0.3));
        poly(g, SKIN.dark, side(i, 0.15), side(j, 0.3), side(j, 0.6), side(i, 0.6));
        const t = (i + 0.5) / n;
        const lit = p > 0.2 && p < 0.56 ? Math.max(Math.exp(-(((t - ember) / 0.13) ** 2)), fire * 0.55 * t ** 3) : 0;
        poly(g, SKIN.bellyDark, side(i, 0.55), side(j, 0.55), side(j, 1.06), side(i, 1.06));
        const plate: P[] = [side(i, 0.55), side(j, 0.6), side(j, 0.98), [mix(side(i, 1.12)[0], side(j, 1.12)[0], 0.4), mix(side(i, 1.12)[1], side(j, 1.12)[1], 0.4)]];
        poly(g, SKIN.belly, ...plate);
        if (lit > 0.02) {
          g.save();
          g.globalAlpha = Math.min(1, lit);
          poly(g, '#ff8a2a', ...plate);
          g.restore();
        }
      }
      if (p > 0.2 && p < 0.33) {
        const q = spine[Math.min(n, Math.round(ember * n))]!;
        glow(g, q.at[0] + q.nx * q.r * 0.6, q.at[1] + q.ny * q.r * 0.6, u * 0.24, '#ff7a1e', 0.6 * hump(p, 0.2, 0.34));
      }
      g.save();
      g.translate(...J);
      g.rotate(angle);
      g.scale(size, size);
      dragonHead(g, { jaw, lid, crest, fire: fire * (calm ? 0.7 : 0.85 + 0.15 * Math.sin(p * 190)), throat: Math.max(fire, span(p, 0.29, 0.32) * (1 - span(p, 0.33, 0.35))) });
      g.restore();
      if (burn && fade > 0) {
        // The root of the fire lies in the open jaws, before the tongue.
        g.save();
        g.globalAlpha = fade * (1 - span(p, 0.54, 0.56));
        const root2: Stream = (k, off) => face2(26 + k * 74, 8 + jaw * (6 + k * 22) + off);
        flame(g, root2, { wide: (k) => 4 + k * 12 * jaw + k * 3, tongues: 2, time, out: 0.3, lean: 0.1, cap: 0.12 }, FIRE[2]);
        flame(g, root2, { wide: (k) => 2 + k * 9 * jaw, tongues: 2, time: time + 0.4, out: 0.2, lean: 0.1, cap: 0.12 }, '#fff3c4');
        g.restore();
      }
      // Smoke from the nostrils when the fire is over.
      for (let i = 0; i < 5; i++) {
        const k = span(p, 0.585 + i * 0.012, 0.69 + i * 0.012);
        if (k <= 0 || k >= 1) continue;
        const [x, y] = face2(90, -18);
        const z = u * (0.014 + 0.04 * k);
        const [qx, qy] = [x + u * (0.03 + i * 0.012) * k * 2 + Math.sin(k * 5 + i) * u * 0.02, y - u * 0.26 * k];
        g.save();
        g.globalAlpha = 0.42 * (1 - k);
        poly(g, i % 2 ? '#b8a3a6' : '#8f7b84', ...Array.from({ length: 6 }, (_, m): P => [qx + Math.cos((m / 6) * TAU + i) * z, qy + Math.sin((m / 6) * TAU + i) * z * 0.8]));
        g.restore();
      }
    }
    // One breath out, and this one is cold: the same stream as the fire, pale and thin.
    if (p > 0.695 && p < 0.8) {
      const tail = easeBoth(span(p, 0.735, 0.8));
      const head = easeOut(span(p, 0.695, 0.75));
      const puff = (more: number): Stream => (k, off) => {
        const v = mix(tail * 0.9, head * more, k);
        return [M[0] + dir[0] * dist * v - dir[1] * (off + Math.sin(v * 5 - p * 40) * u * 0.015), M[1] + dir[1] * dist * v + dir[0] * (off + Math.sin(v * 5 - p * 40) * u * 0.015)];
      };
      const span2 = (k: number): number => mix(u * 0.02, broad * 0.75, smooth(mix(tail * 0.9, head, k))) * (1 - k ** 4 * 0.6) * Math.min(1, 0.3 + k * 3);
      const cold = { wide: span2, tongues: 4, out: 0.24, lean: 0.14, cap: 0.06 };
      g.save();
      g.globalAlpha = 0.4 * (1 - span(p, 0.76, 0.8));
      flame(g, puff(1), { ...cold, time: p * 24 }, '#bfe6f5');
      flame(g, puff(0.9), { ...cold, time: p * 24 + 0.4 }, '#e6f7ff', 0.62);
      flame(g, puff(0.7), { ...cold, time: p * 24 + 0.7, tongues: 3 }, '#ffffff', 0.3);
      g.restore();
    }
    // The steel answers with steam.
    for (let i = 0; i < (calm ? 4 : 7); i++) {
      const k = span(p, 0.71 + i * 0.008, 0.85 + i * 0.008);
      if (k <= 0 || k >= 1) continue;
      const x = Q[0] + (chance(i, 121) - 0.5) * pw * 0.9 + Math.sin(k * 5 + i) * u * 0.03 + u * 0.1 * k;
      const y = b.y + b.h * 0.1 - u * 0.3 * easeOut(k);
      const z = u * (0.03 + 0.06 * k) * (0.7 + chance(i, 122) * 0.5);
      g.save();
      g.globalAlpha = 0.4 * (1 - k) * Math.min(1, k * 6);
      poly(g, '#e9f2f6', ...Array.from({ length: 7 }, (_, m): P => [x + Math.cos((m / 7) * TAU + i) * z, y + Math.sin((m / 7) * TAU + i) * z * 0.7]));
      g.restore();
    }
  },
};

// ---------------------------------------------------------------- cat

const FUR = { base: '#76839f', light: '#9fadc9', pale: '#c3cfe4', dark: '#525c79', deep: '#343b54', cream: '#f4ead9', creamDark: '#d9c7ad', nose: '#c9606a', eye: '#dbe36a' } as const;
const HIDE = { base: '#9a5a2b', light: '#c68647', dark: '#693816' } as const;

/** A bent body part, round in section: a line and how thick it is along it. */
function tube(g: Pen, line: (t: number) => P, r: (t: number) => number, fill: string, from = 0, to = 1): void {
  const n = 12;
  const pts = Array.from({ length: n + 1 }, (_, i) => line(mix(from, to, i / n)));
  const side = (i: number, dir: number): P => {
    const [a, b] = [pts[Math.max(0, i - 1)]!, pts[Math.min(n, i + 1)]!];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const z = r(mix(from, to, i / n)) * dir;
    return [pts[i]![0] - ((b[1] - a[1]) / long) * z, pts[i]![1] + ((b[0] - a[0]) / long) * z];
  };
  poly(g, fill, ...pts.map((_, i) => side(i, 1)), ...pts.map((_, i) => side(n - i, -1)));
}
/** A line that bends at the joint, from a to c. `way` says to which side the joint goes. */
function joint(a: P, c: P, upper: number, lower: number, way: number): (t: number) => P {
  const d = Math.max(0.01, Math.hypot(c[0] - a[0], c[1] - a[1]));
  const along = clamp01((upper * upper - lower * lower + d * d) / (2 * d * d));
  const high = Math.sqrt(Math.max(0, upper * upper - (along * d) ** 2)) * way;
  const e: P = [mix(a[0], c[0], along) - ((c[1] - a[1]) / d) * high, mix(a[1], c[1], along) + ((c[0] - a[0]) / d) * high];
  const q: P = [e[0] * 1.7 - (a[0] + c[0]) * 0.35, e[1] * 1.7 - (a[1] + c[1]) * 0.35];
  return (t) => [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * q[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * q[1] + t * t * c[1]];
}
/** A soft line through a few points. */
function thread(pts: readonly P[]): (t: number) => P {
  return (t) => {
    const v = clamp01(t) * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(v));
    const k = v - i;
    const [a, b, c, d] = [pts[Math.max(0, i - 1)]!, pts[i]!, pts[i + 1]!, pts[Math.min(pts.length - 1, i + 2)]!];
    const one = (z: 0 | 1): number => 0.5 * (2 * b[z] + (c[z] - a[z]) * k + (2 * a[z] - 5 * b[z] + 4 * c[z] - d[z]) * k * k + (3 * b[z] - a[z] - 3 * c[z] + d[z]) * k ** 3);
    return [one(0), one(1)];
  };
}

/** The smith's hammer: the hand holds it at (0, 0), the head is at the end of the handle, its face looks down. */
function tinyHammer(g: Pen): void {
  shape(g, 'M-7-2H22V2H-7Z', { fill: '#9a6330', line: '#2b0d14', w: 1.6 });
  shape(g, 'M18-8H28L29-5V7L27 9H19L17 7V-5Z', { fill: '#a80f1e', line: '#2b0d14', w: 1.8 });
  shape(g, 'M18-8H23V5H17V-5Z', { fill: '#e5232b' });
  shape(g, 'M17 5H29V7L27 9H19L17 7Z', { fill: '#c9ccd6' });
}

function paw(g: Pen, [x, y]: P, turn: number, size = 1): void {
  at(g, x, y, () => {
    shape(g, 'M-6-5C-2-7 5-7 8-4 11-1 9 5 5 6 0 7-6 6-7 2Z', { fill: FUR.cream });
    shape(g, 'M-7 2C-3 4 4 4 9 1 9 4 7 6 5 6 0 7-6 6-7 2Z', { fill: FUR.creamDark });
    shape(g, 'M5-2.500L9-2M5 1L9 1.500', { line: '#8d7a68', w: 1 });
  }, turn, size);
}

interface Look {
  /** 0 wide open, 1 closed. */
  lid: number;
  /** Ears: 1 pricked forward, -1 laid back. */
  ears: number;
  /** Where the pupils look, -1..1 each way. */
  gaze: P;
  /** How large the pupils are, 0..1. */
  wide: number;
  /** Warm light on the face, 0..1. */
  warm: number;
}
/** The head, turned three quarters to the right. (0, 0) is where it sits on the neck. */
function catHead(g: Pen, { lid, ears, gaze, wide, warm }: Look): void {
  const ear = (x: number, y: number, a: number, d: string, inner: string, tone: string): void =>
    at(g, x, y, () => {
      shape(g, d, { fill: tone });
      shape(g, inner, { fill: '#8a4a58' });
    }, a);
  ear(16, -29, 0.12 * ears + (ears < 0 ? ears * -0.5 : 0), 'M-8-3L7-21 9 5Z', 'M-3-3L5.500-15 6.500 2Z', FUR.base);
  // Ruff, skull and planes.
  shape(g, 'M-14-27L-3-33 10-33 23-27 28-17 31-11 36-8.500 34-3 27 2.500 14 6 5 5-3 11-7 4-17 6-14-2-23-3-18-10-24-15-17-19Z', { fill: FUR.base });
  shape(g, 'M-14-27L-3-33-2-22-7-10-3 11-7 4-17 6-14-2-23-3-18-10-24-15-17-19Z', { fill: FUR.dark });
  shape(g, 'M-3-33L10-33 23-27 20-22 8-24-2-22Z', { fill: FUR.light });
  shape(g, 'M20-22L23-27 28-17 31-11 24-12Z', { fill: FUR.light });
  // Three dark wedges on the forehead.
  shape(g, 'M0-33L4-33 5.500-24ZM7-33L11-32.500 10-23.500ZM14-31L17.500-29.500 14.500-23.500Z', { fill: FUR.deep });
  shape(g, 'M-20-13L-8-13-9-10ZM-18-5L-7-8-7-5Z', { fill: FUR.deep });
  // Muzzle.
  shape(g, 'M20-10L25-13 31-11 36-8.500 34-3 27 2.500 14 6 9 2 13-5Z', { fill: FUR.cream });
  shape(g, 'M9 2L13-1 22-1 34-3 27 2.500 14 6Z', { fill: FUR.creamDark });
  shape(g, 'M30.500-11.500L36.500-9.500 33-6Z', { fill: FUR.nose });
  shape(g, 'M33-6L32-3C29-1 26-1.500 24-3.500M32-3C33-2 34-2 35-3', { line: '#5a3a42', w: 1.2 });
  // The eyes: flat above, as of somebody who has seen many blanks.
  const eye = (d: readonly P[], x: number, y: number, size: number): void => {
    const [l, r2] = [d[0]!, d[3]!];
    if (lid < 0.8) {
      g.save();
      g.beginPath();
      trace(g, d);
      g.fillStyle = FUR.eye;
      g.fill();
      g.clip();
      oval(g, x + gaze[0] * 2 * size, y + gaze[1] * 1.4, (1 + wide * 1.7) * size, 3.6, { fill: '#1d1420' });
      oval(g, x + gaze[0] * 2 * size - 1.1 * size, y - 1.6 + gaze[1], 0.8 * size, 0.9, { fill: '#ffffff' });
      const top = -20 + lid * 9;
      poly(g, FUR.light, [l[0] - 2, -26], [r2[0] + 2, -26], [r2[0] + 2, top + 0.6], [l[0] - 2, top - 0.6]);
      g.restore();
      g.strokeStyle = FUR.deep;
      g.lineWidth = 1.7;
      g.lineCap = 'round';
      g.beginPath();
      const at2 = Math.max(top, -19.4);
      g.moveTo(l[0] - 0.8, Math.min(-14.5, at2 + 1.6));
      g.lineTo(mix(l[0], r2[0], 0.3), at2 - 0.2);
      g.lineTo(mix(l[0], r2[0], 0.8), at2 + 0.2);
      g.stroke();
    } else {
      g.strokeStyle = FUR.deep;
      g.lineWidth = 1.9;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(l[0], -15.5);
      g.quadraticCurveTo(mix(l[0], r2[0], 0.5), -10.8, r2[0], -15);
      g.stroke();
    }
  };
  eye([[5, -15], [8.5, -19.5], [15, -19.5], [18, -15], [14.5, -11.6], [8.5, -11.6]], 11.6, -15.4, 1);
  eye([[22.5, -15.2], [24.5, -19], [28, -18.6], [29.5, -15.4], [27.5, -12.4], [24, -12.4]], 26.2, -15.4, 0.7);
  shape(g, 'M22-4L38-9M22-3L40-4M21-2L38 1', { line: '#fff8ea', w: 0.7 });
  ear(-9, -28, -0.1 * ears + (ears < 0 ? ears * 0.45 : 0), 'M-7 4L-5-22 9-4Z', 'M-4 1L-3.500-15 5-3Z', FUR.light);
  if (warm > 0) {
    g.save();
    g.globalAlpha *= warm * 0.5;
    shape(g, 'M20-10L25-13 31-11 36-8.500 34-3 27 2.500 14 6 22-2Z', { fill: '#ffa24a' });
    g.restore();
  }
}

interface Pose extends Look {
  /** How far the body leans forward. */
  lean: number;
  /** 0 stands tall, .2 is deep in the knees. */
  low: number;
  /** The head on its neck: forward, up and turned. */
  neck: P;
  tilt: number;
  /** The paw with the hammer and the free paw, from the hips. */
  tool: P;
  aim: number;
  free: P;
  /** The free paw grows when it strikes. */
  grab: number;
  /** The tip of the tail, -1..1. */
  flick: number;
}
/** The smith on its hind legs. (0, 0) is the floor under the hips. */
function smith(g: Pen, q: Pose): void {
  const bend = (x: number, y: number): P => {
    const t = -y / 62;
    const a = q.lean * t;
    return [-y * Math.sin(a * 0.7) + x * Math.cos(a), y * Math.cos(a * 0.7) * (1 - q.low * Math.min(1, t * 2.2)) + x * Math.sin(a) * 0.8];
  };
  // The tail keeps the balance: it goes back when the body goes forward.
  const tail = thread([[-14, -12], [-34, -5 + q.lean * 6], [-46, -20], [-43 - q.lean * 12, -40], [-52 + q.flick * 9, -53 + Math.abs(q.flick) * 3]]);
  const thick = (t: number): number => 5.4 - t * 1.6;
  tube(g, tail, thick, FUR.base);
  for (const t of [0.42, 0.6, 0.78]) tube(g, tail, thick, FUR.deep, t, t + 0.07);
  tube(g, tail, (t) => thick(t) * (1 - ((t - 0.9) / 0.1) ** 2 * 0.6), FUR.deep, 0.9, 1);
  // The far leg and the far arm.
  shape(g, 'M2-14L20-12 22-6 30-4C34-2 34 0 32 0H6Z', { fill: FUR.deep });
  shape(g, 'M20-5L30-4C34-2 34 0 32 0H18Z', { fill: FUR.creamDark });
  const far = bend(9, -50);
  tube(g, joint(far, q.free, 19, 19, 1), (t) => 5.6 - t * 1.4, FUR.dark);
  paw(g, q.free, Math.atan2(q.free[1] - far[1], q.free[0] - far[0]) * 0.6 + 0.2, 0.92 * q.grab);
  // The body: a pear with the weight low.
  const body: readonly P[] = [[-7, -64], [-14, -52], [-18, -37], [-24, -19], [-22, -5], [-6, -1], [12, -3], [21, -15], [19, -30], [14, -46], [9, -62]];
  blob(g, body.map(([x, y]) => bend(x, y)), { fill: FUR.base });
  blob(g, ([[-7, -64], [-14, -52], [-18, -37], [-24, -19], [-22, -5], [-8, -2], [-12, -18], [-7, -38], [-3, -54]] as const).map(([x, y]) => bend(x, y)), { fill: FUR.dark });
  for (const y of [-50, -40, -30]) poly(g, FUR.deep, bend(-15 + (y + 50) * -0.12, y - 3), bend(-4, y + 1), bend(-16 + (y + 50) * -0.14, y + 3));
  // The apron: a bib, a string around the waist, a skirt that hangs.
  const swing = q.lean * 10;
  const skirt: P[] = [bend(1, -37), bend(20, -31), [bend(24, -12)[0] + swing, -9], [bend(12, -6)[0] + swing, -5], [bend(-4, -6)[0] + swing * 0.6, -6]];
  poly(g, HIDE.dark, bend(3, -57), bend(12, -58), bend(17, -44), bend(20, -31), bend(1, -35));
  poly(g, HIDE.base, bend(5, -56), bend(12, -57), bend(16, -44), bend(19, -32), bend(4, -35));
  poly(g, HIDE.dark, ...skirt);
  poly(g, HIDE.base, skirt[0]!, skirt[1]!, skirt[2]!, [mix(skirt[2]![0], skirt[3]![0], 0.8), skirt[3]![1]], bend(8, -30));
  poly(g, HIDE.light, bend(9, -34), skirt[1]!, skirt[2]!, bend(17, -20));
  poly(g, HIDE.dark, bend(6, -24), bend(15, -25), bend(16, -15), bend(8, -13));
  tube(g, (t) => bend(-19 + t * 40, -35 + t * 3), () => 1.5, HIDE.dark);
  tube(g, (t) => bend(4 - t * 9, -56 - t * 8), () => 1.4, HIDE.dark);
  // The near leg folds under the haunch.
  blob(g, [[-23, -18], [-13, -25 + q.low * 20], [0, -20 + q.low * 16], [6, -9], [2, -2], [-14, -1], [-23, -7]], { fill: FUR.base });
  blob(g, [[-15, -22 + q.low * 18], [-3, -20 + q.low * 16], [4, -10], [-2, -9], [-10, -14]], { fill: FUR.light });
  shape(g, 'M-14-7L4-8 18-6C24-5 25-1 23 0H-16Z', { fill: FUR.cream });
  shape(g, 'M-15-2L20-2.500 24-1 23 0H-16Z', { fill: FUR.creamDark });
  shape(g, 'M16-5L18-2M20-4.500L22-2', { line: '#8d7a68', w: 1 });
  if (q.warm > 0) {
    g.save();
    g.globalAlpha *= q.warm * 0.4;
    poly(g, '#ffa24a', bend(14, -46), bend(20, -31), skirt[2]!, bend(17, -18), bend(14, -34));
    g.restore();
  }
  // Neck and head.
  const n = bend(0, -60);
  at(g, n[0] + q.neck[0], n[1] + q.neck[1], () => catHead(g, q), q.tilt + q.lean * 0.35, 1.06);
  // The arm with the hammer is nearest.
  const near = bend(-3, -49);
  const arm = joint(near, q.tool, 19, 19, 1);
  at(g, ...q.tool, () => tinyHammer(g), q.aim);
  // Its shadow keeps it apart from the cheek.
  tube(g, arm, (t) => 8.4 - t * 2.4, FUR.deep, 0.1, 0.97);
  tube(g, arm, (t) => 7 - t * 2.4, FUR.base);
  tube(g, (t) => { const [x, y] = arm(t); return [x - 0.6, y - 1.8]; }, (t) => 4.4 - t * 1.8, FUR.light, 0.06, 0.92);
  tube(g, arm, (t) => 7 - t * 2.4, FUR.deep, 0.52, 0.58);
  tube(g, arm, (t) => 7 - t * 2.4, FUR.deep, 0.68, 0.74);
  paw(g, q.tool, q.aim * 0.5 + 0.2);
}

/** The same cat on four legs, going right. `step` counts its steps. */
function stroll(g: Pen, step: number, warm: number): void {
  const bob = Math.abs(Math.sin(step * Math.PI)) * 1.6;
  const leg = (hip: P, phase: number, fore: boolean, near: boolean): void => {
    const f = (((step / 2 + phase) % 1) + 1) % 1;
    // On the floor the foot goes back, in the air it swings forward.
    const down = f < 0.58;
    const x = down ? mix(13, -13, f / 0.58) : mix(-13, 13, smooth((f - 0.58) / 0.42));
    const y = down ? 0 : -8 * Math.sin((Math.PI * (f - 0.58)) / 0.42);
    const foot: P = [hip[0] + x, -4 + y];
    tube(g, joint(hip, foot, 17, 17, fore ? 1 : -1), (t) => (fore ? 6.4 : 8.4) - t * (fore ? 2.6 : 4.6), near ? FUR.base : FUR.deep);
    at(g, foot[0] + 1, foot[1] + 1, () => {
      shape(g, 'M-5-4L4-4C9-3 10 1 8 3H-5Z', { fill: near ? FUR.cream : FUR.creamDark });
    }, down ? 0 : 0.35);
  };
  const y0 = -bob;
  // The tail stands like a mast, only its tip bends.
  const tail = thread([[-27, -36 + y0], [-35, -50 + y0], [-34, -68 + y0], [-33 + Math.sin(step * 1.6) * 2, -84 + y0], [-26 + Math.sin(step * 1.6) * 4, -92 + y0]]);
  const thick = (t: number): number => 5.2 - t * 1.5;
  leg([18, -26 + y0], 0.3, true, false);
  leg([-20, -26 + y0], 0.8, false, false);
  tube(g, tail, thick, FUR.base);
  for (const t of [0.35, 0.52, 0.69]) tube(g, tail, thick, FUR.deep, t, t + 0.08);
  tube(g, tail, (t) => thick(t) * (1 - ((t - 0.86) / 0.14) ** 2 * 0.6), FUR.deep, 0.86, 1);
  const up = (x: number, y: number): P => [x, y + y0];
  blob(g, [up(-31, -36), up(-18, -42), up(0, -39), up(16, -42), up(27, -46), up(31, -36), up(26, -22), up(8, -18), up(-12, -20), up(-26, -18), up(-34, -26)], { fill: FUR.base });
  blob(g, [up(-29, -38), up(-18, -42), up(0, -39), up(16, -42), up(26, -45), up(14, -35), up(-6, -33), up(-22, -35)], { fill: FUR.light });
  for (const x of [-20, -10, 0, 10]) poly(g, FUR.deep, up(x - 3, -42 + Math.abs(x) * 0.05), up(x + 2, -41), up(x - 1, -30));
  // The apron still hangs around its neck and waist.
  tube(g, (t) => up(-4 + t * 2, -40 + t * 20), () => 1.5, HIDE.dark);
  poly(g, HIDE.dark, up(-3, -20), up(24, -24), up(20, -9 + bob), up(4, -8 + bob));
  poly(g, HIDE.base, up(2, -21), up(24, -24), up(20, -11 + bob), up(8, -10 + bob));
  shape(g, 'M-4-42L-14-48-12-40ZM-4-42L4-49 3-41Z', { fill: HIDE.base });
  leg([-20, -26 + y0], 0.3, false, true);
  leg([18, -26 + y0], 0.8, true, true);
  // The hammer goes home in its mouth.
  at(g, 24, -43 + y0, () => {
    catHead(g, { lid: 0.92, ears: 0.6, gaze: [0, 0], wide: 0.3, warm });
    at(g, 24, 2, () => tinyHammer(g), 0.12, 0.8);
    shape(g, 'M22-3L30-3 30 0.500 23 1Z', { fill: FUR.cream });
  }, 0.04 + Math.sin(step * Math.PI * 2) * 0.03, 0.98);
}

/** An anvil on a stump. (0, 0) is the floor under its middle, the face lies at -46. */
function anvil(g: Pen, warm: number): void {
  shape(g, 'M-25-20H27L31 0H-29Z', { fill: '#2b0d14', line: '#2b0d14', w: 3 });
  shape(g, 'M-25-20H27L31 0H-29Z', { fill: '#5b3417' });
  shape(g, 'M-25-20H-8L-10 0H-29Z', { fill: '#8a5628' });
  shape(g, 'M12-20H27L31 0H14Z', { fill: '#3f220d' });
  shape(g, 'M-26-15H28L29-11H-27Z', { fill: '#7e8494' });
  shape(g, 'M-26-15H2L1-11H-27Z', { fill: '#aeb4c4' });
  shape(g, 'M-38-52H36L62-48C54-38 40-34 26-34L22-28 26-20H-24L-20-28-24-34H-38Z', { fill: '#2b0d14', line: '#2b0d14', w: 3.4 });
  shape(g, 'M-38-46H36L62-46C54-38 40-34 26-34L22-28 26-20H-24L-20-28-24-34H-38Z', { fill: '#4d4a5a' });
  shape(g, 'M-38-46H-6L-10-34-20-28-24-34H-38Z', { fill: '#6c6a7e' });
  shape(g, 'M22-28L26-20H4L8-28ZM26-34C40-34 54-38 62-46L30-44 18-34Z', { fill: '#35323f' });
  shape(g, 'M-38-46L-30-54H40L62-46Z', { fill: '#8d8fa3' });
  shape(g, 'M-38-46L-30-54H2L-8-46Z', { fill: '#b7bacb' });
  if (warm > 0) {
    g.save();
    g.globalAlpha *= warm * 0.55;
    shape(g, 'M-38-46L-30-54H40L62-46Z', { fill: '#ff8a2a' });
    g.restore();
  }
}

const TAPS = [0.135, 0.37] as const;
const SLAP = 0.612;
const cat: Forge = {
  ms: 3200,
  still: 0.39,
  cues: [[TAPS[0], 'hammer'], [TAPS[1], 'hammer'], [0.46, 'meow'], [0.595, 'swish'], [SLAP, 'stamp'], [0.69, 'swish'], [0.91, 'ding']],
  draw(s) {
    const { g, p, rest, calm, w, h } = s;
    const [cx, cy] = middle(rest);
    const z = Math.min(w / 176, h / 134);
    const ratio = rest.w / rest.h;
    const floor = cy + 58 * z;
    const spot = (x: number, y: number): P => [cx + x * z, floor + y * z];
    const [catX, anvilX, low] = [-38, 35, 0.86];

    // The blank lies on the anvil: one side goes along it, the other comes towards us.
    const long = 45 * Math.min(1.12, Math.sqrt(ratio / 1.33));
    const deep = long / ratio;
    const ground: P = spot(anvilX - 1, -49);
    const heatK = track(p, [0, 0.86], [TAPS[0], 0.78], [TAPS[0] + 0.01, 0.95], [0.36, 0.72], [TAPS[1], 0.7], [TAPS[1] + 0.01, 0.95], [0.6, 0.72], [0.8, 0.4], [0.92, 0]);
    // Each tap brings more of the picture out.
    const seen = 0.12 + 0.36 * easeOut(span(p, TAPS[0], TAPS[0] + 0.05)) + 0.42 * easeOut(span(p, TAPS[1], TAPS[1] + 0.05)) + 0.1 * span(p, SLAP, SLAP + 0.04);
    const hop = 2.2 * (hump(p, TAPS[0], TAPS[0] + 0.035) + hump(p, TAPS[1], TAPS[1] + 0.035));
    const go = span(p, SLAP, 0.83);
    const grow = easeBoth(clamp01(go * 1.02));
    const turned = track(go, [0, Math.acos(0.42)], [0.86, TAU + 0.12, (k) => 1 - (1 - k) ** 1.7], [1, TAU]);
    const skew = -0.36 * (1 - smooth(clamp01(go * 2.4)));
    const pw = mix(long * z, rest.w, grow);
    const phh = mix(deep * z, rest.h, grow);
    const mid: P = [mix(ground[0], cx, easeBoth(go)), mix(ground[1] - hop * z, cy, smooth(go)) - Math.sin(Math.PI * Math.min(1, go * 1.25)) * 26 * z];
    const c = Math.cos(turned);
    const plane: Plane = (a, b) => [mid[0] + (a - 0.5) * pw + (b - 0.5) * phh * skew, mid[1] + (b - 0.5) * phh * c];
    const plate = (): void => {
      const t = 3.4 * z * (1 - grow);
      const [A, B2, C, D] = [plane(0, 0), plane(1, 0), plane(1, 1), plane(0, 1)];
      const side = ramp(STEEL, heatK * 0.72);
      if (go <= 0.12) {
        poly(g, side, D, C, [C[0], C[1] + t], [D[0], D[1] + t]);
        poly(g, ramp(STEEL, heatK * 0.6), B2, C, [C[0], C[1] + t], [B2[0], B2[1] + t]);
      }
      if (c < 0) {
        // Its back: plain steel, still warm.
        face(g, plane, ramp(STEEL, heatK * 0.8));
        g.save();
        g.globalAlpha *= 0.5;
        poly(g, ramp(STEEL_LIT, heatK * 0.8), plane(0.1, 0), plane(0.42, 0), plane(0.26, 1), plane(0, 1));
        g.restore();
        return;
      }
      g.save();
      g.transform((B2[0] - A[0]) / s.meme.width, (B2[1] - A[1]) / s.meme.width, (D[0] - A[0]) / s.meme.height, (D[1] - A[1]) / s.meme.height, A[0], A[1]);
      g.drawImage(s.meme, 0, 0);
      g.restore();
      redden((color, alpha, how) => face(g, plane, color, alpha, how), heatK);
      face(g, plane, ramp(STEEL, heatK), 0.9 * (1 - seen));
      if (go < 0.2) {
        g.strokeStyle = ramp(STEEL_LIT, heatK + 0.1);
        g.lineWidth = 0.7 * z;
        g.beginPath();
        g.moveTo(...B2);
        g.lineTo(...A);
        g.lineTo(...D);
        g.stroke();
      }
    };

    const stage = span(p, 0, 0.045);
    const rise = (1 - easeOut(span(p, 0, 0.06))) * 22 * z;
    const shop = stage * (1 - span(p, 0.68, 0.77));
    const warm = heatK * (1 - span(p, SLAP, 0.72));
    if (shop > 0) {
      g.save();
      g.globalAlpha = shop;
      g.translate(0, rise + easeIn(span(p, 0.67, 0.78)) * 40 * z);
      glow(g, ground[0], ground[1], 88 * z, '#ff7a1e', (calm ? 0.3 : 0.45) * warm);
      oval(g, ...spot(anvilX, 1), 46 * z, 5 * z, { fill: 'rgb(0 0 0 / .4)' });
      at(g, ...spot(anvilX, (TAPS as readonly number[]).reduce((v, q) => v + ring(p, q, 0.03), 0) * 0.8), () => anvil(g, warm), 0, z * low);
      g.restore();
    }

    const cats = (): void => {
      const change = span(p, 0.655, 0.715);
      if (change < 0.5) {
        const pose: Pose = {
          lean: track(p, [0.05, 0.02], [0.1, -0.12], [0.118, -0.13], [TAPS[0], 0.2, easeIn], [0.17, 0.12], [0.205, 0.4], [0.275, 0.42], [0.325, -0.1], [0.352, -0.12], [TAPS[1], 0.22, easeIn], [0.41, 0.04], [0.45, -0.14], [0.53, -0.12], [0.585, -0.22], [0.596, -0.22], [SLAP, 0.2, easeIn], [0.65, 0.16]),
          low: track(p, [0.05, 0.02], [0.1, 0], [TAPS[0], 0.08, easeIn], [0.17, 0.03], [0.21, 0.1], [0.275, 0.1], [0.325, 0], [TAPS[1], 0.09, easeIn], [0.45, -0.03], [0.53, -0.02], [0.585, 0.05], [0.596, 0.05], [SLAP, 0.02, easeIn], [0.655, 0.2]),
          neck: [track(p, [0.13, 0], [0.21, 7], [0.275, 8], [0.32, 0], [0.44, -1], [0.6, -1], [SLAP, -4], [0.65, -1]), track(p, [0.13, 0], [0.21, 3], [0.275, 3], [0.32, 0], [0.44, -2], [0.478, -2], [0.492, 1.5], [0.51, -1.5], [0.6, 1], [SLAP, 2])],
          tilt: track(p, [0.05, 0.04], [0.1, 0.1], [TAPS[0], 0.2], [0.17, 0.05], [0.2, 0.2], [0.225, 0.2], [0.245, -0.16], [0.28, -0.14], [0.32, 0.12], [TAPS[1], 0.2], [0.42, 0], [0.46, -0.2], [0.478, -0.2], [0.492, -0.02], [0.512, -0.16], [0.56, 0], [0.6, 0.05], [SLAP, 0.12]),
          ears: track(p, [0.1, 0.4], [TAPS[0] - 0.005, 0.3], [TAPS[0] + 0.01, -0.7, easeOut], [0.18, 0.4], [0.21, 1], [0.35, 0.8], [TAPS[1], 0.5], [TAPS[1] + 0.012, -0.7, easeOut], [0.42, 0.3], [0.56, 0.4], [0.59, -0.6], [0.64, 0.3]),
          lid: track(p, [0.05, 0.42], [TAPS[0] - 0.01, 0.4], [TAPS[0], 0.86], [0.16, 0.5], [0.2, 0.08], [0.275, 0.05], [0.33, 0.4], [TAPS[1] - 0.01, 0.4], [TAPS[1], 0.86], [0.4, 0.3], [0.425, 0.4], [0.455, 1], [0.535, 1], [0.56, 0.45], [0.6, 0.5], [SLAP, 0.75]),
          gaze: [track(p, [0.2, 0.7], [0.225, 0.9], [0.245, 0.4], [0.3, 0.8]), track(p, [0.05, 0.7], [0.4, 0.7], [0.56, 0.6])],
          wide: track(p, [0.1, 0.3], [0.2, 0.9], [0.28, 1], [0.33, 0.35], [0.56, 0.4]),
          // The hammer: up, a wait, down, and it hangs beside the leg while the cat looks.
          tool: [
            track(p, [0.05, 24], [0.1, 35], [0.118, 35], [TAPS[0], 39, easeIn], [0.155, 38, easeOut], [0.2, 16], [0.275, 16], [0.325, 34], [0.352, 34], [TAPS[1], 40, easeIn], [0.392, 38, easeOut], [0.445, 17], [0.6, 17], [0.65, 18]),
            track(p, [0.05, -42], [0.1, -68], [0.118, -69], [TAPS[0], -58.5, easeIn], [0.155, -67, easeOut], [0.2, -30], [0.275, -29], [0.325, -72], [0.352, -73.5], [TAPS[1], -58.5, easeIn], [0.392, -70, easeOut], [0.445, -35], [0.6, -35], [0.65, -30]),
          ],
          aim: track(p, [0.05, 0.5], [0.1, -1.05], [0.118, -1.15], [TAPS[0], 0.02, easeIn], [0.155, -0.4, easeOut], [0.2, 0.9], [0.275, 0.95], [0.325, -1.25], [0.352, -1.35], [TAPS[1], 0.02, easeIn], [0.392, -0.55, easeOut], [0.445, -2.25], [0.6, -2.25], [0.65, -0.4]),
          free: [
            track(p, [0.05, 40], [0.17, 40], [0.21, 42], [0.3, 41], [0.4, 40], [0.45, 24], [0.535, 24], [0.585, 32], [0.597, 31], [SLAP, 52, easeIn], [0.632, 57, easeOut], [0.655, 38]),
            track(p, [0.05, -44], [0.17, -44], [0.21, -45], [0.3, -44], [0.4, -44], [0.45, -28], [0.535, -28], [0.585, -88], [0.597, -90], [SLAP, -51, easeIn], [0.632, -33, easeOut], [0.655, -26]),
          ],
          grab: track(p, [0.55, 1], [0.6, 1.3], [0.64, 1.3], [0.66, 1]),
          flick: track(p, [0.1, 0.1], [TAPS[0], -0.4], [0.2, 0.2], [0.228, 0.9], [0.246, -0.7], [0.264, 0.5], [0.3, 0], [TAPS[1], -0.4], [0.45, 0.5], [0.5, -0.4], [0.55, 0.5], [0.597, 1], [SLAP, -1]),
          warm,
        };
        g.save();
        g.globalAlpha = stage;
        const [x, y] = spot(catX, 0);
        oval(g, x, y + z, 30 * z, 4 * z, { fill: 'rgb(0 0 0 / .4)' });
        at(g, x, y + rise, () => smith(g, pose), 0, z * (1 - smooth(change * 2) * 0.72), z * (1 - change * 0.3));
        g.restore();
      } else {
        // On four legs it goes away to the left, and it does not hurry.
        const k = span(p, 0.685, 0.915);
        const way = (0.2 * k + 0.8 * k ** 1.7) * (cx + (catX + 66) * z);
        const [x, y] = [cx + catX * z - way, floor];
        oval(g, x, y + z, 40 * z, 4 * z, { fill: 'rgb(0 0 0 / .35)' });
        at(g, x, y, () => stroll(g, way / z / 26, 0), 0, -z * mix(0.28, 1, smooth((change - 0.5) * 2)), z * (0.85 + 0.15 * smooth((change - 0.5) * 2)));
      }
    };
    g.save();
    if (go <= 0) {
      g.save();
      g.globalAlpha = stage;
      g.translate(0, rise);
      plate();
      g.restore();
      cats();
    } else {
      if (go < 0.9) glow(g, mid[0], mid[1], Math.max(pw, phh) * 0.7, '#ff8a2a', (calm ? 0.25 : 0.45) * heatK);
      if (p < 0.65) {
        cats();
        plate();
      } else {
        plate();
        if (p < 0.915) cats();
      }
    }
    TAPS.forEach((q, i) => sparks(g, ...spot(anvilX - 11, -50), span(p, q, q + 0.12), { n: calm ? 6 : 13, reach: 26 * z, seed: 141 + i, up: 0.9 }));
    // The slap: three short strokes at the paw.
    const clap = span(p, SLAP, SLAP + 0.05);
    if (clap > 0 && clap < 1) {
      g.save();
      g.globalAlpha = 1 - clap;
      for (let i = 0; i < 4; i++) {
        const a = -2.7 + i * 0.52;
        const [x, y] = spot(catX + 50, -52);
        const at2 = (q: number): P => [x + Math.cos(a) * q * z, y + Math.sin(a) * q * z];
        streak(g, (q) => at2(mix(7 + clap * 8, 15 + clap * 9, q)), 2.6 * z, '#ffe9c8');
      }
      g.restore();
    }
    g.restore();
  },
};

export const WILD = { runes, cat, folds, meteor, dragon, seal } as const satisfies Record<string, Forge>;
