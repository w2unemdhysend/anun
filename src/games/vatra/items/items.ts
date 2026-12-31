
/**
 * Small things out of chests, printers and shops. Everybody in the party has them for the rest of the run, and any number
 * of the same one adds up. `straight`: every further one is worth as much as the first. `bends`: every further one is
 * worth a little less, so that a chance never becomes a certainty and nobody stops time.
 */
export const GRADES = ['iron', 'silver', 'gold', 'ember'] as const;
export type Grade = (typeof GRADES)[number];
export type Theme = 'harm' | 'motion' | 'guard' | 'element' | 'kill' | 'wall' | 'height' | 'gadget';

export const ITEM_IDS = [
  // The eight that were here first.
  'whetstone', 'spurs', 'oakheart', 'cinder', 'rime', 'thunderstone', 'fang', 'sinker',
  'gear', 'rivets', 'buckle', 'catseye', 'bogmoss', 'purse', 'tinderbox',
  'wasplamp', 'bracers', 'pitchflask', 'sluicekey', 'buckler', 'hourglass', 'falconbell', 'soles', 'fuse', 'thorns', 'drumsticks',
  'coil', 'feather', 'prism', 'icecore', 'backspring', 'shears', 'owl',
  'lens', 'echoshell', 'lastember', 'starshard',
] as const;
export type ItemId = (typeof ITEM_IDS)[number];
/** What is left of an item on an altar scrapper. Printers take it before they take anything else. */
export const SHARDS = ['ironshard', 'silvershard', 'goldshard', 'embershard'] as const;
export type ShardId = (typeof SHARDS)[number];
export type Satchel = Partial<Record<ItemId | ShardId, number>>;

export const isItem = (v: unknown): v is ItemId => ITEM_IDS.includes(v as ItemId);
export const isShard = (v: unknown): v is ShardId => SHARDS.includes(v as ShardId);
export const shardOf = (g: Grade): ShardId => SHARDS[GRADES.indexOf(g)]!;

/** What everything a hero has gives together. What multiplies begins at 1, everything else at 0. */
export interface Gain {
  /** Times the harm, the speed of the feet, the health, the push and the stagger. */
  dmg: number;
  speed: number;
  hp: number;
  push: number;
  jar: number;
  /** How likely a blow sets on fire, chills, or sends a spark on to the next one. */
  burn: number;
  chill: number;
  arc: number;
  /** What part of the health comes back for one of the dead. */
  leech: number;
  /** Times the speed of blows, and times the seconds until heavy and special are ready again. */
  haste: number;
  cool: number;
  /** How much likelier a critical hit is, and times what it does. */
  crit: number;
  keen: number;
  /** Harm that is taken off every blow one gets, and times what is left of it. */
  plate: number;
  hide: number;
  /** Parts of the health: back in every second without a blow, and a ward after a while without one. */
  moss: number;
  ward: number;
  souls: number;
  /** Times the harm of fire, of walls, of what goes off, in the air, and of whoever is big. */
  fire: number;
  wall: number;
  burst: number;
  air: number;
  big: number;
  /** How much more the first blow after a roll does. */
  dodge: number;
  /** Harm of what is set off: the one who strikes, embers, waves, burning pitch, landing, shattered ice, the owl, the star. */
  thorns: number;
  wasp: number;
  sluice: number;
  pitch: number;
  soles: number;
  core: number;
  owl: number;
  star: number;
  /** How much faster blows get for each one that has fallen lately. */
  drum: number;
  /** To how many the lightning of the coil jumps, and how often one can jump in the air. */
  coil: number;
  hops: number;
  /** Parts of the blow: in each splinter, behind the back, and once more a moment later. */
  prism: number;
  back: number;
  echo: number;
  /** Below this part of the health they fall. */
  reap: number;
  /** How likely a well opens, and how wide it is. */
  lens: number;
  well: number;
  /** So many times one gets up instead of falling. */
  spare: number;
  /** Only cards: times what a flask heals, how fast flasks and rolls come back, how long ails last, how fast the gift is ready. */
  heal: number;
  brew: number;
  spring: number;
  last: number;
  gift: number;
  /** Only cards: more rolls, more flasks, a ward for every roll, and once in every place one stays on one's feet. */
  rolls: number;
  flasks: number;
  shelter: number;
  grit: number;
  /** The strongest card of the class, and how many of the path. */
  own: number;
  way: number;
  /* Only gear, see equipment/. */
  /** Armour: every point is a hundredth of what one can take on top. Parts that are taken off fire, cold, lightning and the void. */
  mail: number;
  vsFire: number;
  vsCold: number;
  vsStorm: number;
  vsVoid: number;
  /** Times the harm of a plunge, seconds more for the sure critical blow after a move, and times the ash one brings home. */
  plunge: number;
  flow: number;
  ash: number;
  /** How likely a blow marks somebody or makes them bleed. */
  brand: number;
  slash: number;
  /** How likely whoever strikes this hero is set on fire, chilled, stunned or thrown back. */
  scorch: number;
  frost: number;
  jolt: number;
  repel: number;
}
const PLAIN: Gain = {
  dmg: 1, speed: 1, hp: 1, push: 1, jar: 1, burn: 0, chill: 0, arc: 0, leech: 0, haste: 1, cool: 1, crit: 0, keen: 1, plate: 0, hide: 1, moss: 0, ward: 0, souls: 1,
  fire: 1, wall: 1, burst: 1, air: 1, big: 1, dodge: 0, thorns: 0, wasp: 0, sluice: 0, pitch: 0, soles: 0, core: 0, owl: 0, star: 0, drum: 0, coil: 0, hops: 0,
  prism: 0, back: 0, echo: 0, reap: 0, lens: 0, well: 0, spare: 0, heal: 1, brew: 1, spring: 1, last: 1, gift: 1, rolls: 0, flasks: 0, shelter: 0, grit: 0, own: 0, way: 0,
  mail: 0, vsFire: 0, vsCold: 0, vsStorm: 0, vsVoid: 0, plunge: 1, flow: 0, ash: 1, brand: 0, slash: 0, scorch: 0, frost: 0, jolt: 0, repel: 0,
};
export const plain = (): Gain => ({ ...PLAIN });

