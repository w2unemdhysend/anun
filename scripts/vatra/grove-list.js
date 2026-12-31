/**
 * What is baked out of ProcThreeTree (TreeGen Studio, MIT) for the game: one line for each plant, read by grove.mjs.
 *   kind   tree: bark and crown. herb: everything that is made of shaped leaves. wall: grown along a wall that is not baked with it.
 *   make   what the library is told: species, seed, habit and so on.
 *   foot   how high it is in the game, metres. The library's own height when it is left out.
 *   skin   whose pictures it takes, when they are not its own. bark: the same for its bark only.
 *   tone   colour: [how much of it, how bright, red, green, blue].
 *   tris   triangles of bark (or of everything, herb and wall), from near to far.
 *   leaf   how much of the crown stays near by; far: the same for the twigs of the two crowns further away.
 *   sprays false: far away, too, it is made of single leaves, not of pictures of twigs.
 *   conifer  true, or [metres from tier to tier, how close its boughs keep to the tier 0..1, how much they hang]: made of boughs at every distance, and its light comes from above onto every tier. leaf and far: how many boughs stay.
 *   round  how far the light of a crown is that of a ball instead of that of single leaves, 0..1.
 *   hangs  its upper end lies at zero.
 *   every  of the leaflets of a frond only every so-many-th, for each level.
 *   solo   of a group of mushrooms only the biggest one.
 */
const fern = (species, o = {}) => ({ kind: 'herb', make: { species, detail: 'closeup', ...o.make }, tris: [3400, 1000, 260], tone: [0.72, 0.9, 1, 0.98, 0.9], round: 0.35, ...o, make: { species, detail: 'closeup', ...o.make } });
const herb = (species, o = {}) => ({ kind: 'herb', tris: [2400, 700, 200], tone: [0.8, 0.95, 1, 1, 0.95], round: 0.2, ...o, make: { species, ...o.make } });
/** Flowers keep more of their colour than leaves do. */
const bloom = (species, o = {}) => ({ kind: 'herb', tris: [1700, 560, 150], tone: [0.88, 0.95, 1, 0.98, 0.95], round: 0.1, ...o, make: { species, detail: 'closeup', ...o.make } });
const tree = (species, o = {}) => ({ kind: 'tree', tris: [5600, 2200, 620], tone: [0.7, 0.92, 1, 0.98, 0.88], round: 0.5, ...o, make: { species, ...o.make } });
/** A terrace as high as a step of the game (RISE): the tree stands on it, a third of a metre behind its edge, which looks to +z. */
const ledge = (h, d = 3) => ({ reach: 1.5, exposure: 1, branching: 1, props: [{ kind: 'box', width: 24, height: h, depth: d * 2, z: -d + 0.35 }] });

/** What is left of the lower boughs in a dense wood. */
const STUBS = { amount: 0.9, low: 0.08, high: 0.55, length: 0.45, thickness: 0.3, taper: 0.8, variation: 0.8 };

