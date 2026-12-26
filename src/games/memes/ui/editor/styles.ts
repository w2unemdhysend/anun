import type { TextBox } from '../../meme';

/** Lettering, look and colour that go well together, set with one tap. */
export const STYLES = [
  { id: 'meme', f: 'classic', k: 'outline', c: '#ffffff', up: true },
  { id: 'news', f: 'plain', k: 'plate', c: '#ffffff', up: false },
  { id: 'shout', f: 'wide', k: 'outline', c: '#fccb12', up: true },
  { id: 'whisper', f: 'thin', k: 'shadow', c: '#ffffff', up: false },
  { id: 'comic', f: 'slant', k: 'sticker', c: '#e5232b', up: false },
  { id: 'neon', f: 'wide', k: 'glow', c: '#ff6fae', up: false },
  { id: 'board', f: 'chalk', k: 'plain', c: '#ffffff', up: false },
  { id: 'game', f: 'pixel', k: 'shadow', c: '#fccb12', up: true },
  { id: 'note', f: 'hand', k: 'plate', c: '#141014', up: false },
  { id: 'forge', f: 'forged', k: 'hot', c: '#ff8a1f', up: true },
] as const satisfies readonly (Pick<TextBox, 'f' | 'k' | 'c'> & { id: string; up: boolean })[];
export type StyleId = (typeof STYLES)[number]['id'];
