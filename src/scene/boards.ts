import type { Form } from './outline';
import type { ThemeId } from './palette';
import type { ArtId, SetId } from './synth';

/** What every table is built from. Colours that follow the game stay in palette.ts; this is wood, metal, stone and light. */

/** A surface: which material, how many table units one picture covers, and how it is finished. */
export interface Finish {
  set: SetId;
  tile: number;
  /** Multiplies the picture. Above white it lightens a dark one. */
  tint: string;
  gain?: number;
  bump?: number;
  /** Added to the roughness of the picture: below 0 is polished, above 0 is matte. */
  rough?: number;
  /** Clear lacquer on top, where the preset has it. */
  coat?: number;
  /** Strength of the room reflected in it. Players look down at the table, so on the top a strong one lies like milk. */
  env?: number;
}

/** A light panel in the studio around the table: colour, power, size and direction. */
export type Panel = readonly [color: string, power: number, wide: number, high: number, at: readonly [number, number, number]];

/** What is drawn into the playing surface. Each has its own block in tabletop.ts. */
export type TopArt = 'sun' | 'grid' | 'diamond' | 'ice' | 'facet' | 'forge' | 'blossom' | 'circuit' | 'rune' | 'glass' | 'desk' | 'plaid' | 'rings' | 'planks' | 'rug' | 'sheet';
export type PropKind = 'sconces' | 'pylons' | 'signs' | 'crystals' | 'lanterns' | 'candles' | 'holograms' | 'planet' | 'lamp' | 'grove' | 'campfire' | 'afloat' | 'clouds' | 'brushwork';

export interface Board {
  art: TopArt;
  /** Its shape, see outline.ts. An oval where nothing is said. */
  form?: Form;
  top: Finish & {
    /** How much of the colour in play soaks into the surface. */
    dye: number;
    /** Sharpness of what is reflected: 0 is cloth, 1 is glass. */
    gloss: number;
  };
  /** A second surface laid into the middle. */
  mat?: Finish;
  rail: Finish & { shape: 'bolster' | 'bevel' | 'slab' | 'hem' | 'bark'; wide: number; high: number };
  /** `rope` is laid rope instead of metal: a bead of it along the edge, and lashings where others have brackets, see rope.ts. */
  trim: { color: string; rough: number; set?: SetId; rope?: boolean };
  /** A strip of light set into the rail. */
  neon?: number;
  brackets: number;
  studs?: boolean;
  /** `wet` lies in the rain: it brings puddles, and the rain itself. `grass` grows, see meadow.ts, and `lake` is water, see lake.ts. `alley` is a street of its own, see alley.ts, and `scroll` a painting, see inkwash.ts. `shallows` are stones with clear water on them, see shallows.ts, and `snow` lies on them in snow.ts. */
  floor: (Finish & { drop: number; art?: 'grid' | 'wet' | 'grass' | 'lake' | 'alley' | 'scroll' | 'shallows' | 'snow' }) | null;
  /** What drifts over the floor around the table, see smoke.ts: its shade, its crests, and how much of the floor it hides. */
  smoke?: { dark: string; light: string; thick: number };
  /** The air far away. */
  fog: string;
  /** The lit air behind the table, where the floor fades away: the picture never ends in black. */
  haze: string;
  room: { sky: 'studio' | 'sunset'; tint: string; power: number; panels: readonly Panel[] };
  /** Colour from above and from below. */
  sky: readonly [string, string, number];
  props: PropKind;
  /** What catches the edges of the player's own cards from the left and the right, where the panels of the room do not say it well. */
  rims?: readonly [string, string];
}

const KEY: Panel = ['#fff1dc', 9, 7, 3, [-5, 8, 3]];