/**
 * Where numbers end, whatever somebody has. Blows and feet no faster than a picture can show, health that fits into a
 * packet, no harm that a line would not carry. Harm itself has no end: that is what a long run is for.
 */
export const LIMITS = { speed: 1.9, haste: 2.6, cool: 0.3, push: 4, health: 30_000, told: 999_999, hops: 9, rolls: 3, flasks: 3, moss: 0.12, hide: 0.35, coil: 11, well: 7, souls: 12, hard: 0.6 } as const;

/** Each one as likely as the first, on top of the others: 14%, then 26%, and never all of it. */
export const often = (each: number, n: number): number => 1 - (1 - each) ** n;
/** Begins with `each` and comes nearer and nearer to `top`. */
export const bends = (top: number, each: number, n: number): number => (top * each * n) / (top + each * n);

/** How likely some of them do their thing at a full blow. More of them make it stronger and not likelier. */
export const ODDS = { wasp: 0.12, sluice: 0.1, prism: 0.2 } as const;
/** Every so many blows, and every so many of the dead. Seconds of the owl, and until moss and buckler begin. */
export const EVERY = { coil: 5, star: 20, owl: 1.5, moss: 4, ward: 7 } as const;
/** How long the drum is heard, and how many of the dead count. */
export const DRUM = { long: 4, most: 5 } as const;
/** A blow after a roll has so many seconds. */
export const DODGE = 2;
/** Metres one has to come down for the soles to strike. */
export const DROP = 1.1;
/** A part of the health with which one gets up again out of the last ember. */
export const SPARE = 0.5;

export interface ItemPlan {
  grade: Grade;
  theme: Theme;
  grows: 'straight' | 'bends';
  /** How it looks in 64 points, for whoever draws it. */
  look: string;
  adds(g: Gain, n: number): void;
  /** The numbers of its line, for a gain that has nothing but `n` of it. */
  tells(g: Gain, n: number): readonly number[];
}
/** Hundredths. */
const more = (v: number): number => (v - 1) * 100;
const part = (v: number): number => v * 100;
const plan = (grade: Grade, theme: Theme, grows: ItemPlan['grows'], look: string, adds: ItemPlan['adds'], tells: ItemPlan['tells']): ItemPlan => ({ grade, theme, grows, look, adds, tells });

