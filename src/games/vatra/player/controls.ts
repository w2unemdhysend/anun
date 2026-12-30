import { ELEMENTS, type Element } from './weave';

/** Keys, mouse, thumbs and gamepads, all put into one wish. It knows nothing of the camera: what it means in the world is worked out in ./aim.ts. */
export interface Wish {
  /** To the right and ahead, as the screen shows it. Together never longer than 1. */
  x: number;
  z: number;
  /** Radians the view shall turn: to the right and down. */
  lookX: number;
  lookY: number;
  /** Where the pointer is on the picture, both from -1 to 1 and v upwards. null while there is none. */
  point: { u: number; v: number } | null;
  /** Where a stick or a drag points on the screen: 0 is right, a quarter turn is up. */
  turn: number | null;
  primary: boolean;
  heavy: boolean;
  special: boolean;
  sprint: boolean;
  /** Pressed since the last time somebody asked. */
  roll: boolean;
  jump: boolean;
  element: Element | null;
  flask: 0 | 1 | null;
  /** The gift of the class, and a hand on whatever is near. */
  gift: boolean;
  use: boolean;
}
export type Tap = 'roll' | 'jump' | 'use' | 'camera' | 'shoulder' | 'pause' | 'auto' | 'gift' | Element | 'heal' | 'swift';
export type Hold = 'primary' | 'heavy' | 'special' | 'sprint';

