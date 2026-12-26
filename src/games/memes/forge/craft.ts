import type { Pen } from '../letters';
import { chance, clamp01, easeBoth, easeIn, easeOut, glow, heat, lay, mix, span, spring, type Box, type Forge, type Scene } from './kit';

type Point = readonly [x: number, y: number];

/** A material in flat tones: away from the light, its own, towards the light, and the edge that is worn bright. */
interface Tone {
  dark: string;
  base: string;
  light: string;
  edge: string;
}
const INK = '#1a0a10';
const IRON: Tone = { dark: '#241b22', base: '#43363f', light: '#64545f', edge: '#b3a0a9' };
const STEEL: Tone = { dark: '#4b434e', base: '#7f7581', light: '#aca2ac', edge: '#f0e9ea' };
const BRASS: Tone = { dark: '#7a4a12', base: '#bb7f26', light: '#e6b04c', edge: '#ffe7ad' };
const WOOD: Tone = { dark: '#54290f', base: '#8a5126', light: '#b67440', edge: '#e2ab75' };
const FIRE = '#ff9a3c';

const TAU = Math.PI * 2;
/** One hundredth of the shorter side of the picture: every size here is counted in it. */
const unit = (s: Scene): number => Math.min(s.rest.w, s.rest.h) / 100;
const smooth = (k: number): number => k * k * (3 - 2 * k);

function blend(a: string, b: string, k: number): string {
  const [m, n] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)];
  return `rgb(${[16, 8, 0].map((q) => Math.round(mix((m >> q) & 255, (n >> q) & 255, clamp01(k)))).join(' ')})`;
}

function ghost(g: Pen, alpha: number, draw: () => void): void {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha *= alpha;
  draw();
  g.restore();
}

function trace(g: Pen, pts: readonly number[]): void {
  for (let i = 0; i < pts.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, pts[i]!, pts[i + 1]!);
}

function poly(g: Pen, pts: readonly number[], fill: string | CanvasGradient, alpha = 1): void {
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.beginPath();
  trace(g, pts);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.globalAlpha = was;
}

function line(g: Pen, pts: readonly number[], color: string, width: number, alpha = 1): void {
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.beginPath();
  trace(g, pts);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
  g.globalAlpha = was;
}

function round(g: Pen, x: number, y: number, r: number, fill: string, alpha = 1): void {
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, TAU);
  g.fillStyle = fill;
  g.fill();
  g.globalAlpha = was;
}

/** A cut block: four slanted faces around a flat one, the light from the upper left, nicks along the upper edge. */
function block(g: Pen, x: number, y: number, w: number, h: number, t: Tone, b = Math.min(w, h) * 0.18, seed = 0): void {
  const [r, d] = [x + w, y + h];
  poly(g, [x, y, r, y, r, d, x, d], t.base);
  poly(g, [x, y, r, y, r - b, y + b, x + b, y + b], t.light);
  poly(g, [x, y, x + b, y + b, x + b, d - b, x, d], t.light, 0.5);
  poly(g, [r, y, r, d, r - b, d - b, r - b, y + b], t.dark, 0.6);
  poly(g, [x, d, x + b, d - b, r - b, d - b, r, d], t.dark);
  line(g, [x, d - b, x, y, r - b, y], t.edge, Math.max(0.6, b * 0.22), 0.55);
  if (!seed) return;
  for (let i = 0; i < 6; i++) {
    const at = mix(x + b, r - b * 3, chance(i, seed));
    const len = b * (0.3 + chance(i, seed + 1) * 1.3);
    poly(g, [at, y, at + len, y, at + len * 0.7, y + b * 0.3, at + len * 0.2, y + b * 0.22], t.edge, 0.65);
  }
}

function bolt(g: Pen, x: number, y: number, r: number, t: Tone = STEEL, turn = 0.7): void {
  round(g, x, y + r * 0.22, r * 1.15, INK, 0.6);
  round(g, x, y, r, t.dark);
  round(g, x - r * 0.1, y - r * 0.12, r * 0.84, t.base);
  g.beginPath();
  g.arc(x, y, r * 0.86, Math.PI * 1.02, Math.PI * 1.6);
  g.strokeStyle = t.edge;
  g.lineWidth = r * 0.2;
  g.stroke();
  line(g, [x - Math.cos(turn) * r * 0.55, y - Math.sin(turn) * r * 0.55, x + Math.cos(turn) * r * 0.55, y + Math.sin(turn) * r * 0.55], t.dark, r * 0.28);
}

/** A bar between two joints, thicker at the first one. */
function limb(g: Pen, [ax, ay]: Point, [bx, by]: Point, ra: number, rb: number, t: Tone): void {
  const a = Math.atan2(by - ay, bx - ax);
  const [nx, ny] = [-Math.sin(a), Math.cos(a)];
  // The side that looks to the upper left is the light one.
  const k = nx + ny > 0 ? -1 : 1;
  round(g, ax, ay, ra, t.dark);
  round(g, bx, by, rb, t.dark);
  poly(g, [ax + nx * ra, ay + ny * ra, bx + nx * rb, by + ny * rb, bx - nx * rb, by - ny * rb, ax - nx * ra, ay - ny * ra], t.base);
  poly(g, [ax, ay, bx, by, bx - nx * rb * k, by - ny * rb * k, ax - nx * ra * k, ay - ny * ra * k], t.dark, 0.55);
  poly(g, [ax + nx * ra * k, ay + ny * ra * k, bx + nx * rb * k, by + ny * rb * k, bx + nx * rb * k * 0.6, by + ny * rb * k * 0.6, ax + nx * ra * k * 0.6, ay + ny * ra * k * 0.6], t.light);
  line(g, [ax + nx * ra * k, ay + ny * ra * k, bx + nx * rb * k, by + ny * rb * k], t.edge, Math.max(0.6, rb * 0.12), 0.7);
}

function puff(g: Pen, x: number, y: number, r: number, alpha: number): void {
  if (alpha <= 0.004 || r <= 0) return;
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, `rgb(226 208 202 / ${alpha})`);
  f.addColorStop(0.5, `rgb(206 186 182 / ${alpha * 0.45})`);
  f.addColorStop(1, 'rgb(190 170 168 / 0)');
  g.fillStyle = f;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

interface Trail {
  n: number;
  life: number;
  reach: number;
  seed?: number;
  thick?: number;
}
/** Smoke of a point that moves: every puff stays where it was made and only climbs. */
function haze(s: Scene, from: number, to: number, at: (p: number) => Point, { n, life, reach, seed = 5, thick = 0.26 }: Trail): void {
  for (let i = 0; i < n; i++) {
    const born = mix(from, to, i / n);
    const q = (s.p - born) / life;
    if (q <= 0 || q >= 1) continue;
    const [x, y] = at(born);
    puff(s.g, x + Math.sin(q * 5 + i * 1.7) * reach * 0.1 + (chance(i, seed) - 0.3) * reach * 0.35 * q, y - reach * q, reach * mix(0.14, 0.5, q ** 0.7), thick * Math.sin(Math.PI * q ** 0.45));
  }
}
/** Sparks thrown off a point that moves. */
function shower(s: Scene, from: number, to: number, at: (p: number) => Point, { n, life, reach, seed = 3 }: Trail, color = '#ffd884'): void {
  const { g } = s;
  const count = s.calm ? n / 2 : n;
  const was = g.globalAlpha;
  g.lineCap = 'round';
  g.strokeStyle = color;
  for (let i = 0; i < count; i++) {
    const born = mix(from, to, (i + chance(i, seed)) / count);
    const q = (s.p - born) / (life * (0.45 + chance(i, seed + 1) * 0.55));
    if (q <= 0 || q >= 1) continue;
    const [x, y] = at(born);
    const a = -Math.PI / 2 + (chance(i, seed + 2) - 0.5) * 4;
    const v = reach * (0.35 + chance(i, seed + 3) * 0.75);
    const fly = (z: number): Point => [x + Math.cos(a) * v * z, y + Math.sin(a) * v * z + reach * 1.1 * z * z];
    const [b, c] = [fly(Math.max(0, q - 0.12)), fly(q)];
    g.globalAlpha = was * (1 - q * q);
    g.lineWidth = Math.max(0.8, reach * 0.028 * (1 - q * 0.7));
    g.beginPath();
    g.moveTo(...b);
    g.lineTo(...c);
    g.stroke();
  }
  g.globalAlpha = was;
  g.lineCap = 'butt';
}

/** A light that trembles, always the same way at the same moment. With eye comfort it is still. */
const flicker = (s: Scene, deep = 0.35): number => (s.calm ? 1 - deep * 0.6 : 1 - deep * chance(Math.floor(s.p * 160), 9));

/** Light that runs to and fro is only half as bright with eye comfort. */
const dim = (s: Scene): number => (s.calm ? 0.5 : 1);

/** A hole in a plate, both as one path for an even-odd fill. */
function frame(g: Pen, o: Box, i: Box): void {
  g.rect(o.x, o.y, o.w, o.h);
  g.rect(i.x, i.y, i.w, i.h);
}
const grow = (b: Box, x: number, y = x): Box => ({ x: b.x - x, y: b.y - y, w: b.w + x * 2, h: b.h + y * 2 });

/* ------------------------------------------------------------------ laser */