export const ITEMS: Record<ItemId, ItemPlan> = {
  /* iron: plain things that always do a little */
  whetstone: plan('iron', 'harm', 'straight', 'A grey boat-shaped stone worn hollow in the middle, one bright scratch along it and a few sparks.', (g, n) => (g.dmg += 0.12 * n), (g) => [more(g.dmg)]),
  spurs: plan('iron', 'motion', 'bends', 'A riding spur of black iron with a star wheel, a red strap hanging from it.', (g, n) => (g.speed += bends(0.9, 0.0759, n)), (g) => [more(g.speed)]),
  oakheart: plan('iron', 'guard', 'straight', 'A knot of old oak in the shape of a heart, bound with an iron hoop, amber light in its cracks.', (g, n) => (g.hp += 0.12 * n), (g) => [more(g.hp)]),
  cinder: plan('iron', 'element', 'bends', 'A black coal in a small claw of iron, its underside glows orange.', (g, n) => (g.burn = often(0.14, n)), (g) => [part(g.burn)]),
  rime: plan('iron', 'element', 'bends', 'A flat pebble under a coat of white needles of frost, pale blue at the edge.', (g, n) => (g.chill = often(0.14, n)), (g) => [part(g.chill)]),
  sinker: plan('iron', 'wall', 'straight', 'A heavy drop of lead on a frayed cord, dented on one side.', (g, n) => ((g.push += bends(3, 0.1915, n)), (g.jar += 0.2 * n)), (g) => [more(g.push), more(g.jar)]),
  gear: plan('iron', 'harm', 'bends', 'A small brass cogwheel with one tooth missing, a thin bow of light around it.', (g, n) => (g.haste += bends(1.5, 0.0845, n)), (g) => [more(g.haste)]),
  rivets: plan('iron', 'guard', 'straight', 'Three fat iron rivets on a scrap of dark leather.', (g, n) => (g.plate += 3 * n), (g) => [g.plate]),
  buckle: plan('iron', 'motion', 'straight', 'A square belt buckle of tarnished gold, half open, with a bent tongue.', (g, n) => (g.dodge += 0.4 * n), (g) => [part(g.dodge)]),
  catseye: plan('iron', 'harm', 'bends', 'A round green stone with a slit of light in it, held by four iron claws.', (g, n) => (g.crit += often(0.07, n)), (g) => [part(g.crit)]),
  bogmoss: plan('iron', 'guard', 'straight', 'A tuft of dark wet moss tied up with twine, small pale flowers in it.', (g, n) => (g.moss += 0.008 * n), (g) => [part(g.moss), EVERY.moss]),
  purse: plan('iron', 'gadget', 'straight', 'A worn leather pouch, its mouth drawn together, a pale blue glow coming out of it.', (g, n) => (g.souls += 0.15 * n), (g) => [more(g.souls)]),
  tinderbox: plan('iron', 'element', 'straight', 'A flat tin box with a lid ajar, flint and dry grass inside, one spark above.', (g, n) => (g.fire += 0.5 * n), (g) => [more(g.fire)]),
  /* silver: things that do something of their own */
  thunderstone: plan('silver', 'element', 'bends', 'A split dark stone with a violet vein of lightning from top to bottom.', (g, n) => (g.arc = often(0.12, n)), (g) => [part(g.arc)]),
  fang: plan('silver', 'kill', 'straight', 'A long yellow fang in a silver cap, a dark red drop at its point.', (g, n) => (g.leech += 0.012 * n), (g) => [part(g.leech)]),
  wasplamp: plan('silver', 'gadget', 'straight', 'A little cage lantern with three winged embers buzzing in it.', (g, n) => (g.wasp += 22 * n), (g) => [part(ODDS.wasp), g.wasp]),
  bracers: plan('silver', 'wall', 'straight', 'A pair of thick bracers of black iron with a stone knob on each.', (g, n) => (g.wall += 0.5 * n), (g) => [more(g.wall)]),
  pitchflask: plan('silver', 'kill', 'straight', 'A round-bellied flask of brown glass with a burning rag in its neck, black drops on it.', (g, n) => (g.pitch += 20 * n), (g) => [g.pitch]),
  sluicekey: plan('silver', 'element', 'straight', 'A big square key of green bronze, water runs from its bit.', (g, n) => (g.sluice += 16 * n), (g) => [part(ODDS.sluice), g.sluice]),
  buckler: plan('silver', 'guard', 'bends', 'A small round shield of silver with a cracked rim, a thin film of light over it.', (g, n) => (g.ward += bends(1, 0.19, n)), (g) => [part(g.ward), EVERY.ward]),
  hourglass: plan('silver', 'gadget', 'bends', 'An hourglass in a frame of dark silver, its sand is running upwards.', (g, n) => (g.cool /= 1 + 0.111 * n), (g) => [part(1 - g.cool)]),
  falconbell: plan('silver', 'height', 'straight', 'A tiny round bell of silver on a leather strap, one brown feather beside it.', (g, n) => (g.air += 0.25 * n), (g) => [more(g.air)]),
  soles: plan('silver', 'height', 'straight', 'The sole of a boot studded with lead, cracks in the stone beneath it.', (g, n) => (g.soles += 24 * n), (g) => [g.soles]),
  fuse: plan('silver', 'element', 'straight', 'A coil of grey cord, one end of it glows and smokes.', (g, n) => (g.burst += 0.35 * n), (g) => [more(g.burst)]),
  thorns: plan('silver', 'guard', 'straight', 'A bracelet of black briar, a dull red light at the points of its thorns.', (g, n) => (g.thorns += 24 * n), (g) => [g.thorns]),
  drumsticks: plan('silver', 'kill', 'straight', 'Two short sticks of bone crossed over each other, their heads wrapped in red cloth.', (g, n) => (g.drum += 0.04 * n), (g) => [part(g.drum), DRUM.long, DRUM.most]),
  /* gold: rules that change how one fights */
  coil: plan('gold', 'element', 'straight', 'A copper wire wound around a black glass rod, a white spark leaping between its ends.', (g, n) => (g.coil += 1 + 2 * n), (g) => [EVERY.coil, Math.min(LIMITS.coil, g.coil)]),
  feather: plan('gold', 'height', 'straight', 'A long golden feather that floats upright, its shaft hollow and bright.', (g, n) => (g.hops += n), (g) => [Math.min(LIMITS.hops, g.hops)]),
  prism: plan('gold', 'harm', 'straight', 'A clear wedge of crystal, one ray goes in and two come out.', (g, n) => (g.prism += 0.4 * n), (g) => [part(ODDS.prism), part(g.prism)]),
  icecore: plan('gold', 'element', 'straight', 'A ball of dark ice with a white crack through it, gold wire holding it together.', (g, n) => (g.core += 70 * n), (g) => [g.core]),
  backspring: plan('gold', 'harm', 'straight', 'A flat steel spring wound up tight between two golden jaws.', (g, n) => (g.back += 0.5 * n), (g) => [part(g.back)]),
  shears: plan('gold', 'kill', 'bends', 'A pair of small shears of old gold, their inner edges almost white.', (g, n) => (g.reap = 0.5 * often(0.12, n)), (g) => [part(g.reap)]),
  owl: plan('gold', 'gadget', 'straight', 'A clockwork owl of brass and gold no bigger than a fist, amber eyes, one wing raised.', (g, n) => (g.owl += 26 * n), (g) => [EVERY.owl, g.owl]),
  /* ember: one of them changes the run */
  lens: plan('ember', 'gadget', 'bends', 'A thick black lens in a ring of embers, everything around it is bent towards its middle.', (g, n) => ((g.lens = often(0.05, n)), (g.well = Math.min(LIMITS.well, 3 + 0.5 * n))), (g) => [part(g.lens), g.well]),
  echoshell: plan('ember', 'harm', 'straight', 'A spiral shell of dark bone lined with embers, three fading outlines of it behind.', (g, n) => (g.echo += 0.5 * n), (g) => [part(g.echo)]),
  lastember: plan('ember', 'guard', 'straight', 'One ember in a cupped hand of black iron, its light the only one around.', (g, n) => (g.spare += n), (g) => [part(SPARE), g.spare]),
  starshard: plan('ember', 'kill', 'straight', 'A splinter of a fallen star, white in the middle, trailing orange fire upwards.', (g, n) => (g.star += 160 * n), (g) => [EVERY.star, g.star]),
};
export const ofGrade = (g: Grade): ItemId[] => ITEM_IDS.filter((id) => ITEMS[id].grade === g);
const POOLS = Object.fromEntries(GRADES.map((g) => [g, ofGrade(g)])) as Record<Grade, ItemId[]>;
/** One of a grade. */
export const draw = (g: Grade, rnd: () => number): ItemId => POOLS[g][Math.floor(rnd() * POOLS[g].length)]!;

