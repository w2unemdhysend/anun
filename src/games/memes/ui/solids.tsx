import type { Pen } from '../letters';
import type { SuitTone } from '../../../scene/palette';
import { block, eyeOn, lathe, loft, mul, paint, place, prism, size, spot, tube, turn, type Eye, type M, type Matter, type Part, type Solid, type V } from '../forge/solid';
import { BLUE, GREEN, INK, PAPER, RED, YELLOW } from '../../../ui/diagrams';

/**
 * The small pictures of MemeForge as real bodies: built and lit like the things in the forge, but written down once as the paths of
 * an SVG, in a few flat tones with ink around them. Whoever draws with them only says which one and where.
 */

/* ------------------------------------------------------------ from a body to paths */

export interface Line {
  d: string;
  fill: string;
  stroke: string;
  w: number;
}
const n = (v: number): string => String(Math.round(v * 100) / 100);

/** What a pen paints, as a list of paths. A line around the shape that was filled just now belongs to that shape. */
export function sketch(draw: (g: Pen) => void): Line[] {
  const out: Line[] = [];
  let d = '';
  const pen = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'round',
    globalAlpha: 1,
    save() {},
    restore() {},
    beginPath: () => void (d = ''),
    moveTo: (x: number, y: number) => void (d += `M${n(x)} ${n(y)}`),
    lineTo: (x: number, y: number) => void (d += `L${n(x)} ${n(y)}`),
    closePath: () => void (d += 'z'),
    fill: () => void out.push({ d, fill: pen.fillStyle, stroke: 'none', w: 0 }),
    stroke() {
      const last = out.at(-1);
      if (last?.d === d && last.stroke === 'none') Object.assign(last, { stroke: pen.strokeStyle, w: pen.lineWidth });
      else out.push({ d, fill: 'none', stroke: pen.strokeStyle, w: pen.lineWidth });
    },
  };
  draw(pen as unknown as Pen);
  return out;
}

type Drawing = () => readonly Line[];
const EYE = eyeOn({ x: 0, y: 0, u: 1, tilt: 0.36, far: 460 });
/** Drawn when it is needed for the first time, and never again. */
const still = (parts: () => readonly Part[], { eye = EYE, ink = 1.5 }: { eye?: Eye; ink?: number } = {}): Drawing => {
  let done: readonly Line[] | null = null;
  return () => (done ??= sketch((g) => paint(g, eye, parts(), { ink })).map((l) => (l.fill === 'none' ? { ...l, stroke: INK } : { ...l, w: 0.5 })));
};

const at = ({ x = 0, y = 0, s = 1, r = 0 }: { x?: number; y?: number; s?: number; r?: number }): string => `translate(${x} ${y})${r ? ` rotate(${r})` : ''}${s === 1 ? '' : ` scale(${s})`}`;
const written = new WeakMap<readonly Line[], string>();
/** Always the same words for the same drawing, so the page does not have to compare hundreds of paths. */
const markup = (lines: readonly Line[]): string => {
  if (!written.has(lines)) written.set(lines, lines.map((l) => `<path d="${l.d}" fill="${l.fill}" stroke="${l.stroke}" stroke-width="${l.w}"/>`).join(''));
  return written.get(lines)!;
};
export const Body = ({ of, x, y, s, r }: { of: Drawing; x?: number; y?: number; s?: number; r?: number }) => (
  <g transform={at({ ...(x !== undefined && { x }), ...(y !== undefined && { y }), ...(s !== undefined && { s }), ...(r !== undefined && { r }) })} stroke-linejoin="round" dangerouslySetInnerHTML={{ __html: markup(of()) }} />
);

/** The way onto a flat side: whatever is drawn in there lies on it. Zero is the point `o` of the part. */
const side = (m: M, o: V, right: V = [1, 0, 0], down: V = [0, 1, 0], e: Eye = EYE): string => {
  const [a, b, c] = [spot(e, m, o), spot(e, m, [o[0] + right[0], o[1] + right[1], o[2] + right[2]]), spot(e, m, [o[0] + down[0], o[1] + down[1], o[2] + down[2]])];
  return `matrix(${[b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1], a[0], a[1]].map((v) => String(Math.round(v * 1e4) / 1e4)).join(' ')})`;
};

