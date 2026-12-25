import { plan } from '../app/perf';
import { calm, glow } from '../app/settings';
import { layout } from '../app/state';
import { SUITS } from '../scene/palette';

/** Short-lived DOM effects drawn above the 3D table. */
let root: HTMLElement | null = null;
export const mountFx = (el: HTMLElement | null): void => {
  root = el;
};

type Point = { x: number; y: number };

/** Large see-through flashes repaint most of the screen: they go with Eye-Comfort, with the glow, and with light presets. */
export const noFlash = (): boolean => calm.value || glow.value === 0 || plan.value.detail < 2;

/** The free middle of the table. Big words and wheels stay inside it, so they never cover a face or a hand. */
const stage = (): { x: number; y: number; w: number; h: number } => layout.value?.stage ?? { x: innerWidth * 0.1, y: innerHeight * 0.2, w: innerWidth * 0.8, h: innerHeight * 0.5 };

/** The largest type size at which every word fits `room` pixels, on one line if that stays readable. */
const fit = (text: string, room: number, most: number): number => {
  const one = room / (text.length * 0.8);
  const word = room / (Math.max(...text.split(' ').map((w) => w.length)) * 0.8);
  return Math.max(14, Math.min(most, one >= Math.min(most, 24) ? one : Math.min(word, 24)));
};

export function spawn(cls: string, html: string, at: Point, frames: Keyframe[], ms: number, easing = 'ease-out', vars: Record<string, number> = {}): void {
  if (!root || document.hidden) return;
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  for (const [name, value] of Object.entries(vars)) el.style.setProperty(name, `${value}px`);
  root.append(el);
  // Words over a seat at the rim move inwards rather than run off the screen.
  const half = cls.startsWith('fx-float') ? el.offsetWidth / 2 + 6 : 0;
  el.style.left = `${half ? Math.max(half, Math.min(innerWidth - half, at.x)) : at.x}px`;
  el.style.top = `${half ? Math.max(48, at.y) : at.y}px`;
  el.animate(frames, { duration: ms, easing, fill: 'forwards' }).finished.then(
    () => el.remove(),
    () => el.remove(),
  );
}

const escape = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const C = 'translate(-50%,-50%)';

/** Eye-Comfort version of every alert: it appears, stays put and leaves. `pose` is its resting transform. */
const steady = (pose = ''): Keyframe[] => [
  { transform: `${C} ${pose}`, opacity: 0 },
  { transform: `${C} ${pose}`, opacity: 1, offset: 0.14 },
  { transform: `${C} ${pose}`, opacity: 1, offset: 0.84 },
  { transform: `${C} ${pose}`, opacity: 0 },
];

/** Big word across the middle. tone picks the colour pair. */
export function banner(text: string, tone: 'red' | 'blue' | 'green' | 'yellow' | 'ink' = 'red', ms = 1050, s = stage()): void {
  // Steady banners hold their place, so a new one takes over instead of printing over the old.
  if (calm.value) root?.querySelectorAll('.fx-banner').forEach((b) => b.remove());
  const type = fit(text, s.w * 0.86, Math.min(66, s.h * 0.2));
  spawn(
    `fx-banner tone-${tone}`,
    `<span>${escape(text)}</span>`,
    { x: s.x + s.w / 2, y: s.y + Math.max(type * 1.1 + 12, s.h * 0.26) },
    calm.value ? steady('skewX(-12deg)') : [
      { transform: `${C} scaleX(0) skewX(-12deg)`, opacity: 1 },
      { transform: `${C} scaleX(1.06) skewX(-12deg)`, opacity: 1, offset: 0.16 },
      { transform: `${C} scaleX(1) skewX(-12deg)`, opacity: 1, offset: 0.24 },
      { transform: `${C} scaleX(1) skewX(-12deg)`, opacity: 1, offset: 0.78 },
      { transform: `${C} scaleX(1.2) scaleY(0) skewX(-12deg)`, opacity: 0 },
    ],
    ms,
    'ease-out',
    { '--room': s.w, '--type': type },
  );
}