const ROWS = 14;
const laser: Forge = {
  ms: 2900,
  still: 0.52,
  cues: [
    [0, 'motor'],
    [0.09, 'laser'],
    [0.33, 'laser'],
    [0.56, 'laser'],
    [0.76, 'zap'],
    [0.872, 'latch'],
  ],
  draw(s) {
    const { g, p, rest: r } = s;
    if (p >= 0.95) return lay(s);
    const u = unit(s);
    const pad = Math.max(3 * u, Math.min(r.x, r.y) * 0.8);
    const deep = 2 * u;
    const rowH = r.h / ROWS;
    const q = span(p, 0.1, 0.74) * ROWS;
    const round4 = [r.h, r.w, r.h, r.w];
    /** Where the beam burns: to and fro over the lines, then once around. */
    const tip = (at: number): Point => {
      if (at < 0.74) {
        const v = span(at, 0.1, 0.74) * ROWS;
        const [n, f] = [Math.min(ROWS - 1, Math.floor(v)), v - Math.floor(v)];
        const k = smooth(span(f, 0, 0.86));
        return [r.x + r.w * (n % 2 ? 1 - k : k), r.y + rowH * (n + 0.5 + (n < ROWS - 1 ? smooth(span(f, 0.86, 1)) : 0))];
      }
      let left = smooth(span(at, 0.755, 0.845)) * (r.w + r.h) * 2;
      if (at < 0.755) return [r.x, r.y + r.h - rowH * 0.5 * (1 - span(at, 0.74, 0.755))];
      let i = 0;
      while (i < 3 && left > round4[i]!) left -= round4[i++]!;
      return i === 0 ? [r.x, r.y + r.h - left] : i === 1 ? [r.x + left, r.y] : i === 2 ? [r.x + r.w, r.y + left] : [r.x + r.w - left, r.y + r.h];
    };
    const free = p >= 0.85;
    const fall = easeIn(span(p, 0.85, 0.872));
    const hop = Math.sin(Math.PI * span(p, 0.872, 0.905)) * 0.7 * u;
    const off = easeIn(span(p, 0.875, 0.93));
    const come = (1 - easeOut(span(p, 0, 0.09))) * (s.h - r.y + pad);
    if (free) {
      poly(g, [r.x, r.y + r.h, r.x + r.w, r.y + r.h, r.x + r.w - u, r.y + r.h + 1.4 * u * (1 - off), r.x + u, r.y + r.h + 1.4 * u * (1 - off)], INK, 0.6);
      lay(s, { ...r, y: r.y - deep * (1 - fall) - hop });
    }
    ghost(g, 1 - off, () => {
      g.translate(s.w / 2, s.h / 2);
      g.scale(1 + off * 0.3, 1 + off * 0.3);
      g.translate(-s.w / 2, -s.h / 2 - deep + come);
      const o = grow(r, pad);
      // The plate.
      g.beginPath();
      if (free) frame(g, o, r);
      else g.rect(o.x, o.y, o.w, o.h);
      g.fillStyle = IRON.base;
      g.fill('evenodd');
      g.save();
      g.clip('evenodd');
      poly(g, [o.x, o.y, o.x + o.w * 0.62, o.y, o.x + o.w * 0.2, o.y + o.h, o.x, o.y + o.h], IRON.light, 0.45);
      poly(g, [o.x + o.w * 0.86, o.y, o.x + o.w, o.y, o.x + o.w, o.y + o.h, o.x + o.w * 0.5, o.y + o.h], IRON.dark, 0.5);
      for (let i = 0; i < 16; i++) {
        const [x, y] = [o.x + o.w * chance(i, 2), o.y + o.h * chance(i, 3)];
        line(g, [x, y, x + 9 * u * chance(i, 4), y - 3 * u * chance(i, 4)], i % 3 ? IRON.edge : INK, 0.35 * u, 0.3);
      }
      g.restore();
      line(g, [o.x, o.y + o.h, o.x, o.y, o.x + o.w, o.y], IRON.edge, 0.6 * u, 0.7);
      line(g, [o.x + o.w, o.y, o.x + o.w, o.y + o.h, o.x, o.y + o.h], INK, 0.8 * u, 0.8);
      if (free) {
        // The thickness of the plate, seen in the upper wall of the hole.
        poly(g, [r.x, r.y, r.x + r.w, r.y, r.x + r.w, r.y + deep * fall, r.x, r.y + deep * fall], IRON.dark);
        line(g, [r.x, r.y + r.h, r.x + r.w, r.y + r.h], IRON.edge, 0.5 * u, 0.8);
        // The cut is still hot.
        g.globalCompositeOperation = 'lighter';
        line(g, [r.x, r.y + r.h, r.x, r.y, r.x + r.w, r.y, r.x + r.w, r.y + r.h, r.x, r.y + r.h], '#ff6a1c', 1.4 * u, 0.9 * (1 - span(p, 0.85, 0.9)));
        g.globalCompositeOperation = 'source-over';
      } else if (p > 0.09) {
        const n = Math.min(ROWS - 1, Math.floor(q));
        const f = q >= ROWS ? 1 : q - n;
        const k = smooth(span(f, 0, 0.86));
        const now: Box = { x: r.x + (n % 2 ? r.w * (1 - k) : 0), y: r.y + n * rowH, w: r.w * k, h: rowH };
        // Marks for the corners, scratched in before the work begins.
        for (const [x, y, a, b] of [[r.x, r.y, 1, 1], [r.x + r.w, r.y, -1, 1], [r.x, r.y + r.h, 1, -1], [r.x + r.w, r.y + r.h, -1, -1]] as const) line(g, [x + 7 * u * a, y, x, y, x, y + 7 * u * b], BRASS.light, 0.5 * u, 0.8);
        g.save();
        g.beginPath();
        g.rect(r.x, r.y, r.w, n * rowH);
        g.rect(now.x, now.y, now.w, now.h);
        g.clip();
        g.drawImage(s.meme, r.x, r.y, r.w, r.h);
        // Every line is burnt with a fine grain which is wiped off when the piece falls.
        g.beginPath();
        for (let i = 0; i < ROWS * 3; i++) g.rect(r.x, r.y + (i * rowH) / 3, r.w, rowH * 0.1);
        g.fillStyle = `rgb(40 12 8 / ${0.36 * (1 - span(p, 0.78, 0.848))})`;
        g.fill();
        g.globalCompositeOperation = 'lighter';
        // Counted on after the last line, so that this one cools as well.
        const past = ((p - 0.1) / 0.64) * ROWS;
        for (let i = Math.max(0, n - 4); i < (q < ROWS ? n : ROWS); i++) {
          const cold = clamp01((past - i - 0.86) / 4);
          g.fillStyle = heat(0.62 * (1 - cold) ** 1.4);
          g.globalAlpha = 0.75 * (1 - cold) ** 2 * dim(s);
          g.fillRect(r.x, r.y + i * rowH, r.w, rowH);
        }
        g.globalAlpha = dim(s);
        if (q < ROWS && now.w > 0) {
          const [a, b] = n % 2 ? [now.x, r.x + r.w] : [now.x + now.w, r.x];
          const t = g.createLinearGradient(a, 0, a + Math.sign(b - a) * r.w * 0.8, 0);
          t.addColorStop(0, 'rgb(255 214 130 / .95)');
          t.addColorStop(0.18, 'rgb(255 110 30 / .8)');
          t.addColorStop(1, 'rgb(150 40 20 / .45)');
          g.fillStyle = t;
          g.fillRect(now.x, now.y, now.w, now.h);
        }
        g.restore();
        if (p > 0.755) {
          const pts: number[] = [r.x, r.y + r.h];
          const done = smooth(span(p, 0.755, 0.845)) * (r.w + r.h) * 2;
          if (done > r.h) pts.push(r.x, r.y);
          if (done > r.h + r.w) pts.push(r.x + r.w, r.y);
          if (done > r.h * 2 + r.w) pts.push(r.x + r.w, r.y + r.h);
          pts.push(...tip(p));
          g.globalCompositeOperation = 'lighter';
          line(g, pts, '#ff6a1c', 1.8 * u, 0.7);
          line(g, pts, '#ffe0a0', 0.7 * u);
          g.globalCompositeOperation = 'source-over';
        }
      }
      // Two rails, a bridge between them, and the head that hangs on it.
      const [hx, hy] = tip(Math.max(0.1, p));
      const away = easeBoth(span(p, 0.845, 0.875));
      const [x, y] = [mix(hx, r.x + r.w * 0.5, away), mix(hy, r.y - 4 * u, away)];
      const railW = pad * 0.42;
      const [la, lb] = [r.x - pad * 0.5, r.x + r.w + pad * 0.5];
      for (const [i, c] of [la, lb].entries()) {
        poly(g, [c - railW * 0.3, o.y - pad, c + railW * 0.9, o.y - pad, c + railW * 0.9, o.y + o.h + pad, c - railW * 0.3, o.y + o.h + pad], INK, 0.45);
        block(g, c - railW / 2, o.y - pad, railW, o.h + pad * 2, STEEL, railW * 0.24, 3 + i);
      }
      const by = y - 11.5 * u;
      poly(g, [la, by + 5 * u, lb, by + 5 * u, lb, by + 8 * u, la, by + 8 * u], INK, 0.4);
      block(g, la, by, lb - la, 5.2 * u, IRON, 1.1 * u, 8);
      line(g, [la, by + 2.8 * u, lb, by + 2.8 * u], BRASS.base, 0.8 * u);
      line(g, [la, by + 2.5 * u, lb, by + 2.5 * u], BRASS.edge, 0.3 * u, 0.8);
      for (const c of [la, lb]) {
        block(g, c - pad * 0.42, by - 1.6 * u, pad * 0.84, 8.4 * u, IRON, 1.2 * u, 5);
        bolt(g, c, by + 2.6 * u, Math.min(1.7 * u, pad * 0.22), BRASS);
      }
      // The cable is as long as the bridge: the nearer the head, the higher its loop, a moment late.
      const [ox] = tip(Math.max(0.1, p - 0.012));
      const loop = by - (7 + 15 * (1 - clamp01((ox - r.x) / r.w))) * u;
      g.beginPath();
      g.moveTo(la, by + 1 * u);
      g.bezierCurveTo(la, loop, mix(la, ox, 0.75), loop, x, by - 2 * u);
      g.strokeStyle = INK;
      g.lineWidth = 2.2 * u;
      g.stroke();
      g.strokeStyle = IRON.light;
      g.lineWidth = 0.7 * u;
      g.stroke();
      poly(g, [x - 4.5 * u, by + 8 * u, x + 7.4 * u, by + 8 * u, x + 7.4 * u, by + 10.4 * u, x - 3.4 * u, by + 10.4 * u], INK, 0.35);
      block(g, x - 6.2 * u, by - 3.6 * u, 12.4 * u, 11.6 * u, IRON, 1.6 * u, 11);
      poly(g, [x - 4.6 * u, by - 2 * u, x + 1.6 * u, by - 2 * u, x - 4.6 * u, by + 5 * u], IRON.light, 0.6);
      round(g, x, by + 2.2 * u, 3.4 * u, BRASS.dark);
      round(g, x - 0.3 * u, by + 1.9 * u, 2.9 * u, BRASS.base);
      round(g, x, by + 2.2 * u, 1.7 * u, INK);
      const on = p > 0.1 && p < 0.845;
      round(g, x, by + 2.2 * u, 1.2 * u, on ? '#ffb35a' : '#5a2a22');
      poly(g, [x - 2.6 * u, by + 8 * u, x + 2.6 * u, by + 8 * u, x + 0.7 * u, by + 10.9 * u, x - 0.7 * u, by + 10.9 * u], BRASS.dark);
      poly(g, [x - 2.6 * u, by + 8 * u, x + 0.4 * u, by + 8 * u, x, by + 10.9 * u, x - 0.7 * u, by + 10.9 * u], BRASS.light);
      haze(s, 0.1, 0.845, tip, { n: s.calm ? 14 : 26, life: 0.13, reach: 26 * u, thick: 0.4 });
      shower(s, 0.1, 0.845, tip, { n: 90, life: 0.07, reach: 17 * u });
      if (on) {
        const k = flicker(s, 0.3);
        glow(g, x, y, 24 * u, FIRE, 0.42 * k * dim(s));
        glow(g, x, y, 6 * u, '#fff0c8', 0.9 * dim(s));
        line(g, [x, by + 10.6 * u, x, y], '#fff6dc', 0.7 * u);
        round(g, x, y, 1.15 * u, '#fffdf4');
      }
    });
  },
};

/* ------------------------------------------------------------------- weld */