/* ------------------------------------------------------------ colours */

const hex = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const blend = (a: string, b: string, k: number): string => `#${hex(a).map((v, i) => Math.round(v + (hex(b)[i]! - v) * k).toString(16).padStart(2, '0')).join('')}`;
/** Flat tones from the side without light to the edge that flashes. There is nothing in between: that is what makes it a drawing. */
export const ramp = (...tones: readonly string[]): Matter => (shade) => tones[Math.min(tones.length - 1, Math.floor(shade * tones.length))]!;
export const suit = (c: SuitTone): Matter => ramp(blend(c.dark, INK, 0.45), c.dark, c.base, blend(c.base, c.light, 0.6), blend(c.light, PAPER, 0.45));
const METAL = ramp('#2f2732', '#463d49', '#6a616e', '#968d9b', '#dcd6df');
const WOODEN = ramp('#5a2e12', '#7c4a20', '#93571f', '#b9763a', '#e3ab6b');
const SKIN = ramp('#b67a4c', '#dba070', '#f8cb98', '#ffdfb4', '#fff2da');
const CARD = ramp('#8f7260', '#bfa58a', '#f1e3cb', '#fff6e6', '#ffffff');
const DARK = ramp('#1a070c', '#2b0d14', '#3c1721', '#57303b', '#7a4a57');
const GOLD = suit(YELLOW);

/* ------------------------------------------------------------ bodies */

type Flat = readonly [number, number];
/** A soft line through these points, back to the first one. */
const smooth = (p: readonly Flat[], per = 3): Flat[] =>
  p.flatMap((b, i) => {
    const [a, c, d] = [p[(i + p.length - 1) % p.length]!, p[(i + 1) % p.length]!, p[(i + 2) % p.length]!];
    return Array.from({ length: per }, (_, k): Flat => {
      const t = k / per;
      const q = (j: 0 | 1): number => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      return [q(0), q(1)];
    });
  });
/** A rectangle with its corners cut, lying at a height. */
const plate = (y: number, w: number, d: number, c = 3, x = 0): V[] => ([[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]] as const).map(([a, b]) => [x + a, y, b]);
/** The same standing, for things that lie on their side. */
const cut = (x: number, h: number, d: number, c: number): V[] => plate(0, h, d, c).map(([a, , b]) => [x, a, b]);
const ball = (r: number, sides = 14, rings = 7): Solid => lathe(Array.from({ length: rings + 1 }, (_, i) => [i % rings ? Math.sin((i / rings) * Math.PI) * r : 0, -Math.cos((i / rings) * Math.PI) * r] as const), sides);
const horn = (x: number, r: number, y: number): V[] => Array.from({ length: 7 }, (_, i) => (i < 5 ? [x, y + Math.sin((i / 4) * Math.PI) * r * 0.75, Math.cos((i / 4) * Math.PI) * r] : [x, y - 1, (i === 5 ? -0.7 : 0.7) * r]));
/** A drop that hangs from its tip. */
const drop = (r: number): Solid => lathe([[0, -r * 2.1], [r * 0.45, -r * 1.05], [r * 0.9, -r * 0.25], [r, r * 0.25], [r * 0.7, r * 0.8], [0, r]], 10);
/** A round thing that faces us, like a button: its edge is rounded towards the front. */
const knob = (r: number, d: number, bevel: number): Solid => lathe([[r - bevel * 0.4, -d / 2], [r, bevel * 0.4 - d / 2], [r, d / 2 - bevel], [r - bevel * 0.35, d / 2 - bevel * 0.35], [r - bevel, d / 2]], 20);

