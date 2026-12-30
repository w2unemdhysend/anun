/** Suit colours and arena themes. Everything visual that needs a colour reads it from here. */

/** New names go to the end of a list: a card back's place in it is also its place in the card texture. */
export const SKINS = ['prism', 'bloc', 'noir', 'manga', 'pixel', 'hud', 'tarot', 'pop', 'ink', 'ice', 'bolt', 'glow'] as const;
export const BACKS = ['ember', 'orbit', 'lattice', 'tide', 'petals', 'signal', 'manga', 'pixel', 'hud', 'tarot', 'pop', 'ink', 'ice', 'bolt', 'glow', 'velvet', 'hearth', 'cosmos', 'vatra'] as const;
export const THEMES = ['arena', 'neon', 'club', 'frost', 'reef', 'foundry', 'sakura', 'arcade', 'tavern', 'orbital', 'rain', 'glade', 'camp', 'raft', 'carpet', 'ink'] as const;
export type SkinId = (typeof SKINS)[number];
export type BackId = (typeof BACKS)[number];
export type ThemeId = (typeof THEMES)[number];

export interface SuitTone {
  base: string;
  light: string;
  dark: string;
  deep: string;
}

/** Index = engine Color: red, blue, green, yellow. */
export const SUITS: readonly SuitTone[] = [
  { base: '#e5232b', light: '#ff7a66', dark: '#a80f1e', deep: '#55060f' },
  { base: '#1a66ee', light: '#5aa9ff', dark: '#0c3db0', deep: '#071f63' },
  { base: '#1fa53a', light: '#74dc6c', dark: '#0c7027', deep: '#063814' },
  { base: '#fccb12', light: '#ffe15a', dark: '#e6ab00', deep: '#5e3d00' },
];

/** Table lighting for one mood: outer edge, body, hot centre, glowing linework. */
export interface Mood {
  edge: string;
  mid: string;
  hot: string;
  line: string;
}

export interface Theme {
  id: ThemeId;
  /** Shader pattern: 0 facets, 1 neon grid, 2 club inlay, 3 frosted panes, 4 lacquer, 5 synthwave, 6 planks and runes, 7 glass over space, 8 wet desk, 9 picnic blanket, 10 cut trunk, 11 raft, 12 rug, 13 ink on paper. */
  pattern: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;
  idle: Mood;
  suits: readonly [Mood, Mood, Mood, Mood];
  /** Key light tint and how strongly cards mirror in the surface. */
  key: string;
  mirror: number;
  /** What drifts around the table. */
  air?: 'motes' | 'petals' | 'voxels' | 'embers' | 'stars' | 'fireflies';
}