const [TOP, END, WEST, EAST] = [0.46, 0.55, 0.54, 0.45];
const MID: Point = [0.5045, 0.4946];
/** The four pieces and the side each of them comes from. */
const QUARTERS = [
  { at: [0, 0, TOP, 0, ...MID, 0, WEST], from: [-1, 0], turn: -0.16 },
  { at: [TOP, 0, 1, 0, 1, EAST, ...MID], from: [0, -1], turn: 0.13 },
  { at: [1, EAST, 1, 1, END, 1, ...MID], from: [1, 0], turn: -0.14 },
  { at: [END, 1, 0, 1, 0, WEST, ...MID], from: [0, 1], turn: 0.17 },
] as const;
const weld: Forge = {
  ms: 2900,
  still: 0.7,
  cues: [
    [0.01, 'swish'],
    [0.17, 'latch'],
    [0.23, 'latch'],
    [0.325, 'hammer'],
    [0.375, 'zap'],
    [0.575, 'zap'],
    [0.835, 'swish'],
  ],
  draw(s) {
    const { g, p, rest: r } = s;
    if (p >= 0.95) return lay(s);
    const u = unit(s);
    const X = (v: number): number => r.x + r.w * v;
    const Y = (v: number): number => r.y + r.h * v;
    const seams = [
      { a: [X(TOP), Y(0)], b: [X(END), Y(1)], from: 0.375, to: 0.55 },
      { a: [X(0), Y(WEST)], b: [X(1), Y(EAST)], from: 0.575, to: 0.76 },
    ] as const;
    // First they stop a little apart, breathe out, and then clap together.
    const gap = (3 + 1.6 * smooth(span(p, 0.265, 0.3))) * (1 - easeIn(span(p, 0.3, 0.325)));
    const jolt = s.calm ? 0 : Math.sin(span(p, 0.325, 0.385) * Math.PI * 5) * (1 - span(p, 0.325, 0.385)) * 0.9;
    const wiped = smooth(span(p, 0.8, 0.915));
    g.save();
    g.translate(0, jolt * u);
    if (p >= 0.325) {
      const deep = 1.6 * u * (1 - wiped);
      poly(g, [r.x, r.y + r.h, r.x + r.w, r.y + r.h, r.x + r.w, r.y + r.h + deep, r.x, r.y + r.h + deep], STEEL.dark);
      lay(s);
    } else {
      for (const [i, { at, from, turn }] of QUARTERS.entries()) {
        const k = easeOut(span(p, 0.012 * i, 0.17 + 0.02 * i));
        const far = (1 - k) * (from[0] ? s.w * 0.75 : s.h * 0.95);
        const [cx, cy] = [X((at[0]! + at[4]! + at[2]!) / 3), Y((at[1]! + at[5]! + at[3]!) / 3)];
        const diag: Point = [i === 0 || i === 3 ? -1 : 1, i < 2 ? -1 : 1];
        g.save();
        g.translate(cx + from[0] * far + diag[0] * gap * u, cy + from[1] * far + diag[1] * gap * u);
        g.rotate(turn * (1 - k) + turn * 0.16 * (gap / 3));
        g.translate(-cx, -cy);
        const pts = at.map((v, j) => (j % 2 ? Y(v) : X(v)));
        g.save();
        g.translate(0, 1.8 * u);
        poly(g, pts, STEEL.dark);
        g.restore();
        g.save();
        g.beginPath();
        trace(g, pts);
        g.closePath();
        g.clip();
        g.drawImage(s.meme, r.x, r.y, r.w, r.h);
        g.lineJoin = 'miter';
        g.strokeStyle = STEEL.base;
        g.lineWidth = 2.6 * u;
        g.stroke();
        g.strokeStyle = STEEL.edge;
        g.lineWidth = 0.9 * u;
        g.stroke();
        g.restore();
        g.restore();
      }
    }
    // What the wipe has passed is clean.
    const wipe = r.x - r.h * 0.3 + (r.w + r.h * 0.6) * wiped;
    const slant = r.h * 0.3;
    if (p >= 0.325 && wiped < 1) {
      g.save();
      g.beginPath();
      trace(g, [wipe + slant, r.y - u * 3, r.x + r.w + 9 * u, r.y - u * 3, r.x + r.w + 9 * u, r.y + r.h + 9 * u, wipe - slant, r.y + r.h + 9 * u]);
      g.clip();
      line(g, [r.x, r.y, r.x + r.w, r.y, r.x + r.w, r.y + r.h, r.x, r.y + r.h, r.x, r.y], STEEL.edge, 0.9 * u, 0.8);
      for (const { a, b } of seams) {
        line(g, [...a, ...b], STEEL.base, 2.4 * u);
        line(g, [...a, ...b], INK, 0.7 * u, 0.9);
      }
      for (const { a, b, from, to } of seams) {
        const k = span(p, from, to);
        if (k <= 0) continue;
        const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (1.7 * u));
        const [dx, dy] = [(b[0] - a[0]) / n, (b[1] - a[1]) / n];
        const lean = Math.atan2(dy, dx);
        const last = Math.floor(k * n);
        // The metal on both sides glows too, wider and shorter than the seam.
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 18; i++) {
          const [f, t] = [i / 18, Math.min(k, (i + 1) / 18)];
          if (f >= k) break;
          const cold = clamp01((p - mix(from, to, (f + t) / 2)) / 0.11);
          line(g, [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[0], b[0], t), mix(a[1], b[1], t)], '#e8450e', 7 * u, 0.34 * (1 - cold));
        }
        g.globalCompositeOperation = 'source-over';
        for (let i = 0; i <= last; i++) {
          const cold = clamp01((p - mix(from, to, i / n)) / 0.19);
          const [x, y] = [a[0] + dx * i + dy * 0.12 * Math.sin(i * 2.1), a[1] + dy * i - dx * 0.12 * Math.sin(i * 2.1)];
          g.beginPath();
          g.ellipse(x, y, 1.6 * u, 1.75 * u, lean, 0, TAU);
          g.fillStyle = cold < 0.8 ? heat(1 - cold) : blend('#7f2018', STEEL.base, (cold - 0.8) * 5);
          g.fill();
          g.beginPath();
          g.ellipse(x, y, 1.2 * u, 1.45 * u, lean, -Math.PI * 0.45, Math.PI * 0.45);
          g.strokeStyle = cold < 0.7 ? heat(1.12 - cold) : blend('#a5452a', STEEL.light, (cold - 0.7) / 0.3);
          g.lineWidth = 0.45 * u;
          g.stroke();
        }
      }
      g.restore();
    }
    if (wiped > 0 && wiped < 1) {
      g.save();
      g.beginPath();
      g.rect(r.x, r.y, r.w, r.h);
      g.clip();
      const f = g.createLinearGradient(wipe - 14 * u, r.y + r.h / 2, wipe + 5 * u, r.y + r.h / 2);
      f.addColorStop(0, 'rgb(255 244 220 / 0)');
      f.addColorStop(0.8, `rgb(255 244 220 / ${s.calm ? 0.25 : 0.6})`);
      f.addColorStop(1, 'rgb(255 244 220 / 0)');
      g.fillStyle = f;
      g.transform(1, 0, -0.6, 1, 0.6 * (r.y + r.h / 2), 0);
      g.fillRect(wipe - 14 * u, r.y, 19 * u, r.h);
      g.restore();
    }
    g.restore();
    // The torch: comes, touches, runs, hops over to the second seam, leaves.
    const [one, two] = seams;
    const run = (at: number): Point => {
      const { a, b, from, to } = at < 0.56 ? one : two;
      const k = span(at, from, to);
      return [mix(a[0], b[0], k), mix(a[1], b[1], k) + Math.sin(k * 60) * 0.35 * u];
    };
    const home: Point = [s.w + 30 * u, r.y - 20 * u];
    const hop = smooth(span(p, 0.55, 0.575));
    const near = easeBoth(span(p, 0.29, 0.372)) * (1 - easeIn(span(p, 0.765, 0.86)));
    if (near <= 0) return;
    const [ax, ay] = hop > 0 && hop < 1 ? ([mix(one.b[0], two.a[0], hop), mix(one.b[1], two.a[1], hop) - Math.sin(Math.PI * hop) * 12 * u] as const) : run(p);
    const [x, y] = [mix(home[0], ax, near), mix(home[1], ay, near) - Math.sin(Math.PI * near) * 6 * u];
    const hot = (p > 0.375 && p < 0.55) || (p > 0.575 && p < 0.76);
    for (const { from, to } of seams) {
      haze(s, from, to, run, { n: s.calm ? 7 : 12, life: 0.14, reach: 30 * u, seed: from });
      shower(s, from, to, run, { n: 80, life: 0.1, reach: 34 * u, seed: from });
    }
    g.save();
    g.translate(x, y);
    if (hot) {
      const k = flicker(s, 0.45);
      glow(g, 0, 0, 40 * u, '#8fb4e8', 0.38 * k * dim(s));
      glow(g, 0, 0, 15 * u, '#ffc27a', 0.8 * k * dim(s));
      if (!s.calm) {
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 8; i++) {
          const a = (i * TAU) / 8 + chance(Math.floor(p * 80), 4) * 0.8;
          const long = (4 + 9 * chance(i + Math.floor(p * 160) * 8, 6)) * u;
          poly(g, [Math.cos(a) * long, Math.sin(a) * long, Math.cos(a + 1.57) * 0.7 * u, Math.sin(a + 1.57) * 0.7 * u, Math.cos(a - 1.57) * 0.7 * u, Math.sin(a - 1.57) * 0.7 * u], '#dcebff', 0.85);
        }
        g.globalCompositeOperation = 'source-over';
      }
      round(g, 0, 0, 2.1 * u, '#ffffff');
    }
    // It leans back against the way it runs.
    g.rotate(mix(0.62, 0.95, smooth(span(p, 0.55, 0.6))) + (1 - near) * 0.5);
    g.beginPath();
    g.moveTo(0, -46 * u);
    g.bezierCurveTo(0, -70 * u, 26 * u, -74 * u, 40 * u, -110 * u);
    g.bezierCurveTo(58 * u, -156 * u, 50 * u, -200 * u, 60 * u, -330 * u);
    g.strokeStyle = INK;
    g.lineWidth = 3.4 * u;
    g.stroke();
    g.strokeStyle = IRON.light;
    g.lineWidth = 1 * u;
    g.stroke();
    line(g, [0, -1 * u, 0, -7 * u], STEEL.edge, 0.9 * u);
    poly(g, [-1.4 * u, -5 * u, 1.4 * u, -5 * u, 3 * u, -13 * u, -3 * u, -13 * u], BRASS.base);
    poly(g, [-1.4 * u, -5 * u, 0, -5 * u, 0, -13 * u, -3 * u, -13 * u], BRASS.light);
    block(g, -3.4 * u, -17 * u, 6.8 * u, 4.4 * u, IRON, 0.9 * u);
    limb(g, [0, -17 * u], [0, -25 * u], 1.9 * u, 1.9 * u, STEEL);
    block(g, -4 * u, -47 * u, 8 * u, 23 * u, IRON, 1.5 * u, 7);
    for (let i = 0; i < 4; i++) line(g, [-2.6 * u, (-43 + i * 3.4) * u, 2.6 * u, (-43 + i * 3.4) * u], INK, 1.1 * u, 0.7);
    block(g, -4.6 * u, -29 * u, 9.2 * u, 3 * u, BRASS, 0.8 * u);
    if (hot) line(g, [-1.4 * u, -5 * u, -3 * u, -13 * u, -3.4 * u, -17 * u], '#fff3d8', 0.7 * u, 0.9);
    g.restore();
  },
};

/* ------------------------------------------------------------------- mint */

type Vec = readonly [number, number, number];
/** The camera looks down at the table a little: x right, y up, z towards us. */
const LOOK = 0.5;
const view = ([x, y, z]: Vec): Point => [x, -(y * Math.cos(LOOK) - z * Math.sin(LOOK))];
function spin([x, y, z]: Vec, [a, b, c]: Vec, by: number): Vec {
  const [k, m] = [Math.cos(by), Math.sin(by)];
  const dot = (a * x + b * y + c * z) * (1 - k);
  return [x * k + (b * z - c * y) * m + a * dot, y * k + (c * x - a * z) * m + b * dot, z * k + (a * y - b * x) * m + c * dot];
}

/** The picture struck into brass. Drawn around 0,0 in a circle or, when `square` is 1, in the whole box. */
function struck(s: Scene, w: number, h: number, square: number): void {
  const { g } = s;
  const side = Math.min(w, h);
  const ratio = s.meme.width / s.meme.height;
  const inner = (k: number): void => {
    const [a, b] = [mix(side, w, square) * k, mix(side, h, square) * k];
    const c = (Math.min(a, b) / 2) * (1 - square * 0.94);
    g.beginPath();
    g.moveTo(-a / 2 + c, -b / 2);
    g.arcTo(a / 2, -b / 2, a / 2, b / 2, c);
    g.arcTo(a / 2, b / 2, -a / 2, b / 2, c);
    g.arcTo(-a / 2, b / 2, -a / 2, -b / 2, c);
    g.arcTo(-a / 2, -b / 2, a / 2, -b / 2, c);
    g.closePath();
  };
  inner(1);
  g.fillStyle = BRASS.base;
  g.fill();
  g.save();
  g.clip();
  poly(g, [-w, -h, w * 0.3, -h, -w * 0.45, h, -w, h], BRASS.light, 0.75);
  poly(g, [w * 0.6, -h, w, -h, w, h, w * 0.02, h], BRASS.dark, 0.45);
  g.restore();
  inner(1);
  g.strokeStyle = BRASS.edge;
  g.lineWidth = side * 0.022;
  g.stroke();
  inner(0.84);
  g.fillStyle = BRASS.dark;
  g.fill();
  g.save();
  inner(0.8);
  g.clip();
  // Cropped in the circle, whole in the box.
  const ph = mix(side, h, square) * 0.8;
  const pw = mix(Math.max(ph * ratio, side * 0.8), w * 0.8, square);
  g.drawImage(s.meme, -pw / 2, (-pw / ratio) * 0.5, pw, pw / ratio);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = '#f0b85c';
  g.fillRect(-w, -h, w * 2, h * 2);
  g.globalCompositeOperation = 'lighter';
  poly(g, [-w * 0.5, -h, w * 0.1, -h, -w * 0.2, h, -w * 0.8, h], '#6b4210', 0.55);
  g.restore();
}

/** A coin anywhere in space, given by its face: e1 to the right of the picture, e2 up. */
function coin(s: Scene, x: number, y: number, r: number, e1: Vec, e2: Vec, square = 0, w = r * 2, h = r * 2): void {
  const { g } = s;
  const n: Vec = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const [nx, ny] = view(n);
  const face = n[1] * Math.sin(LOOK) + n[2] * Math.cos(LOOK);
  const front = face >= 0 ? 1 : -1;
  const thick = r * 0.17 * (1 - square);
  // The far face lies away from us along the normal.
  const [ox, oy] = [-nx * thick * front, -ny * thick * front];
  const [ax, ay] = view(e1);
  const [bx, by] = view(e2);
  const long = Math.hypot(nx, ny) || 1;
  const [mx, my] = [(-ny / long) * r, (nx / long) * r];
  const lean = Math.atan2(my, mx);
  if (thick > 0.2) {
    g.beginPath();
    g.ellipse(x + ox, y + oy, r, r * Math.abs(face), lean, 0, TAU);
    g.fillStyle = BRASS.dark;
    g.fill();
    const f = g.createLinearGradient(x - mx, y - my, x + mx, y + my);
    f.addColorStop(0, BRASS.dark);
    f.addColorStop(0.3, BRASS.edge);
    f.addColorStop(0.45, BRASS.base);
    f.addColorStop(1, BRASS.dark);
    poly(g, [x - mx, y - my, x + mx, y + my, x + mx + ox, y + my + oy, x - mx + ox, y - my + oy], f);
    g.beginPath();
    for (let i = 0; i < 44; i++) {
      const a = (i * TAU) / 44;
      const [c, d] = [Math.cos(a) * r, Math.sin(a) * r];
      const [px, py] = [ax * c + bx * d, ay * c + by * d];
      if ((px * ox + py * oy) * 1 < 0) continue;
      g.moveTo(x + px, y + py);
      g.lineTo(x + px + ox, y + py + oy);
    }
    g.strokeStyle = BRASS.dark;
    g.lineWidth = r * 0.03;
    g.stroke();
  }
  g.save();
  if (Math.abs(face) > 0.02) {
    g.transform(ax * front, ay * front, -bx, -by, x, y);
    if (front > 0) struck(s, w, h, square);
    else {
      round(g, 0, 0, r, BRASS.base);
      poly(g, [-r * 0.7, -r * 0.7, r * 0.7, -r * 0.7, -r * 0.7, r * 0.7], BRASS.light, 0.5);
      round(g, 0, 0, r * 0.82, BRASS.dark);
      round(g, 0, 0, r * 0.78, BRASS.base);
      // A star of eight rays, every ray with a light and a dark side.
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8;
        const long2 = r * (i % 2 ? 0.42 : 0.66);
        for (const side of [-1, 1]) poly(g, [0, 0, Math.cos(a) * long2, Math.sin(a) * long2, Math.cos(a + (side * TAU) / 16) * r * 0.24, Math.sin(a + (side * TAU) / 16) * r * 0.24], side < 0 ? BRASS.edge : BRASS.dark, 0.9);
      }
    }
  }
  g.restore();
}