const STAR: readonly Flat[] = [[0, -24], [5.5, -17.5], [14, -20], [15.5, -11.5], [24, -9], [20.5, -1], [26, 6], [18, 9.5], [17, 18], [8.5, 16.5], [3, 23.5], [-3, 17], [-11.5, 19.5], [-13, 11], [-21.5, 8], [-18.5, 0], [-24.5, -6.5], [-16.5, -10], [-15.5, -18.5], [-7, -17.5]];
const CROWN = ((): Solid => {
  const count = 20;
  const ring = (r: number, y: (i: number) => number): V[] => Array.from({ length: count }, (_, i) => [Math.cos(((i + 0.0) / count) * Math.PI * 2 + Math.PI / 2) * r, y(i), Math.sin((i / count) * Math.PI * 2 + Math.PI / 2) * r]);
  const top = (i: number): number => -[27, 17, 12, 17][i % 4]!;
  return loft([ring(17, () => 0), ring(17.5, () => -8), ring(20.5, top), ring(18.2, top), ring(15, () => -8), ring(14.5, () => 0)], { closed: true });
})();

export const BODIES = {
  foot: loft([plate(0, 38, 21), plate(-7, 38, 21), plate(-10, 33, 17), plate(-15, 19, 12), plate(-25, 18, 11), plate(-31, 31, 17), plate(-35, 42, 21)]),
  horn: loft([horn(-40, 19, -44), horn(-52, 15, -46), horn(-64, 8.5, -48), [[-76, -50, 0]]]),
  face: loft([plate(-35, 43, 22, 2.5), plate(-50, 45, 24, 2.5), plate(-52.5, 43, 22, 2.5)]),
  head: loft([cut(-27, 9, 9, 3), cut(-25, 12, 12, 4), cut(-14, 12, 12, 4), cut(-12, 9.5, 9.5, 3), cut(9, 9.5, 9.5, 3), cut(11, 11.5, 11.5, 4), cut(24, 10, 10, 4), cut(26, 7, 7, 3)]),
  handle: tube([[0, -13, 0], [0, 20, 0], [0, 44, 0], [0, 66, 0]], (k) => 4 + k * 1.4, 8),
  card: block(51, 43, 11, 1.6),
  sheet: block(1, 1, 1),
  mark: knob(12.4, 7, 3.2),
  shoulders: lathe([[0, 3], [6, 4], [12.5, 8], [16.5, 15], [18.5, 24], [0, 24]], 18),
  ball: ball(11),
  crown: CROWN,
  burst: prism(STAR, 10, 1.8),
  time: block(57, 24, 12, 2.5),
  coin: lathe([[0, 0], [16.5, 0], [18.5, 1.6], [18.5, 8.6], [16.5, 10.2], [0, 10.2]], 20),
  die: block(29, 29, 29, 3.4),
  left: prism([[-21, -12], [4, -12], [0.5, -5], [5.5, 0], [-0.5, 5], [3, 12], [-21, 12]], 17, 1.8),
  right: prism([[21, -12], [4, -12], [0.5, -5], [5.5, 0], [-0.5, 5], [3, 12], [21, 12]], 17, 1.8),
  bowl: lathe([[15.5, 0], [14.5, 6], [10.5, 12], [5, 15.5], [0, 16.5], [0, 13.5], [4.5, 12.5], [8.5, 9.5], [12, 5], [12.8, 0]], 16, { open: true }),
  melt: lathe([[0, 2.4], [12, 2.4], [11, 5], [0, 5]], 16),
  grip: tube([[12, 2, -2], [20, -4, -3], [28, -13, -4], [38, -23, -5]], 2.6, 7),
  drop: drop(3.6),
  hat: lathe([[66, 0], [67, 2.2], [65, 4], [47.4, 5], [47.4, 9], [46, 22], [45.4, 22], [43, 46], [0, 47], [0, 44], [40, 43], [44, 2], [48, 0]], 24, { open: true, mats: [0, 0, 0, 0, 0, 1, 0] }),
  camera: block(112, 50, 30, 5),
  belly: block(114, 18, 33, 3),
  lens: lathe([[0, -6], [20.5, -6], [21.5, -4], [21.5, 6], [19.5, 8.5], [15.5, 8.5], [13.5, 2], [0, 2]], 22),
  glass: lathe([[0, 0], [12.5, 0], [9, 3.4], [4, 5], [0, 5.4]], 18),
  leaf: block(60, 92, 6, 1.4),
  post: lathe([[0, 0], [7, 0], [6.4, -4], [4.6, -8], [4.4, -86], [6, -89], [6.4, -92], [4, -96], [0, -97]], 10),
  ribbon: prism([[-98, -13], [98, -13], [89, 0], [98, 13], [-98, 13], [-89, 0]], 12, 2),
  bubble: prism([[-34, -14], [30, -14], [30, -5], [43, 2], [30, 6], [30, 14], [-34, 14]], 12, 2),
  arrow: prism([[-22, -7], [0, -7], [0, -18], [22, 0], [0, 18], [0, 7], [-22, 7]], 11, 2),
  button: loft([plate(0, 34, 20, 3), plate(-17, 28, 16, 3), plate(-20, 25, 13.5, 3)]),
  cap: lathe([[0, 0], [16, 0], [16, -9], [14, -12.5], [9, -14.5], [0, -15]], 18),
  belt: block(290, 11, 40, 2),
  pencil: tube([[0, 0, 0], [6.5, -6.5, 0]], (k) => 0.4 + k * 7.4, 6),
  shaft: tube([[6.5, -6.5, 0], [33, -33, 0]], 7.8, 6),
  rubber: tube([[33, -33, 0], [40, -40, 0], [41.5, -41.5, 0]], (k) => (k > 0.9 ? 6 : 8), 6),
  dial: knob(23, 9, 2.6),
  step: block(38, 1, 26),
} satisfies Record<string, Solid>;
const B = BODIES;