export const count = (s: Satchel, id: ItemId | ShardId): number => s[id] ?? 0;
export const total = (s: Satchel): number => ITEM_IDS.reduce((n, id) => n + count(s, id), 0);

/** Puts everything together that lies in a satchel. */
export function gather(g: Gain, s: Satchel): Gain {
  for (const id of ITEM_IDS) {
    const n = s[id];
    if (n) ITEMS[id].adds(g, n);
  }
  return g;
}
/** Whatever somebody has, some things end somewhere. */
export function limit(g: Gain): Gain {
  g.speed = Math.min(LIMITS.speed, g.speed);
  g.haste = Math.min(LIMITS.haste, g.haste);
  g.cool = Math.max(LIMITS.cool, g.cool);
  g.push = Math.min(LIMITS.push, g.push);
  g.hide = Math.max(LIMITS.hide, g.hide);
  g.moss = Math.min(LIMITS.moss, g.moss);
  g.souls = Math.min(LIMITS.souls, g.souls);
  g.hops = Math.min(LIMITS.hops, g.hops);
  g.rolls = Math.min(LIMITS.rolls, g.rolls);
  g.flasks = Math.min(LIMITS.flasks, g.flasks);
  for (const k of ['vsFire', 'vsCold', 'vsStorm', 'vsVoid'] as const) g[k] = Math.min(LIMITS.hard, g[k]);
  return g;
}
/** What the satchel alone gives. With the cards of a hero: `gainOf` in cards.ts. */
export const gains = (s: Satchel): Gain => limit(gather(plain(), s));

