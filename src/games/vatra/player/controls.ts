import { ACTIONS, HANDLING, type ActionId, type Binds, type Handling } from './binds';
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
  /** Jump is still down, and so is the key that is only for climbing. */
  held: boolean;
  climb: boolean;
}
/** Pages that have a key of their own. */
const PAGES = ['bag', 'skills', 'ways', 'stones', 'home'] as const;
/** Whatever is not for the hero but for the page. */
const TOLD = ['camera', 'shoulder', 'pause', 'auto', ...PAGES] as const;
const TAPS = ['roll', 'jump', 'use', 'gift', 'heal', 'swift', ...TOLD] as const satisfies readonly ActionId[];
export type Tap = (typeof TAPS)[number] | Element;
export type Hold = 'primary' | 'heavy' | 'special' | 'sprint' | 'jump' | 'climb';

const WALK: Partial<Record<ActionId, readonly [x: number, z: number]>> = { ahead: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] };
/** The row of numbers: elements for whoever weaves them, flasks for everybody else. No other action can have them. */
const NUMBER = /^(?:Digit|Numpad)([1-5])$/;
const DRINKS: readonly Tap[] = ['heal', 'swift'];
/** Buttons of the mouse as the table of keys names them, and their bits in `buttons`. */
const BUTTONS = [1, 4, 2, 8, 16] as const;