/* ------------------------------------------------------------ drawings */

/** Turned a little, so that the right side is seen as well. */
const FRONT = turn('y', -0.24);
const flat = eyeOn({ x: 0, y: 0, u: 1, tilt: 0.22, far: 460 });
/** Lies with its axis towards us. */
const FACING = turn('x', Math.PI / 2);
/** A plate like `card` but of another size and thickness, with its front where the page is. */
const slab = (w: number, h: number, d: number): M => mul(FRONT, size(w, h, d));

const anvil = (): Part[] => [B.foot, B.horn, B.face].map((body) => ({ body, m: mul(place(0, 42), turn('y', -0.34)), of: METAL }));
const hammer = (m: M): Part[] => [
  { body: B.handle, m, of: WOODEN },
  { body: B.head, m, of: METAL },
];

const cards = new Map<Matter, Drawing>();
/** A tile with something on its front. `CARD_SIDE` is the way onto it. */
export const cardOf = (of: Matter = CARD): Drawing => {
  if (!cards.has(of)) cards.set(of, still(() => [{ body: B.card, m: mul(FRONT, place(0, 0, -5.5)), of }], { eye: flat, ink: 1.2 }));
  return cards.get(of)!;
};
export const CARD_SIDE = side(FRONT, [0, 0, 0], [1, 0, 0], [0, 1, 0], flat);

const MARK_TONES: readonly (readonly [string, string, string, string, string])[] = [
  ['#7d0b1d', '#ad1526', '#e8262f', '#f4544f', '#ff9a86'],
  ['#9c3a08', '#c9560c', '#ff8a1f', '#ffa448', '#ffc98a'],
  ['#a86c00', '#cf9400', '#fcca13', '#ffdd55', '#fff0a8'],
  ['#4a7a18', '#639c22', '#8ccf3f', '#abe065', '#d6f39a'],
  ['#0c4f22', '#127032', '#22a746', '#4cc56c', '#8fe39a'],
];
const marks = MARK_TONES.map((t) => still(() => [{ body: B.mark, m: mul(FRONT, FACING, turn('x', Math.PI)), of: ramp(...t) }], { eye: flat, ink: 1.4 }));
export const markOf = (k: 1 | 2 | 3 | 4 | 5): Drawing => marks[k - 1]!;

const people = new Map<string, Drawing>();
export const bustOf = (tone: SuitTone): Drawing => {
  const known = people.get(tone.base);
  if (known) return known;
  const drawn = still(() => [
    { body: B.shoulders, m: size(1, 1, 0.7), of: suit(tone) },
    { body: B.ball, m: place(0, -6.5, 2), of: SKIN },
  ], { eye: flat, ink: 1.7 });
  people.set(tone.base, drawn);
  return drawn;
};