/** Whatever comes over a line or out of storage: only what there is, and only numbers that make sense. */
export function cleanSatchel(raw: unknown): Satchel {
  const out: Satchel = {};
  if (typeof raw !== 'object' || !raw) return out;
  for (const id of [...ITEM_IDS, ...SHARDS]) {
    const n = (raw as Record<string, unknown>)[id];
    if (Number.isInteger(n) && (n as number) > 0) out[id] = Math.min(999, n as number);
  }
  return out;
}

/* ------------------------------------------------------------ in the hands of the dead */

/** What the dead can find when they are allowed to. */
export const FOE_ITEMS = ['whetstone', 'spurs', 'oakheart', 'gear', 'rivets', 'bogmoss', 'cinder', 'thorns'] as const satisfies readonly ItemId[];
export interface FoeGain {
  /** Times the health, the harm and the speed, when one of them is made. Times the speed of their blows. */
  hp: number;
  dmg: number;
  speed: number;
  haste: number;
  /** Harm that every blow loses on them, as a part of what it is, and what part of their health comes back in a second. */
  plate: number;
  moss: number;
  /** How likely their blows leave fire, and what whoever strikes them from close by pays, in parts of the own health. */
  burn: number;
  thorns: number;
}
/** Everything here bends: they get very many of them in a long run. */
export function foeGains(s: Satchel): FoeGain {
  const n = (id: ItemId): number => s[id] ?? 0;
  return {
    hp: 1 + 0.12 * n('oakheart'),
    dmg: 1 + bends(2, 0.1, n('whetstone')),
    speed: 1 + bends(0.35, 0.05, n('spurs')),
    haste: 1 + bends(0.6, 0.07, n('gear')),
    plate: bends(0.5, 0.06, n('rivets')),
    moss: bends(0.04, 0.006, n('bogmoss')),
    burn: often(0.1, n('cinder')),
    thorns: bends(0.03, 0.004, n('thorns')),
  };
}

