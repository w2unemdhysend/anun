import type { Input } from '../types';

/** Keys, mouse, thumbs and gamepads, all put into the one Input the rules understand. */

export const NONE: Input = { x: 0, z: 0, aim: null, act: false };

/** By the place of a key, so that it works on every layout. */
const WALK: Record<string, readonly [x: number, z: number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
export const isWalk = (code: string): boolean => Object.hasOwn(WALK, code);

export function walkOf(codes: ReadonlySet<string>): { x: number; z: number } {
  let [x, z] = [0, 0];
  for (const code of codes) {
    const way = WALK[code];
    if (way) [x, z] = [x + way[0], z + way[1]];
  }
  [x, z] = [Math.sign(x), Math.sign(z)];
  return x && z ? { x: x * Math.SQRT1_2, z: z * Math.SQRT1_2 } : { x, z };
}

/** The middle of a stick, in which a thumb rests. */
const DEAD = 0.16;
/** From where the thumb came down to where it is now. */
export function stickOf(dx: number, dy: number, reach: number): { x: number; z: number } {
  const far = Math.hypot(dx, dy) / reach;
  if (far < DEAD) return { x: 0, z: 0 };
  const k = Math.min(1, (far - DEAD) / (1 - DEAD)) / (far * reach);
  return { x: dx * k, z: dy * k };
}

/** Where a drag points, as soon as it is long enough to mean something. */
export const dragOf = (dx: number, dy: number): number | null => (Math.hypot(dx, dy) < 12 ? null : Math.atan2(dy, dx));

/** The standard layout: left stick or cross to walk, right stick to aim, A or the right trigger for the skill. */
export function padOf({ axes, buttons }: Pick<Gamepad, 'axes' | 'buttons'>): Input {
  const held = (i: number): boolean => buttons[i]?.pressed ?? false;
  const cross = walkOf(new Set([held(12) && 'KeyW', held(13) && 'KeyS', held(14) && 'KeyA', held(15) && 'KeyD'].filter((c) => c !== false)));
  const left = stickOf(axes[0] ?? 0, axes[1] ?? 0, 1);
  const right = stickOf(axes[2] ?? 0, axes[3] ?? 0, 1);
  return {
    ...(cross.x || cross.z ? cross : left),
    aim: right.x || right.z ? Math.atan2(right.z, right.x) : null,
    act: held(0) || held(7),
  };
}

export function blend(...all: readonly Input[]): Input {
  const walks = all.find((i) => i.x || i.z) ?? NONE;
  return { x: walks.x, z: walks.z, aim: all.find((i) => i.aim !== null)?.aim ?? null, act: all.some((i) => i.act) };
}

/** What a gamepad says in a menu. Each press counts once. */
export type PadPress = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'pause';
export class PadKeys {
  private was = new Set<PadPress>();

 
  look(pads: readonly (Gamepad | null)[]): PadPress[] {
    const now = new Set<PadPress>();
    for (const pad of pads) {
      if (!pad) continue;
      const { x, z } = padOf(pad);
      if (x < -0.55) now.add('left');
      if (x > 0.55) now.add('right');
      if (z < -0.55) now.add('up');
      if (z > 0.55) now.add('down');
      if (pad.buttons[0]?.pressed) now.add('ok');
      if (pad.buttons[1]?.pressed) now.add('back');
      if (pad.buttons[9]?.pressed) now.add('pause');
    }
    const fresh = [...now].filter((p) => !this.was.has(p));
    this.was = now;
    return fresh;
  }
}

/** How far a thumb pulls the stick, in CSS pixels. */
export const REACH = 54;

/** Listens to the ground of the fight, and says what the player wants right now. */
export class Controls {
  private readonly held = new Set<string>();
  private mouse: { x: number; y: number } | null = null;
  private second = false;
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private drag: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  /** The button of the skill on the screen. */
  thumb = false;
  /** Somebody plays with fingers here: then the stick and the button for the pause are shown. */
  touched: (on: boolean) => void = () => {};
  /** Where the stick is and how far it is pulled, null while no thumb is on it. */
  shown: (at: { x: number; y: number; dx: number; dy: number } | null) => void = () => {};

  constructor(private readonly aim: (x: number, y: number) => number | null) {}

  attend(ground: HTMLElement): () => void {
    const stop = new AbortController();
    const { signal } = stop;
    ground.addEventListener('pointerdown', (e) => this.down(e, ground), { signal });
    ground.addEventListener('pointermove', (e) => this.move(e), { signal });
    for (const type of ['pointerup', 'pointercancel'] as const) ground.addEventListener(type, (e) => this.up(e), { signal });
    ground.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    window.addEventListener('blur', () => this.clear(), { signal });
    return () => {
      stop.abort();
      this.clear();
    };
  }

  private down(e: PointerEvent, ground: HTMLElement): void {
    this.touched(e.pointerType !== 'mouse');
    try {
      ground.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is gone already.
    }
    const at = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    if (e.pointerType === 'mouse') {
      if (e.button === 2) this.second = true;
      else if (e.button === 0) this.mouse = at;
    } else if (!this.stick && e.clientX < innerWidth / 2) this.shown((this.stick = at));
    else if (!this.drag) this.drag = at;
  }

  private move(e: PointerEvent): void {
    if (e.pointerType === 'mouse') {
      if (this.mouse) this.mouse = { x: e.clientX, y: e.clientY };
      return;
    }
    for (const one of [this.stick, this.drag]) if (one?.id === e.pointerId) [one.dx, one.dy] = [e.clientX - one.x, e.clientY - one.y];
    const { stick } = this;
    if (stick?.id !== e.pointerId) return;
    // The stick comes along with a thumb that has wandered off, so turning back is always short.
    const over = Math.hypot(stick.dx, stick.dy) - REACH * 1.25;
    if (over > 0) {
      const k = over / (over + REACH * 1.25);
      [stick.x, stick.y] = [stick.x + stick.dx * k, stick.y + stick.dy * k];
      [stick.dx, stick.dy] = [e.clientX - stick.x, e.clientY - stick.y];
    }
    this.shown(stick);
  }

  private up(e: PointerEvent): void {
    if (e.pointerType === 'mouse') {
      // Which button it was does not always arrive when both go up together.
      if (!(e.buttons & 1)) this.mouse = null;
      if (!(e.buttons & 2)) this.second = false;
      return;
    }
    if (this.stick?.id === e.pointerId) this.shown((this.stick = null));
    if (this.drag?.id === e.pointerId) this.drag = null;
  }

  key(code: string, on: boolean): void {
    if (on) this.held.add(code);
    else this.held.delete(code);
  }

  /** Lets go of everything: the window has lost the focus, or something has opened over the fight. */
  clear(): void {
    this.held.clear();
    this.mouse = this.drag = this.stick = null;
    this.second = this.thumb = false;
    this.shown(null);
  }

  read(): Input {
    const { held, stick, drag, mouse } = this;
    const keys: Input = { ...walkOf(held), aim: mouse && this.aim(mouse.x, mouse.y), act: held.has('Space') || this.second || this.thumb };
    const thumbs: Input = { ...(stick ? stickOf(stick.dx, stick.dy, REACH) : { x: 0, z: 0 }), aim: drag && dragOf(drag.dx, drag.dy), act: false };
    const pads = pluggedIn().flatMap((p) => (p ? [padOf(p)] : []));
    return blend(keys, thumbs, ...pads);
  }
}

/** Some browsers throw here when the page is in a frame. */
export function pluggedIn(): readonly (Gamepad | null)[] {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    return [];
  }
}