const bursts = new Map<string, Drawing>();
export const burstOf = (tone: SuitTone): Drawing => {
  const known = bursts.get(tone.base);
  if (known) return known;
  const drawn = still(() => [{ body: B.burst, m: mul(FRONT, place(0, 0, -5)), of: suit(tone) }], { eye: flat, ink: 1.4 });
  bursts.set(tone.base, drawn);
  return drawn;
};

const turned = (body: Solid, of: Matter, z = 0): Drawing => still(() => [{ body, m: mul(FRONT, place(0, 0, z)), of }], { eye: flat });
const bubbles = [RED, BLUE, GREEN].map((tone, i) => still(() => [{ body: B.bubble, m: mul(FRONT, place(0, 0, -6), ...(i ? [turn('z', Math.PI)] : [])), of: suit(tone) }], { eye: flat }));
export const bubbleOf = (i: 0 | 1 | 2): Drawing => bubbles[i]!;

const hatEye = eyeOn({ x: 0, y: 0, u: 1, tilt: 0.3, far: 460 });
const FELT = ramp('#241c27', '#332a36', '#463d49', '#6d6470', '#a89fac');
/** Only what stands between us and the things in the hat. */
const near = (s: Solid): Solid => ({ ...s, faces: s.faces.filter((f) => f.at.reduce((sum, i) => sum + s.points[i]![2], 0) > 0) });

const HINGE = mul(place(-30, 0, 4), turn('y', 1.02));
const DIE = mul(turn('y', -0.55), size(1));
const dieEye = eyeOn({ x: 0, y: 0, u: 1, tilt: 0.52, far: 260 });

