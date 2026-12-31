/** Everything a key can mean in VATRA. */
export const ACTIONS = ['ahead', 'back', 'left', 'right', 'jump', 'roll', 'sprint', 'climb', 'primary', 'heavy', 'special', 'use', 'gift', 'heal', 'swift', 'bag', 'skills', 'ways', 'stones', 'home', 'camera', 'shoulder', 'auto', 'pause'] as const;
export type ActionId = (typeof ACTIONS)[number];
/** By the place of a key (KeyboardEvent.code), so that it works on every layout, or Mouse0 to Mouse4. Two for each action at most. */
export type Binds = Readonly<Record<ActionId, readonly string[]>>;

/**
 * Space jumps: whoever climbs walls needs the thumb for it. Shift is a dodge at once, and running for as long as it is held;
 * in the air it is the dash. F still jumps, as it did before. Escape always opens the pause, whatever is chosen here.
 */
export const BINDS: Binds = {
  ahead: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space', 'KeyF'], roll: ['ShiftLeft', 'Mouse3'], sprint: ['ShiftLeft', 'ShiftRight'], climb: [],
  primary: ['Mouse0'], heavy: ['Mouse2'], special: ['KeyQ'], use: ['KeyE'], gift: ['KeyC'], heal: ['KeyR'], swift: ['KeyT'],
  bag: ['KeyI', 'KeyB'], skills: ['KeyK'], ways: ['KeyP'], stones: ['KeyM'], home: ['KeyH'], camera: ['KeyV'], shoulder: ['KeyX'], auto: ['KeyG'], pause: ['KeyO'],
};
/** The hands of those who have played before: Space dodges, F jumps, Shift only runs. */
export const CLASSIC: Binds = { ...BINDS, jump: ['KeyF'], roll: ['Space', 'Mouse3'], sprint: ['ShiftLeft', 'ShiftRight'] };
/** Two actions that may lie on one key: they never mean something at the same time. */
export const PAIRS: readonly (readonly [ActionId, ActionId])[] = [['roll', 'sprint'], ['jump', 'climb']];

export interface Handling {
  binds: Binds;
  /** Times the speed of the mouse behind the shoulder, to the side and up. */
  mouseX: number;
  mouseY: number;
  invert: boolean;
  /** 0 to 1: how much the hand is smoothed. */
  soft: number;
  /** Degrees behind the shoulder, 60 to 105, and times the distance of that camera. */
  fov: number;
  arm: number;
  /** 0 is straight behind the hero. */
  side: 1 | 0 | -1;
  /** One press runs on, the next one stops. The same for blows. */
  runs: 'hold' | 'toggle';
  strikes: 'hold' | 'toggle';
  /** When a hero takes hold of an edge by itself: after a jump, while jump is held, or whenever there is one. */
  climbs: 'jump' | 'hold' | 'always';
  /** Where a dodge goes: the way one walks, or the way one aims. */
  dodges: 'walk' | 'aim';
  /** Times the size of the buttons for thumbs, and the middle in which a stick rests. */
  thumbs: number;
  rests: number;
  pad: number;
  padRests: number;
}
export const HANDLING: Handling = { binds: BINDS, mouseX: 1, mouseY: 1, invert: false, soft: 0, fov: 68, arm: 1, side: 1, runs: 'hold', strikes: 'hold', climbs: 'jump', dodges: 'walk', thumbs: 1, rests: 0.16, pad: 1, padRests: 0.16 };

/* ------------------------------------------------------------ changing the table */

/** Keys one action can have. */
export const MOST = 2;
const paired = (a: ActionId, b: ActionId): boolean => PAIRS.some(([p, q]) => (p === a && q === b) || (p === b && q === a));

/** Why a key cannot be had, or null when it can. */
export type Refusal = 'pause' | 'browser' | 'ctrl' | 'numbers' | 'unknown';
export function refused(code: string): Refusal | null {
  if (!code || code === 'Unidentified') return 'unknown';
  // One way out has to be there always.
  if (code === 'Escape') return 'pause';
  // Ctrl and W close the page in the middle of a fight, and no page can prevent that.
  if (code.startsWith('Control')) return 'ctrl';
  if (/^(?:F\d+|Tab|Alt\w+|Meta\w+|OS\w+|ContextMenu|PrintScreen|Browser\w+|Launch\w+|Media\w+|Audio\w+|Power|Sleep|WakeUp|Fn\w*)$/.test(code)) return 'browser';
  // Elements, flasks and the cards one chooses from.
  if (/^(?:Digit\d|Numpad[0-5])$/.test(code)) return 'numbers';
  return null;
}

