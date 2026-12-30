import type { Flora } from './looks';
import type { Rgb } from './fx';

/**
 * The leaves of a land, drawn once on a canvas while it is loaded. Four pictures in a square: a bough for crowns (above left, it
 * grows upwards), a bush (above right), a tuft of grass (below left) and what hangs down (below right).
 */
export const CARD = { bough: 0, bush: 1, tuft: 2, vine: 3 } as const;

const css = (c: Rgb, k = 1): string => `rgb(${c.map((v) => Math.round(255 * (Math.max(0, Math.min(1, v * k)) ** (1 / 2.2)))).join(' ')})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const { PI, cos, sin, min, max } = Math;

export function leafSheet(f: Flora, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d', { willReadFrequently: false })!;
  let seed = 12345;
  const rnd = (): number => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) / 16777216;
  const any = (a: number, b: number): number => a + rnd() * (b - a);
  const [dark, mid, light] = f.leaf;
  const tone = (t: number): Rgb => (t < 0.5 ? mix(dark, mid, t * 2) : mix(mid, light, t * 2 - 1));
  const wood: Rgb = f.kind === 'fungi' ? [0.2, 0.18, 0.17] : [0.06, 0.045, 0.034];

  /** A leaf that begins at x, y and points along `a`. Two halves, the one in the shade is darker. */
  const leaf = (x: number, y: number, long: number, wide: number, a: number, t: number) => {
    const [c, s] = [cos(a), sin(a)];
    const at = (u: number, v: number): [number, number] => [x + c * u * long - s * v * wide, y + s * u * long + c * v * wide];
    for (const side of [1, -1]) {
      g.fillStyle = css(tone(t), side > 0 ? 1.12 : 0.74);
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(...at(0.2, side * 0.75), ...at(0.62, side * 0.62), ...at(1, 0));
      g.lineTo(x, y);
      g.fill();
    }
    g.strokeStyle = css(tone(min(1, t + 0.25)));
    g.lineWidth = max(0.5, long * 0.02);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(...at(0.9, 0));
    g.stroke();
  };
  const twig = (pts: readonly (readonly [number, number])[], wide: number) => {
    g.strokeStyle = css(wood);
    g.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {
      g.lineWidth = max(0.7, wide * (1 - (0.75 * i) / pts.length));
      g.beginPath();
      g.moveTo(...pts[i - 1]!);
      g.lineTo(...pts[i]!);
      g.stroke();
    }
  };
  const S = size / 2;
  const cell = (n: number, draw: (s: number) => void) => {
    g.save();
    g.translate((n & 1) * S, (n >> 1) * S);
    g.beginPath();
    g.rect(S * 0.01, S * 0.01, S * 0.98, S * 0.98);
    g.clip();
    draw(S);
    g.restore();
  };

  cell(CARD.bough, (s) => {
    if (f.kind === 'pine') {
      // A bough seen from above: a stem, side twigs, and needles in rows.
      const needles = (x: number, y: number, a: number, long: number) => {
        const n = Math.round(long / (s * 0.0085));
        for (let i = 0; i < n; i++) {
          const t = i / n;
          const [px, py] = [x + cos(a) * long * t, y + sin(a) * long * t];
          for (const side of [1, -1]) {
            const b = a + side * any(0.55, 1.05);
            const l = s * any(0.045, 0.075) * (1 - 0.45 * t);
            g.strokeStyle = css(tone(min(1, any(0.05, 0.62) + t * 0.32)));
            g.lineWidth = max(0.9, s * 0.0068);
            g.beginPath();
            g.moveTo(px, py);
            g.lineTo(px + cos(b) * l, py + sin(b) * l);
            g.stroke();
          }
        }
      };
      g.lineCap = 'round';
      twig([[s * 0.5, s], [s * 0.5, s * 0.06]], s * 0.028);
      for (let i = 0; i < 11; i++) {
        const y = s * (0.93 - i * 0.078);
        const long = s * (0.47 - Math.abs(i - 3) * 0.036) * any(0.85, 1.05);
        for (const side of [1, -1]) {
          const a = -PI / 2 + side * any(0.95, 1.2);
          twig([[s * 0.5, y], [s * 0.5 + cos(a) * long, y + sin(a) * long]], s * 0.012);
          needles(s * 0.5, y, a, long);
        }
      }
      needles(s * 0.5, s * 0.3, -PI / 2, s * 0.26);
      return;
    }
    // Leaves on twigs, the ones below darker than those on top.
    const [n, long, wide] = f.kind === 'broad' ? [62, 0.27, 0.12] : [118, 0.125, 0.075];
    for (let i = 0; i < 9; i++) {
      const a = -PI / 2 + any(-1.25, 1.25);
      twig([[s * 0.5, s * 0.98], [s * 0.5 + cos(a) * s * 0.2, s * 0.72 + sin(a) * s * 0.1], [s * 0.5 + cos(a) * s * 0.44, s * 0.52 + sin(a) * s * 0.4]], s * 0.02);
    }
    for (let i = 0; i < n; i++) {
      const [r, a] = [Math.sqrt(rnd()) * 0.37, rnd() * PI * 2];
      const [x, y] = [s * (0.5 + cos(a) * r), s * (0.51 + sin(a) * r)];
      const out = Math.atan2(y - s * 0.72, x - s * 0.5) + any(-0.75, 0.75);
      leaf(x, y, s * long * any(0.66, 1), s * wide * any(0.7, 1), out, min(1, (i / n) * 0.72 + any(0, 0.28)));
    }
  });

  cell(CARD.bush, (s) => {
    if (f.kind === 'fungi') {
      // Small mushrooms on thin legs.
      for (let i = 0; i < 17; i++) {
        const t = i / 17;
        const [x, h] = [s * any(0.1, 0.9), s * any(0.26, 0.86) * (1 - 0.35 * t)];
        const lean = any(-0.09, 0.09) * s;
        g.strokeStyle = css(mix(wood, light, 0.16 + 0.2 * t));
        g.lineWidth = s * any(0.012, 0.026);
        g.beginPath();
        g.moveTo(x, s);
        g.quadraticCurveTo(x, s - h * 0.6, x + lean, s - h);
        g.stroke();
        const r = s * any(0.045, 0.1);
        g.fillStyle = css(tone(0.15 + 0.4 * t));
        g.beginPath();
        g.ellipse(x + lean, s - h, r, r * 0.62, lean / s, PI, 0);
        g.fill();
        g.fillStyle = css(light, 1.25);
        g.beginPath();
        g.ellipse(x + lean, s - h, r, r * 0.17, lean / s, 0, PI * 2);
        g.fill();
      }
      return;
    }
    // Fronds or twigs from one root.
    const n = f.kind === 'broad' ? 15 : f.kind === 'pine' ? 17 : 13;
    for (let i = 0; i < n; i++) {
      const a = -PI / 2 + ((i + 0.5) / n - 0.5) * 2.5 + any(-0.1, 0.1);
      const long = s * any(0.52, 0.92) * (1 - 0.14 * Math.abs(a + PI / 2));
      const t0 = any(0.05, 0.5) + 0.35 * (i % 3 === 0 ? 1 : 0);
      const steps = f.kind === 'broad' ? 15 : f.kind === 'pine' ? 18 : 9;
      let [x, y, b] = [s * any(0.45, 0.55), s * 0.99, a];
      for (let q = 0; q < steps; q++) {
        const t = q / steps;
        b += (a > -PI / 2 ? 1 : -1) * 0.045;
        const [nx, ny] = [x + (cos(b) * long) / steps, y + (sin(b) * long) / steps];
        twig([[x, y], [nx, ny]], s * 0.011 * (1 - t));
        [x, y] = [nx, ny];
        const l = s * (f.kind === 'broad' ? 0.12 : f.kind === 'pine' ? 0.085 : 0.1) * sin((0.2 + 0.8 * (1 - t)) * PI * 0.62);
        for (const side of [1, -1]) leaf(x, y, l * any(0.8, 1.1), l * (f.kind === 'pine' ? 0.22 : f.kind === 'broad' ? 0.3 : 0.55), b + side * any(0.8, 1.15), min(1, t0 + t * 0.4));
      }
    }
  });

  cell(CARD.tuft, (s) => {
    const n = f.kind === 'fungi' ? 26 : 46;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const [x, lean] = [s * any(0.2, 0.8), any(-0.34, 0.34) * s];
      const h = s * any(0.35, 0.96) * (1 - 0.3 * t);
      const w = s * any(0.01, 0.024);
      g.fillStyle = css(tone(any(0.05, 0.6) + 0.3 * t));
      g.beginPath();
      g.moveTo(x - w, s);
      g.quadraticCurveTo(x - w * 0.4, s - h * 0.6, x + lean, s - h);
      g.quadraticCurveTo(x + w * 0.8, s - h * 0.55, x + w, s);
      g.fill();
      if (f.kind === 'fungi' && i % 3 === 0) {
        g.fillStyle = css(light, 1.3);
        g.beginPath();
        g.arc(x + lean, s - h, s * any(0.012, 0.024), 0, PI * 2);
        g.fill();
      }
    }
  });

  cell(CARD.vine, (s) => {
    const n = f.kind === 'fungi' ? 9 : 10;
    for (let i = 0; i < n; i++) {
      let x = s * (0.1 + (0.8 * (i + 0.5)) / n);
      const long = s * any(0.62, 0.99);
      const wave = any(0, 6);
      for (let y = 0; y < long; y += s * 0.026) {
        const nx = x + sin(y / (s * 0.11) + wave) * s * 0.008;
        twig([[x, y], [nx, y + s * 0.028]], s * (f.kind === 'fungi' ? 0.009 : 0.013));
        x = nx;
        if (f.kind === 'fungi') {
          if (rnd() < 0.16) {
            g.fillStyle = css(light, 1.2);
            g.beginPath();
            g.arc(x, y, s * any(0.006, 0.014), 0, PI * 2);
            g.fill();
          }
        } else for (const side of [1, -1]) if (rnd() < 0.8) leaf(x, y, s * any(0.036, 0.066) * (1 - (0.4 * y) / long), s * 0.024, PI / 2 + side * any(0.4, 1.2), any(0.1, 0.9));
      }
    }
  });

  // What is clear keeps the colour of leaves, or small pictures get black rims.
  g.globalCompositeOperation = 'destination-over';
  g.globalAlpha = 0.03;
  g.fillStyle = css(mid);
  g.fillRect(0, 0, size, size);
  return canvas;
}