export const DRAWINGS = {
  anvil: still(anvil),
  hammer: still(() => hammer(mul(turn('y', -0.42), turn('z', (-60 * Math.PI) / 180)))),
  upright: still(() => hammer(turn('y', -0.62)), { ink: 2.2 }),
  crown: still(() => [
    { body: B.crown, of: GOLD },
    ...[-1, 1].map((k): Part => ({ body: B.ball, m: mul(place(Math.sin(k * 0.63) * 17.6, -5, Math.cos(k * 0.63) * 17.6), size(0.24)), of: suit(BLUE), bare: true })),
    { body: B.ball, m: mul(place(0, -5.5, 18), size(0.3)), of: suit(RED), bare: true },
  ], { ink: 1.7 }),
  smallCrown: still(() => [{ body: B.crown, of: GOLD }], { ink: 2.6 }),
  split: still(() => [
    { body: B.left, m: mul(place(-4, 1), turn('z', -0.1), turn('y', -0.35)), of: ramp('#443c4c', '#5e5668', '#7d7488', '#a49dae', '#e8e3ee') },
    { body: B.right, m: mul(place(4, -1), turn('z', 0.1), turn('y', -0.35)), of: ramp('#9c3a08', '#c9560c', '#ff8a1f', '#ffa448', '#ffd79a') },
  ]),
  die: still(() => [{ body: B.die, m: DIE, of: suit(RED) }], { eye: dieEye }),
  ladle: still(() => [
    { body: B.grip, m: place(-7, -2), of: METAL },
    { body: B.bowl, m: place(-7, -4), of: METAL },
    { body: B.melt, m: place(-7, -4), of: ramp('#f04e12', '#ff7a1a', '#ffa31f', '#ffc13c', '#ffe9a8') },
    { body: B.drop, m: place(-11, 20), of: ramp('#f04e12', '#ff7a1a', '#ffa31f', '#ffc13c', '#fff0b8') },
    { body: B.drop, m: mul(place(1, 17.5), size(0.72)), of: ramp('#f04e12', '#ff7a1a', '#ffa31f', '#ffc13c', '#fff0b8') },
  ], { eye: eyeOn({ x: 0, y: 0, u: 1, tilt: 0.5, far: 460 }) }),
  silver: still(() => [{ body: B.coin, m: place(0, -5), of: METAL }]),
  gold: still(() => [{ body: B.coin, m: place(0, -5), of: GOLD }]),
  time: turned(B.time, DARK, -6),
  ribbon: still(() => [{ body: B.ribbon, m: mul(turn('y', -0.1), place(0, 0, -6)), of: GOLD }], { eye: flat }),
  arrow: turned(B.arrow, CARD, -5.5),
  post: still(() => [{ body: B.post, of: WOODEN }], { eye: flat }),
  hat: still(() => [{ body: B.hat, of: [FELT, suit(RED)] }], { eye: hatEye }),
  hatFront: still(() => [{ body: near(B.hat), of: [FELT, suit(RED)] }], { eye: hatEye }),
  camera: still(() => {
    const m = turn('y', -0.16);
    return [
      { body: B.camera, m: mul(m, place(0, -2)), of: CARD },
      { body: B.belly, m: mul(m, place(0, 17)), of: METAL },
      { body: B.lens, m: mul(m, place(0, -4, 21), FACING, turn('x', Math.PI)), of: ramp('#1f1722', '#332a36', '#463d49', '#6d6470', '#b8b0bc') },
      { body: B.glass, m: mul(m, place(0, -4, 22), FACING, turn('x', Math.PI)), of: suit(BLUE), bare: true },
      { body: B.sheet, m: mul(m, place(38, -14, 16), size(21, 13, 4)), of: ramp('#cf9400', '#fcca13', '#ffdc54', '#ffe98c', '#fff9d8') },
      { body: B.mark, m: mul(m, place(-39, -13, 17), size(0.52), FACING, turn('x', Math.PI)), of: suit(RED) },
    ];
  }, { eye: flat }),
  leaf: still(() => [{ body: B.leaf, m: mul(HINGE, place(-30, 0, 0)), of: ramp('#5a2e12', '#7c4a20', '#96581f', '#b06c30', '#e3ab6b') }], { eye: flat }),
  shut: still(() => [{ body: B.leaf, m: place(0, 0, -3), of: ramp('#5a2e12', '#7c4a20', '#96581f', '#a8642a', '#e3ab6b') }], { eye: flat }),
  lock: still(() => [{ body: B.sheet, m: mul(turn('y', -0.24), place(0, 0, 5), size(36, 28, 12)), of: GOLD }], { eye: flat }),
  bolt: still(() => [{ body: B.mark, m: mul(FACING, turn('x', Math.PI), size(0.66, 1, 0.66)), of: METAL }], { eye: flat }),
  play: still(() => [{ body: B.dial, m: mul(FRONT, FACING, turn('x', Math.PI)), of: suit(RED) }], { eye: flat }),
  dial: still(() => [{ body: B.dial, m: mul(FRONT, FACING, turn('x', Math.PI)), of: CARD }], { eye: flat }),
  button: still(() => [{ body: B.button, of: METAL }]),
  cap: still(() => [{ body: B.cap, of: suit(RED) }]),
  belt: still(() => [{ body: B.belt, of: METAL }], { eye: eyeOn({ x: 0, y: 0, u: 1, tilt: 0.36, far: 4000 }) }),
  pencil: still(() => [
    { body: B.rubber, of: suit(RED) },
    { body: B.shaft, of: GOLD },
    { body: B.pencil, of: SKIN },
  ]),
  film: still(() => [{ body: B.sheet, m: slab(52, 116, 5), of: DARK }], { eye: flat }),
  first: still(() => [{ body: B.sheet, m: mul(place(0, -15, -13), size(42, 30, 26)), of: GOLD }]),
  second: still(() => [{ body: B.sheet, m: mul(place(0, -7.5, -13), size(37, 15, 26)), of: METAL }]),
  third: still(() => [{ body: B.sheet, m: mul(place(0, -4.5, -13), size(37, 9, 26)), of: METAL }]),
} satisfies Record<string, Drawing>;

