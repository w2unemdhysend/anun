import { plan } from '../../app/perf';
import { calm, glow } from '../../app/settings';
import { C, noFlash, spawn } from '../../ui/fx';
import type { Color } from './engine';

type Point = { x: number; y: number };

/** A ring in the team's colour runs out from the tile. It is light, so it goes with the glow and with Eye-Comfort. */
export function shock(at: Point, color: Color, size: number): void {
  if (noFlash()) return;
  for (const [k, ms] of [[1, 620], [1.7, 900]] as const) {
    spawn(
      `fx-shock spy-shock c${color}`,
      '',
      at,
      [
        { transform: `${C} scale(.25)`, opacity: 0 },
        { transform: `${C} scale(.5)`, opacity: 0.95 * glow.value, offset: 0.2 },
        { transform: `${C} scale(${k})`, opacity: 0 },
      ],
      ms,
      'cubic-bezier(.15,.7,.3,1)',
      { '--size': size },
    );
  }
}

/** Splinters of the tile fly apart and the picture closes in from the edges. Eye-Comfort only gets a soft, still shade. */
export function shatter(at: Point, w: number, h: number): void {
  const deep = (calm.value ? 0.4 : 0.35 + 0.6 * glow.value).toFixed(2);
  spawn('spy-vignette', '', { x: innerWidth / 2, y: innerHeight / 2 }, [
    { transform: C, opacity: 0 },
    { transform: C, opacity: deep, offset: calm.value ? 0.3 : 0.08 },
    { transform: C, opacity: deep, offset: 0.6 },
    { transform: C, opacity: 0 },
  ], calm.value ? 2200 : 1700);
  if (calm.value) return;
  const n = plan.value.detail < 2 ? 7 : 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const far = (0.7 + Math.random() * 0.9) * Math.max(w, 90) * 1.5;
    const x = Math.cos(a) * far;
    const y = Math.sin(a) * far * 0.8;
    const spin = (Math.random() - 0.5) * 900;
    spawn(`spy-shard s${i % 3}`, '', { x: at.x + (Math.cos(a) * w) / 4, y: at.y + (Math.sin(a) * h) / 4 }, [
      { transform: `${C} scale(1)`, opacity: 1 },
      { transform: `${C} translate(${x * 0.8}px,${y * 0.8}px) rotate(${spin * 0.7}deg) scale(.9)`, opacity: 1, offset: 0.6 },
      { transform: `${C} translate(${x}px,${y + 160}px) rotate(${spin}deg) scale(.5)`, opacity: 0 },
    ], 800 + Math.random() * 500, 'cubic-bezier(.1,.7,.4,1)', { '--size': Math.max(16, h * (0.3 + Math.random() * 0.35)) });
  }
}
