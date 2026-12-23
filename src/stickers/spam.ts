import { sfx } from '../audio/sfx';
import { FrameGate } from '../perf/pace';
import type { Plan } from '../perf/tiers';

/**
 * Sticker physics. A fixed pool of DOM nodes is reused forever, so mashing a key never allocates.
 * Real <img> elements are used so animated WebP and GIF stickers keep playing in flight.
 */
interface Bit {
  el: HTMLDivElement;
  img: HTMLImageElement;
  url: string;
  on: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  age: number;
  life: number;
  size: number;
  squash: number;
  bounced: boolean;
  floor: number;
}

/** Nodes that exist. The performance plan decides how many of them may fly at once. */
const POOL = 30;
const GRAVITY = 1500;
const COMBO_WINDOW = 900;

export class StickerSpam {
  private readonly bits: Bit[] = [];
  private next = 0;
  private raf = 0;
  private last = 0;
  private limit = POOL;
  private readonly gate = new FrameGate();
  /** Eye-Comfort: one small picture by the sender's portrait instead of a flying swarm. */
  calm = false;
  private readonly minis = new Map<number, HTMLImageElement>();
  private readonly combos = new Map<number, { n: number; at: number; el: HTMLDivElement }>();

  constructor(private readonly root: HTMLElement) {
    for (let i = 0; i < POOL; i++) {
      const el = document.createElement('div');
      el.className = 'sticker-bit';
      const img = new Image();
      img.draggable = false;
      img.alt = '';
      el.append(img);
      root.append(el);
      this.bits.push({ el, img, url: '', on: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, age: 0, life: 0, size: 64, squash: 0, bounced: false, floor: 0 });
    }
  }

  /** A smaller limit takes effect at once: whatever flies above it lands right there. */
  setLimits(limit: number, fps: Plan['fps']): void {
    this.gate.limit = fps;
    this.limit = Math.min(POOL, limit);
    this.next %= this.limit;
    for (const b of this.bits.slice(this.limit)) {
      b.on = false;
      b.el.style.display = 'none';
    }
  }