const SKIP_ART = `<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="55" fill="#2b0d14"/><circle cx="60" cy="60" r="41" fill="none" stroke="#fff7e8" stroke-width="15"/><path d="M32 88L88 32" stroke="#fff7e8" stroke-width="15"/><circle cx="60" cy="60" r="55" fill="none" stroke="#e5232b" stroke-width="6"/></svg>`;
const CATCH_ART = `<svg viewBox="0 0 120 120"><path d="M60 4l13 22 24-10-3 26 25 7-18 19 13 22-26 1-4 26-22-14-22 14-4-26-26-1 13-22L5 49l25-7-3-26 24 10z" fill="#fccb12" stroke="#2b0d14" stroke-width="5" stroke-linejoin="round"/><path d="M56 36h9v34h-9zM55 78h11v11H55z" fill="#2b0d14"/></svg>`;

/** Slams a marker onto a seat. */
export function stamp(kind: 'skip' | 'caught', at: Point, size = 118): void {
  spawn(
    'fx-stamp',
    `<div style="width:${size}px">${kind === 'skip' ? SKIP_ART : CATCH_ART}</div>`,
    at,
    calm.value ? steady() : [
      { transform: `${C} scale(3.4) rotate(-38deg)`, opacity: 0 },
      { transform: `${C} scale(.86) rotate(6deg)`, opacity: 1, offset: 0.17 },
      { transform: `${C} scale(1.07) rotate(-3deg)`, opacity: 1, offset: 0.26 },
      { transform: `${C} scale(1) rotate(0)`, opacity: 1, offset: 0.78 },
      { transform: `${C} scale(.6) rotate(12deg)`, opacity: 0 },
    ],
    950,
    'cubic-bezier(.2,.9,.3,1)',
  );
  if (noFlash()) return;
  spawn('fx-shock', '', at, [
    { transform: `${C} scale(.2)`, opacity: 0, offset: 0 },
    { transform: `${C} scale(.3)`, opacity: glow.value, offset: 0.18 },
    { transform: `${C} scale(2.1)`, opacity: 0 },
  ], 800);
}

/** A small sticker next to a portrait, for a moment. */
export function note(url: string, at: Point): void {
  const pose = (turn: number, scale: number): string => `${C} translateY(-46px) rotate(${turn}deg) scale(${scale})`;
  const k = calm.value ? 0.35 : 1;
  // A portrait at the edge of a phone: the sticker stays whole.
  const x = Math.max(38, Math.min(innerWidth - 38, at.x));
  spawn('fx-note', `<img src="${escape(url)}" alt="">`, { x, y: at.y }, [
    { transform: pose(-16 * k, 0.4), opacity: 0 },
    { transform: pose(9 * k, 1.04), opacity: 1, offset: 0.1 },
    { transform: pose(-6 * k, 1), opacity: 1, offset: 0.22 },
    { transform: pose(3 * k, 1), opacity: 1, offset: 0.36 },
    { transform: pose(-2 * k, 1), opacity: 1, offset: 0.84 },
    { transform: `${pose(-22 * k, 0.7)} translateY(-14px)`, opacity: 0 },
  ], 3200, 'ease-in-out');
}

export function floatText(text: string, at: Point, color: string, big = false): void {
  spawn(
    `fx-float${big ? ' big' : ''}`,
    `<b style="color:${color}">${escape(text)}</b>`,
    at,
    calm.value ? steady('translateY(-22px)') : [
      { transform: `${C} scale(.3)`, opacity: 0 },
      { transform: `${C} translateY(-14px) scale(1.25)`, opacity: 1, offset: 0.2 },
      { transform: `${C} translateY(-22px) scale(1)`, opacity: 1, offset: 0.65 },
      { transform: `${C} translateY(-64px) scale(.9)`, opacity: 0 },
    ],
    1150,
  );
}

const sector = (i: number, r: number): string => {
  const a0 = (i * Math.PI) / 2 - Math.PI;
  const a1 = a0 + Math.PI / 2;
  const p = (a: number) => `${(60 + Math.cos(a) * r).toFixed(1)} ${(60 + Math.sin(a) * r).toFixed(1)}`;
  return `M60 60L${p(a0)}A${r} ${r} 0 0 1 ${p(a1)}Z`;
};