const mint: Forge = {
  ms: 3200,
  still: 0.605,
  cues: [
    [0.115, 'coin'],
    [0.2, 'coin'],
    [0.415, 'coin'],
    [0.47, 'coin'],
    [0.565, 'swish'],
    [0.73, 'paper'],
    [0.81, 'paper'],
    [0.885, 'ding'],
  ],
  draw(s) {
    const { g, p, rest: r } = s;
    if (p >= 0.955) return lay(s);
    const u = unit(s);
    const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
    const rad = 23 * u;
    const floor = cy + 25 * u;
    const [cw, ch] = [r.w / 3, r.h / 3];

    // A die block to land on: it comes up first and sinks away when the coin leaves it.
    const up = easeOut(span(p, 0, 0.085)) * (1 - easeIn(span(p, 0.555, 0.66)));
    if (up > 0) {
      const dip = Math.sin(Math.PI * span(p, 0.115, 0.15)) * 1.2 * u;
      const y = floor + (1 - up) * (s.h - floor + 24 * u) + dip;
      const [w, e] = [41 * u, 41 * u * Math.sin(LOOK)];
      // The one warm light hangs above it.
      glow(g, cx, floor - 18 * u, 74 * u, '#8a4a18', 0.42 * up);
      const drum = (top: number, bottom: number, a: number, t: Tone): void => {
        const b = a * Math.sin(LOOK);
        const f = g.createLinearGradient(cx - a, 0, cx + a, 0);
        f.addColorStop(0, t.base);
        f.addColorStop(0.12, t.base);
        f.addColorStop(0.12, t.light);
        f.addColorStop(0.3, t.light);
        f.addColorStop(0.3, t.base);
        f.addColorStop(0.62, t.base);
        f.addColorStop(0.62, t.dark);
        g.fillStyle = f;
        g.beginPath();
        g.ellipse(cx, bottom, a, b, 0, 0, Math.PI);
        g.lineTo(cx - a, top);
        g.ellipse(cx, top, a, b, 0, Math.PI, 0, true);
        g.closePath();
        g.fill();
      };
      drum(y + 9 * u, y + s.h, w * 0.86, IRON);
      drum(y, y + 8 * u, w, IRON);
      drum(y + 3 * u, y + 5.4 * u, w * 1.005, BRASS);
      g.beginPath();
      g.ellipse(cx, y, w, e, 0, 0, TAU);
      g.fillStyle = IRON.light;
      g.fill();
      g.strokeStyle = IRON.edge;
      g.lineWidth = 0.7 * u;
      g.stroke();
      g.save();
      g.clip();
      poly(g, [cx + w * 0.1, y - e, cx + w, y - e, cx + w, y + e, cx - w * 0.4, y + e], IRON.base);
      g.restore();
      g.beginPath();
      g.ellipse(cx, y + 0.3 * u, w * 0.72, e * 0.72, 0, 0, TAU);
      g.strokeStyle = IRON.dark;
      g.lineWidth = 1.4 * u;
      g.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + 0.3;
        round(g, cx + Math.cos(a) * w * 0.86, y + Math.sin(a) * e * 0.86, 1.1 * u, IRON.dark);
      }
    }

    if (p < 0.655) {
      const land = 0.115;
      const drop = span(p, 0, land);
      const leap = 4 * span(p, land, 0.2) * (1 - span(p, land, 0.2)) * 17 * u + 4 * span(p, 0.2, 0.24) * (1 - span(p, 0.2, 0.24)) * 4 * u;
      const high = (1 - drop * drop) * (floor + rad * 2.4) + leap;
      const whirl = TAU * 5 * (1 - (1 - span(p, land, 0.4)) ** 1.8);
      const tilt = smooth(span(p, 0.345, 0.415)) * (Math.PI / 2 - 0.34);
      let [e1, e2]: [Vec, Vec] = [[1, 0, 0], [0, 1, 0]];
      let mid = Math.cos(tilt) * rad;
      if (p < land) {
        e2 = spin(e2, [1, 0, 0], TAU * 1.5 * (1 - drop) + 0.0001);
        mid = rad;
      } else if (p < 0.415) {
        [e1, e2] = [spin(e1, [0, 1, 0], whirl), spin(spin(e2, [1, 0, 0], -tilt), [0, 1, 0], whirl)];
      } else {
        // It rolls on its rim, lower and faster, until it lies.
        const k = span(p, 0.415, 0.54);
        const low = 0.34 * (1 - k) ** 1.4;
        const round8 = TAU * (1.4 * k + 3.4 * k * k);
        const axis: Vec = [Math.cos(round8), 0, Math.sin(round8)];
        [e1, e2] = [spin([1, 0, 0], axis, low), spin([0, 0, -1], axis, low)];
        mid = Math.sin(low) * rad;
      }
      const rise = easeBoth(span(p, 0.54, 0.655));
      if (rise > 0) {
        // Down a little before it jumps: then up to us, face first.
        const turn = mix(Math.PI / 2, LOOK, rise);
        e2 = [0, Math.cos(turn), -Math.sin(turn)];
        mid = 0;
      }
      const big = mix(rad, ch * 0.62, rise);
      const [, dy] = view([0, mid, 0]);
      const y = mix(floor + dy - (p < land || p < 0.24 ? high : 0) - rad * 0.08, cy, rise);
      if (up > 0.5) {
        const near = clamp01(1 - (floor - y - rad) / (50 * u));
        g.beginPath();
        const flat = mix(0.35, 1, tilt / 1.3) * rad;
        g.ellipse(cx + 2 * u, floor + 1.2 * u, Math.max(flat, rad * 0.5) * mix(0.6, 1.04, near), rad * 0.5 * mix(0.3, 1, tilt / 1.3), 0, 0, TAU);
        g.fillStyle = INK;
        g.globalAlpha = 0.55 * near * (1 - rise);
        g.fill();
        g.globalAlpha = 1;
      }
      coin(s, cx, y, big, e1, e2);
      // The ring that is heard is seen too.
      for (const at of [0.115, 0.2, 0.415]) {
        const k = span(p, at, at + 0.09);
        if (k <= 0 || k >= 1) continue;
        g.beginPath();
        g.ellipse(cx, floor, mix(rad * 0.5, 40 * u, easeOut(k)), mix(rad * 0.5, 40 * u, easeOut(k)) * Math.sin(LOOK), 0, 0, TAU);
        g.strokeStyle = BRASS.edge;
        g.globalAlpha = 0.6 * (1 - k);
        g.lineWidth = 0.9 * u * (1 - k) + 0.3;
        g.stroke();
        g.globalAlpha = 1;
      }
      shower(s, 0.115, 0.125, () => [cx, floor], { n: 18, life: 0.13, reach: 26 * u }, BRASS.edge);
      const wink = Math.sin(Math.PI * span(p, 0.56, 0.65));
      if (wink > 0 && !s.calm) glow(g, cx, y, big * 1.8, '#ffcf73', 0.3 * wink);
      return;
    }

    // The coin is a packet: it turns square and opens, first to the sides, then up and down.
    const square = smooth(span(p, 0.655, 0.69));
    const puffed = 1 + 0.12 * Math.sin(Math.PI * span(p, 0.655, 0.705));
    const right = easeBoth(span(p, 0.7, 0.785));
    const left = easeBoth(span(p, 0.73, 0.808));
    // A little too far and back.
    const swing = span(p, 0.804, 0.9) ** 1.3 - 1;
    const tops = p < 0.804 ? 0 : 1 + 1.9 * swing ** 3 + 0.9 * swing ** 2;
    const deep = 1 - span(p, 0.88, 0.945);
    const box: Box = { x: cx - (cw * puffed) / 2, y: cy - (ch * puffed) / 2, w: cw * puffed, h: ch * puffed };
    if (square < 1) return coin(s, cx, cy, mix(ch * 0.62, ch / 2, square), [1, 0, 0], [0, Math.cos(LOOK), -Math.sin(LOOK)], square, mix(ch * 1.24, box.w, square), mix(ch * 1.24, box.h, square));
    const cell = (a: number, b: number, c: number, d: number, to: Box): void => g.drawImage(s.meme, a * s.meme.width, b * s.meme.height, c * s.meme.width, d * s.meme.height, to.x, to.y, to.w, to.h);
    const third = 1 / 3;
    if (tops > 0) {
      // The rows were folded behind: they swing out from under the middle one.
      const k = tops;
      const from = left < 1 ? cx - cw / 2 : r.x;
      const w = left < 1 ? cw * 2 : r.w;
      const share = left < 1 ? [third, third * 2] as const : [0, 1] as const;
      cell(share[0], 0, share[1], third, { x: from, y: cy - ch / 2 - ch * k, w, h: ch * k + 0.6 });
      cell(share[0], third * 2, share[1], third, { x: from, y: cy + ch / 2 - 0.6, w, h: ch * k + 0.6 });
      const dim = clamp01(1 - k) * 0.75;
      g.fillStyle = `rgb(60 26 8 / ${dim})`;
      g.fillRect(from, cy - ch / 2 - ch * k, w, ch * k);
      g.fillRect(from, cy + ch / 2, w, ch * k);
    }
    cell(third, third, third, third, box);
    /** A leaf on a hinge. k: 0 folded over the middle, 1 flat outside. `dir`: 1 opens to the right. */
    const leaf = (k: number, dir: 1 | -1, cover: () => void): void => {
      const c = -Math.cos(Math.PI * k);
      const lift = Math.sin(Math.PI * k);
      const hinge = cx + (dir * box.w) / 2;
      const n = 8;
      if (c < 0) {
        g.save();
        // Outer edge towards us: a little taller than the hinge.
        g.transform(-c, 0, 0, 1 + lift * 0.1, hinge * (1 + c), -cy * lift * 0.1);
        cover();
        g.globalAlpha *= 0.45 * lift;
        g.fillStyle = INK;
        g.fillRect(box.x, box.y, box.w, box.h);
        g.restore();
        return;
      }
      for (let i = 0; i < n; i++) {
        const [a, b] = [i / n, (i + 1) / n];
        const tall = ch * (1 + lift * 0.24 * ((a + b) / 2));
        const x = dir > 0 ? hinge + cw * c * a : hinge - cw * c * b;
        const u0 = dir > 0 ? third * 2 + third * a : third - third * b;
        cell(u0, third, third / n, third, { x: x - 0.3, y: cy - tall / 2, w: (cw * c) / n + 0.6, h: tall });
      }
      const f = ch * (1 + lift * 0.24);
      poly(g, [hinge, cy - ch / 2, hinge + dir * cw * c, cy - f / 2, hinge + dir * cw * c, cy + f / 2, hinge, cy + ch / 2], dir > 0 ? INK : '#fff0cf', lift * (dir > 0 ? 0.4 : 0.3));
    };
    const foil = (): void => {
      poly(g, [box.x, box.y, box.x + box.w, box.y, box.x + box.w, box.y + box.h, box.x, box.y + box.h], BRASS.base);
      poly(g, [box.x, box.y, box.x + box.w * 0.6, box.y, box.x + box.w * 0.2, box.y + box.h, box.x, box.y + box.h], BRASS.light);
      line(g, [box.x, box.y, box.x + box.w, box.y, box.x + box.w, box.y + box.h, box.x, box.y + box.h, box.x, box.y], BRASS.edge, 0.7 * u);
    };
    if (left < 1 || tops <= 0) leaf(left, -1, foil);
    if (left < 1 || tops <= 0)
      leaf(right, 1, () => {
        g.translate(cx, cy);
        struck(s, box.w, box.h, 1);
        g.translate(-cx, -cy);
      });
    else cell(0, third, 1, third, { x: r.x, y: cy - ch / 2 - 0.5, w: r.w, h: ch + 1 });
    if (p > 0.9) lay(s);
    // Creases stay for a moment.
    const crease = (pts: readonly number[], alpha: number): void => {
      line(g, pts, '#3b1a0c', 0.9 * u, 0.45 * alpha * deep);
      line(g, pts.map((v) => v + 0.6 * u), '#fff2d8', 0.5 * u, 0.6 * alpha * deep);
    };
    const [t, b] = [cy - ch / 2 - ch * tops, cy + ch / 2 + ch * tops];
    if (left >= 1) {
      crease([cx - cw / 2, t, cx - cw / 2, b], 1);
      crease([cx + cw / 2, t, cx + cw / 2, b], 1);
      crease([r.x, cy - ch / 2, r.x + r.w, cy - ch / 2], clamp01(tops));
      crease([r.x, cy + ch / 2, r.x + r.w, cy + ch / 2], clamp01(tops));
      line(g, [r.x, t, r.x + r.w, t, r.x + r.w, b, r.x, b, r.x, t], BRASS.light, 1.1 * u, deep);
    }
    shower(s, 0.865, 0.87, (q) => [r.x + r.w * chance(q * 999), chance(q * 777) < 0.5 ? r.y : r.y + r.h], { n: 22, life: 0.08, reach: 22 * u }, BRASS.edge);
  },
};

/* --------------------------------------------------------------- conveyor */

/** A machine arm of two parts with a sucker at the end, the elbow bent to one side. */
function arm(g: Pen, base: Point, hand: Point, part: number, bend: 1 | -1, u: number): void {
  const [dx, dy] = [hand[0] - base[0], hand[1] - base[1]];
  const far = Math.max(1, Math.hypot(dx, dy));
  const d = Math.min(far, part * 1.98);
  const side = Math.sqrt(part * part - (d * d) / 4) * bend;
  const elbow: Point = [base[0] + (dx / far) * (d / 2) - (dy / far) * side, base[1] + (dy / far) * (d / 2) + (dx / far) * side];
  g.save();
  g.translate(2.4 * u, 3.4 * u);
  g.globalAlpha *= 0.38;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  line(g, [...base, ...elbow, ...hand], INK, 8 * u);
  g.restore();
  round(g, base[0], base[1] + 1.2 * u, 12.5 * u, INK, 0.7);
  round(g, ...base, 12 * u, IRON.dark);
  round(g, base[0] - 0.6 * u, base[1] - 0.8 * u, 11 * u, IRON.base);
  for (let i = 0; i < 6; i++) bolt(g, base[0] + Math.cos(i * 1.047 + 0.3) * 9 * u, base[1] + Math.sin(i * 1.047 + 0.3) * 9 * u, 1.1 * u, IRON);
  limb(g, elbow, hand, 3.5 * u, 2.5 * u, IRON);
  limb(g, base, elbow, 5.6 * u, 4.2 * u, BRASS);
  for (const [[x, y], size] of [[base, 6.6], [elbow, 5]] as const) {
    round(g, x, y + 0.6 * u, size * u, INK, 0.6);
    round(g, x, y, size * u, BRASS.dark);
    round(g, x - 0.4 * u, y - 0.5 * u, size * 0.86 * u, BRASS.base);
    bolt(g, x, y, size * 0.5 * u, STEEL, Math.atan2(dy, dx));
  }
  round(g, hand[0], hand[1] + 0.6 * u, 5.2 * u, INK, 0.6);
  round(g, ...hand, 5 * u, IRON.dark);
  round(g, hand[0] - 0.3 * u, hand[1] - 0.4 * u, 4.2 * u, IRON.light);
  bolt(g, ...hand, 2.3 * u, BRASS);
}

