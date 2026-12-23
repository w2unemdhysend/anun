/** Suit colours and arena themes. Everything visual that needs a colour reads it from here. */

export type SkinId = 'prism' | 'bloc' | 'noir';
export type BackId = 'ember' | 'orbit' | 'lattice' | 'tide' | 'petals' | 'signal';
export type ThemeId = 'arena' | 'neon' | 'club' | 'frost' | 'reef' | 'foundry';

export const SKINS: readonly SkinId[] = ['prism', 'bloc', 'noir'];
export const BACKS: readonly BackId[] = ['ember', 'orbit', 'lattice', 'tide', 'petals', 'signal'];
export const THEMES: readonly ThemeId[] = ['arena', 'neon', 'club', 'frost', 'reef', 'foundry'];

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
  /** Shader pattern: 0 facets, 1 neon grid, 2 club inlay, 3 frosted panes. */
  pattern: 0 | 1 | 2 | 3;
  idle: Mood;
  suits: readonly [Mood, Mood, Mood, Mood];
  /** Key light tint and how strongly cards mirror in the surface. */
  key: string;
  mirror: number;
  shard: number;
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
    shard: 1,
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
    shard: 0.6,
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
    shard: 0.25,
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
    shard: 0.8,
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
    shard: 0.8,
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
    shard: 0.7,
  },
};
