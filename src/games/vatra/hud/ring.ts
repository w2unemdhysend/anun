import type { Threat } from '../camera/radar';

const { PI, cos, sin, min } = Math;
/** Pixels of the ring for 240 of the canvas: outside of the reticle and inside of what one looks at. */
const R = 96;
/** Two that come from one side are one danger. */
const APART = 0.9;
const STEPS = 14;

/** Which of them the line stands for: whoever strikes, then whoever is nearest to it. */
export function worst(all: readonly Threat[], but: Threat | null = null): Threat | null {
  let best: Threat | null = null;
  for (const t of all) {
    if (but && Math.abs(Math.atan2(sin(t.angle - but.angle), cos(t.angle - but.angle))) < APART) continue;
    if (!best || (t.strike ? 1 : 0) + t.heat > (best.strike ? 1 : 0) + best.heat) best = t;
  }
  return best;
}

let empty = false;
/**
 * One curved line of amber around the middle of the picture: from there comes what is about to strike without being seen. It swells before the
 * blow and goes from amber to ember. A second, thin one is there only for somebody who strikes from quite another side.
 */
export function paintRing(canvas: HTMLCanvasElement | null, all: readonly Threat[], clock: number, calm: boolean): void {
  if (!canvas || (empty && !all.length)) return;
  const c = canvas.getContext('2d');
  if (!c) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  empty = !all.length;
  const first = worst(all);
  if (!first) return;
  const k = canvas.width / 240;
  c.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2);
  line(c, first, 1, clock, calm);
  const second = worst(all, first);
  if (second?.strike) line(c, second, 0.5, clock, calm);
}
function line(c: CanvasRenderingContext2D, t: Threat, size: number, clock: number, calm: boolean): void {
  const a = t.angle - PI / 2;
  const half = (t.strike ? 0.62 : 0.46) * (0.55 + 0.45 * size);
  const beat = t.strike && !calm ? 0.86 + 0.14 * sin(clock * 12) : 1;
  const thick = (t.strike ? 4.6 : 2.4) * size * (0.6 + 0.4 * min(1, t.heat));
  c.fillStyle = t.strike ? `rgb(255 112 52 / ${0.95 * min(1, t.heat) * beat})` : `rgb(255 182 87 / ${min(0.86, t.heat * 1.8)})`;
  // Thick in the middle, running out at both ends.
  c.beginPath();
  for (let i = 0; i <= STEPS; i++) {
    const q = (i / STEPS) * 2 - 1;
    const r = R + thick * (1 - q * q);
    c.lineTo(cos(a + q * half) * r, sin(a + q * half) * r);
  }
  for (let i = STEPS; i >= 0; i--) {
    const q = (i / STEPS) * 2 - 1;
    const r = R - 0.6 * (1 - q * q);
    c.lineTo(cos(a + q * half) * r, sin(a + q * half) * r);
  }
  c.fill();
}
