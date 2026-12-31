import type { BiomeId } from '../world/plan';
import type { Rgb } from './fx';

/** What a surface can be made of. A picture pack may bring its own picture for every one of them, see stage/pictures.ts. */
export const SLOTS = ['wall', 'floor', 'floor2', 'dressed', 'rock', 'earth', 'bark', 'growth', 'front', 'roof', 'leaves'] as const;
export type Slot = (typeof SLOTS)[number];

/** A picture that is reckoned while a place is loaded: which recipe of stage/recipes.ts, its colours, and one number of its own. */
export interface Drawn {
  recipe: 'blocks' | 'flags' | 'cobble' | 'forest' | 'litter' | 'bark' | 'strata' | 'sand' | 'plaster' | 'steel' | 'deck' | 'rock' | 'snow' | 'flesh' | 'web';
  a: Rgb;
  b: Rgb;
  c: Rgb;
  /** Moss, rust, stones, patches: 0 none, 1 much. */
  k: number;
  /** How deep it is, in metres. */
  deep: number;
}
export interface Skin {
  /** A folder of ready pictures in public/textures/vatra/, or how to draw one. */
  set: string | Drawn;
  tint: Rgb;
  /** The smoothest it may get. */
  gloss: number;
  /** One picture is so wide, in metres. */
  metres: number;
  /** How it is drawn when that folder is not there. Says besides what kind of thing it is, and how deep. Its colours are ready: tint 1. */
  plain?: Drawn;
}
/** What grows. The names are drawn in stage/leaves.ts. */
export interface Flora {
  kind: 'pine' | 'broad' | 'amber' | 'weeds' | 'fungi';
  /** Dark, middle, light. */
  leaf: readonly [Rgb, Rgb, Rgb];
  /** Whether there are trees, and how thick bushes stand at the rims. */
  trees: boolean;
  bushes: number;
  /** Tufts on open ground, for a hundred square metres. */
  tufts: number;
  vines: number;
}
export type AirKind = 'dust' | 'leaf' | 'ember' | 'spore' | 'snow' | 'sand' | 'drop' | 'star';

export interface Look {
  skins: Partial<Record<Slot, Skin>>;
  /** Dressed stone and gold where there are no pictures, and what gold is tinted with. */
  trim: Rgb;
  gold: Rgb;
  /** Soot, damp and ash on the stone, and carved pictures in the walls. */
  stains: number;
  relief: number;
  /** Light from above and from below, and the dark one looks into from above. */
  sky: Rgb;
  earth: Rgb;
  dark: Rgb;
  /** How thick the air is, as a part of what the tier says, and from how many metres on. The second pair is for the eye above. */
  thick: number;
  clear: number;
  /** A layer of fog on the ground: how much, and how high. */
  mist: { hue: Rgb; much: number; high: number };
  /** What is seen between the trees. Without it there is only the dark. */
  heaven: { zenith: Rgb; horizon: Rgb; nadir: Rgb; clouds: number; cloud: Rgb; stars: number } | null;
  /** The sun or the moon: where it stands (radians), its light, and how large it is in the sky, 0 for hidden behind clouds. */
  sun: { yaw: number; up: number; hue: Rgb; disc: number } | null;
  /** What lies on everything that looks up: snow, moss, sand. */
  cover: { hue: Rgb; much: number };
  flora: Flora | null;
  water: { hue: Rgb; clear: number };
  /** What glows in it by itself: crystals, caps, seams. And a second colour that comes now and then. */
  glow: Rgb;
  glow2: Rgb;
  /** At the bottom of a deep pit. */
  chasm: Rgb;
  air: { kind: AirKind; much: number; hue: Rgb };
  wind: number;
  /** The light everybody carries, 1 in the dark of a hall. */
  carried: number;
  /** Metres that vaults over rooms are drawn higher than they are. */
  lift: number;
  /** The last touch: colours are multiplied by gain, and the dark is lifted. */
  gain: Rgb;
  lifted: Rgb;
  colour: number;
  /** Splinters of its stone. */
  rock: Rgb;
}

const times = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const skin = (set: string | Drawn, tint: Rgb = [1, 1, 1], gloss = 0.42, metres = 4): Skin => ({ set, tint, gloss, metres });
/** Scans many lands share, listed in art/assetManifest.ts. */
const scan = (set: string, plain: Drawn, tint: Rgb = [1, 1, 1], gloss = 0.42, metres = 3): Skin => ({ set, tint, gloss, metres, plain });
const drawn = (recipe: Drawn['recipe'], a: Rgb, b: Rgb, c: Rgb, k = 0, deep = 0.05): Drawn => ({ recipe, a, b, c, k, deep });
/** A hall as it has always been: no sky, no wind, only lamps. */
const HALL = {
  heaven: null, sun: null, cover: { hue: [0, 0, 0], much: 0 }, flora: null, thick: 1, clear: 4, mist: { hue: [0, 0, 0], much: 0, high: 1 }, wind: 0, carried: 1, lift: 0, gain: [1, 1, 1], lifted: [0, 0, 0], colour: 1, stains: 1,
  water: { hue: [0.02, 0.035, 0.04], clear: 0.62 }, glow: [1, 0.5, 0.18], glow2: [1, 0.5, 0.18], chasm: [0.004, 0.005, 0.007],
} as const satisfies Partial<Look>;
const deg = Math.PI / 180;