  /** Launches one sticker from a seat towards the middle of the table. In a storm the newest replaces the oldest. */
  throw(url: string, from: { x: number; y: number }, seat: number): void {
    if (document.hidden) return;
    if (this.calm) return this.mini(url, from, seat);
    const W = innerWidth;
    const H = innerHeight;
    const b = this.bits[this.next]!;
    this.next = (this.next + 1) % this.limit;
    if (b.url !== url) b.img.src = b.url = url;
    const flight = 0.55 + Math.random() * 0.25;
    const tx = W * (0.5 + (Math.random() - 0.5) * 0.42);
    const ty = H * (0.42 + (Math.random() - 0.5) * 0.24);
    b.on = true;
    b.age = 0;
    b.life = 1.5 + Math.random() * 0.4;
    b.size = Math.max(46, Math.min(104, Math.min(W, H) * 0.105)) * (0.85 + Math.random() * 0.4);
    b.x = from.x;
    b.y = from.y;
    b.vx = (tx - from.x) / flight;
    b.vy = (ty - from.y - 0.5 * GRAVITY * flight * flight) / flight;
    b.rot = (Math.random() - 0.5) * 40;
    b.vr = (Math.random() - 0.5) * 420;
    b.squash = 0.55;
    b.bounced = false;
    b.floor = ty + 26 + Math.random() * 40;
    b.el.style.width = b.el.style.height = `${b.size}px`;
    b.el.style.display = 'block';

    sfx.pop(this.bump(seat, from), (from.x / W) * 2 - 1);
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  /** A new throw from the same seat replaces the picture that is already there. */
  mini(url: string, from: { x: number; y: number }, seat: number): void {
    if (document.hidden) return;
    let img = this.minis.get(seat);
    if (!img) {
      img = new Image();
      img.className = 'sticker-mini';
      img.alt = '';
      this.root.append(img);
      this.minis.set(seat, img);
    }
    const showing = img.getAnimations().some((a) => a.playState === 'running');
    if (img.getAttribute('src') !== url) img.src = url;
    // Under a rival's portrait, clear of the name; the player's own badge sits at the bottom edge, so there it goes on the corner.
    const own = from.y > innerHeight * 0.7;
    img.style.left = `${Math.max(30, Math.min(innerWidth - 30, from.x + (own ? 34 : 0)))}px`;
    img.style.top = `${from.y + (own ? -40 : 62)}px`;
    img.getAnimations().forEach((a) => a.cancel());
    const at = 'translate(-50%,-50%)';
    img.animate(
      [
        { transform: `${at} translateY(8px)`, opacity: showing ? 1 : 0 },
        { transform: at, opacity: 1, offset: 0.12 },
        { transform: at, opacity: 1, offset: 0.82 },
        { transform: at, opacity: 0 },
      ],
      { duration: 1700, easing: 'ease-out' },
    );
    if (!showing) sfx.pop(0, (from.x / innerWidth) * 2 - 1);
  }

  private bump(seat: number, at: { x: number; y: number }): number {
    const now = performance.now();
    let c = this.combos.get(seat);
    if (!c) {
      const el = document.createElement('div');
      el.className = 'sticker-combo';
      this.root.append(el);
      c = { n: 0, at: 0, el };
      this.combos.set(seat, c);
    }
    c.n = now - c.at < COMBO_WINDOW ? c.n + 1 : 1;
    c.at = now;
    if (c.n >= 5) {
      const tier = c.n >= 20 ? 3 : c.n >= 10 ? 2 : 1;
      const mark = c.n >= 20 ? Math.floor(c.n / 10) * 10 : c.n >= 10 ? 10 : 5;
      c.el.textContent = `x${c.n >= 20 ? c.n : mark}!`;
      c.el.dataset.tier = String(tier);
      const w = innerWidth;
      c.el.style.left = `${Math.max(60, Math.min(w - 60, at.x + (at.x < w / 2 ? 40 : -40)))}px`;
      c.el.style.top = `${Math.max(50, Math.min(innerHeight - 60, at.y - 54))}px`;
      if (c.n === 5 || c.n === 10 || c.n % 20 === 0) sfx.combo(tier);
      c.el.getAnimations().forEach((a) => a.cancel());
      c.el.animate(
        [
          { transform: 'translate(-50%,-50%) scale(.4) rotate(-14deg)', opacity: 1 },
          { transform: `translate(-50%,-50%) scale(${1 + tier * 0.22}) rotate(6deg)`, opacity: 1, offset: 0.3 },
          { transform: `translate(-50%,-50%) scale(${0.9 + tier * 0.15}) rotate(-3deg)`, opacity: 1, offset: 0.75 },
          { transform: 'translate(-50%,-90%) scale(.8)', opacity: 0 },
        ],
        { duration: 1000, easing: 'ease-out', fill: 'forwards' },
      );
    }
    return c.n;
  }

  private readonly tick = (now: number): void => {
    if (!this.gate.pass(now)) {
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    let any = false;
    for (const b of this.bits) {
      if (!b.on) continue;
      b.age += dt;
      if (b.age >= b.life) {
        b.on = false;
        b.el.style.display = 'none';
        continue;
      }
      any = true;
      b.vy += GRAVITY * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vr * dt;
      if (b.vy > 0 && b.y > b.floor && !b.bounced) {
        // Splat, then hop once.
        b.bounced = true;
        b.y = b.floor;
        b.vy *= -0.5;
        b.vx *= 0.35;
        b.vr *= 0.3;
        b.squash = 0.62;
      }
      b.squash *= Math.exp(-dt * 7.5);
      // Stretch along the direction of travel, squash on launch and landing.
      const speed = Math.min(1, Math.hypot(b.vx, b.vy) / 1500);
      const wob = Math.sin(b.age * 26) * b.squash;
      const sx = 1 + wob * 0.55 - speed * 0.12;
      const sy = 1 - wob * 0.55 + speed * 0.16;
      const grow = Math.min(1, b.age * 9);
      const fade = Math.min(1, (b.life - b.age) * 4);
      b.el.style.opacity = String(fade);
      b.el.style.transform = `translate3d(${b.x - b.size / 2}px,${b.y - b.size / 2}px,0) rotate(${b.rot}deg) scale(${sx * grow},${sy * grow})`;
    }
    this.raf = any ? requestAnimationFrame(this.tick) : 0;
  };
}