const [COLS, LINES] = [3, 2];
const conveyor: Forge = {
  ms: 3100,
  still: 0.5,
  cues: [
    [0, 'motor'],
    [0.255, 'latch'],
    [0.32, 'gears'],
    [0.475, 'latch'],
    [0.6, 'latch'],
    [0.67, 'ding'],
    [0.77, 'motor'],
  ],
  draw(s) {
    const { g, p, rest: r } = s;
    if (p >= 0.955) return lay(s);
    const u = unit(s);
    // The arms stand where there is room, so the belt runs across: down a wide stage, along a tall one.
    const wide = s.w - r.w > s.h - r.h;
    const [long, c0, cw, a0, aw] = wide ? [s.h, r.x, r.w, r.y, r.h] : [s.w, r.y, r.h, r.x, r.w];
    const room = wide ? r.x : r.y;
    const way = a0 + aw + 14 * u;
    const ride = way * (0.5 * easeBoth(span(p, 0, 0.115)) + 0.5 * easeBoth(span(p, 0.15, 0.255)) - 1) + (s.calm ? 0 : Math.sin(span(p, 0.255, 0.3) * Math.PI * 2) * (1 - span(p, 0.255, 0.3)) * 1.2 * u);
    const gone = easeIn(span(p, 0.79, 0.925));
    const on = p > 0.77 ? easeIn(span(p, 0.77, 0.95)) * way : 0;
    const shut = 1 - easeOut(span(p, 0, 0.05));
    const move = (gone + shut) * (room + 26 * u);

    g.save();
    // Swapping the axes keeps the light where it was.
    if (wide) g.transform(0, 1, 1, 0, 0, 0);
    const [top, tall] = [c0 - 4 * u, cw + 8 * u];
    ghost(g, 1 - span(p, 0.8, 0.92), () => {
      const open = 1 - shut;
      g.beginPath();
      g.rect(-u, top + (tall / 2) * (1 - open), long + 2 * u, tall * open);
      g.clip();
      g.fillStyle = '#2c2027';
      g.fillRect(-u, top, long + 2 * u, tall);
      const step = 11 * u;
      for (let x = ((ride + on + way) % step) - step; x < long + step; x += step) {
        poly(g, [x, top, x + 5.6 * u, top, x + 5.6 * u, top + tall, x, top + tall], '#3a2b33');
        line(g, [x, top, x, top + tall], '#6a5560', 0.5 * u, 0.7);
        line(g, [x + 5.6 * u, top, x + 5.6 * u, top + tall], INK, 0.7 * u, 0.8);
      }
      poly(g, [-u, top, long + u, top, long + u, top + 3 * u, -u, top + 3 * u], INK, 0.5);
    });
    ghost(g, 1 - span(p, 0.86, 0.94), () => {
      for (const [i, y] of [top - 5 * u - move, top + tall + move].entries()) {
        block(g, -9 * u, y, long + 18 * u, 5 * u, IRON, 1 * u, 4 + i);
        for (let x = 5 * u; x < long; x += 15 * u) bolt(g, x, y + 2.5 * u, 1.05 * u, BRASS, (ride + on) / (3 * u));
      }
    });
    g.restore();

    const [w, h] = [r.w / COLS, r.h / LINES];
    const [dx, dy] = wide ? [0, ride] : [ride, 0];
    const snap = spring(span(p, 0.255, 0.31));
    const flat = 1 - span(p, 0.78, 0.9);
    const piece = (c: number, l: number, x: number, y: number, turn = 0, size = 1, high = 0): void => {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.scale(size, size);
      if (high > 0) {
        g.globalAlpha = 0.45;
        g.fillStyle = INK;
        g.fillRect(-w / 2 + high * 0.7, -h / 2 + high, w, h);
        g.globalAlpha = 1;
      }
      g.fillStyle = STEEL.dark;
      g.fillRect(-w / 2, -h / 2, w, h + 1.1 * u);
      g.drawImage(s.meme, (c / COLS) * s.meme.width, (l / LINES) * s.meme.height, s.meme.width / COLS, s.meme.height / LINES, -w / 2, -h / 2, w, h);
      line(g, [-w / 2, h / 2, -w / 2, -h / 2, w / 2, -h / 2], '#fff3dc', 0.8 * u, 0.6);
      line(g, [w / 2, -h / 2, w / 2, h / 2, -w / 2, h / 2], INK, 0.8 * u, 0.55);
      g.restore();
    };
    const spot = (c: number, l: number): Point => [r.x + w * (c + 0.5), r.y + h * (l + 0.5)];

    // Every arm: which piece, where it stands, when it swings, presses and lets go.
    const deepA = Math.min(room * 0.5, 24 * u);
    const arms = wide
      ? ([
          { c: 0, l: 1, base: [r.x - deepA, r.y + r.h * 0.34], out: -1.25, bend: 1, from: 0.3, hit: 0.475 },
          { c: 2, l: 0, base: [r.x + r.w + deepA, r.y + r.h * 0.66], out: 1.9, bend: 1, from: 0.42, hit: 0.6 },
        ] as const)
      : ([
          { c: 2, l: 0, base: [r.x + r.w * 0.44, r.y - deepA], out: Math.PI + 0.3, bend: 1, from: 0.3, hit: 0.475 },
          { c: 0, l: 1, base: [r.x + r.w * 0.56, r.y + r.h + deepA], out: 0.3, bend: 1, from: 0.42, hit: 0.6 },
        ] as const);
    const held = (c: number, l: number): boolean => arms.some((a) => a.c === c && a.l === l && p < a.hit);

    if (p < 0.61) {
      // The tray with a place for every piece.
      const tray = grow(r, 2 * u);
      block(g, tray.x + dx, tray.y + dy, tray.w, tray.h, IRON, 1 * u);
      for (let l = 0; l < LINES; l++)
        for (let c = 0; c < COLS; c++) {
          const [x, y] = spot(c, l);
          if (held(c, l)) {
            poly(g, [x + dx - w * 0.47, y + dy - h * 0.46, x + dx + w * 0.47, y + dy - h * 0.46, x + dx + w * 0.47, y + dy + h * 0.46, x + dx - w * 0.47, y + dy + h * 0.46], INK, 0.75);
            line(g, [x + dx - w * 0.47, y + dy + h * 0.46, x + dx + w * 0.47, y + dy + h * 0.46, x + dx + w * 0.47, y + dy - h * 0.46], IRON.light, 0.5 * u, 0.8);
            bolt(g, x + dx, y + dy, 1.8 * u, IRON);
          } else {
            const loose = p < 0.475 ? 1 - snap : 0;
            piece(c, l, x + dx + (c - 1) * 2.2 * u * loose, y + dy + (l - 0.5) * 3 * u * loose, (chance(c * 7 + l * 3, 4) - 0.5) * 0.13 * loose);
          }
        }
    } else {
      const high = Math.sin(Math.PI * span(p, 0.76, 0.95));
      const lift = 1 + 0.03 * high;
      g.save();
      g.translate(r.x + r.w / 2, r.y + r.h / 2);
      g.scale(lift, lift);
      g.translate(-r.x - r.w / 2, -r.y - r.h / 2);
      const tray = grow(r, 2 * u);
      ghost(g, 1 - span(p, 0.78, 0.86), () => block(g, tray.x, tray.y, tray.w, tray.h, IRON, 1 * u));
      if (high > 0) poly(g, [r.x + 2 * u, r.y + 3 * u, r.x + r.w + 2 * u, r.y + 3 * u, r.x + r.w + 2 * u, r.y + r.h + 3 * u, r.x + 2 * u, r.y + r.h + 3 * u], INK, 0.4 * high);
      lay(s);
      for (let c = 1; c < COLS; c++) {
        line(g, [r.x + w * c - 0.4 * u, r.y, r.x + w * c - 0.4 * u, r.y + r.h], INK, 0.8 * u, 0.55 * flat);
        line(g, [r.x + w * c + 0.4 * u, r.y, r.x + w * c + 0.4 * u, r.y + r.h], '#fff3dc', 0.8 * u, 0.6 * flat);
      }
      line(g, [r.x, r.y + h - 0.4 * u, r.x + r.w, r.y + h - 0.4 * u], INK, 0.8 * u, 0.55 * flat);
      line(g, [r.x, r.y + h + 0.4 * u, r.x + r.w, r.y + h + 0.4 * u], '#fff3dc', 0.8 * u, 0.6 * flat);
      g.restore();
    }

    // The lamp: red while pieces are missing.
    const good = p >= 0.67;
    const seat: Point = wide ? [r.x + r.w + deepA + move, r.y + r.h * 0.12] : [r.x + r.w * 0.12, r.y + r.h + deepA + move];
    if (gone < 1) {
      const beat = good ? spring(span(p, 0.67, 0.73)) : 1;
      block(g, seat[0] - 7 * u, seat[1] - 7 * u, 14 * u, 14 * u, IRON, 1.6 * u, 6);
      round(g, seat[0], seat[1], 5 * u, INK);
      round(g, seat[0], seat[1], 4.4 * u * Math.min(1.12, Math.max(0.8, beat)), good ? '#3fbf5a' : '#8f2320');
      poly(g, [seat[0] - 3.4 * u, seat[1] - 0.4 * u, seat[0] - 0.4 * u, seat[1] - 3.4 * u, seat[0] + 0.8 * u, seat[1] - 2 * u, seat[0] - 2 * u, seat[1] + 0.8 * u], good ? '#d6ffd2' : '#e07a62', 0.9);
      glow(g, ...seat, 26 * u, good ? '#46e06a' : '#a02018', (good ? 0.55 : 0.35) * (1 - gone));
    }

    for (const { c, l, base, out, bend, from, hit } of arms) {
      const to = spot(c, l);
      const side = Math.sign(wide ? base[0] - r.x - r.w / 2 : base[1] - r.y - r.h / 2);
      const root: Point = wide ? [base[0] + side * move, base[1]] : [base[0], base[1] + side * move];
      const aim = Math.atan2(to[1] - base[1], to[0] - base[0]);
      const dist = Math.hypot(to[0] - base[0], to[1] - base[1]);
      // It draws back a little before it swings, and goes home without its load.
      const back = Math.sin(Math.PI * span(p, from - 0.06, from + 0.02)) * -0.12;
      const k = easeBoth(span(p, from, hit - 0.045)) - easeBoth(span(p, hit + 0.035, hit + 0.17)) + back;
      let turn = out - aim;
      while (turn > Math.PI) turn -= TAU;
      while (turn < -Math.PI) turn += TAU;
      const a = aim + turn * (1 - k);
      const reach = mix(Math.max(dist * 0.9, w * 0.75), dist, k);
      const down = easeIn(span(p, hit - 0.035, hit)) * (1 - easeOut(span(p, hit + 0.02, hit + 0.05)));
      const hand: Point = [root[0] + Math.cos(a) * reach, root[1] + Math.sin(a) * reach];
      if (p < hit) piece(c, l, ...hand, (1 - clamp01(k)) * 0.5 * Math.sign(turn), 1 + 0.09 * (1 - down), 5 * u * (1 - down) + 0.5 * u);
      arm(g, root, hand, Math.max(dist, reach) * 0.58, bend, u * (1 + 0.04 * (1 - down)));
      shower(s, hit, hit + 0.008, () => to, { n: 14, life: 0.09, reach: 26 * u, seed: c + 2 });
    }
  },
};

/* ------------------------------------------------------------ letterpress */