export const BOARD: Record<ThemeId, Board> = {
  arena: {
    art: 'sun',
    top: { set: 'baize', tile: 2.6, tint: '#ffffff', gain: 1.75, bump: 1.4, rough: 0.05, dye: 1, gloss: 0.1, env: 0.35 },
    rail: { shape: 'bolster', wide: 0.62, high: 0.24, set: 'leather', tile: 1.7, tint: '#6d3230', gain: 3, bump: 1.3, rough: -0.12, coat: 0.35, env: 1 },
    trim: { color: '#ffcf7a', rough: 0.2 },
    brackets: 12,
    studs: true,
    floor: { set: 'timber', tile: 5, tint: '#8a4a3c', gain: 1.4, drop: 2.6, rough: -0.2, env: 0.5 },
    fog: '#0c0304',
    haze: '#4a2016',
    room: { sky: 'studio', tint: '#ffe9d2', power: 1, panels: [KEY, ['#ffb27a', 6, 3, 9, [9, 3, -2]], ['#ff6a4a', 3, 9, 2, [0, 4, -9]]] },
    sky: ['#ffe9d8', '#3a1410', 0.5],
    props: 'sconces',
  },
  neon: {
    art: 'grid',
    form: 'octagon',
    top: { set: 'carbon', tile: 1.6, tint: '#aebbdc', gain: 1.5, bump: 1, rough: -0.05, coat: 0.7, dye: 0.5, gloss: 0.8, env: 0.45 },
    rail: { shape: 'bevel', wide: 0.56, high: 0.24, set: 'titanium', tile: 1.8, tint: '#7884a4', bump: 1, env: 1.2 },
    trim: { color: '#9fb4d8', rough: 0.22 },
    neon: 1,
    brackets: 16,
    floor: { set: 'leather', tile: 1.9, tint: '#ffffff', drop: 2.6, env: 0.5, art: 'alley' },
    fog: '#02030a',
    haze: '#142452',
    room: { sky: 'studio', tint: '#a8c4ff', power: 0.7, panels: [['#dfe9ff', 8, 8, 2, [-4, 8, 2]], ['#38e1ff', 6, 1.4, 10, [9, 3, 0]], ['#6a4cff', 5, 1.4, 10, [-9, 3, -2]]] },
    sky: ['#9db8ff', '#06081a', 0.4],
    props: 'signs',
  },
  club: {
    art: 'diamond',
    top: { set: 'baize', tile: 2.4, tint: '#ffffff', gain: 1.75, bump: 1.5, rough: 0.05, dye: 1, gloss: 0.06, env: 0.3 },
    rail: { shape: 'bolster', wide: 0.6, high: 0.22, set: 'leather', tile: 1.6, tint: '#7a4a2a', gain: 2.8, bump: 1.4, rough: -0.1, coat: 0.3, env: 1 },
    trim: { color: '#f2cf86', rough: 0.24, set: 'brass' },
    brackets: 8,
    studs: true,
    floor: { set: 'walnut', tile: 5.5, tint: '#8a6a52', drop: 2.6, rough: -0.15, env: 0.5 },
    fog: '#040806',
    haze: '#1c3526',
    room: { sky: 'studio', tint: '#ffe6bf', power: 0.95, panels: [KEY, ['#ffd48a', 6, 3, 8, [9, 4, 0]], ['#7fe0a8', 2, 9, 2, [0, 4, -9]]] },
    sky: ['#fff0d4', '#1a2a1c', 0.5],
    props: 'sconces',
  },
  frost: {
    art: 'ice',
    top: { set: 'baize', tile: 5, tint: '#ffffff', gain: 1.7, bump: 0.25, rough: -0.72, coat: 0.8, dye: 1, gloss: 0.7, env: 0.5 },
    rail: { shape: 'bevel', wide: 0.56, high: 0.24, set: 'titanium', tile: 2, tint: '#e6f0fb', gain: 1.5, bump: 0.8, rough: -0.06, env: 1.3 },
    trim: { color: '#f4f9ff', rough: 0.1 },
    brackets: 12,
    floor: { set: 'flagstone', tile: 5, tint: '#a9c6e4', gain: 1.6, drop: 2.6, rough: -0.2, env: 0.6, art: 'snow' },
    fog: '#0e1a2a',
    haze: '#5a7ea6',
    room: { sky: 'studio', tint: '#d8ebff', power: 1.2, panels: [['#ffffff', 9, 8, 3, [-5, 8, 3]], ['#bfe0ff', 6, 3, 8, [9, 3, 0]], ['#ffffff', 5, 9, 2, [0, 4, -9]]] },
    sky: ['#ffffff', '#5a7898', 0.7],
    props: 'crystals',
  },
  reef: {
    art: 'facet',
    top: { set: 'baize', tile: 5, tint: '#ffffff', gain: 1.6, bump: 0.3, rough: -0.66, coat: 1, dye: 1, gloss: 0.8, env: 0.5 },
    rail: { shape: 'bevel', wide: 0.58, high: 0.24, set: 'brass', tile: 1.6, tint: '#f6d9a0', bump: 0.8, rough: 0.02, env: 1.2 },
    trim: { color: '#ffdf9c', rough: 0.18 },
    brackets: 10,
    floor: { set: 'flagstone', tile: 4.5, tint: '#4f8f92', gain: 1.4, drop: 2.6, rough: -0.3, env: 0.7, art: 'shallows' },
    fog: '#01090c',
    haze: '#0f454c',
    room: { sky: 'studio', tint: '#c4fff0', power: 0.9, panels: [['#e6fff8', 9, 7, 3, [-5, 8, 3]], ['#3fe0d0', 6, 2, 9, [9, 3, 0]], ['#ffd79a', 4, 9, 2, [0, 4, -9]]] },
    sky: ['#d8fff6', '#04282c', 0.5],
    props: 'crystals',
  },
  foundry: {
    art: 'forge',
    form: 'octagon',
    top: { set: 'hull', tile: 3.4, tint: '#a08c80', gain: 0.9, bump: 1.1, rough: 0.12, dye: 0.45, gloss: 0.45, env: 0.5 },
    rail: { shape: 'bevel', wide: 0.62, high: 0.28, set: 'titanium', tile: 1.8, tint: '#77665c', bump: 1.4, rough: 0.05, env: 1 },
    trim: { color: '#e08a4c', rough: 0.3 },
    neon: 0.7,
    brackets: 20,
    studs: true,
    floor: { set: 'hull', tile: 4, tint: '#4c3c34', drop: 2.6, rough: 0.1, env: 0.4 },
    fog: '#080302',
    haze: '#4a2112',
    room: { sky: 'sunset', tint: '#ffb98a', power: 0.7, panels: [['#ffe9d2', 7, 6, 3, [-5, 8, 3]], ['#ff7a2c', 8, 2, 8, [9, 2, -1]], ['#ff5a1c', 6, 9, 2, [0, 2, -9]]] },
    sky: ['#ffd2ac', '#2a0e06', 0.4],
    props: 'pylons',
  },
  sakura: {
    art: 'blossom',
    top: { set: 'cedar', tile: 5.2, tint: '#f2b07c', gain: 0.8, bump: 0.7, rough: -0.24, coat: 1, dye: 0.16, gloss: 0.55, env: 0.34 },
    rail: { shape: 'slab', wide: 0.52, high: 0.2, set: 'cedar', tile: 2.4, tint: '#7c3420', gain: 1, bump: 0.8, rough: -0.25, coat: 1, env: 1 },
    trim: { color: '#ffd28a', rough: 0.2 },
    brackets: 8,
    floor: { set: 'timber', tile: 6, tint: '#a8788a', gain: 1.5, drop: 1.7, rough: -0.12, env: 0.5 },
    smoke: { dark: '#8c2f6a', light: '#ffa4cc', thick: 0.78 },
    fog: '#140a1e',
    haze: '#5c3050',
    room: { sky: 'sunset', tint: '#ffd0c8', power: 0.9, panels: [['#ffe2d2', 8, 7, 3, [-5, 8, 3]], ['#ff9a86', 6, 3, 8, [9, 3, -3]], ['#ffc0a8', 4, 9, 2.4, [0, 4, -9]]] },
    sky: ['#ffdccc', '#2a1428', 0.5],
    props: 'lanterns',
    rims: ['#b896ff', '#ffb08c'],
  },
  arcade: {
    art: 'circuit',
    top: { set: 'carbon', tile: 1.5, tint: '#b8a8e8', gain: 1.4, bump: 1, rough: 0, coat: 0.5, dye: 0.5, gloss: 0.7, env: 0.45 },
    rail: { shape: 'bevel', wide: 0.6, high: 0.26, set: 'titanium', tile: 1.8, tint: '#8a80b0', bump: 1, env: 1.3 },
    trim: { color: '#c0a8ff', rough: 0.2 },
    neon: 1.2,
    brackets: 16,
    floor: { set: 'carbon', tile: 3, tint: '#2a2050', drop: 2.8, rough: -0.1, env: 0.3, art: 'grid' },
    fog: '#0a0220',
    haze: '#38186e',
    room: { sky: 'studio', tint: '#b49cff', power: 0.6, panels: [['#eadcff', 7, 7, 2.4, [-4, 8, 3]], ['#ff3fc4', 8, 1.6, 10, [9, 3, -1]], ['#2fd0ff', 7, 1.6, 10, [-9, 3, -2]]] },
    sky: ['#c8a8ff', '#0e0430', 0.4],
    props: 'holograms',
  },
  tavern: {
    art: 'rune',
    top: { set: 'walnut', tile: 5.6, tint: '#ffe2c4', gain: 1.05, bump: 1, rough: -0.14, coat: 0.65, dye: 0.4, gloss: 0.35, env: 0.42 },
    rail: { shape: 'bevel', wide: 0.6, high: 0.26, set: 'brass', tile: 2.2, tint: '#cdb892', bump: 0.35, rough: 0.02, env: 1.1 },
    trim: { color: '#ffd489', rough: 0.24 },
    brackets: 8,
    studs: true,
    floor: { set: 'flagstone', tile: 4.4, tint: '#c8a890', gain: 1.1, bump: 1.4, drop: 2.6, rough: 0.05, env: 0.4 },
    fog: '#070302',
    haze: '#42230f',
    room: { sky: 'sunset', tint: '#ffdcb8', power: 0.6, panels: [['#ffe3bd', 7, 6, 3, [-5, 8, 3]], ['#ff9a3c', 7, 2, 5, [9, 2, -2]], ['#ff8a30', 5, 6, 2, [-2, 3, -9]]] },
    sky: ['#ffdcae', '#2c1206', 0.42],
    props: 'candles',
  },
  orbital: {
    art: 'glass',
    top: { set: 'hull', tile: 3, tint: '#c4d0e6', bump: 1, rough: -0.06, dye: 0.25, gloss: 0.9, env: 0.8 },
    rail: { shape: 'bevel', wide: 0.6, high: 0.24, set: 'titanium', tile: 2, tint: '#d4e0f2', gain: 1.15, bump: 0.9, rough: -0.06, env: 1.3 },
    trim: { color: '#d8ecff', rough: 0.14 },
    neon: 0.8,
    brackets: 12,
    floor: null,
    fog: '#01020a',
    haze: '#0a1230',
    room: { sky: 'studio', tint: '#b4ccff', power: 0.8, panels: [['#ffffff', 9, 6, 2.6, [-5, 8, 3]], ['#5ab4ff', 6, 2, 9, [9, 1, 0]], ['#3a6cff', 4, 9, 3, [0, -5, -6]]] },
    sky: ['#dcebff', '#16306a', 0.5],
    props: 'planet',
  },
  rain: {
    art: 'desk',
    form: 'square',
    top: { set: 'walnut', tile: 5.6, tint: '#d8c4b4', gain: 0.95, bump: 0.8, rough: -0.02, coat: 0.3, dye: 0.25, gloss: 0.4, env: 0.45 },
    mat: { set: 'felt', tile: 2.2, tint: '#ffffff', gain: 2.2, bump: 1.4, rough: 0.05 },
    rail: { shape: 'slab', wide: 0.6, high: 0.16, set: 'titanium', tile: 3, tint: '#5a6c7c', bump: 0.3, rough: -0.22, coat: 1, env: 1.3 },
    trim: { color: '#c8b49a', rough: 0.3 },
    brackets: 0,
    floor: { set: 'flagstone', tile: 5.2, tint: '#b4bcc8', gain: 1.5, bump: 1.1, drop: 1.85, env: 0.9, art: 'wet' },
    smoke: { dark: '#010203', light: '#10151e', thick: 0.94 },
    fog: '#05080c',
    haze: '#1c2a38',
    room: { sky: 'studio', tint: '#a8c0dc', power: 0.5, panels: [['#ffcf96', 9, 4, 3, [-6, 7, -3]], ['#9cc0e8', 4, 8, 4, [2, 5, -9]], ['#6f93bc', 2.6, 7, 3.4, [-8, 5, -7]], ['#ffb870', 16, 0.7, 2, [-3.4, 6.4, -9]]] },
    sky: ['#cfe0f4', '#141a22', 0.4],
    props: 'lamp',
  },
  /** No table at all: a picnic blanket on the grass of a clearing, in the morning sun. */
  glade: {
    art: 'plaid',
    form: 'square',
    top: { set: 'baize', tile: 1.5, tint: '#ffffff', gain: 1.5, bump: 2.2, rough: 0.2, dye: 0, gloss: 0, env: 0.3 },
    rail: { shape: 'hem', wide: 0.2, high: 0.05, set: 'baize', tile: 1.4, tint: '#ffe9bc', gain: 1.9, bump: 1.6, rough: 0.2, env: 0.3 },
    trim: { color: '#e8d8b0', rough: 0.8 },
    brackets: 0,
    floor: { set: 'felt', tile: 3, tint: '#4a6a28', drop: 0.16, rough: 0.2, env: 0.1, art: 'grass' },
    fog: '#0c1608',
    haze: '#86a868',
    room: { sky: 'studio', tint: '#eaf4d8', power: 1.1, panels: [['#fff2c4', 11, 5, 4, [-6, 8, -2]], ['#b8e0a0', 4, 9, 5, [9, 4, 0]], ['#cfe8ff', 4, 9, 4, [0, 8, 8]]] },
    sky: ['#e6f4ff', '#4c6a2c', 0.8],
    props: 'grove',
    rims: ['#fff0a8', '#a8e078'],
  },
  /** Around the stump of a giant tree, at night, by the fire. */
  camp: {
    art: 'rings',
    form: 'stump',
    top: { set: 'cedar', tile: 6.5, tint: '#ffd9a8', gain: 1.1, bump: 0.25, rough: 0.12, dye: 0.16, gloss: 0.06, env: 0.3 },
    rail: { shape: 'bark', wide: 0.44, high: 0.1, set: 'timber', tile: 2.2, tint: '#7a5a44', gain: 1.1, bump: 2.6, rough: 0.2, env: 0.25 },
    trim: { color: '#c89858', rough: 0.6 },
    brackets: 0,
    floor: { set: 'felt', tile: 3, tint: '#26331c', drop: 1.35, rough: 0.2, env: 0.1, art: 'grass' },
    fog: '#04070c',
    haze: '#16243a',
    room: { sky: 'sunset', tint: '#ffc08a', power: 0.55, panels: [['#ffd2a0', 6, 5, 3, [-5, 6, -1]], ['#ff8a3c', 8, 3, 3, [-7, 2, -5]], ['#7ea4e8', 3, 8, 4, [8, 7, -4]]] },
    sky: ['#9cb4e0', '#2c1a0c', 0.36],
    props: 'campfire',
    rims: ['#ff9440', '#86acf4'],
  },
  /** A raft of planks on a still lake, just before the sun is gone. */
  raft: {
    art: 'planks',
    form: 'square',
    top: { set: 'timber', tile: 4.2, tint: '#ffd8b0', gain: 1.6, bump: 1.4, rough: 0.05, dye: 0.4, gloss: 0.12, env: 0.35 },
    rail: { shape: 'bolster', wide: 0.5, high: 0.2, set: 'cedar', tile: 2.6, tint: '#a8785a', gain: 1.2, bump: 1.6, rough: 0.1, env: 0.4 },
    trim: { color: '#e4c896', rough: 0.9, set: 'baize', rope: true },
    brackets: 16,
    floor: { set: 'felt', tile: 3, tint: '#1c4448', drop: 0.55, rough: 0.2, env: 0.1, art: 'lake' },
    fog: '#0c1a24',
    haze: '#c87a5c',
    room: { sky: 'sunset', tint: '#ffd2b0', power: 0.9, panels: [['#ffe0b8', 8, 6, 3, [-5, 7, 1]], ['#ff9a58', 8, 9, 2.4, [-1, 2.4, -9]], ['#8c7ad8', 4, 7, 4, [9, 5, 2]]] },
    sky: ['#ffd8c4', '#1c3a44', 0.55],
    props: 'afloat',
    rims: ['#ffb070', '#9c8cf0'],
  },
  /** Up in the night on a flying carpet, clouds and the lights of a city far below. */
  carpet: {
    art: 'rug',
    form: 'square',
    top: { set: 'baize', tile: 1.7, tint: '#ffffff', gain: 1.6, bump: 2, rough: 0.2, dye: 0, gloss: 0, env: 0.3 },
    rail: { shape: 'hem', wide: 0.26, high: 0.07, set: 'brass', tile: 0.7, tint: '#ffd890', gain: 1, bump: 1.6, rough: 0.12, env: 1 },
    trim: { color: '#ffd27c', rough: 0.3 },
    brackets: 0,
    floor: null,
    fog: '#060818',
    haze: '#2a3468',
    room: { sky: 'studio', tint: '#c4c8ff', power: 0.8, panels: [['#f0ecff', 9, 5, 4, [-5, 8, -1]], ['#8c9cff', 5, 3, 9, [9, 3, 0]], ['#ffc47c', 4, 9, 2, [0, -4, -8]]] },
    sky: ['#e0e0ff', '#2c2c68', 0.55],
    props: 'clouds',
    rims: ['#c0c8ff', '#ffc888'],
  },
  ink: {
    art: 'sheet',
    form: 'square',
    top: { set: 'baize', tile: 2.2, tint: '#ffffff', gain: 1.7, bump: 0.4, rough: 0.2, dye: 0, gloss: 0.2, env: 0.25 },
    rail: { shape: 'slab', wide: 0.42, high: 0.16, set: 'leather', tile: 3, tint: '#7c8090', gain: 0.5, bump: 0.12, rough: -0.3, coat: 1, env: 0.55 },
    trim: { color: '#3a3835', rough: 0.5 },
    brackets: 0,
    floor: { set: 'baize', tile: 4, tint: '#ffffff', drop: 2.6, env: 0.2, art: 'scroll' },
    // Mist, not darkness: the walls of the pixel world end in it.
    fog: '#7d786e',
    haze: '#8a867c',
    room: { sky: 'studio', tint: '#f4efe4', power: 0.9, panels: [['#fff8ea', 9, 8, 5, [-4, 9, 2]], ['#d8dce4', 4, 3, 8, [9, 4, 0]], ['#e4e0d8', 3, 9, 2, [0, 4, -9]]] },
    sky: ['#fbf6ea', '#6a675f', 0.6],
    props: 'brushwork',
    rims: ['#fff4e0', '#cfd8e6'],
  },
};

export const setsOf = (b: Board): SetId[] => [...new Set([b.top.set, b.mat?.set, b.rail.set, b.trim.set, b.floor?.set, ...(b.props === 'candles' ? (['brass'] as const) : [])].filter((s): s is SetId => !!s))];

const PICTURES: Partial<Record<TopArt | PropKind, readonly ArtId[]>> = { rune: ['rune'], circuit: ['circuit'], blossom: ['petal'], planet: ['planet', 'nebula'] };
/** Pictures only this table needs. */
export const picturesOf = (b: Board): ArtId[] => [...new Set([...(PICTURES[b.art] ?? []), ...(PICTURES[b.props] ?? []), ...(b.floor?.art === 'wet' ? (['ripple'] as const) : [])])];
/** Pictures every table needs. */
export const SHARED: readonly ArtId[] = ['spark', 'shock'];