export const GROVE = {
  /* jungle */
  fig: tree('Moreton Bay Fig', { make: { seed: 3, surfaceRoots: 1 }, tris: [9000, 3200, 900], leaf: 0.027 }),
  figledge: tree('Moreton Bay Fig', { make: { seed: 8, rootSite: ledge(1.9) }, skin: 'fig', tris: [10000, 3600, 1000], leaf: 0.036 }),
  kapok: tree('Kapok', { make: { seed: 5 }, tris: [6000, 2200, 700], leaf: 0.06 }),
  banyan: tree('Indian Banyan', { make: { seed: 2 }, tris: [11000, 4200, 1300], leaf: 0.09 }),
  treefern: { ...tree('Cyathea caracasana', { make: { seed: 4 } }), kind: 'herb', tris: [6500, 2000, 520], round: 0.3 },
  palm: tree('Coconut Palm', { make: { seed: 6 }, tris: [2400, 900, 260], leaf: 0.3, far: [0.1, 0.03], every: [1, 2, 3], sprays: false }),
  banana: herb('Banana', { make: { seed: 2 }, foot: 3.4, tris: [3200, 1000, 260] }),
  elephant: herb('Elephant Ear', { make: { seed: 3 }, foot: 2.1, tris: [1900, 700, 200] }),
  monstera: herb('Monstera', { make: { seed: 7 }, foot: 1.25, tris: [3200, 1100, 280] }),
  heliconia: herb('Heliconia chartacea', { make: { seed: 5 }, foot: 2.3, tris: [2600, 800, 220] }),
  bromeliad: herb('Giant Bromeliad', { make: { seed: 5 }, foot: 1.5, tris: [3000, 900, 240] }),
  nest: fern('Bird’s Nest Fern', { make: { seed: 3 }, tris: [2200, 700, 200] }),
  sword: fern('Western Sword Fern', { make: { seed: 4 } }),
  ostrich: fern('Ostrich Fern', { make: { seed: 2 } }),
  lady: fern('Lady Fern', { make: { seed: 6 }, tris: [4200, 1200, 300] }),
  beard: herb('Spanish Moss', { hangs: true, make: { seed: 3 }, tris: [2600, 800, 220], round: 0 }),
  /* pinewood */
  pine: tree('Red Pine', { make: { seed: 5, height: 22, radius: 0.31, start: 0.5, spread: 0.21, deadStubs: STUBS }, conifer: [2.1, 0.85, 0.012], leaf: 0.95, far: [0.55, 0.12], tone: [0.72, 0.92, 0.96, 1, 0.9] }),
  pinetier: tree('Eastern White Pine', { bark: 'spruce', make: { seed: 3, height: 23, radius: 0.34, start: 0.33, spread: 0.27, branches: 22, density: 0.7, leafSize: 0.27, deadStubs: STUBS }, skin: 'pine', conifer: [2.3, 0.9, 0.006], leaf: 0.9, far: [0.5, 0.12] }),
  pineroots: tree('Red Pine', { make: { seed: 9, height: 19, radius: 0.3, start: 0.48, spread: 0.21, deadStubs: STUBS, rootSite: ledge(1.9) }, skin: 'pine', conifer: [2.1, 0.85, 0.012], leaf: 0.95, far: [0.55, 0.12], tris: [7000, 2600, 760] }),
  pinedead: tree('Scots Pine', { make: { seed: 12, habit: 'dead' }, skin: 'bare', tris: [7000, 2400, 700] }),
  spruce: tree('Norway Spruce', { make: { seed: 3, start: 0.17, density: 0.8, deadStubs: STUBS }, conifer: [1.9, 0.8, 0.03], leaf: 0.7, far: [0.4, 0.1], tris: [4200, 1500, 420] }),
  sapling: tree('Norway Spruce', { make: { seed: 8, habit: 'sapling' }, foot: 2.6, skin: 'spruce', conifer: true, leaf: 0.7, far: [0.35, 0.1], tris: [1800, 700, 240] }),
  bracken: fern('Bracken', { make: { seed: 5 }, tone: [0.6, 0.85, 1.12, 0.98, 0.72] }),
  bilberry: tree('Bilberry', { bark: 'oak', make: { seed: 2 }, leaf: 0.03, far: [0.1, 0.004], tris: [1500, 600, 200] }),
  /* ashwood */
  maple: tree('Red Maple', { make: { seed: 4 }, leaf: 0.1, tone: [0.92, 0.85, 1, 0.9, 0.85] }),
  oak: tree('English Oak', { make: { seed: 7, habit: 'old' }, leaf: 0.05, tone: [0.8, 0.95, 1.55, 0.92, 0.5] }),
  bare: tree('English Oak', { make: { seed: 7, habit: 'dead' }, skin: 'bare', tris: [8000, 2800, 800] }),
  oakroots: tree('English Oak', { make: { seed: 5, habit: 'dead', rootSite: ledge(1.9) }, skin: 'bare', tris: [8600, 3000, 860] }),
  /* citadel */
  olive: tree('Mediterranean Olive', { make: { seed: 5, habit: 'old' }, leaf: 0.09, tone: [0.6, 1, 1, 1, 0.92] }),
  cypress: tree('Italian Cypress', { make: { seed: 3 }, leaf: 0.03, far: [0.16, 0.008], tris: [1600, 700, 220] }),
  sage: tree('Big Sagebrush', { bark: 'olive', make: { seed: 3 }, foot: 0.95, leaf: 0.03, far: [0.14, 0.005], tris: [1500, 600, 200], tone: [0.8, 0.9, 1, 1, 0.92] }),
  ivy: { kind: 'wall', wall: { boxes: [[7, 6, 0.6, 0, 0, 0]], plants: [{ name: 'English Ivy' }], roots: [[-0.9, 0, 0.3, 0, 0, 1, 0.2], [0.7, 0, 0.3, 0, 0, 1, 0.2]], climb: 3.6, spread: 1.5, size: 2, density: 0.35, seed: 4 }, tris: [8000, 2600, 700], tone: [0.7, 0.9, 1, 1, 0.92], round: 0 },
  /* what one can climb: grown close from the ground to the rim two steps up. Its strands, as thick as an arm, are made in stage/grove/roots.ts */
  vine: { kind: 'wall', bark: 'bare', skin: 'ivy', wall: { boxes: [[7, 6, 0.6, 0, 0, 0]], plants: [{ name: 'English Ivy' }], roots: [[-1.05, 0, 0.3, 0, 0, 1, 0.12], [-0.35, 0, 0.3, 0, 0, 1, 0.12], [0.4, 0, 0.3, 0, 0, 1, 0.12], [1.05, 0, 0.3, 0, 0, 1, 0.12]], climb: 3.7, spread: 0.32, size: 1.7, density: 0.3, seed: 11 }, tris: [5400, 1800, 480], tone: [0.7, 0.9, 1, 1, 0.92], round: 0 },
  ivyfall: { kind: 'wall', wall: { boxes: [[7, 3, 0.6, 0, -3, 0]], plants: [{ name: 'English Ivy' }], area: [[-1.1, 0, 0.2, 0, 1, 0, 0.3], [-0.5, 0, 0.2, 0, 1, 0, 0.3], [0.2, 0, 0.2, 0, 1, 0, 0.3], [0.9, 0, 0.2, 0, 1, 0, 0.3]], length: 1.9, size: 2, density: 0.35, seed: 6 }, tris: [6000, 2000, 560], tone: [0.7, 0.9, 1, 1, 0.92], round: 0 },
  creeper: { kind: 'wall', wall: { boxes: [[7, 6, 0.6, 0, 0, 0]], plants: [{ name: 'Virginia Creeper' }], roots: [[0, 0, 0.3, 0, 0, 1, 0.2]], climb: 3.8, spread: 1.8, size: 1.7, density: 0.4, seed: 9 }, tris: [8000, 2600, 700], tone: [0.85, 0.85, 1, 0.95, 0.9], round: 0 },
  pothos: { kind: 'wall', wall: { boxes: [[7, 3, 0.6, 0, -3, 0]], plants: [{ name: 'Golden Pothos' }], area: [[-0.8, 0, 0.2, 0, 1, 0, 0.3], [-0.2, 0, 0.2, 0, 1, 0, 0.3], [0.5, 0, 0.2, 0, 1, 0, 0.3]], length: 2.2, size: 1.8, density: 0.35, seed: 3 }, tris: [6000, 2000, 560], tone: [0.7, 0.85, 1, 1, 0.92], round: 0 },
  /* canals */
  willow: tree('Weeping Willow', { make: { seed: 3 }, leaf: 0.055 }),
  lily: herb('White Water Lily', { make: { seed: 4 }, tris: [1500, 520, 160], round: 0.6, tone: [0.8, 1.7, 0.95, 1.05, 0.8] }),
  reed: herb('Common Reed', { make: { seed: 3, detail: 'closeup' }, foot: 2.1, tris: [3200, 1000, 280], round: 0.2 }),
  cattail: herb('Broadleaf Cattail', { make: { seed: 5 }, foot: 1.7, tris: [2200, 700, 200] }),
  /* coast */
  crooked: tree('Japanese Black Pine', { bark: 'pine', make: { seed: 3, habit: 'windswept' }, leaf: 0.1 }),
  crooked2: tree('Monterey Cypress', { bark: 'olive', make: { seed: 5, habit: 'windswept' }, leaf: 0.06, foot: 8 }),
  holly: herb('Sea Holly', { make: { seed: 3 }, foot: 0.55, tris: [2200, 700, 200] }),
  heather: tree('Common Heather', { bark: 'oak', make: { seed: 4 }, foot: 0.5, leaf: 0.012, far: [0.05, 0.003], tris: [900, 360, 120], tone: [0.62, 0.9, 1, 0.95, 0.95] }),
  /* dunes */
  acacia: tree('Flat-top Acacia', { make: { seed: 4, habit: 'dead' }, skin: 'bare', tris: [6400, 2200, 640] }),
  agave: herb('Century Plant', { make: { seed: 3 }, foot: 1.35, tris: [2200, 800, 220], tone: [0.55, 1, 1.05, 1, 0.9] }),
  aloe: herb('Aloe Vera', { make: { seed: 3 }, foot: 0.75, tris: [1500, 520, 160], tone: [0.6, 0.95, 1.05, 1, 0.85] }),
  barrel: herb('Golden Barrel Cactus', { make: { seed: 2 }, foot: 0.6, tris: [2600, 800, 220], tone: [0.7, 0.9, 1, 1, 1] }),
  thorn: { ...herb('Matagouri', { make: { seed: 5 }, foot: 1.0 }), tris: [5200, 1700, 460], tone: [0.55, 0.95, 1.15, 1, 0.8], round: 0.1 },
  /* glacier */
  birch: tree('Dwarf Birch', { bark: 'oak', make: { seed: 5 }, foot: 0.5, leaf: 0.025, far: [0.12, 0.005], tris: [1200, 480, 160], tone: [0.75, 0.85, 1.25, 0.95, 0.75] }),
  bristle: tree('Great Basin Bristlecone Pine', { make: { seed: 4 }, leaf: 0.14, tris: [6000, 2300, 660], tone: [0.55, 0.9, 1, 1, 1] }),
  reindeer: herb('Reindeer Lichen', { make: { seed: 2 }, foot: 0.16, tris: [2600, 800, 200], tone: [0.7, 0.9, 1, 1, 0.95], round: 0.5 }),
  /* in flower: a few of them, each land has its own */
  ginger: bloom('Torch Ginger', { make: { seed: 3 }, foot: 1.9, tris: [1900, 640, 180] }),
  flamingo: bloom('Flamingo Lily', { make: { seed: 2 } }),
  fireweed: bloom('Fireweed', { make: { seed: 4 } }),
  anemone: bloom('Wood Anemone', { make: { seed: 3 }, tris: [1300, 420, 120] }),
  sowbread: bloom('Cretan Sowbread', { make: { seed: 5 }, tris: [1200, 420, 120] }),
  iris: bloom('Yellow Flag Iris', { make: { seed: 3 } }),
  kingcup: bloom('Marsh Marigold', { make: { seed: 4 } }),
  lavender: bloom('English Lavender', { make: { seed: 3 } }),
  statice: bloom('Sea Lavender', { make: { seed: 3 } }),
  sunny: bloom('Desert Marigold', { make: { seed: 5 } }),
  cotton: bloom('Cotton Grass', { make: { seed: 3 } }),
  edelweiss: bloom('Edelweiss', { make: { seed: 3 }, tris: [1300, 420, 120] }),
  bluebell: bloom('English Bluebell', { make: { seed: 3 } }),
  snowdrop: bloom('Common Snowdrop', { make: { seed: 4 }, tris: [1300, 420, 120] }),
  /* fungi */
  agaric: herb('Fly Agaric', { make: { seed: 3 }, tris: [3600, 1100, 300], round: 0 }),
  giant: herb('Fly Agaric', { solo: true, make: { seed: 3, detail: 'closeup' }, foot: 6.4, tris: [5200, 1700, 420], round: 0 }),
  parasol: herb('Amethyst Deceiver', { solo: true, make: { seed: 6, detail: 'closeup' }, foot: 7.4, tris: [4200, 1400, 360], tone: [0.5, 1, 1, 1, 1], round: 0 }),
  funnel: herb('Golden Chanterelle', { solo: true, make: { seed: 5, detail: 'closeup' }, foot: 4.6, tris: [4200, 1400, 360], tone: [0.55, 0.9, 1, 1, 1], round: 0 }),
  spire: herb('Shaggy Ink Cap', { solo: true, make: { seed: 3, detail: 'closeup' }, foot: 5.4, tris: [4600, 1500, 380], tone: [0.7, 0.85, 1, 1, 1], round: 0 }),
  pod: herb('Common Puffball', { solo: true, make: { seed: 4, detail: 'closeup' }, foot: 1.15, tris: [3200, 1100, 280], round: 0, tone: [0.55, 0.42, 1.12, 0.9, 0.62] }),
  chanterelle: herb('Golden Chanterelle', { make: { seed: 5 }, tris: [3000, 900, 240], round: 0 }),
  deceiver: herb('Amethyst Deceiver', { make: { seed: 4 }, tris: [2600, 800, 220], round: 0 }),
  coral: herb('Violet Coral Fungus', { make: { seed: 2 }, tris: [4200, 1300, 320], round: 0 }),
  inkcap: herb('Shaggy Ink Cap', { make: { seed: 3 }, tris: [3000, 900, 240], round: 0 }),
  elfcup: herb('Scarlet Elf Cup', { make: { seed: 3 }, tris: [2200, 700, 200], round: 0 }),
  shelf: herb('Sulphur Shelf', { make: { seed: 3 }, tris: [2600, 800, 220], round: 0 }),
  /* on the ground */
  cushion: herb('Cushion Moss', { make: { seed: 4 }, foot: 0.16, tris: [3000, 900, 220], tone: [0.75, 0.8, 1, 1, 0.8], round: 0.7 }),
  haircap: herb('Haircap Moss', { make: { seed: 4 }, foot: 0.2, tris: [2600, 800, 200], tone: [0.8, 0.9, 1, 1, 0.8], round: 0.6 }),
  mosslog: herb('Mossy Fallen Timber', { make: { seed: 3 }, tris: [5200, 1700, 420], tone: [0.75, 0.85, 1, 1, 0.85], round: 0.1 }),
  stump: herb('Splintered Stump', { make: { seed: 5 }, tris: [3600, 1100, 300], round: 0 }),
  rootfan: herb('Exposed Root Fan', { make: { seed: 3 }, tris: [2600, 900, 260], round: 0 }),
  twigs: herb('Scattered Twigs', { make: { seed: 3 }, tris: [900, 300, 100], round: 0, tone: [0.5, 2.3, 1.05, 0.95, 0.82] }),
  liverwort: herb('Umbrella Liverwort', { make: { seed: 3 }, foot: 0.3, tris: [2200, 700, 200], round: 0.3 }),
};