const KNOB: Tone = { dark: '#6e1520', base: '#c8323a', light: '#e8604f', edge: '#ffc2a8' };
/** Letters of straight strokes, points on a grid of three by three. On the type they stand the wrong way round. */
const GLYPHS = [
  [2, 0, 0, 0, 0, 2],
  [1, 2, 1, 0, 0, 0, 2, 0],
  [0, 2, 1, 0, 2, 2],
  [0, 2, 0, 0, 2, 0, 2, 2],
  [0, 0, 0, 2, 2, 0, 2, 2],
  [0, 2, 0, 0, 1, 1, 2, 0, 2, 2],
  [2, 0, 0, 0, 0, 1, 2, 1, 0, 1, 0, 2, 2, 2],
  [0, 0, 0, 2, 0, 1, 2, 1, 2, 0, 2, 2],
] as const;
const letterpress: Forge = {
  ms: 3300,
  still: 0.8,
  cues: [
    [0.065, 'latch'],
    [0.1, 'motor'],
    [0.275, 'paper'],
    [0.44, 'gears'],
    [0.585, 'press'],
    [0.7, 'paper'],
    [0.885, 'swish'],
  ],
  draw(s) {
    const { g, p, rest: r } = s;
    if (p >= 0.955) return lay(s);
    const u = unit(s);
    const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
    const rim = Math.max(3 * u, Math.min(r.x, r.y) * 0.8);
    const inked = r.y - 9 * u + (r.h + 30 * u) * smooth(span(p, 0.09, 0.265));
    const bite = s.calm ? 0 : Math.sin(span(p, 0.585, 0.65) * Math.PI * 4) * (1 - span(p, 0.585, 0.65)) * 0.9 * u;
    const rows = 7;
    // The sorts: narrow blocks in lines, each with a letter cut from straight strokes.
    const rh = r.h / rows;
    const sorts: Point[] = [];
    const wide = rh * 0.62;
    for (let i = 0; i < rows; i++) for (let x = r.x - wide * chance(i, 6), j = 0; x < r.x + r.w; j++, x += wide * (0.86 + chance(i * 31 + j, 7) * 0.3)) sorts.push([x, r.y + rh * i]);

    // The forme: letters of metal in an iron frame, the picture the wrong way round.
    const down = easeIn(span(p, 0.77, 0.9));
    ghost(g, 1 - span(p, 0.8, 0.9), () => {
      g.translate(0, (1 - easeOut(span(p, 0, 0.065))) * (s.h - r.y + rim) + down * 26 * u + bite);
      const o = grow(r, rim);
      block(g, o.x, o.y, o.w, o.h, IRON, rim * 0.24, 9);
      for (const [x, y] of [[o.x, o.y], [o.x + o.w, o.y], [o.x, o.y + o.h], [o.x + o.w, o.y + o.h]] as const) bolt(g, x + Math.sign(cx - x) * rim * 0.55, y + Math.sign(cy - y) * rim * 0.55, rim * 0.18, BRASS);
      if (p > 0.72 && s.p > 0.9) return;
      g.save();
      g.beginPath();
      g.rect(r.x, r.y, r.w, r.h);
      g.clip();
      g.save();
      g.translate(cx * 2, 0);
      g.scale(-1, 1);
      g.drawImage(s.meme, r.x, r.y, r.w, r.h);
      g.restore();
      g.globalCompositeOperation = 'saturation';
      g.fillStyle = '#808080';
      g.fillRect(r.x, r.y, r.w, r.h);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = '#c9babd';
      g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle = '#b8405c';
      g.fillRect(r.x, r.y, r.w, Math.max(0, inked - r.y));
      g.globalCompositeOperation = 'source-over';
      g.beginPath();
      for (const [x, y] of sorts) {
        g.rect(x, y, 0.45 * u, rh);
        g.rect(x, y, wide, 0.45 * u);
      }
      g.fillStyle = 'rgb(255 244 224 / .4)';
      g.fill();
      g.translate(-0.55 * u, -0.55 * u);
      g.fillStyle = 'rgb(20 8 12 / .7)';
      g.fill();
      g.beginPath();
      for (const [i, [x, y]] of sorts.entries()) {
        const [l, m, q] = [x + wide * 0.24, x + wide * 0.5, x + wide * 0.76];
        const [t, c, b] = [y + rh * 0.22, y + rh * 0.5, y + rh * 0.78];
        trace(g, GLYPHS[Math.floor(chance(i, 9) * GLYPHS.length)]!.map((v, j) => (j % 2 ? [t, c, b] : [q, m, l])[v]!));
      }
      g.lineWidth = 1.3 * u;
      g.strokeStyle = 'rgb(20 8 12 / .3)';
      g.stroke();
      g.translate(-0.4 * u, -0.5 * u);
      g.strokeStyle = 'rgb(255 238 226 / .24)';
      g.stroke();
      g.translate(0.95 * u, 1.05 * u);
      if (p > 0.09 && p < 0.4) {
        // Wet ink shines right behind the roller.
        const f = g.createLinearGradient(0, inked - 40 * u, 0, inked);
        f.addColorStop(0, 'rgb(255 214 220 / 0)');
        f.addColorStop(1, 'rgb(255 214 220 / .34)');
        g.fillStyle = f;
        g.fillRect(r.x, inked - 40 * u, r.w, 40 * u);
      }
      poly(g, [r.x, r.y, r.x + r.w, r.y, r.x + r.w, r.y + 2 * u, r.x + 2 * u, r.y + 2 * u, r.x + 2 * u, r.y + r.h, r.x, r.y + r.h], INK, 0.6);
      g.restore();
    });

    if (p > 0.08 && p < 0.28) {
      // The roller, its handle behind it.
      const y = inked;
      const [a, b, q] = [r.x - rim * 0.35, r.x + r.w + rim * 0.35, 6.4 * u];
      poly(g, [a + 2 * u, y - q, b + 3 * u, y - q, b + 3 * u, y + q + 4 * u, a + 2 * u, y + q + 4 * u], INK, 0.45);
      const arms = y - 15 * u;
      line(g, [a - 1.2 * u, y, a - 1.2 * u, arms, b + 1.2 * u, arms, b + 1.2 * u, y], INK, 3.6 * u);
      line(g, [a - 1.2 * u, y, a - 1.2 * u, arms, b + 1.2 * u, arms, b + 1.2 * u, y], STEEL.base, 2.4 * u);
      line(g, [a - 1.8 * u, y, a - 1.8 * u, arms - 0.7 * u, b + 1.2 * u, arms - 0.7 * u], STEEL.edge, 0.6 * u);
      limb(g, [cx, arms], [cx, arms - 9 * u], 1.8 * u, 1.8 * u, STEEL);
      block(g, cx - 3.2 * u, arms - 34 * u, 6.4 * u, 27 * u, WOOD, 1.5 * u, 5);
      block(g, cx - 3.6 * u, arms - 10 * u, 7.2 * u, 3 * u, BRASS, 0.7 * u);
      for (const [from, to, color] of [[-1, -0.78, '#3a1522'], [-0.78, -0.42, '#6b2a3e'], [-0.42, -0.24, '#d98a9c'], [-0.24, 0.35, '#52202f'], [0.35, 1, '#2a0d17']] as const) poly(g, [a, y + q * from, b, y + q * from, b, y + q * to, a, y + q * to], color);
      // Streaks that go round with it.
      for (let i = 0; i < 16; i++) {
        const turn = (inked / q + chance(i, 3) * TAU) % TAU;
        if (Math.sin(turn) > 0) continue;
        const x = mix(a, b - 9 * u, chance(i, 8));
        line(g, [x, y + Math.cos(turn) * q * 0.94, x + (4 + chance(i, 5) * 12) * u, y + Math.cos(turn) * q * 0.94], '#e6a6b4', 0.4 * u, 0.4);
      }
      for (const x of [a - 1.5 * u, b - 0.7 * u]) block(g, x, y - q * 1.05, 2.2 * u, q * 2.1, BRASS, 0.5 * u);
    }

    /** The back of the sheet from `x`, `w` wide. After the pull the ink shows through a little. */
    const sheet = (x: number, w: number): void => {
      if (w <= 0) return;
      g.fillStyle = '#f7ecd9';
      g.fillRect(x, r.y, w, r.h);
      if (p < 0.585) return;
      g.save();
      g.beginPath();
      g.rect(x, r.y, w, r.h);
      g.clip();
      g.translate(x * 2 + r.w, 0);
      g.scale(-1, 1);
      g.globalAlpha *= 0.17;
      g.drawImage(s.meme, x, r.y, r.w, r.h);
      g.restore();
    };
    if (p > 0.255 && p < 0.7) {
      const k = easeOut(span(p, 0.255, 0.36));
      g.save();
      g.translate(cx, cy - (1 - k) * (r.y + r.h + 14 * u) + bite);
      g.rotate(-0.09 * (1 - k));
      g.scale(1 + 0.06 * (1 - k), 1 + 0.06 * (1 - k));
      g.translate(-cx, -cy);
      const high = 1 + 7 * (1 - k);
      poly(g, [r.x + high * u * 0.7, r.y + high * u, r.x + r.w + high * u * 0.7, r.y + high * u, r.x + r.w + high * u * 0.7, r.y + r.h + high * u, r.x + high * u * 0.7, r.y + r.h + high * u], INK, 0.4);
      sheet(r.x, r.w);
      poly(g, [r.x + r.w * 0.7, r.y, r.x + r.w, r.y, r.x + r.w, r.y + r.h, r.x + r.w * 0.36, r.y + r.h], '#e3d2b6', 0.5 * (1 - span(p, 0.6, 0.7)));
      g.restore();
    }

    if (p > 0.34 && p < 0.72) {
      // The platen on its screw. One turn of the lever brings it down, seen from above.
      const over = easeOut(span(p, 0.34, 0.435));
      const wind = -0.16 * Math.sin((Math.PI / 2) * span(p, 0.415, 0.46)) * (1 - span(p, 0.46, 0.5));
      const pull = easeIn(span(p, 0.455, 0.585) ** 0.62);
      const up = easeIn(span(p, 0.62, 0.715));
      const far = 0.16 * (1 - pull) + up * 0.7;
      ghost(g, Math.min(1, 1.15 - up * 1.15), () => {
        g.translate(cx, cy - (1 - over) * (s.h * 0.5 + r.h * 0.75) + bite);
        g.scale(1 + far, 1 + far);
        const [w, h] = [r.w + rim * 0.7, r.h + rim * 0.7];
        const sh = (1 + far * 26) * u;
        poly(g, [-w / 2 + sh, -h / 2 + sh * 1.4, w / 2 + sh, -h / 2 + sh * 1.4, w / 2 + sh, h / 2 + sh * 1.4, -w / 2 + sh, h / 2 + sh * 1.4], INK, 0.4);
        block(g, -w / 2, -h / 2, w, h, IRON, 3.4 * u, 13);
        poly(g, [-w / 2 + 4 * u, -h / 2 + 4 * u, w * 0.12, -h / 2 + 4 * u, -w * 0.3, h / 2 - 4 * u, -w / 2 + 4 * u, h / 2 - 4 * u], IRON.light, 0.4);
        // Ribs from the corners to the middle carry the weight.
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) limb(g, [a * (w / 2 - 9 * u), b * (h / 2 - 9 * u)], [a * 14 * u, b * 11 * u], 3 * u, 5 * u, IRON);
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) bolt(g, a * (w / 2 - 9 * u), b * (h / 2 - 9 * u), 2.6 * u, BRASS);
        round(g, 1.4 * u, 2.2 * u, 20 * u, INK, 0.5);
        round(g, 0, 0, 19 * u, IRON.dark);
        round(g, -0.8 * u, -u, 17.4 * u, IRON.light);
        round(g, 0, 0, 14 * u, BRASS.dark);
        round(g, -0.5 * u, -0.7 * u, 12.6 * u, BRASS.base);
        const turn = -0.5 + TAU * (pull - easeIn(up)) + wind;
        const reach = Math.min(s.w * 0.44, s.h * 0.4, 62 * u);
        const [x, y] = [Math.cos(turn) * reach, Math.sin(turn) * reach];
        line(g, [-x + 3 * u, -y + 5 * u, x + 3 * u, y + 5 * u], INK, 6 * u, 0.4);
        limb(g, [0, 0], [x, y], 3.8 * u, 2.6 * u, STEEL);
        limb(g, [0, 0], [-x, -y], 3.8 * u, 2.6 * u, STEEL);
        // One knob is red: that is how the whole turn can be followed.
        for (const [k, t] of [[-1, BRASS], [1, KNOB]] as const) {
          round(g, x * k + 0.8 * u, y * k + 1.2 * u, 6.2 * u, INK, 0.5);
          round(g, x * k, y * k, 6 * u, t.dark);
          round(g, x * k - 0.6 * u, y * k - 0.8 * u, 5 * u, t.base);
          round(g, x * k - 1.8 * u, y * k - 2 * u, 1.7 * u, t.edge);
        }
        block(g, -6 * u, -6 * u, 12 * u, 12 * u, IRON, 1.6 * u, 3);
        bolt(g, 0, 0, 3.6 * u, STEEL, turn);
      });
      // The air is pressed out on both sides.
      haze(s, 0.583, 0.595, (q) => [chance(q * 991) < 0.5 ? r.x - rim : r.x + r.w + rim, r.y + r.h * chance(q * 577, 2)], { n: 10, life: 0.12, reach: 20 * u });
    }

    if (p >= 0.7) {
      // The sheet is taken by its right edge, turned over and laid down: its other side is the meme.
      const k = easeBoth(span(p, 0.7, 0.9));
      const c = r.w * k;
      const fold = r.x + r.w - c + r.w * smooth(span(p, 0.755, 0.905));
      const bow = 7 * u * Math.sin(Math.PI * k);
      const left = fold - (r.w - c);
      if (k < 1) {
        poly(g, [left + 0.8 * u, r.y + 1.2 * u, fold, r.y + 1.2 * u, fold, r.y + r.h + 1.2 * u, left + 0.8 * u, r.y + r.h + 1.2 * u], INK, 0.35);
        sheet(left, r.w - c);
        // The raised half throws a shadow on what still lies.
        const f = g.createLinearGradient(fold - c - 12 * u, 0, fold - c + 2 * u, 0);
        f.addColorStop(0, 'rgb(43 13 20 / 0)');
        f.addColorStop(1, 'rgb(43 13 20 / .5)');
        g.fillStyle = f;
        const from = Math.max(left, fold - c - 12 * u);
        g.fillRect(from, r.y, Math.max(0, fold - from), r.h);
      }
      // The flat part, then the bend in strips that get narrower towards its edge.
      const bend = Math.min(c, (bow * Math.PI) / 2);
      const flat = c - bend;
      const raise = 1 + 0.02 * Math.sin(Math.PI * k);
      const strip = (a: number, b: number, x: number, w: number, tall: number): void => {
        if (b - a < 0.01 || w <= 0) return;
        g.drawImage(s.meme, (a / r.w) * s.meme.width, 0, ((b - a) / r.w) * s.meme.width, s.meme.height, x, cy - (r.h * tall) / 2, w, r.h * tall);
      };
      strip(0, flat, fold - c, flat, raise);
      const n = 10;
      for (let i = 0; i < n && bend > 0.5; i++) {
        const [a, b] = [(i / n) * (Math.PI / 2), ((i + 1) / n) * (Math.PI / 2)];
        const [x, z] = [fold - bend + Math.sin(a) * bow, fold - bend + Math.sin(b) * bow];
        strip(flat + (bend * i) / n, flat + (bend * (i + 1)) / n, x, z - x + 0.7, mix(raise, 1, i / n));
        g.fillStyle = i < 3 ? `rgb(255 248 232 / ${0.12 * (i + 1) * Math.min(1, bow / u)})` : `rgb(43 13 20 / ${((i - 2) / n) * 0.75})`;
        g.fillRect(x, cy - (r.h * raise) / 2, z - x, r.h * raise);
      }
      // Fresh ink is still wet.
      const wet = Math.sin(Math.PI * span(p, 0.74, 0.95));
      if (wet > 0 && flat > 0) {
        g.save();
        g.beginPath();
        g.rect(fold - c, r.y, flat, r.h);
        g.clip();
        const x = mix(r.x - r.w * 0.4, r.x + r.w, span(p, 0.74, 0.95));
        poly(g, [x, r.y, x + 14 * u, r.y, x - 16 * u, r.y + r.h, x - 30 * u, r.y + r.h], '#fff8e8', 0.22 * wet);
        g.restore();
      }
      if (k >= 1) lay(s);
    }
  },
};