/** Four-sector wheel spins over the pile and collapses into the chosen colour. */
export function wheel(color: number, at: Point, ms: number): void {
  const turn = 720 - color * 90 + 45;
  const s = stage();
  // As wide as the way from the pile to the nearest edge of the stage.
  const size = Math.max(96, Math.min(270, innerHeight * 0.27, 1.8 * Math.min(at.x - s.x, s.x + s.w - at.x, at.y - s.y, s.y + s.h - at.y)));
  const parts = [0, 1, 2, 3].map((i) => `<path d="${sector(i, 54)}" fill="${SUITS[i]!.base}" stroke="#fff7e8" stroke-width="4" stroke-linejoin="round"/>`).join('');
  spawn(
    'fx-wheel',
    `<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="59" fill="#2b0d14"/>${parts}<circle cx="60" cy="60" r="15" fill="#fff7e8" stroke="#2b0d14" stroke-width="4"/></svg>`,
    at,
    calm.value ? steady(`rotate(${turn}deg)`) : [
      { transform: `${C} scale(0) rotate(0)`, opacity: 1 },
      { transform: `${C} scale(1.12) rotate(${turn * 0.4}deg)`, opacity: 1, offset: 0.25 },
      { transform: `${C} scale(1) rotate(${turn}deg)`, opacity: 1, offset: 0.84 },
      { transform: `${C} scale(1.9) rotate(${turn}deg)`, opacity: 0 },
    ],
    ms * 1.2,
    'cubic-bezier(.25,.7,.3,1)',
    { '--room': size },
  );
  if (noFlash()) return;
  const tone = SUITS[color]!;
  spawn('fx-colorhit', '', at, [
    { transform: `${C} scale(0)`, opacity: 0, background: tone.light, offset: 0 },
    { transform: `${C} scale(.2)`, opacity: 0, background: tone.light, offset: 0.62 },
    { transform: `${C} scale(1)`, opacity: 0.95 * glow.value, background: tone.light, offset: 0.7 },
    { transform: `${C} scale(7)`, opacity: 0, background: tone.base },
  ], ms * 1.75);
}

export function verdict(text: string, guilty: boolean): void {
  const s = stage();
  const type = fit(text, s.w * 0.72, Math.min(74, s.h * 0.24));
  spawn(
    `fx-verdict ${guilty ? 'guilty' : 'honest'}`,
    `<span>${escape(text)}</span>`,
    { x: s.x + s.w / 2, y: s.y + s.h - type * 1.5 },
    calm.value ? steady('rotate(-5deg)') : [
      { transform: `${C} scale(4) rotate(-20deg)`, opacity: 0 },
      { transform: `${C} scale(.92) rotate(-7deg)`, opacity: 1, offset: 0.12 },
      { transform: `${C} scale(1) rotate(-5deg)`, opacity: 1, offset: 0.18 },
      { transform: `${C} scale(1.02) rotate(-5deg)`, opacity: 1, offset: 0.86 },
      { transform: `${C} scale(1.25) rotate(-5deg)`, opacity: 0 },
    ],
    1750,
    'cubic-bezier(.2,.8,.3,1)',
    { '--type': type },
  );
}

/** Lightning from a seat into the pile for Jump-In. */
export function bolt(from: Point, to: Point): void {
  if (!root || document.hidden || calm.value) return;
  const pts: string[] = [];
  const n = 9;
  const nx = -(to.y - from.y);
  const ny = to.x - from.x;
  const l = Math.hypot(nx, ny) || 1;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const j = i === 0 || i === n ? 0 : (Math.random() - 0.5) * 70;
    pts.push(`${from.x + (to.x - from.x) * u + (nx / l) * j},${from.y + (to.y - from.y) * u + (ny / l) * j}`);
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'fx-bolt');
  svg.innerHTML = `<polyline points="${pts.join(' ')}" stroke="#ffe15a" stroke-width="16" opacity="${0.55 * glow.value}"/><polyline points="${pts.join(' ')}" stroke="#fff" stroke-width="6"/>`;
  root.append(svg);
  svg.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 0.3, offset: 0.25 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], 480).finished.then(() => svg.remove());
}

/** Darkens everything but the centre while a challenge is judged. */
export function dim(on: boolean): void {
  root?.classList.toggle('dimmed', on);
}

/** Drops whatever is still on screen, for leaving a table mid-animation. */
export function clearFx(): void {
  dim(false);
  root?.replaceChildren();
}
