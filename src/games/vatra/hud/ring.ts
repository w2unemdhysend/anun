import type { Threat } from '../camera/radar';

const { PI } = Math;
/** Pixels of the ring for 240 of the canvas: outside of the reticle and inside of what one looks at. */
const R = 92;

/** The arcs around the middle of the picture: who is about to strike without being seen. Amber is close, crimson strikes. */
export function paintRing(canvas: HTMLCanvasElement | null, all: readonly Threat[], clock: number, calm: boolean): void {
  const c = canvas?.getContext('2d');
  if (!canvas || !c) return;
  const k = canvas.width / 240;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  if (!all.length) return;
  c.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2);
  c.lineCap = 'butt';
  for (const t of all) {
    const a = t.angle - PI / 2;
    const half = t.strike ? 0.2 + 0.1 * t.heat : 0.15;
    const beat = t.strike && !calm ? 0.8 + 0.2 * Math.sin(clock * 14) : 1;
    c.strokeStyle = t.strike ? `rgb(255 74 40 / ${0.9 * t.heat * beat})` : `rgb(255 178 74 / ${0.75 * t.heat})`;
    c.lineWidth = t.strike ? 3.5 : 2;
    c.beginPath();
    c.arc(0, 0, R, a - half, a + half);
    c.stroke();
    if (!t.strike) continue;
    // A point outwards, towards whoever it is.
    c.fillStyle = c.strokeStyle;
    c.beginPath();
    for (const [r, d] of [[R + 11, 0], [R + 3, -0.05], [R + 3, 0.05]] as const) c.lineTo(Math.cos(a + d) * r, Math.sin(a + d) * r);
    c.fill();
  }
}