/* ----------------------------------------------------------------- layers */

const FLOORS = 13;
const layers: Forge = {
  ms: 3200,
  still: 0.5,
  cues: [
    [0, 'motor'],
    [0.1, 'print'],
    [0.32, 'print'],
    [0.54, 'print'],
    [0.76, 'latch'],
    [0.87, 'press'],
  ],
  draw(s) {
    const { g, p, rest: r } = s;
    if (p >= 0.955) return lay(s);
    const u = unit(s);
    const lh = r.h / FLOORS;
    const v = span(p, 0.1, 0.76) * FLOORS;
    const n = Math.min(FLOORS - 1, Math.floor(v));
    const f = v >= FLOORS ? 1 : v - n;
    const k = smooth(span(f, 0, 0.82));
    const flip = easeBoth(span(p, 0.81, 0.9));
    const deep = Math.min(6 * u, r.x * 0.55) * (1 - flip);
    const tip = (at: number): Point => {
      const z = span(at, 0.1, 0.76) * FLOORS;
      const m = Math.min(FLOORS - 1, Math.floor(z));
      const q = smooth(span(z - m, 0, 0.82));
      return [r.x + r.w * (m % 2 ? 1 - q : q) + deep * 0.5, r.y + r.h - lh * (m + 1 + (m < FLOORS - 1 ? smooth(span(z - m, 0.82, 1)) : 0)) - deep * 0.3];
    };
    const come = (1 - easeOut(span(p, 0, 0.085))) * (s.h - r.y);
    const gone = easeIn(span(p, 0.79, 0.93));
    const side = Math.min(r.x, 26 * u);
    const [pl, pr] = [r.x - side * 0.55, r.x + r.w + side * 0.55];
    const pw = Math.min(5 * u, side * 0.4);
    const [tx, ty] = tip(Math.max(0.1, p));
    const away = easeBoth(span(p, 0.765, 0.81));
    const [hx, hy] = [mix(tx, r.x + r.w * 0.5, away), mix(ty, ty - 6 * u, away) - (p < 0.1 ? 3 * u * (1 - span(p, 0.08, 0.1)) : 0)];
    const bar = hy - 21 * u;

    // Two posts with screws, and the bed.
    const slab = Math.max(3 * u, Math.min(9 * u, (s.h - r.y - r.h) * 0.62));
    const bed = r.y + r.h;
    g.save();
    g.translate(0, come + gone * (s.h - bed + 8 * u) * 1.2);
    ghost(g, 1 - span(p, 0.86, 0.93), () => {
      for (const [i, x] of [pl, pr].entries()) {
        block(g, x - pw / 2, -s.h, pw, s.h + bed + slab * 0.6, IRON, pw * 0.22, 0);
        for (let y = bed - 3 * u, j = 0; y > -4 * u; y -= 4 * u, j++) line(g, [x - pw * 0.22, y, x + pw * 0.22, y - 1.6 * u], STEEL.light, 0.7 * u, 0.75);
        bolt(g, x, bed - 2 * u, pw * 0.36, BRASS, bar / (3 * u) + i);
      }
      poly(g, [pl - pw, bed, pr + pw, bed, pr + pw - 2 * u, bed - deep * 0.6 - 2.4 * u, pl - pw + 2 * u, bed - deep * 0.6 - 2.4 * u], IRON.light);
      block(g, pl - pw, bed, pr - pl + pw * 2, slab, IRON, slab * 0.2, 6);
      for (let i = 0; i < 6; i++) bolt(g, mix(r.x, r.x + r.w, (i + 0.5) / 6), bed + slab * 0.52, slab * 0.17, BRASS);
    });
    g.restore();

    // The bridge that carries the head climbs with every layer.
    const lift = gone * (hy + 30 * u);
    const bridge = (): void => {
      g.save();
      g.translate(0, come - lift);
      poly(g, [pl, bar + 5 * u, pr, bar + 5 * u, pr, bar + 7 * u, pl, bar + 7 * u], INK, 0.45);
      block(g, pl, bar, pr - pl, 5 * u, STEEL, 1.1 * u, 8);
      line(g, [pl, bar + 7.4 * u, pr, bar + 7.4 * u], INK, 1.8 * u);
      line(g, [pl, bar + 7.2 * u, pr, bar + 7.2 * u], STEEL.light, 0.9 * u);
      for (const x of [pl, pr]) {
        block(g, x - pw, bar - 1.6 * u, pw * 2, 11 * u, IRON, 1.2 * u, 4);
        bolt(g, x, bar + 3.8 * u, Math.min(1.8 * u, pw * 0.5), BRASS, bar / (4 * u));
      }
      g.restore();
    };
    bridge();

    // What is printed: a slab with a face, an upper side and a right side, every layer a round bead.
    const far = flip >= 1 ? 0 : 1 - flip;
    if (v > 0) {
      const last = v >= FLOORS ? FLOORS - 1 : n;
      for (let i = 0; i <= last; i++) {
        const now = i === n && v < FLOORS;
        const [a, b] = now ? (i % 2 ? [1 - k, 1] : [0, k]) : [0, 1];
        if (b - a <= 0.002) continue;
        const soft = 0.9 * u * far * (chance(i, 12) - 0.5);
        const y = r.y + r.h - lh * (i + 1);
        const [x, w] = [r.x + r.w * a + soft, r.w * (b - a)];
        const end = x + w;
        if (deep > 0.3) {
          poly(g, [end, y, end + deep, y - deep * 0.6, end + deep * 1.12, y - deep * 0.6 + lh * 0.5, end + deep, y - deep * 0.6 + lh, end, y + lh], '#b9966a');
          poly(g, [end, y + lh * 0.55, end + deep * 1.1, y - deep * 0.6 + lh * 0.55, end + deep, y - deep * 0.6 + lh, end, y + lh], '#7c5c3a');
          if (i >= last - 1) {
            poly(g, [x, y, x + deep, y - deep * 0.6, end + deep, y - deep * 0.6, end, y], '#f3e2c2');
            line(g, [x + deep * 0.5, y - deep * 0.3, end + deep * 0.5, y - deep * 0.3], '#c9ab7c', 0.5 * u);
          }
        }
        g.drawImage(s.meme, a * s.meme.width, ((FLOORS - 1 - i) / FLOORS) * s.meme.height, (b - a) * s.meme.width, s.meme.height / FLOORS, x, y, w, lh + (i ? 0.5 : 0));
        if (far > 0) {
          g.fillStyle = `rgb(255 246 226 / ${0.34 * far})`;
          g.fillRect(x, y + lh * 0.08, w, lh * 0.2);
          g.fillStyle = `rgb(30 8 14 / ${0.24 * far})`;
          g.fillRect(x, y + lh * 0.7, w, lh * 0.3);
          g.fillStyle = `rgb(30 8 14 / ${0.4 * far})`;
          g.fillRect(x, y + lh * 0.9, w, lh * 0.1);
        }
        // Fresh layers are warm.
        const cold = clamp01((((p - 0.1) / 0.66) * FLOORS - i - 0.8) / 2.2);
        if (cold < 1 && !now) {
          g.globalCompositeOperation = 'lighter';
          g.fillStyle = heat(0.6 * (1 - cold));
          g.globalAlpha = 0.4 * (1 - cold) ** 2;
          g.fillRect(x, y, w, lh);
          g.globalAlpha = 1;
          g.globalCompositeOperation = 'source-over';
        } else if (now) {
          const from = i % 2 ? x : end;
          const t = g.createLinearGradient(from, 0, from + (i % 2 ? 1 : -1) * r.w * 0.55, 0);
          t.addColorStop(0, 'rgb(255 196 96 / .95)');
          t.addColorStop(0.2, 'rgb(255 110 34 / .6)');
          t.addColorStop(1, 'rgb(190 50 16 / .22)');
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = dim(s);
          g.fillStyle = t;
          g.fillRect(x, y, w, lh);
          g.globalAlpha = 1;
          g.globalCompositeOperation = 'source-over';
        }
      }
      if (far < 0.35) lay(s, r, 1 - far / 0.35);
    }

    g.save();
    g.translate(0, come - lift);
    const [x, y] = [hx, hy];
    // The thread runs in from a spool above.
    g.beginPath();
    const sky = -6 * u - come + lift;
    g.moveTo(x, y - 27 * u);
    g.bezierCurveTo(x, mix(y - 27 * u, sky, 0.45), s.w / 2 + 8 * u, mix(y - 27 * u, sky, 0.4), s.w / 2 + 8 * u, sky);
    g.strokeStyle = INK;
    g.lineWidth = 2.3 * u;
    g.stroke();
    g.strokeStyle = BRASS.light;
    g.lineWidth = 1.1 * u;
    g.stroke();
    block(g, x - 8.5 * u, y - 27 * u, 17 * u, 16 * u, IRON, 1.8 * u, 12);
    poly(g, [x - 6.6 * u, y - 25 * u, x + 2 * u, y - 25 * u, x - 6.6 * u, y - 15 * u], IRON.light, 0.6);
    // Its fan turns with the way it has gone.
    round(g, x, y - 19 * u, 5.4 * u, INK);
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 5 + p * 60;
      poly(g, [x, y - 19 * u, x + Math.cos(a) * 4.8 * u, y - 19 * u + Math.sin(a) * 4.8 * u, x + Math.cos(a + 0.7) * 4.6 * u, y - 19 * u + Math.sin(a + 0.7) * 4.6 * u], STEEL.base, 0.9);
    }
    round(g, x, y - 19 * u, 1.5 * u, BRASS.base);
    for (let i = 0; i < 3; i++) block(g, x - 4.4 * u, y - (11 - i * 1.9) * u, 8.8 * u, 1.3 * u, STEEL, 0.3 * u);
    poly(g, [x - 3.4 * u, y - 5.4 * u, x + 3.4 * u, y - 5.4 * u, x + 0.9 * u, y - 0.6 * u, x - 0.9 * u, y - 0.6 * u], BRASS.dark);
    poly(g, [x - 3.4 * u, y - 5.4 * u, x + 0.6 * u, y - 5.4 * u, x, y - 0.6 * u, x - 0.9 * u, y - 0.6 * u], BRASS.light);
    if (p > 0.1 && p < 0.765) {
      glow(g, x, y, 15 * u, FIRE, 0.6 * flicker(s, 0.15) * dim(s));
      round(g, x, y, 1.3 * u, '#fff1cc');
    }
    g.restore();
    haze(s, 0.1, 0.76, tip, { n: s.calm ? 8 : 18, life: 0.12, reach: 24 * u, thick: 0.13 });
    // The light passes over it when it has become flat.
    const pass = span(p, 0.86, 0.94);
    if (pass > 0 && pass < 1) {
      g.save();
      g.beginPath();
      g.rect(r.x, r.y, r.w, r.h);
      g.clip();
      const m = mix(r.x - 20 * u, r.x + r.w + 50 * u, pass);
      poly(g, [m, r.y, m + 16 * u, r.y, m - 16 * u, r.y + r.h, m - 32 * u, r.y + r.h], '#fff6e0', (s.calm ? 0.12 : 0.3) * Math.sin(Math.PI * pass));
      g.restore();
    }
  },
};