/** Whoever has this key already and cannot share it with `action`. */
export const holders = (b: Binds, action: ActionId, code: string): ActionId[] => ACTIONS.filter((a) => a !== action && !paired(a, action) && b[a].includes(code));
/** Keys that mean two things at once. */
export function clashes(b: Binds): { code: string; actions: ActionId[] }[] {
  const all = new Map<string, ActionId[]>();
  for (const a of ACTIONS) for (const c of b[a]) all.set(c, [...(all.get(c) ?? []), a]);
  return [...all].filter(([, l]) => l.some((a) => l.some((q) => q !== a && !paired(a, q)))).map(([code, actions]) => ({ code, actions }));
}
/** Puts a key in the first or in the second place of an action, and takes it from whoever had it. */
export function bind(b: Binds, action: ActionId, at: 0 | 1, code: string): Binds {
  const lost = holders(b, action, code);
  const own = b[action].slice();
  own[at] = code;
  return { ...b, ...Object.fromEntries(lost.map((a) => [a, b[a].filter((c) => c !== code)])), [action]: own.filter((c, i) => c && (c !== code || i === own.indexOf(code))) };
}
export const unbind = (b: Binds, action: ActionId, at: 0 | 1): Binds => ({ ...b, [action]: b[action].filter((_, i) => i !== at) });

/** From where to where a slider goes. */
export const REACHES = { mouseX: [0.1, 4], mouseY: [0.1, 4], soft: [0, 1], fov: [60, 105], arm: [0.6, 1.6], thumbs: [0.7, 1.6], rests: [0, 0.5], pad: [0.2, 3], padRests: [0, 0.5] } as const satisfies Partial<Record<keyof Handling, readonly [number, number]>>;

/** Whatever was kept: what cannot be read is as it was in the beginning, and no key means two things. */
export function cleanHandling(raw: unknown): Handling {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Handling, unknown>>;
  const kept = (r.binds && typeof r.binds === 'object' ? r.binds : {}) as Partial<Record<ActionId, unknown>>;
  let binds = Object.fromEntries(ACTIONS.map((a) => [a, []])) as unknown as Binds;
  const give = (a: ActionId, codes: readonly string[]): void => {
    binds = { ...binds, [a]: [...new Set(codes)].filter((c) => !refused(c) && !holders(binds, a, c).length).slice(0, MOST) };
  };
  const readable = (a: ActionId): string[] | null => {
    const v = kept[a];
    if (!Array.isArray(v)) return null;
    const codes = v.filter((c): c is string => typeof c === 'string' && c.length < 24 && !refused(c));
    // An empty list is a wish, a list full of nonsense is none.
    return codes.length || !v.length ? codes : null;
  };
  for (const a of ACTIONS) give(a, readable(a) ?? []);
  // Whoever has got nothing out of that, and did not want nothing, has the keys of the beginning, as far as they are free.
  for (const a of ACTIONS) if (!binds[a].length && readable(a)?.length !== 0) give(a, BINDS[a]);
  const within = (k: keyof typeof REACHES): number => {
    const v = r[k];
    const [low, high] = REACHES[k];
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(low, Math.min(high, v)) : HANDLING[k];
  };
  const one = <T>(v: unknown, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or);
  return {
    binds, invert: r.invert === true,
    mouseX: within('mouseX'), mouseY: within('mouseY'), soft: within('soft'), fov: within('fov'), arm: within('arm'), thumbs: within('thumbs'), rests: within('rests'), pad: within('pad'), padRests: within('padRests'),
    side: one(r.side, [1, 0, -1] as const, HANDLING.side), runs: one(r.runs, ['hold', 'toggle'] as const, HANDLING.runs), strikes: one(r.strikes, ['hold', 'toggle'] as const, HANDLING.strikes),
    climbs: one(r.climbs, ['jump', 'hold', 'always'] as const, HANDLING.climbs), dodges: one(r.dodges, ['walk', 'aim'] as const, HANDLING.dodges),
  };
}