export const THEME: Record<ThemeId, Theme> = {
  arena: {
    id: 'arena',
    pattern: 0,
    idle: { edge: '#3a0408', mid: '#d3200f', hot: '#ffab35', line: '#ff4a26' },
    suits: [
      { edge: '#3a0408', mid: '#c9161a', hot: '#ff6f45', line: '#ff3d33' },
      { edge: '#020a2b', mid: '#0d45bd', hot: '#46b9ff', line: '#3f8bff' },
      { edge: '#03200a', mid: '#0c7d28', hot: '#8be04c', line: '#45e25c' },
      { edge: '#332100', mid: '#c48c00', hot: '#ffdf4a', line: '#ffd61f' },
    ],
    key: '#fff1dc',
    mirror: 0.62,
    air: 'motes',
  },
  neon: {
    id: 'neon',
    pattern: 1,
    idle: { edge: '#04040c', mid: '#0d1230', hot: '#1f2f66', line: '#38e1ff' },
    suits: [
      { edge: '#080308', mid: '#240a1c', hot: '#6b1420', line: '#ff3f48' },
      { edge: '#03040e', mid: '#0a1438', hot: '#143a86', line: '#3aa5ff' },
      { edge: '#020803', mid: '#08210e', hot: '#0d5220', line: '#3dff6c' },
      { edge: '#080601', mid: '#241c06', hot: '#6b520a', line: '#ffe138' },
    ],
    key: '#dfe9ff',
    mirror: 0.78,
    air: 'motes',
  },
  club: {
    id: 'club',
    pattern: 2,
    idle: { edge: '#01130c', mid: '#07492f', hot: '#1f8a55', line: '#d9b15a' },
    suits: [
      { edge: '#120806', mid: '#23402b', hot: '#a3362e', line: '#f2705c' },
      { edge: '#01110f', mid: '#07443f', hot: '#1f719a', line: '#77bff0' },
      { edge: '#01130c', mid: '#07502f', hot: '#35a84a', line: '#9be07e' },
      { edge: '#0c1206', mid: '#2a4a20', hot: '#b0982a', line: '#ffe25e' },
    ],
    key: '#fff3d6',
    mirror: 0.4,
    air: 'motes',
  },
  frost: {
    id: 'frost',
    pattern: 3,
    idle: { edge: '#6f93b8', mid: '#b9d3e8', hot: '#f4fbff', line: '#ffffff' },
    suits: [
      { edge: '#a8707c', mid: '#e6b7b4', hot: '#fff0ee', line: '#ff6b66' },
      { edge: '#5a80b8', mid: '#a9c8f0', hot: '#eef7ff', line: '#5aa4ff' },
      { edge: '#5f9c70', mid: '#b2dcb8', hot: '#f1fff2', line: '#4bcb66' },
      { edge: '#b09c4c', mid: '#efe3a4', hot: '#fffde6', line: '#f7cd12' },
    ],
    key: '#ffffff',
    mirror: 0.5,
    air: 'motes',
  },
  reef: {
    id: 'reef',
    pattern: 0,
    idle: { edge: '#01161c', mid: '#067a86', hot: '#7ff0d0', line: '#2fe0d0' },
    suits: [
      { edge: '#1f0710', mid: '#a5283f', hot: '#ff9a7c', line: '#ff6f73' },
      { edge: '#020f2c', mid: '#0a56b4', hot: '#5fd2ff', line: '#46b4ff' },
      { edge: '#011d18', mid: '#078a63', hot: '#8ff2ae', line: '#4bea9a' },
      { edge: '#221c04', mid: '#a88c1c', hot: '#ffeb84', line: '#ffe04a' },
    ],
    key: '#e6fff8',
    mirror: 0.7,
    air: 'motes',
  },
  foundry: {
    id: 'foundry',
    pattern: 1,
    idle: { edge: '#0a0504', mid: '#2a1510', hot: '#7a3214', line: '#ff9a3c' },
    suits: [
      { edge: '#0c0403', mid: '#33100c', hot: '#8c1f14', line: '#ff5236' },
      { edge: '#05070f', mid: '#14203c', hot: '#1d4684', line: '#58b0ff' },
      { edge: '#050a04', mid: '#17290f', hot: '#2d5e1a', line: '#8df04e' },
      { edge: '#0c0803', mid: '#36260a', hot: '#8a640f', line: '#ffd23c' },
    ],
    key: '#ffe9d2',
    mirror: 0.7,
    air: 'embers',
  },
  sakura: {
    id: 'sakura',
    pattern: 4,
    idle: { edge: '#170a26', mid: '#5a2a72', hot: '#ff9f88', line: '#ffc684' },
    suits: [
      { edge: '#21081c', mid: '#86264c', hot: '#ff9478', line: '#ffa79a' },
      { edge: '#0d0b32', mid: '#3c3da6', hot: '#b1a2ff', line: '#a9c6ff' },
      { edge: '#0b1a24', mid: '#2c6a5c', hot: '#bfe6a4', line: '#b2f0b4' },
      { edge: '#25120e', mid: '#935a34', hot: '#ffd684', line: '#ffdc7c' },
    ],
    key: '#ffe2d2',
    mirror: 0.6,
    air: 'petals',
  },
  arcade: {
    id: 'arcade',
    pattern: 5,
    idle: { edge: '#06021a', mid: '#1f0b52', hot: '#7a1fa0', line: '#ff52d9' },
    suits: [
      { edge: '#0e0214', mid: '#3a0a34', hot: '#a01a4c', line: '#ff4f74' },
      { edge: '#03041e', mid: '#0e1a5e', hot: '#1f57b8', line: '#3fd0ff' },
      { edge: '#020f14', mid: '#083a3c', hot: '#128a5c', line: '#46ffa4' },
      { edge: '#120812', mid: '#3e2238', hot: '#a8702a', line: '#ffe352' },
    ],
    key: '#eadcff',
    mirror: 0.8,
    air: 'voxels',
  },
  tavern: {
    id: 'tavern',
    pattern: 6,
    idle: { edge: '#0b0503', mid: '#41230f', hot: '#b3621f', line: '#f3b445' },
    suits: [
      { edge: '#0d0302', mid: '#541c10', hot: '#c4421e', line: '#ff9452' },
      { edge: '#05060c', mid: '#232d44', hot: '#4166a8', line: '#93bdff' },
      { edge: '#050a04', mid: '#24381b', hot: '#54862f', line: '#b0e47a' },
      { edge: '#0d0803', mid: '#523a11', hot: '#c99426', line: '#ffdc6a' },
    ],
    key: '#ffe3bd',
    mirror: 0.42,
    air: 'embers',
  },
  orbital: {
    id: 'orbital',
    pattern: 7,
    idle: { edge: '#02030c', mid: '#0c1540', hot: '#4348b4', line: '#a2dcff' },
    suits: [
      { edge: '#090209', mid: '#38102e', hot: '#a8324e', line: '#ff8088' },
      { edge: '#02041a', mid: '#0c2462', hot: '#2f7ad8', line: '#74c0ff' },
      { edge: '#020b0e', mid: '#0a3c40', hot: '#279a74', line: '#7df2b4' },
      { edge: '#0b0706', mid: '#3c2c1e', hot: '#b08a3a', line: '#ffe07c' },
    ],
    key: '#e6f0ff',
    mirror: 0.85,
    air: 'stars',
  },
  rain: {
    id: 'rain',
    pattern: 8,
    idle: { edge: '#070b10', mid: '#1f2f3c', hot: '#96683a', line: '#f4bd80' },
    suits: [
      { edge: '#0c090d', mid: '#3c2830', hot: '#ac6250', line: '#f2a392' },
      { edge: '#060a12', mid: '#1e324c', hot: '#5484b4', line: '#98c6f2' },
      { edge: '#060c0b', mid: '#1e3a32', hot: '#649466', line: '#a4dcaa' },
      { edge: '#0c0b08', mid: '#3c3824', hot: '#ba9450', line: '#f2d486' },
    ],
    key: '#ffeedb',
    mirror: 0.66,
  },
  glade: {
    id: 'glade',
    pattern: 9,
    idle: { edge: '#7c2a14', mid: '#cf5a2c', hot: '#ee8248', line: '#c8481c' },
    suits: [
      { edge: '#6c1016', mid: '#c4242c', hot: '#e6484a', line: '#c01c28' },
      { edge: '#102a6c', mid: '#2458b8', hot: '#4a86e0', line: '#1c50c0' },
      { edge: '#14501c', mid: '#2c8c3c', hot: '#56b45c', line: '#1c7c2c' },
      { edge: '#7c5404', mid: '#dca018', hot: '#f6c840', line: '#b87c00' },
    ],
    key: '#fff2cc',
    mirror: 0.1,
    air: 'motes',
  },
  camp: {
    id: 'camp',
    pattern: 10,
    idle: { edge: '#120a06', mid: '#5c3a20', hot: '#d08a44', line: '#ffb858' },
    suits: [
      { edge: '#140606', mid: '#6a2c1c', hot: '#d85a34', line: '#ff7c54' },
      { edge: '#080c16', mid: '#38465e', hot: '#6a94c8', line: '#84c0ff' },
      { edge: '#081006', mid: '#40502c', hot: '#84a84c', line: '#a8ec70' },
      { edge: '#141006', mid: '#6a5420', hot: '#dcb040', line: '#ffe068' },
    ],
    key: '#ffd0a0',
    mirror: 0.2,
    air: 'fireflies',
  },
  raft: {
    id: 'raft',
    pattern: 11,
    idle: { edge: '#24140e', mid: '#7a4c30', hot: '#e89a5c', line: '#ffc88c' },
    suits: [
      { edge: '#240e0c', mid: '#8a3c2c', hot: '#f07858', line: '#ff9c80' },
      { edge: '#0e1624', mid: '#3c5474', hot: '#74a4d4', line: '#a0d0ff' },
      { edge: '#101c10', mid: '#48663c', hot: '#94bc6c', line: '#bcf090' },
      { edge: '#241a0a', mid: '#8a6a2c', hot: '#f0c45c', line: '#ffe48c' },
    ],
    key: '#ffd8b4',
    mirror: 0.3,
    air: 'motes',
  },
  carpet: {
    id: 'carpet',
    pattern: 12,
    idle: { edge: '#1c0a30', mid: '#5c1c74', hot: '#b8449c', line: '#ffce74' },
    suits: [
      { edge: '#2a0612', mid: '#8a1428', hot: '#d83c44', line: '#ffa080' },
      { edge: '#080e34', mid: '#1c3890', hot: '#4478dc', line: '#9ccaff' },
      { edge: '#04200f', mid: '#14643a', hot: '#40a860', line: '#aef2a0' },
      { edge: '#2a1a04', mid: '#94640c', hot: '#e0ac34', line: '#ffe88c' },
    ],
    key: '#e4dcff',
    mirror: 0.1,
    air: 'motes',
  },
  // Pigments, not lamps: `mid` is what dissolves in the water. See inkwash.ts.
  ink: {
    id: 'ink',
    pattern: 13,
    idle: { edge: '#232327', mid: '#7e7d7c', hot: '#b4b0a6', line: '#ece4d2' },
    suits: [
      { edge: '#32100e', mid: '#cc3a2c', hot: '#e8826e', line: '#ff6a52' },
      { edge: '#101a34', mid: '#2c6ede', hot: '#7eaaf0', line: '#6cb0ff' },
      { edge: '#10261a', mid: '#3cae58', hot: '#8ad296', line: '#66dc80' },
      { edge: '#33260a', mid: '#fbdc26', hot: '#fbe68a', line: '#ffcf3c' },
    ],
    key: '#fff8ea',
    mirror: 0.08,
  },
};