const CRYPT: Rgb = [0.9, 0.99, 1.13];
const CATA: Rgb = [1, 0.97, 0.94];
const NAVE: Rgb = [1, 0.94, 1];

export const LOOKS: Readonly<Record<BiomeId, Look>> = {
  /* ------------------------------------------------------------ halls */
  /** Cold slate. The sanctuary is built of it, too. */
  crypts: {
    ...HALL,
    skins: { wall: skin('slate-wall', CRYPT), floor: skin('slate-floor', times(CRYPT, 0.84)), dressed: skin('trim-slate', CRYPT), rock: scan('worn-stone', drawn('rock', [0.07, 0.075, 0.08], [0.16, 0.17, 0.175], [0.05, 0.06, 0.05], 0.3, 0.14), [0.4, 0.45, 0.53], 0.42, 5), earth: scan('cave-earth', drawn('forest', [0.05, 0.052, 0.056], [0.12, 0.124, 0.13], [0.04, 0.05, 0.03], 0.2, 0.06), times(CRYPT, 0.8), 0.42, 3) },
    stains: 0.55, relief: 1.1, trim: [0.115, 0.122, 0.128], gold: [0.62, 0.42, 0.18], sky: [0.13, 0.144, 0.168], earth: [0.05, 0.048, 0.048], dark: [0.0045, 0.006, 0.009],
    air: { kind: 'dust', much: 0.4, hue: [0.5, 0.55, 0.62] }, rock: [0.13, 0.14, 0.15],
  },
  /** Basalt over lava. */
  catacombs: {
    ...HALL,
    skins: { wall: skin('basalt-wall', times(CATA, 1.6), 0.4), floor: skin('basalt-floor', times(CATA, 1.6), 0.42), dressed: skin('trim-basalt', times(CATA, 1.7), 0.4), rock: scan('basalt-cliff', drawn('rock', [0.07, 0.075, 0.08], [0.16, 0.17, 0.175], [0.05, 0.06, 0.05], 0.3, 0.14), [0.92, 0.8, 0.72], 0.4, 4), earth: scan('gravel', drawn('forest', [0.05, 0.052, 0.056], [0.12, 0.124, 0.13], [0.04, 0.05, 0.03], 0.2, 0.06), [0.44, 0.37, 0.33], 0.42, 2.6) },
    stains: 0.34, relief: 0.62, trim: [0.1, 0.088, 0.08], gold: [0.6, 0.36, 0.16], sky: [0.211, 0.178, 0.169], earth: [0.105, 0.059, 0.038], dark: [0.009, 0.005, 0.0035],
    air: { kind: 'ember', much: 0.5, hue: [1, 0.34, 0.08] }, rock: [0.11, 0.1, 0.09],
  },
  /** Black glass and gold, twice as high as anything else. */
  nave: {
    ...HALL,
    skins: { wall: skin('obsidian-wall', times(NAVE, 1.9), 0.24), floor: skin('obsidian-floor', times(NAVE, 0.86), 0.3), dressed: skin('trim-obsidian', times(NAVE, 2.3), 0.24), rock: scan('cave-rock', drawn('rock', [0.07, 0.075, 0.08], [0.16, 0.17, 0.175], [0.05, 0.06, 0.05], 0.3, 0.14), [0.26, 0.232, 0.208], 0.3, 4), earth: scan('gravel', drawn('forest', [0.05, 0.052, 0.056], [0.12, 0.124, 0.13], [0.04, 0.05, 0.03], 0.2, 0.06), [0.34, 0.27, 0.3], 0.36, 2.6) },
    stains: 0.26, relief: 0.42, trim: [0.092, 0.08, 0.088], gold: [0.68, 0.4, 0.2], sky: [0.354, 0.346, 0.362], earth: [0.138, 0.105, 0.093], dark: [0.008, 0.0035, 0.005],
    lift: 7, air: { kind: 'dust', much: 0.55, hue: [0.8, 0.5, 0.4] }, rock: [0.08, 0.075, 0.085],
  },
  /** Dark steel, brass, and fire somewhere below. */
  foundry: {
    ...HALL,
    skins: {
      wall: scan('iron-plates', drawn('steel', [0.085, 0.092, 0.105], [0.17, 0.165, 0.16], [0.16, 0.07, 0.03], 0.4, 0.03), [1, 1, 1], 0.34, 3), floor: scan('iron-floor', drawn('deck', [0.075, 0.08, 0.088], [0.19, 0.185, 0.175], [0.14, 0.06, 0.026], 0.35, 0.018), [1, 1, 1], 0.36, 3),
      dressed: skin('trim-basalt', [1, 1, 1.06], 0.4), growth: scan('iron-rust', drawn('steel', [0.1, 0.098, 0.1], [0.2, 0.17, 0.14], [0.22, 0.085, 0.03], 0.55, 0.03), [0.9, 0.92, 0.95], 0.32, 3), rock: scan('basalt-cliff', drawn('rock', [0.07, 0.075, 0.08], [0.16, 0.17, 0.175], [0.05, 0.06, 0.05], 0.3, 0.14), [0.85, 0.76, 0.7], 0.4, 4), earth: scan('gravel', drawn('forest', [0.05, 0.052, 0.056], [0.12, 0.124, 0.13], [0.04, 0.05, 0.03], 0.2, 0.06), [0.4, 0.34, 0.3], 0.42, 2.6),
    },
    stains: 0.4, relief: 0.3, trim: [0.09, 0.09, 0.095], gold: [0.72, 0.45, 0.17], sky: [0.318, 0.292, 0.281], earth: [0.19, 0.11, 0.061], dark: [0.008, 0.0055, 0.0045],
    chasm: [0.6, 0.18, 0.032], air: { kind: 'ember', much: 0.8, hue: [1, 0.42, 0.1] }, rock: [0.12, 0.11, 0.1],
  },
  /* ------------------------------------------------------------ woods */
  /** Night among firs, a cold moon, fog between the trunks. */
  pinewood: {
    ...HALL,
    skins: {
      wall: scan('fieldstone', drawn('blocks', [0.1, 0.108, 0.112], [0.17, 0.18, 0.18], [0.055, 0.082, 0.03], 0.6, 0.07), [1, 1.02, 1.02], 0.42, 3), floor: scan('needles', drawn('forest', [0.066, 0.052, 0.038], [0.17, 0.125, 0.078], [0.05, 0.075, 0.028], 0.55, 0.06), [0.95, 1, 1], 0.55, 2.6), dressed: skin('trim-slate', [0.86, 0.96, 0.98]),
      rock: scan('moss-rock', drawn('rock', [0.085, 0.09, 0.094], [0.19, 0.2, 0.2], [0.06, 0.085, 0.034], 0.45, 0.14), [0.92, 0.98, 1.02], 0.42, 4), bark: scan('bark-pine', drawn('bark', [0.05, 0.04, 0.034], [0.19, 0.15, 0.12], [0.08, 0.1, 0.05], 0.3, 0.09), [1, 1, 1], 0.6, 2.6), leaves: skin('', [1, 1, 1], 0.6),
    },
    stains: 0.3, relief: 0, trim: [0.11, 0.118, 0.12], gold: [0.6, 0.42, 0.2], sky: [0.104, 0.15, 0.205], earth: [0.034, 0.042, 0.038], dark: [0.012, 0.02, 0.029],
    heaven: { zenith: [0.012, 0.022, 0.044], horizon: [0.052, 0.082, 0.112], nadir: [0.02, 0.032, 0.042], clouds: 0.7, cloud: [0.055, 0.08, 0.108], stars: 0.6 }, sun: { yaw: 168 * deg, up: 38 * deg, hue: [0.42, 0.6, 0.86], disc: 0.03 },
    thick: 0.92, clear: 5, mist: { hue: [0.075, 0.112, 0.145], much: 0.55, high: 1.5 }, cover: { hue: [0.042, 0.064, 0.022], much: 0.75 },
    flora: { kind: 'pine', leaf: [[0.009, 0.017, 0.014], [0.022, 0.039, 0.028], [0.05, 0.073, 0.047]], trees: true, bushes: 0.8, tufts: 2.6, vines: 0 },
    water: { hue: [0.012, 0.024, 0.028], clear: 0.55 }, chasm: [0.02, 0.034, 0.046], air: { kind: 'dust', much: 0.5, hue: [0.5, 0.66, 0.8] }, wind: 0.45, carried: 0.62, gain: [0.96, 1, 1.06], lifted: [0, 0.002, 0.006], colour: 0.94, rock: [0.12, 0.13, 0.13],
  },
  /** Wet green shade over stepped ruins. */
  jungle: {
    ...HALL,
    skins: {
      wall: scan('blocks-moss', drawn('blocks', [0.115, 0.112, 0.088], [0.23, 0.218, 0.168], [0.058, 0.1, 0.024], 0.85, 0.09), [1, 1, 1], 0.42, 3.4), floor: scan('jungle-litter', drawn('forest', [0.074, 0.056, 0.036], [0.16, 0.124, 0.07], [0.05, 0.073, 0.028], 0.7, 0.06), [1.05, 1.05, 1], 0.5, 3), floor2: scan('temple-floor', drawn('flags', [0.12, 0.118, 0.092], [0.215, 0.205, 0.158], [0.06, 0.1, 0.028], 0.8, 0.06), [1.05, 1.06, 1], 0.42, 3.2),
      dressed: scan('worn-stone', drawn('rock', [0.14, 0.138, 0.108], [0.24, 0.226, 0.175], [0.06, 0.1, 0.03], 0.5, 0.04), [0.76, 0.78, 0.68], 0.42, 3), rock: scan('moss-rock', drawn('rock', [0.09, 0.092, 0.075], [0.2, 0.196, 0.155], [0.05, 0.095, 0.024], 0.8, 0.14), [1.06, 1.06, 0.95], 0.42, 4), bark: scan('bark-moss', drawn('bark', [0.066, 0.054, 0.038], [0.21, 0.176, 0.128], [0.06, 0.11, 0.03], 0.55, 0.09), [1, 1, 1], 0.6, 2.4), leaves: skin('', [1, 1, 1], 0.5),
    },
    stains: 0.35, relief: 0.9, trim: [0.13, 0.13, 0.1], gold: [0.66, 0.46, 0.18], sky: [0.118, 0.152, 0.112], earth: [0.04, 0.052, 0.024], dark: [0.022, 0.036, 0.022],
    heaven: { zenith: [0.14, 0.21, 0.18], horizon: [0.2, 0.27, 0.19], nadir: [0.05, 0.08, 0.05], clouds: 0.45, cloud: [0.3, 0.36, 0.28], stars: 0 }, sun: { yaw: 158 * deg, up: 52 * deg, hue: [0.94, 0.86, 0.6], disc: 0 },
    thick: 0.62, clear: 14, mist: { hue: [0.12, 0.175, 0.115], much: 0.26, high: 2.2 }, cover: { hue: [0.045, 0.085, 0.017], much: 0.95 },
    flora: { kind: 'broad', leaf: [[0.012, 0.034, 0.012], [0.038, 0.09, 0.02], [0.115, 0.185, 0.045]], trees: true, bushes: 1.5, tufts: 5, vines: 1 },
    water: { hue: [0.012, 0.028, 0.021], clear: 0.42 }, glow: [0.52, 1, 0.3], chasm: [0.02, 0.036, 0.021], air: { kind: 'spore', much: 0.55, hue: [0.78, 0.92, 0.5] }, wind: 0.35, carried: 0.35, gain: [1, 1.03, 0.95], lifted: [0, 0.003, 0], colour: 0.84, rock: [0.17, 0.17, 0.13],
  },
  /** The last light through amber leaves. They burn well. */
  ashwood: {
    ...HALL,
    skins: {
      wall: scan('rubble', drawn('blocks', [0.13, 0.112, 0.098], [0.24, 0.205, 0.175], [0.13, 0.08, 0.03], 0.35, 0.08), [1.1, 1.1, 1.1], 0.42, 3), floor: scan('amber-leaves', drawn('litter', [0.07, 0.053, 0.042], [0.165, 0.09, 0.044], [0.135, 0.046, 0.03], 0.62, 0.05), [1.1, 1.05, 1], 0.6, 2.6), dressed: skin('trim-basalt', [2, 1.8, 1.62]),
      rock: scan('worn-stone', drawn('rock', [0.105, 0.09, 0.08], [0.225, 0.19, 0.162], [0.15, 0.085, 0.032], 0.3, 0.14), [0.66, 0.6, 0.56], 0.42, 4), bark: scan('bark-grey', drawn('bark', [0.055, 0.045, 0.042], [0.22, 0.19, 0.168], [0.16, 0.1, 0.05], 0.25, 0.09), [1, 1, 1], 0.6, 2.6), leaves: skin('', [1, 1, 1], 0.6),
    },
    stains: 0.3, relief: 0, trim: [0.14, 0.12, 0.1], gold: [0.66, 0.42, 0.18], sky: [0.205, 0.15, 0.128], earth: [0.088, 0.052, 0.03], dark: [0.044, 0.024, 0.016],
    heaven: { zenith: [0.075, 0.072, 0.092], horizon: [0.46, 0.225, 0.095], nadir: [0.12, 0.064, 0.036], clouds: 0.6, cloud: [0.4, 0.18, 0.09], stars: 0 }, sun: { yaw: 172 * deg, up: 21 * deg, hue: [1.24, 0.68, 0.34], disc: 0.045 },
    thick: 0.6, clear: 13, mist: { hue: [0.32, 0.17, 0.085], much: 0.24, high: 1.8 }, cover: { hue: [0.1, 0.054, 0.028], much: 0.7 },
    flora: { kind: 'amber', leaf: [[0.055, 0.017, 0.011], [0.16, 0.058, 0.021], [0.3, 0.142, 0.042]], trees: true, bushes: 0.7, tufts: 3.4, vines: 0 },
    water: { hue: [0.04, 0.026, 0.018], clear: 0.55 }, chasm: [0.05, 0.028, 0.018], air: { kind: 'leaf', much: 1, hue: [0.4, 0.13, 0.03] }, wind: 0.65, carried: 0.35, gain: [1.03, 0.98, 0.93], lifted: [0.003, 0.001, 0.002], colour: 0.84, rock: [0.18, 0.15, 0.13],
  },
  /** Caves in which everything shines a little by itself. */
  fungal: {
    ...HALL,
    skins: {
      wall: scan('cave-rock', drawn('blocks', [0.075, 0.074, 0.088], [0.15, 0.148, 0.168], [0.05, 0.085, 0.085], 0.6, 0.08), [1, 1, 1.04], 0.42, 4), floor: scan('cave-earth', drawn('web', [0.052, 0.045, 0.052], [0.15, 0.165, 0.17], [0.1, 0.09, 0.12], 0.7, 0.06), [1, 1.06, 1.12], 0.42, 3), dressed: skin('trim-slate', [1.2, 1.26, 1.46]),
      rock: scan('cave-rock', drawn('rock', [0.06, 0.058, 0.07], [0.145, 0.145, 0.168], [0.045, 0.09, 0.088], 0.55, 0.18), [0.9, 0.92, 1], 0.36, 5), bark: skin(drawn('flesh', [0.19, 0.17, 0.165], [0.33, 0.3, 0.275], [0.16, 0.09, 0.15], 0.4, 0.04), [1, 1, 1], 0.42, 2.4), growth: skin(drawn('flesh', [0.12, 0.062, 0.1], [0.26, 0.21, 0.23], [0.07, 0.13, 0.14], 0.7, 0.05), [1, 1, 1], 0.34, 3), leaves: skin('', [1, 1, 1], 0.5),
    },
    stains: 0.3, relief: 0, trim: [0.1, 0.1, 0.115], gold: [0.56, 0.44, 0.24], sky: [0.144, 0.215, 0.269], earth: [0.068, 0.11, 0.128], dark: [0.0075, 0.012, 0.018],
    thick: 0.82, clear: 5, mist: { hue: [0.03, 0.064, 0.075], much: 0.5, high: 1.3 }, cover: { hue: [0.04, 0.058, 0.05], much: 0.3 },
    flora: { kind: 'fungi', leaf: [[0.05, 0.036, 0.062], [0.15, 0.13, 0.16], [0.24, 0.36, 0.36]], trees: false, bushes: 1.1, tufts: 6, vines: 0.35 },
    water: { hue: [0.008, 0.032, 0.036], clear: 0.5 }, glow: [0.12, 0.9, 0.78], glow2: [0.56, 0.3, 1], chasm: [0.012, 0.06, 0.064], air: { kind: 'spore', much: 0.9, hue: [0.26, 0.92, 0.82] }, wind: 0.12, carried: 0.75, gain: [0.98, 1, 1.03], lifted: [0.001, 0.002, 0.004], colour: 0.98, rock: [0.11, 0.11, 0.13],
  },
  /* ------------------------------------------------------------ cities */
  /** Bleached plaster and worn cobble, the sun already low. */
  citadel: {
    ...HALL,
    skins: {
      wall: scan('sandstone', drawn('blocks', [0.2, 0.166, 0.122], [0.36, 0.305, 0.225], [0.15, 0.13, 0.07], 0.18, 0.06), [1, 1, 1], 0.42, 3.6), floor: scan('cobbles', drawn('cobble', [0.1, 0.084, 0.063], [0.235, 0.2, 0.15], [0.17, 0.145, 0.105], 0.4, 0.055), [1.05, 1.05, 1.05], 0.42, 3), dressed: scan('worn-stone', drawn('rock', [0.25, 0.212, 0.156], [0.37, 0.315, 0.235], [0.2, 0.17, 0.12], 0.25, 0.025), [1.2, 1.08, 0.92], 0.42, 3),
      rock: scan('worn-stone', drawn('rock', [0.17, 0.14, 0.1], [0.31, 0.26, 0.19], [0.14, 0.12, 0.07], 0.25, 0.12), [0.92, 0.82, 0.68], 0.42, 4), earth: scan('needles', drawn('forest', [0.075, 0.055, 0.032], [0.15, 0.118, 0.07], [0.1, 0.095, 0.035], 0.4, 0.05), [1.2, 1, 0.78], 0.3, 2.8), front: scan('plaster-brick', drawn('plaster', [0.38, 0.315, 0.225], [0.2, 0.158, 0.112], [0.27, 0.205, 0.135], 0.5, 0.045), [0.55, 0.54, 0.52], 0.6, 3.2), roof: scan('roof-clay', drawn('flags', [0.21, 0.158, 0.108], [0.33, 0.255, 0.175], [0.2, 0.17, 0.11], 0.35, 0.04), [1, 1, 1], 0.5, 4), leaves: skin('', [1, 1, 1], 0.6),
    },
    stains: 0.4, relief: 0.95, trim: [0.28, 0.24, 0.18], gold: [0.66, 0.46, 0.2], sky: [0.142, 0.146, 0.158], earth: [0.078, 0.058, 0.036], dark: [0.05, 0.036, 0.025],
    heaven: { zenith: [0.13, 0.175, 0.24], horizon: [0.5, 0.35, 0.2], nadir: [0.2, 0.14, 0.085], clouds: 0.35, cloud: [0.52, 0.36, 0.22], stars: 0 }, sun: { yaw: 152 * deg, up: 27 * deg, hue: [1.14, 0.77, 0.46], disc: 0.045 },
    thick: 0.5, clear: 12, mist: { hue: [0.36, 0.25, 0.15], much: 0.12, high: 2.5 }, cover: { hue: [0.24, 0.19, 0.12], much: 0.3 },
    flora: { kind: 'weeds', leaf: [[0.04, 0.045, 0.016], [0.105, 0.105, 0.036], [0.2, 0.175, 0.07]], trees: false, bushes: 0.35, tufts: 2, vines: 0.5 },
    water: { hue: [0.04, 0.05, 0.045], clear: 0.6 }, chasm: [0.045, 0.033, 0.022], air: { kind: 'dust', much: 0.6, hue: [0.9, 0.68, 0.42] }, wind: 0.3, carried: 0.25, gain: [1.02, 1, 0.95], lifted: [0.003, 0.002, 0.001], colour: 0.82, rock: [0.26, 0.22, 0.16],
  },
  /** A pale city up to its knees in still water, at dusk. */
  canals: {
    ...HALL,
    skins: {
      wall: scan('ashlar', drawn('blocks', [0.14, 0.15, 0.155], [0.275, 0.285, 0.28], [0.065, 0.088, 0.055], 0.5, 0.07), [1, 1, 1], 0.42, 3), floor: scan('flagstones', drawn('flags', [0.115, 0.125, 0.13], [0.255, 0.265, 0.262], [0.055, 0.082, 0.06], 0.5, 0.045), [1, 1, 1], 0.34, 3), dressed: scan('worn-stone', drawn('rock', [0.2, 0.21, 0.212], [0.31, 0.318, 0.31], [0.09, 0.115, 0.08], 0.35, 0.025), [0.98, 1.08, 1.22], 0.42, 3),
      rock: scan('worn-stone', drawn('rock', [0.12, 0.13, 0.135], [0.25, 0.26, 0.258], [0.055, 0.08, 0.05], 0.5, 0.12), [0.72, 0.8, 0.92], 0.42, 4), earth: scan('jungle-litter', drawn('forest', [0.034, 0.036, 0.03], [0.085, 0.088, 0.075], [0.045, 0.062, 0.034], 0.45, 0.05), [0.82, 0.9, 1], 0.4, 2.6), front: scan('plaster-damp', drawn('plaster', [0.265, 0.268, 0.258], [0.135, 0.138, 0.138], [0.15, 0.165, 0.145], 0.65, 0.045), [1.12, 1.12, 1.12], 0.5, 3.4), roof: scan('shingles', drawn('flags', [0.11, 0.115, 0.125], [0.205, 0.21, 0.218], [0.06, 0.082, 0.056], 0.5, 0.04), [1.05, 1.05, 1.05], 0.42, 4), leaves: skin('', [1, 1, 1], 0.5),
    },
    stains: 0.6, relief: 0.95, trim: [0.22, 0.23, 0.23], gold: [0.56, 0.44, 0.24], sky: [0.108, 0.122, 0.165], earth: [0.042, 0.048, 0.056], dark: [0.02, 0.026, 0.038],
    heaven: { zenith: [0.052, 0.07, 0.125], horizon: [0.285, 0.2, 0.19], nadir: [0.07, 0.075, 0.09], clouds: 0.65, cloud: [0.22, 0.165, 0.18], stars: 0.12 }, sun: { yaw: 170 * deg, up: 17 * deg, hue: [0.72, 0.46, 0.38], disc: 0.04 },
    thick: 0.58, clear: 12, mist: { hue: [0.13, 0.145, 0.175], much: 0.3, high: 1.2 }, cover: { hue: [0.05, 0.07, 0.04], much: 0.35 },
    flora: { kind: 'weeds', leaf: [[0.016, 0.03, 0.02], [0.045, 0.072, 0.04], [0.1, 0.135, 0.075]], trees: false, bushes: 0.35, tufts: 1.2, vines: 0.8 },
    water: { hue: [0.016, 0.034, 0.042], clear: 0.5 }, chasm: [0.02, 0.03, 0.036], air: { kind: 'drop', much: 0.45, hue: [0.5, 0.58, 0.7] }, wind: 0.18, carried: 0.42, gain: [0.98, 1, 1.05], lifted: [0.001, 0.002, 0.005], colour: 0.9, rock: [0.2, 0.21, 0.21],
  },
  /** Slate that hangs among the stars. */
  astral: {
    ...HALL,
    skins: { wall: skin('slate-wall', [0.9, 0.93, 1.08], 0.34), floor: skin('slate-floor', [0.8, 0.83, 0.96], 0.34), dressed: skin('trim-slate', [0.4, 0.41, 0.46], 0.34), rock: scan('cave-rock', drawn('rock', [0.07, 0.075, 0.08], [0.16, 0.17, 0.175], [0.05, 0.06, 0.05], 0.3, 0.14), [0.9, 0.92, 1.12], 0.34, 4), earth: scan('gravel', drawn('forest', [0.05, 0.052, 0.056], [0.12, 0.124, 0.13], [0.04, 0.05, 0.03], 0.2, 0.06), [0.5, 0.5, 0.62], 0.4, 2.6) },
    stains: 0.3, relief: 0.8, trim: [0.115, 0.12, 0.15], gold: [0.66, 0.5, 0.26], sky: [0.082, 0.094, 0.13], earth: [0.042, 0.034, 0.066], dark: [0.0035, 0.003, 0.0085],
    heaven: { zenith: [0.004, 0.005, 0.013], horizon: [0.018, 0.018, 0.038], nadir: [0.007, 0.006, 0.015], clouds: 0, cloud: [0.11, 0.055, 0.17], stars: 2.2 }, sun: { yaw: 163 * deg, up: 40 * deg, hue: [0.52, 0.58, 0.78], disc: 0.018 },
    thick: 0.3, clear: 16, cover: { hue: [0, 0, 0], much: 0 }, mist: { hue: [0.03, 0.02, 0.06], much: 0, high: 1 },
    water: { hue: [0.01, 0.01, 0.03], clear: 0.5 }, glow: [0.42, 0.55, 1], glow2: [0.72, 0.4, 1], chasm: [0, 0, 0], air: { kind: 'star', much: 0.7, hue: [0.6, 0.68, 1] }, wind: 0, carried: 0.75, gain: [0.98, 0.98, 1.05], lifted: [0.001, 0.0005, 0.004], colour: 1, rock: [0.12, 0.125, 0.16],
  },
  /* ------------------------------------------------------------ wilds */
  /** Black sand under a grey storm. */
  coast: {
    ...HALL,
    skins: {
      wall: skin('basalt-wall', [2.45, 2.55, 2.7], 0.36), floor: scan('black-sand', drawn('sand', [0.052, 0.054, 0.058], [0.112, 0.114, 0.118], [0.17, 0.172, 0.172], 0.55, 0.035), [1, 1, 1], 0.3, 3), dressed: skin('trim-basalt', [2.35, 2.45, 2.6], 0.36),
      rock: scan('basalt-cliff', drawn('rock', [0.058, 0.062, 0.067], [0.155, 0.162, 0.168], [0.075, 0.088, 0.064], 0.3, 0.2), [1, 1, 1], 0.32, 4), growth: skin('basalt-wall', [1.2, 1.26, 1.34], 0.34), leaves: skin('', [1, 1, 1], 0.6),
    },
    stains: 0.35, relief: 0, trim: [0.12, 0.125, 0.13], gold: [0.56, 0.44, 0.26], sky: [0.182, 0.202, 0.223], earth: [0.062, 0.07, 0.075], dark: [0.036, 0.044, 0.052],
    heaven: { zenith: [0.082, 0.096, 0.112], horizon: [0.205, 0.225, 0.238], nadir: [0.07, 0.085, 0.094], clouds: 1.2, cloud: [0.046, 0.054, 0.066], stars: 0 }, sun: { yaw: 160 * deg, up: 44 * deg, hue: [0.4, 0.45, 0.5], disc: 0 },
    thick: 0.56, clear: 15, mist: { hue: [0.17, 0.19, 0.2], much: 0.14, high: 2.2 }, cover: { hue: [0.045, 0.047, 0.05], much: 0.45 },
    flora: { kind: 'weeds', leaf: [[0.04, 0.042, 0.03], [0.1, 0.1, 0.066], [0.17, 0.16, 0.11]], trees: false, bushes: 0.3, tufts: 1.6, vines: 0 },
    water: { hue: [0.014, 0.034, 0.038], clear: 0.46 }, chasm: [0.02, 0.03, 0.034], air: { kind: 'drop', much: 1, hue: [0.62, 0.68, 0.74] }, wind: 0.8, carried: 0.4, gain: [0.9, 0.99, 1.07], lifted: [0.002, 0.003, 0.004], colour: 0.84, rock: [0.11, 0.115, 0.12],
  },
  /** Terracotta walls and a late sun. */
  dunes: {
    ...HALL,
    skins: {
      wall: scan('redstone', drawn('blocks', [0.2, 0.102, 0.056], [0.345, 0.188, 0.105], [0.27, 0.15, 0.08], 0.3, 0.07), [1.15, 1.15, 1.15], 0.42, 3.4), floor: scan('dune-sand', drawn('sand', [0.175, 0.115, 0.072], [0.265, 0.178, 0.112], [0.27, 0.16, 0.092], 0.25, 0.05), [1.2, 1.2, 1.2], 0.6, 2.4), dressed: scan('worn-stone', drawn('strata', [0.21, 0.112, 0.064], [0.36, 0.205, 0.12], [0.29, 0.15, 0.078], 0.2, 0.03), [1.1, 0.66, 0.44], 0.42, 3),
      rock: scan('layered-rock', drawn('strata', [0.165, 0.074, 0.038], [0.34, 0.168, 0.086], [0.4, 0.235, 0.13], 0.6, 0.2), [1.2, 1.15, 1.1], 0.55, 5), growth: scan('worn-stone', drawn('strata', [0.21, 0.116, 0.066], [0.35, 0.205, 0.12], [0.27, 0.14, 0.074], 0.25, 0.035), [1.1, 0.68, 0.46], 0.42, 3), leaves: skin('', [1, 1, 1], 0.7),
    },
    stains: 0.2, relief: 0.8, trim: [0.28, 0.16, 0.09], gold: [0.7, 0.46, 0.18], sky: [0.15, 0.128, 0.128], earth: [0.095, 0.052, 0.027], dark: [0.056, 0.032, 0.02],
    heaven: { zenith: [0.115, 0.13, 0.175], horizon: [0.56, 0.31, 0.15], nadir: [0.24, 0.13, 0.066], clouds: 0.25, cloud: [0.5, 0.26, 0.14], stars: 0 }, sun: { yaw: 166 * deg, up: 23 * deg, hue: [1.18, 0.7, 0.38], disc: 0.05 },
    thick: 0.55, clear: 11, mist: { hue: [0.42, 0.235, 0.12], much: 0.16, high: 1.6 }, cover: { hue: [0.25, 0.165, 0.102], much: 0.85 },
    flora: { kind: 'weeds', leaf: [[0.075, 0.05, 0.022], [0.175, 0.125, 0.056], [0.29, 0.22, 0.105]], trees: false, bushes: 0.4, tufts: 1.4, vines: 0 },
    water: { hue: [0.03, 0.05, 0.045], clear: 0.6 }, chasm: [0.045, 0.024, 0.014], air: { kind: 'sand', much: 0.7, hue: [0.62, 0.4, 0.22] }, wind: 0.5, carried: 0.22, gain: [1.03, 0.99, 0.93], lifted: [0.003, 0.001, 0.001], colour: 0.83, rock: [0.28, 0.15, 0.08],
  },
  /** Blue ice under a pale day. */
  glacier: {
    ...HALL,
    skins: {
      wall: skin('ice', [0.6, 0.72, 0.84], 0.24), floor: scan('snow', drawn('snow', [0.33, 0.375, 0.43], [0.2, 0.25, 0.315], [0.1, 0.17, 0.225], 0.35, 0.07), [0.95, 0.95, 0.96], 0.44, 4), dressed: skin('trim-slate', [1.15, 1.3, 1.5]),
      rock: skin('deep-ice', [1.6, 2, 2.4], 0.2, 6), growth: skin('deep-ice', [2, 2.5, 3], 0.16, 3), leaves: skin('', [1, 1, 1], 0.6),
    },
    stains: 0.2, relief: 0.8, trim: [0.13, 0.145, 0.165], gold: [0.56, 0.48, 0.32], sky: [0.165, 0.198, 0.245], earth: [0.085, 0.108, 0.138], dark: [0.05, 0.066, 0.086],
    heaven: { zenith: [0.13, 0.182, 0.265], horizon: [0.375, 0.415, 0.455], nadir: [0.17, 0.21, 0.255], clouds: 0.7, cloud: [0.3, 0.34, 0.395], stars: 0 }, sun: { yaw: 155 * deg, up: 27 * deg, hue: [0.66, 0.64, 0.6], disc: 0.03 },
    thick: 0.72, clear: 9, mist: { hue: [0.3, 0.345, 0.4], much: 0.3, high: 1.6 }, cover: { hue: [0.31, 0.355, 0.41], much: 1 },
    flora: null, water: { hue: [0.02, 0.055, 0.075], clear: 0.55 }, glow: [0.34, 0.78, 1], glow2: [0.5, 0.72, 1], chasm: [0.03, 0.082, 0.12], air: { kind: 'snow', much: 1, hue: [0.62, 0.69, 0.78] }, wind: 0.6, carried: 0.3, gain: [0.97, 1, 1.04], lifted: [0.002, 0.003, 0.005], colour: 0.92, rock: [0.34, 0.42, 0.5],
  },
};

/** Where the light comes from, as a way of length one. */
export function sunWay(l: Look): Rgb {
  if (!l.sun) return [0, 1, 0];
  const { yaw, up } = l.sun;
  return [Math.cos(yaw) * Math.cos(up), Math.sin(up), Math.sin(yaw) * Math.cos(up)];
}