/** By the place of a key, so that it works on every layout. */
const WALK: Record<string, readonly [x: number, z: number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const TAPS: Record<string, Tap> = { Space: 'roll', KeyF: 'jump', KeyE: 'use', KeyV: 'camera', KeyX: 'shoulder', KeyP: 'pause', KeyG: 'auto', KeyC: 'gift', KeyR: 'heal', KeyT: 'swift' };
/** The row of numbers: elements for whoever weaves them, flasks for everybody else. */
const NUMBER = /^(?:Digit|Numpad)([1-5])$/;
const DRINKS: readonly Tap[] = ['heal', 'swift'];
const HOLDS: Record<string, Hold> = { KeyQ: 'special', ShiftLeft: 'sprint', ShiftRight: 'sprint' };
export const isOurs = (code: string): boolean => code in WALK || code in TAPS || code in HOLDS || NUMBER.test(code);

/** How far a thumb pulls the stick, in CSS pixels, and the middle in which it rests. */
export const REACH = 54;
const DEAD = 0.16;
/** From where the thumb came down to where it is now. Up on the glass is ahead. */
export function stickOf(dx: number, dy: number, reach: number): { x: number; z: number } {
  const far = Math.hypot(dx, dy) / reach;
  if (far < DEAD) return { x: 0, z: 0 };
  const k = Math.min(1, (far - DEAD) / (1 - DEAD)) / (far * reach);
  return { x: dx * k, z: -dy * k };
}

/** To the right and ahead of somebody who looks towards `yaw`, as a direction of the world. */
export const worldly = (x: number, ahead: number, yaw: number): { x: number; z: number } => ({ x: Math.cos(yaw) * ahead - Math.sin(yaw) * x, z: Math.sin(yaw) * ahead + Math.cos(yaw) * x });

interface Pad {
  x: number;
  z: number;
  rx: number;
  ry: number;
  primary: boolean;
  heavy: boolean;
  special: boolean;
  sprint: boolean;
  taps: Tap[];
}
type Row = readonly (readonly [button: number, tap: Tap])[];
/** The standard layout. Which button is which: A jumps, B rolls, X uses, Y changes the camera, the triggers strike. */
const PAD: Row = [[0, 'jump'], [1, 'roll'], [2, 'use'], [3, 'camera'], [8, 'gift'], [9, 'pause'], [11, 'shoulder']];
const PLAIN: Row = [[4, 'gift'], [12, 'heal'], [13, 'swift'], [14, 'auto']];
/** Four elements lie on the cross. With the left shoulder held it has the fifth, the flasks and the arm that strikes by itself. */
const WEAVER: Row = [[14, 'fire'], [13, 'water'], [12, 'frost'], [15, 'storm']];
const HELD: Row = [[14, 'auto'], [13, 'swift'], [12, 'heal'], [15, 'force']];
export function padOf({ axes, buttons }: Pick<Gamepad, 'axes' | 'buttons'>, weaves = false): Pad {
  const held = (i: number): boolean => buttons[i]?.pressed ?? false;
  const left = stickOf(axes[0] ?? 0, axes[1] ?? 0, 1);
  const right = stickOf(axes[2] ?? 0, axes[3] ?? 0, 1);
  return { ...left, rx: right.x, ry: -right.z, primary: held(7), heavy: held(6), special: held(5), sprint: held(10), taps: [...PAD, ...(!weaves ? PLAIN : held(4) ? HELD : WEAVER)].filter(([b]) => held(b)).map(([, tap]) => tap) };
}

/** Radians for one pixel of the mouse and one of a thumb, and per second for a stick that is pushed all the way. */
const MOUSE = 0.0022;
const THUMB = 0.0062;
const STICK = 3.1;

interface Finger {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export class Controls {
  private readonly held = new Set<string>();
  private readonly holds = new Set<Hold>();
  private readonly mouse = new Set<number>();
  private taps: Tap[] = [];
  private point: { u: number; v: number } | null = null;
  private look = { x: 0, y: 0 };
  private stick: Finger | null = null;
  private drag: Finger | null = null;
  private padWas = new Set<Tap>();
  /** A thumb on the right half turns the view. Otherwise it points at somebody. */
  turning = false;
  /** The hero weaves elements. */
  weaves = false;
  /** The mouse is caught: its moves turn the view. */
  locked = false;
  /** Whatever is not for the hero: the camera, the altar, the pause. */
  heard: (tap: Tap) => void = () => {};
  touched: (on: boolean) => void = () => {};
  shown: (at: { x: number; y: number; dx: number; dy: number } | null) => void = () => {};
  /** The mouse has been pressed on the ground. */
  pressed: () => void = () => {};

  attend(ground: HTMLElement): () => void {
    const stop = new AbortController();
    const { signal } = stop;
    ground.addEventListener('pointerdown', (e) => this.down(e, ground), { signal });
    ground.addEventListener('pointermove', (e) => this.move(e, ground), { signal });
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
    if (e.pointerType === 'mouse') {
      this.mouse.add(e.button);
      this.where(e, ground);
      return this.pressed();
    }
    try {
      ground.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is gone already.
    }
    const at = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    if (!this.stick && e.clientX < innerWidth / 2) this.shown((this.stick = at));
    else if (!this.drag) this.drag = at;
  }

  private where(e: PointerEvent, ground: HTMLElement): void {
    const { left, top, width, height } = ground.getBoundingClientRect();
    this.point = { u: ((e.clientX - left) / width) * 2 - 1, v: 1 - ((e.clientY - top) / height) * 2 };
  }

  private move(e: PointerEvent, ground: HTMLElement): void {
    if (e.pointerType === 'mouse') {
      if (this.locked) {
        // Some browsers send one huge step when the mouse has just been caught.
        if (Math.abs(e.movementX) < 400) this.look.x += e.movementX * MOUSE;
        if (Math.abs(e.movementY) < 400) this.look.y += e.movementY * MOUSE;
      } else this.where(e, ground);
      return;
    }
    const { stick, drag } = this;
    if (drag?.id === e.pointerId) {
      const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
      if (this.turning) {
        this.look.x += (dx - drag.dx) * THUMB;
        this.look.y += (dy - drag.dy) * THUMB;
      }
      [drag.dx, drag.dy] = [dx, dy];
    }
    if (stick?.id !== e.pointerId) return;
    [stick.dx, stick.dy] = [e.clientX - stick.x, e.clientY - stick.y];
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
      // Which button it was does not always arrive when two go up together.
      for (const [button, bit] of [[0, 1], [1, 4], [2, 2]] as const) if (!(e.buttons & bit)) this.mouse.delete(button);
      return;
    }
    if (this.stick?.id === e.pointerId) this.shown((this.stick = null));
    if (this.drag?.id === e.pointerId) this.drag = null;
  }

  /** True when the key means something here. */
  key(code: string, on: boolean): boolean {
    const fresh = on && !this.held.has(code);
    if (on) this.held.add(code);
    else this.held.delete(code);
    const n = Number(NUMBER.exec(code)?.[1] ?? 0) - 1;
    const tap = n < 0 ? TAPS[code] : (this.weaves ? ELEMENTS : DRINKS)[n];
    if (fresh && tap) this.tap(tap);
    return isOurs(code);
  }
  /** One press, from wherever. */
  tap(what: Tap): void {
    if (what === 'camera' || what === 'shoulder' || what === 'pause' || what === 'auto') return this.heard(what);
    if (this.taps.length < 4) this.taps.push(what);
    // The page looks what is near as well: an altar opens, a curse is for the rules.
    if (what === 'use') this.heard(what);
  }
  /** A button on the screen. */
  hold(what: Hold, on: boolean): void {
    if (on) this.holds.add(what);
    else this.holds.delete(what);
  }

  /** A thumb that strikes and is dragged: behind the shoulder it turns the view, in pixels. */
  swipe(dx: number, dy: number): void {
    if (!this.turning) return;
    this.look.x += dx * THUMB;
    this.look.y += dy * THUMB;
  }

  /** Lets go of everything: the window has lost the focus, or something has opened over the fight. */
  clear(): void {
    this.held.clear();
    this.holds.clear();
    this.mouse.clear();
    this.taps = [];
    this.look = { x: 0, y: 0 };
    this.stick = this.drag = null;
    this.shown(null);
  }

  /** `dt` is only for the stick that turns the view. */
  read(dt = 1 / 60): Wish {
    const { held, holds, mouse, stick, drag } = this;
    const pads = pluggedIn().flatMap((p) => (p ? [padOf(p, this.weaves)] : []));
    const now = new Set(pads.flatMap((p) => p.taps));
    for (const tap of now) if (!this.padWas.has(tap)) this.tap(tap);
    this.padWas = now;

    let [x, z] = [0, 0];
    for (const code of held) {
      const way = WALK[code];
      if (way) [x, z] = [x + way[0], z + way[1]];
    }
    [x, z] = [Math.sign(x), Math.sign(z)];
    if (x && z) [x, z] = [x * Math.SQRT1_2, z * Math.SQRT1_2];
    if (!x && !z && stick) ({ x, z } = stickOf(stick.dx, stick.dy, REACH));
    const pad = pads.find((p) => p.x || p.z);
    if (!x && !z && pad) ({ x, z } = pad);

    let turn = drag && !this.turning && Math.hypot(drag.dx, drag.dy) > 14 ? Math.atan2(-drag.dy, drag.dx) : null;
    const right = pads.find((p) => p.rx || p.ry);
    if (right) {
      this.point = null;
      if (this.turning) {
        // Slow in the middle of the stick, so that one can aim with it.
        const k = Math.hypot(right.rx, right.ry) * STICK * dt;
        this.look.x += right.rx * k;
        this.look.y += right.ry * k * 0.7;
      } else turn = Math.atan2(-right.ry, right.rx);
    } else if (pads.some((p) => p.primary || p.heavy || p.x || p.z)) this.point = null;

    const { taps, look } = this;
    this.taps = [];
    this.look = { x: 0, y: 0 };
    const any = (what: Hold): boolean => holds.has(what) || pads.some((p) => p[what]);
    const key = (what: Hold): boolean => [...held].some((code) => HOLDS[code] === what);
    // The thumb that points at somebody strikes as well.
    const pointing = drag !== null && turn !== null && !right;
    return {
      x, z, lookX: look.x, lookY: look.y,
      point: stick || drag ? null : this.point,
      turn,
      primary: mouse.has(0) || any('primary') || pointing,
      heavy: mouse.has(2) || any('heavy'),
      special: any('special') || key('special'),
      // A stick that is pushed beyond its edge runs.
      sprint: any('sprint') || key('sprint') || (stick !== null && Math.hypot(stick.dx, stick.dy) > REACH * 1.18),
      roll: taps.includes('roll'),
      jump: taps.includes('jump'),
      element: taps.find((q): q is Element => ELEMENTS.includes(q as Element)) ?? null,
      flask: taps.includes('heal') ? 0 : taps.includes('swift') ? 1 : null,
      gift: taps.includes('gift'),
      use: taps.includes('use'),
    };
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