/* -------------------------------------------------------------- clockwork */

interface Wheel {
  x: number;
  y: number;
  /** Teeth. */
  n: number;
  turn: number;
}
/** A second wheel that meshes with the first: same teeth, the other way round, its gap where the other has a tooth. */
function mesh(a: Wheel, n: number, at: number, m: number): Wheel {
  const far = (m * (a.n + n)) / 2;
  return { x: a.x + Math.cos(at) * far, y: a.y + Math.sin(at) * far, n, turn: at + Math.PI + Math.PI / n - ((a.turn - at) * a.n) / n };
}
/** A cogwheel. `m` is the size of a tooth: the wheel is `m * n` wide where it meets another one. */
function gear(g: Pen, { x, y, n, turn }: Wheel, m: number, t: Tone, holes: number): void {
  const r = (m * n) / 2;
  const [tip, root] = [r + m * 0.82, r - m * 1.05];
  const step = TAU / n;
  const hub = Math.max(r * 0.24, m * 1.3);
  const inner = root - m * 1.2;
  const path = (): void => {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = turn + i * step;
      for (const [q, d] of [[-0.31, root], [-0.12, tip], [0.12, tip], [0.31, root]] as const) g.lineTo(x + Math.cos(a + q * step) * d, y + Math.sin(a + q * step) * d);
    }
    g.closePath();
    if (inner - hub < m * 1.6) return;
    for (let i = 0; i < holes; i++) {
      const [a, w] = [turn + (i * TAU) / holes, TAU / holes];
      const [near, wide] = [w * 0.27, w * 0.4];
      g.moveTo(x + Math.cos(a - wide) * inner, y + Math.sin(a - wide) * inner);
      g.arc(x, y, inner, a - wide, a + wide);
      g.arc(x, y, hub * 1.35, a + near, a - near, true);
      g.closePath();
    }
  };
  g.save();
  g.translate(m * 0.35, m * 1.1);
  path();
  g.fillStyle = INK;
  g.globalAlpha *= 0.5;
  g.fill('evenodd');
  g.restore();
  g.save();
  g.translate(0, m * 0.5);
  path();
  g.fillStyle = t.dark;
  g.fill('evenodd');
  g.restore();
  path();
  g.fillStyle = t.base;
  g.fill('evenodd');
  g.save();
  g.clip('evenodd');
  // The light stands still while the wheel turns.
  const ray = (a: number, w: number, color: string, alpha: number): void => poly(g, [x, y, x + Math.cos(a - w) * tip * 1.5, y + Math.sin(a - w) * tip * 1.5, x + Math.cos(a + w) * tip * 1.5, y + Math.sin(a + w) * tip * 1.5], color, alpha);
  ray(-2.35, 0.55, t.light, 0.9);
  ray(-2.35, 0.2, t.edge, 0.35);
  ray(0.8, 0.45, t.light, 0.45);
  ray(-0.6, 0.4, t.dark, 0.4);
  ray(2.4, 0.4, t.dark, 0.4);
  g.restore();
  g.beginPath();
  g.arc(x, y, root - m * 0.35, 0, TAU);
  g.strokeStyle = t.dark;
  g.lineWidth = m * 0.18;
  g.stroke();
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = turn + i * step;
    g.moveTo(x + Math.cos(a - 0.12 * step) * tip, y + Math.sin(a - 0.12 * step) * tip);
    g.lineTo(x + Math.cos(a + 0.12 * step) * tip, y + Math.sin(a + 0.12 * step) * tip);
  }
  g.strokeStyle = t.edge;
  g.lineWidth = Math.max(0.5, m * 0.16);
  g.stroke();
  round(g, x, y + m * 0.25, hub, t.dark);
  round(g, x, y, hub * 0.94, t.light);
  bolt(g, x, y, hub * 0.62, t === STEEL ? BRASS : STEEL, turn);
}

const BLADES = 8;
const clockwork: Forge = {
  ms: 3100,
  still: 0.5,
  cues: [
    [0.07, 'latch'],
    [0.13, 'gears'],
    [0.2, 'gears'],
    [0.27, 'gears'],
    [0.36, 'gears'],
    [0.5, 'gears'],
    [0.735, 'latch'],
    [0.8, 'swish'],
  ],
  draw(s) {
    const { g, p, rest: r } = s;
    if (p >= 0.955) return lay(s);
    const u = unit(s);
    const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
    const wide = s.w - r.w > s.h - r.h;
    const pad = Math.max(2.5 * u, Math.min(r.x, r.y) * 0.62);
    // A train of wheels is five times as long as the frame is deep: it has to fit along the stage.
    const room = Math.max(pad, Math.min((wide ? r.x : r.y) * 0.88, 36 * u, (wide ? s.h : s.w) * 0.2));
    // Three ticks, each a tooth further, then the spring lets go.
    const tick = [0.13, 0.2, 0.27].reduce((sum, at) => sum + spring(span(p, at, at + 0.055)), 0);
    const run = smooth(span(p, 0.345, 0.735));
    const still = Math.sin(span(p, 0.735, 0.8) * Math.PI * 2) * (1 - span(p, 0.735, 0.8)) * 0.05;
    const wind = 0.4 * Math.sin((Math.PI / 2) * span(p, 0.315, 0.345)) * (1 - span(p, 0.345, 0.38));

    const m = room * 0.07;
    const lead = (TAU / 26) * (tick - wind) + run * 5.2 + still;
    const along = wide ? Math.PI / 2 : 0;
    const out = room * 0.42;
    const big: Wheel = { x: wide ? r.x - out : cx + room * 0.5, y: wide ? cy + room * 0.5 : r.y - out, n: 26, turn: lead };
    const small = mesh(big, 11, along + Math.PI + (wide ? 0.22 : -0.22), m);
    const middle = mesh(small, 19, along + Math.PI - (wide ? 0.3 : -0.3), m);
    const low = mesh(big, 15, along + (wide ? 0.1 : -0.1), m);
    const train: readonly [Wheel, Tone, number][] = [[low, STEEL, 4], [middle, BRASS, 5], [small, STEEL, 0], [big, BRASS, 6]];

    // The picture lies behind the shutter and comes forward as it opens.
    const half = Math.hypot(r.w, r.h) / 2;
    const slit = 0.035 * tick - 0.03 * wind;
    const open = half * (slit + (1.03 - slit) * smooth(span(p, 0.35, 0.735)) ** 1.25);
    const twist = 0.1 * tick - 0.1 * wind + 1.35 * run;
    const shut = 1 - easeOut(span(p, 0, 0.07));
    const leave = easeIn(span(p, 0.785, 0.93));
    const arrive = shut * (wide ? s.w * 0.6 : s.h * 0.6);
    const part = leave * (wide ? r.x + r.w / 2 + room : r.y + r.h / 2 + room) + arrive;

    /** One half of the frame: its own side of the stage, its wheels. `k` is -1 for the first half. */
    const halfOf = (k: 1 | -1, draw: () => void): void => {
      g.save();
      g.translate(wide ? k * part : 0, wide ? 0 : k * part);
      g.beginPath();
      if (wide) g.rect(k < 0 ? -s.w : cx, -s.h, k < 0 ? s.w + cx : s.w * 2, s.h * 3);
      else g.rect(-s.w, k < 0 ? -s.h : cy, s.w * 3, k < 0 ? s.h + cy : s.h * 2);
      g.clip();
      draw();
      g.restore();
    };
    const blades = (): void => {
      g.beginPath();
      g.rect(r.x, r.y, r.w, r.h);
      g.clip();
      const long = half * 2.4;
      const w = TAU / BLADES;
      const point = (i: number): Point => {
        const a = twist + (i - 0.5) * w;
        const d = open / Math.cos(w / 2);
        return [cx + Math.cos(a) * d, cy + Math.sin(a) * d];
      };
      for (let i = 0; i < BLADES; i++) {
        const [x, y] = point(i);
        const a = twist + i * w + Math.PI / 2;
        const [b, c]: [Point, Point] = [[x + Math.cos(a - w) * long, y + Math.sin(a - w) * long], [x + Math.cos(a) * long, y + Math.sin(a) * long]];
        // The nearer a blade looks to the light, the lighter it is.
        const lit = 0.5 + 0.5 * Math.cos(a - w / 2 + 2.35);
        poly(g, [x, y, ...b, ...c], blend(IRON.base, STEEL.base, lit));
        const mid: Point = [x + Math.cos(a - w * 0.52) * long, y + Math.sin(a - w * 0.52) * long];
        poly(g, [x, y, ...mid, ...c], blend(IRON.light, STEEL.light, lit), 0.75);
        // Its neighbour throws a shadow on it, its own edge is bright.
        const near: Point = [x + Math.cos(a - w * 0.9) * long, y + Math.sin(a - w * 0.9) * long];
        poly(g, [x, y, ...b, ...near], INK, 0.42);
        line(g, [x, y, ...c], INK, 1.5 * u, 0.7);
        line(g, [x + Math.cos(a - w / 2) * 0.7 * u, y + Math.sin(a - w / 2) * 0.7 * u, c[0] + Math.cos(a - w / 2) * 0.7 * u, c[1] + Math.sin(a - w / 2) * 0.7 * u], STEEL.edge, 0.7 * u, 0.4 + 0.5 * lit);
        for (const d of [0.34, 0.62, 0.92]) bolt(g, x + Math.cos(a - w * 0.24) * half * d, y + Math.sin(a - w * 0.24) * half * d, 1.5 * u, IRON, a);
      }
    };
    if (shut <= 0.001) {
      if (open > 0.5) {
        const k = 1.12 - 0.12 * easeOut(span(p, 0.35, 0.8));
        g.save();
        g.beginPath();
        g.rect(r.x, r.y, r.w, r.h);
        g.clip();
        lay(s, { x: cx - (r.w * k) / 2, y: cy - (r.h * k) / 2, w: r.w * k, h: r.h * k });
        // Dark at first: the shutter shades it.
        const f = g.createRadialGradient(cx, cy, open * 0.55, cx, cy, Math.max(1, open * 1.12));
        f.addColorStop(0, 'rgb(26 10 16 / 0)');
        f.addColorStop(1, 'rgb(26 10 16 / .7)');
        g.globalAlpha = 1 - span(p, 0.6, 0.76);
        g.fillStyle = f;
        g.fillRect(r.x, r.y, r.w, r.h);
        g.restore();
      }
      if (open < half) {
        g.save();
        blades();
        g.restore();
      }
    }
    for (const k of [-1, 1] as const) {
      halfOf(k, () => {
        if (shut > 0.001) {
          g.save();
          blades();
          g.restore();
        }
        const o = wide ? grow(r, room, pad) : grow(r, pad, room);
        const cut = pad * 0.9;
        const shape = [o.x + cut, o.y, o.x + o.w - cut, o.y, o.x + o.w, o.y + cut, o.x + o.w, o.y + o.h - cut, o.x + o.w - cut, o.y + o.h, o.x + cut, o.y + o.h, o.x, o.y + o.h - cut, o.x, o.y + cut];
        g.beginPath();
        trace(g, shape);
        g.closePath();
        g.rect(r.x, r.y, r.w, r.h);
        g.fillStyle = IRON.base;
        g.fill('evenodd');
        g.save();
        g.clip('evenodd');
        poly(g, [o.x, o.y, o.x + o.w * 0.4, o.y, o.x + o.w * 0.05, o.y + o.h, o.x, o.y + o.h], IRON.light, 0.55);
        poly(g, [o.x + o.w * 0.96, o.y, o.x + o.w, o.y, o.x + o.w, o.y + o.h, o.x + o.w * 0.62, o.y + o.h], IRON.dark, 0.6);
        g.restore();
        line(g, [...shape, shape[0]!, shape[1]!], IRON.edge, 0.6 * u, 0.7);
        // A brass lip around the window.
        line(g, [r.x, r.y, r.x + r.w, r.y, r.x + r.w, r.y + r.h, r.x, r.y + r.h, r.x, r.y - 0.8 * u], BRASS.dark, 2.4 * u);
        line(g, [r.x - 0.5 * u, r.y + r.h, r.x - 0.5 * u, r.y - 0.5 * u, r.x + r.w, r.y - 0.5 * u], BRASS.edge, 0.7 * u);
        line(g, [r.x + r.w, r.y, r.x + r.w, r.y + r.h, r.x, r.y + r.h], BRASS.base, 0.9 * u);
        for (let i = 0; i < 7; i++) {
          const q = (i + 0.5) / 7;
          for (const y of wide ? [r.y - pad * 0.55, r.y + r.h + pad * 0.55] : []) bolt(g, r.x + r.w * q, y, Math.min(1.5 * u, pad * 0.2), BRASS);
          for (const x of wide ? [] : [r.x - pad * 0.55, r.x + r.w + pad * 0.55]) bolt(g, x, r.y + r.h * q, Math.min(1.5 * u, pad * 0.2), BRASS);
        }
      });
      // The wheels are not cut in the middle.
      g.save();
      g.translate(wide ? k * part : 0, wide ? 0 : k * part);
      for (const [wheel, tone, holes] of train) gear(g, k < 0 ? wheel : { x: cx * 2 - wheel.x, y: cy * 2 - wheel.y, n: wheel.n, turn: wheel.turn + Math.PI }, m, tone, holes);
      g.restore();
    }
  },
};

export const CRAFT = { laser, weld, mint, conveyor, letterpress, layers, clockwork } as const satisfies Record<string, Forge>;