/** How far a thumb pulls the stick, in CSS pixels, and the middle in which it rests. */
export const REACH = 54;
/** From where the thumb came down to where it is now. Up on the glass is ahead. */
export function stickOf(dx: number, dy: number, reach: number, rests = HANDLING.rests): { x: number; z: number } {
  const far = Math.hypot(dx, dy) / reach;
  if (far < rests || !far) return { x: 0, z: 0 };
  const k = Math.min(1, (far - rests) / (1 - rests)) / (far * reach);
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
export function padOf({ axes, buttons }: Pick<Gamepad, 'axes' | 'buttons'>, weaves = false, rests = HANDLING.padRests): Pad {
  const held = (i: number): boolean => buttons[i]?.pressed ?? false;
  const left = stickOf(axes[0] ?? 0, axes[1] ?? 0, 1, rests);
  const right = stickOf(axes[2] ?? 0, axes[3] ?? 0, 1, rests);
  return { ...left, rx: right.x, ry: -right.z, primary: held(7), heavy: held(6), special: held(5), sprint: held(10), taps: [...PAD, ...(!weaves ? PLAIN : held(4) ? HELD : WEAVER)].filter(([b]) => held(b)).map(([, tap]) => tap) };
}

/** Radians for one pixel of the mouse and one of a thumb, and per second for a stick that is pushed all the way. */
const MOUSE = 0.0022;
const THUMB = 0.0062;
const STICK = 3.1;
/** Seconds the view stays behind the hand when it is smoothed as much as it can be. */
const LATE = 0.09;

const NONE: readonly ActionId[] = [];
/** The table of keys, the other way round. */
function tableOf(b: Binds): ReadonlyMap<string, readonly ActionId[]> {
  const all = new Map<string, ActionId[]>();
  for (const a of ACTIONS) for (const code of b[a]) all.set(code, [...(all.get(code) ?? []), a]);
  return all;
}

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
  private taps: Tap[] = [];
  private point: { u: number; v: number } | null = null;
  private look = { x: 0, y: 0 };
  private stick: Finger | null = null;
  private drag: Finger | null = null;
  private padWas = new Set<Tap>();
  /** Goes on by itself since the last press, for whoever does not want to hold a key. */
  private runs = false;
  private strikes = false;
  /** The stick, a drag and the pad had the hero run in the last picture. */
  private pushed = false;
  private own: Handling = HANDLING;
  private deeds = tableOf(HANDLING.binds);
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

  /** Which keys mean what, how fast the view turns, and everything else a player can choose about the hands. */
  get hand(): Handling {
    return this.own;
  }
  set hand(h: Handling) {
    if (h.binds !== this.own.binds) {
      this.deeds = tableOf(h.binds);
      this.clear();
    }
    this.own = h;
  }
  /** Whether a key means something here. */
  ours(code: string): boolean {
    return this.deeds.has(code) || NUMBER.test(code);
  }

  attend(ground: HTMLElement): () => void {
    const stop = new AbortController();
    const { signal } = stop;
    ground.addEventListener('pointerdown', (e) => this.down(e, ground), { signal });
    ground.addEventListener('pointermove', (e) => this.move(e, ground), { signal });
    for (const type of ['pointerup', 'pointercancel'] as const) ground.addEventListener(type, (e) => this.up(e), { signal });
    ground.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    // The middle button would scroll, and the two on the side would leave the page.
    for (const type of ['mousedown', 'mouseup', 'auxclick'] as const) ground.addEventListener(type, (e) => e.button && e.preventDefault(), { signal });
    window.addEventListener('blur', () => this.clear(), { signal });
    return () => {
      stop.abort();
      this.clear();
    };
  }

  private down(e: PointerEvent, ground: HTMLElement): void {
    this.touched(e.pointerType !== 'mouse');
    if (e.pointerType === 'mouse') {
      this.where(e, ground);
      this.squeeze(e.buttons);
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

  /** While one button is down the others come and go without an event of their own: `buttons` says which are down. */
  private squeeze(buttons: number): void {
    BUTTONS.forEach((bit, i) => {
      const [code, on] = [`Mouse${i}`, (buttons & bit) > 0];
      if (on !== this.held.has(code)) this.key(code, on);
    });
  }

  private where(e: PointerEvent, ground: HTMLElement): void {
    const { left, top, width, height } = ground.getBoundingClientRect();
    this.point = { u: ((e.clientX - left) / width) * 2 - 1, v: 1 - ((e.clientY - top) / height) * 2 };
  }

  private move(e: PointerEvent, ground: HTMLElement): void {
    if (e.pointerType === 'mouse') {
      if (e.button >= 0) this.squeeze(e.buttons);
      // Some browsers send one huge step when the mouse has just been caught.
      if (this.locked) this.swing(Math.abs(e.movementX) < 400 ? e.movementX : 0, Math.abs(e.movementY) < 400 ? e.movementY : 0);
      else this.where(e, ground);
      return;
    }
    const { stick, drag } = this;
    if (drag?.id === e.pointerId) {
      const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
      this.swipe(dx - drag.dx, dy - drag.dy);
      [drag.dx, drag.dy] = [dx, dy];
    }
    if (stick?.id !== e.pointerId) return;
    [stick.dx, stick.dy] = [e.clientX - stick.x, e.clientY - stick.y];
    // The stick comes along with a thumb that has wandered off, so turning back is always short.
    const reach = this.reach * 1.25;
    const over = Math.hypot(stick.dx, stick.dy) - reach;
    if (over > 0) {
      const k = over / (over + reach);
      [stick.x, stick.y] = [stick.x + stick.dx * k, stick.y + stick.dy * k];
      [stick.dx, stick.dy] = [e.clientX - stick.x, e.clientY - stick.y];
    }
    this.shown(stick);
  }

  private up(e: PointerEvent): void {
    if (e.pointerType === 'mouse') return this.squeeze(e.buttons);
    if (this.stick?.id === e.pointerId) this.shown((this.stick = null));
    if (this.drag?.id === e.pointerId) this.drag = null;
  }

  /** True when the key means something here. */
  key(code: string, on: boolean): boolean {
    const fresh = on && !this.held.has(code);
    if (on) this.held.add(code);
    else this.held.delete(code);
    if (!fresh) return this.ours(code);
    const n = Number(NUMBER.exec(code)?.[1] ?? 0) - 1;
    const number = n < 0 ? undefined : (this.weaves ? ELEMENTS : DRINKS)[n];
    if (number) this.tap(number);
    const deeds = this.deeds.get(code) ?? NONE;
    for (const a of deeds) {
      if ((TAPS as readonly ActionId[]).includes(a)) this.tap(a as Tap);
      // A key that dodges as well can only begin a run, or every dodge would end it. Standing still ends every run.
      else if (a === 'sprint' && this.own.runs === 'toggle') this.runs = deeds.length > 1 || !this.runs;
      else if (a === 'primary' && this.own.strikes === 'toggle') this.strikes = !this.strikes;
    }
    return this.ours(code);
  }
  /** One press, from wherever. */
  tap(what: Tap): void {
    if ((TOLD as readonly Tap[]).includes(what)) return this.heard(what);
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
    if (this.turning) this.swing(dx, dy, THUMB);
  }
  /** The hand has moved by so many pixels. */
  swing(dx: number, dy: number, k = MOUSE): void {
    const { mouseX, mouseY, invert } = this.own;
    this.look.x += dx * k * mouseX;
    this.look.y += dy * k * mouseY * (invert ? -1 : 1);
  }
  /** How far a thumb pulls the stick just now, in CSS pixels. */
  get reach(): number {
    return REACH * this.own.thumbs;
  }
  /** What a gamepad says, with the middle this player wants. */
  leaned(p: Pick<Gamepad, 'axes' | 'buttons'>): Pad {
    return padOf(p, this.weaves, this.own.padRests);
  }

  /** Lets go of everything: the window has lost the focus, or something has opened over the fight. */
  clear(): void {
    this.held.clear();
    this.holds.clear();
    this.runs = this.strikes = false;
    this.taps = [];
    this.look = { x: 0, y: 0 };
    this.stick = this.drag = null;
    this.shown(null);
  }

  /** `dt` is only for the stick that turns the view. */
  read(dt = 1 / 60): Wish {
    const { holds, stick, drag, own } = this;
    const pads = pluggedIn().flatMap((p) => (p ? [this.leaned(p)] : []));
    const now = new Set(pads.flatMap((p) => p.taps));
    for (const tap of now) if (!this.padWas.has(tap)) this.tap(tap);
    this.padWas = now;

    let [x, z] = [0, 0];
    for (const code of this.held) for (const a of this.deeds.get(code) ?? NONE) {
      const way = WALK[a];
      if (way) [x, z] = [x + way[0], z + way[1]];
    }
    [x, z] = [Math.sign(x), Math.sign(z)];
    if (x && z) [x, z] = [x * Math.SQRT1_2, z * Math.SQRT1_2];
    if (!x && !z && stick) ({ x, z } = stickOf(stick.dx, stick.dy, this.reach, own.rests));
    const pad = pads.find((p) => p.x || p.z);
    if (!x && !z && pad) ({ x, z } = pad);

    let turn = drag && !this.turning && Math.hypot(drag.dx, drag.dy) > 14 ? Math.atan2(-drag.dy, drag.dx) : null;
    const right = pads.find((p) => p.rx || p.ry);
    if (right) {
      this.point = null;
      if (this.turning) {
        // Slow in the middle of the stick, so that one can aim with it.
        const k = Math.hypot(right.rx, right.ry) * STICK * own.pad * dt;
        this.look.x += right.rx * k;
        this.look.y += right.ry * k * 0.7 * (own.invert ? -1 : 1);
      } else turn = Math.atan2(-right.ry, right.rx);
    } else if (pads.some((p) => p.primary || p.heavy || p.x || p.z)) this.point = null;

    const { taps, look } = this;
    this.taps = [];
    // A smoothed hand gives out a part of what is left in every picture, and in the end all of it.
    const k = own.soft > 0 ? 1 - Math.exp(-dt / (own.soft * LATE)) : 1;
    const [lookX, lookY] = [look.x * k, look.y * k];
    this.look = { x: look.x - lookX, y: look.y - lookY };
    const any = (what: Hold): boolean => holds.has(what) || (what !== 'jump' && what !== 'climb' ? pads.some((p) => p[what]) : false);
    const key = (what: Hold): boolean => {
      for (const code of this.held) if (this.deeds.get(code)?.includes(what)) return true;
      return false;
    };
    if (!x && !z) this.runs = false;
    // A stick that is pushed beyond its edge runs.
    const far = any('sprint') || (stick !== null && Math.hypot(stick.dx, stick.dy) > this.reach * 1.18);
    if (own.runs === 'toggle' && far && !this.pushed) this.runs = x !== 0 || z !== 0;
    this.pushed = far;
    // The thumb that points at somebody strikes as well.
    const pointing = drag !== null && turn !== null && !right;
    return {
      x, z, lookX, lookY,
      point: stick || drag ? null : this.point,
      turn,
      primary: this.strikes || (own.strikes === 'hold' && key('primary')) || any('primary') || pointing,
      heavy: key('heavy') || any('heavy'),
      special: key('special') || any('special'),
      sprint: this.runs || (own.runs === 'hold' && key('sprint')) || far,
      roll: taps.includes('roll'),
      jump: taps.includes('jump'),
      element: taps.find((q): q is Element => ELEMENTS.includes(q as Element)) ?? null,
      flask: taps.includes('heal') ? 0 : taps.includes('swift') ? 1 : null,
      gift: taps.includes('gift'),
      use: taps.includes('use'),
      held: key('jump') || any('jump') || pads.some((p) => p.taps.includes('jump')),
      climb: key('climb') || any('climb'),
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