/** Ways onto the fronts of some of them. */
export const SIDES = {
  mark: side(FRONT, [0, 0, 3.5], [1, 0, 0], [0, 1, 0], flat),
  burst: side(FRONT, [0, 0, 0], [1, 0, 0], [0, 1, 0], flat),
  dial: side(FRONT, [0, 0, 4.5], [1, 0, 0], [0, 1, 0], flat),
  ribbon: side(turn('y', -0.1), [0, 0, 0], [1, 0, 0], [0, 1, 0], flat),
  film: side(FRONT, [0, 0, 2.5], [1, 0, 0], [0, 1, 0], flat),
  leaf: side(HINGE, [-30, 0, 3], [1, 0, 0], [0, 1, 0], flat),
  lens: side(turn('y', -0.16), [0, -4, 24], [1, 0, 0], [0, 1, 0], flat),
  front: side(DIE, [0, 0, 14.5], [1, 0, 0], [0, 1, 0], dieEye),
  right: side(DIE, [14.5, 0, 0], [0, 0, -1], [0, 1, 0], dieEye),
  top: side(DIE, [0, -14.5, 0], [1, 0, 0], [0, 0, 1], dieEye),
} as const;

/* ------------------------------------------------------------ the five faces */

const STEPS: readonly { at: readonly Flat[]; tones: readonly string[]; d: number; bevel: number }[] = [
  { at: [[-16, -15], [16, -15], [16, 15], [-16, 15]], tones: ['#4c4657', '#69627a', '#847d92', '#a39cb0', '#e6e2ee'], d: 17, bevel: 1.2 },
  { at: [[-11.5, -15], [12, -15], [16, -11], [16, 11.5], [12.5, 15], [-12.5, 15], [-16, 11.5], [-16, -10.5]], tones: ['#6e1f16', '#96362a', '#b84d38', '#dc6c4c', '#ffb893'], d: 16, bevel: 2 },
  { at: smooth([[-9, -15.5], [9, -15.5], [16, -9], [16.5, 8], [9.5, 15.5], [-9.5, 15.5], [-16.5, 8], [-16, -9]]), tones: ['#a8430c', '#cf5f14', '#ee7a22', '#ff9a45', '#ffd6a0'], d: 15, bevel: 3 },
  { at: smooth([[0, -16], [11, -13.5], [17, -5], [17.4, 5], [17, 12.5], [14.8, 16.6], [12.6, 13.6], [10.6, 12.2], [0, 15.6], [-11.5, 12.6], [-17, 3.5], [-15.8, -7], [-9.5, -13.8]], 4), tones: ['#b8640a', '#dd8a12', '#f4b02a', '#ffd04e', '#fff3bc'], d: 14, bevel: 3 },
  { at: smooth([[-5, -14.5], [-1.5, -17.5], [1, -22.5], [4.5, -17], [7, -13.8], [14, -9.5], [18.3, -1], [18, 8], [17.6, 15], [15.4, 18.4], [13.2, 15], [11, 13.4], [4, 15.6], [2.6, 19], [0, 21], [-2.6, 19], [-4, 15.4], [-13, 11.5], [-18, 3.5], [-17.6, -5], [-12.5, -11.8]], 4), tones: ['#d98a1e', '#f4b542', '#ffd878', '#fff2c8', '#ffffff'], d: 13, bevel: 3 },
];
const stepEye = eyeOn({ x: 23, y: 25.4, u: 0.98, tilt: 0.26, far: 300 });
const STEP_TURN = turn('y', -0.3);
const steps = STEPS.map(({ at: outline, tones, d, bevel }) => still(() => [{ body: prism(outline, d, bevel), m: mul(STEP_TURN, place(0, 0, -d / 2)), of: ramp(...tones) }], { eye: stepEye, ink: 1.5 }));
export const stepOf = (k: number): Drawing => steps[k - 1]!;
/** The faces were drawn on a square of 48 around 24, 24.5. */
export const STEP_SIDE = `${side(STEP_TURN, [0, 0, 0], [1, 0, 0], [0, 1, 0], stepEye)} translate(-24 -24.500)`;
export const STEP_BODIES = STEPS.map((s) => prism(s.at, s.d, s.bevel));
