import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readPack, writePack } from '../games/memes/packfile';
import { packLedger, unpackLedger } from '../games/vatra/progression/store';
import { forge } from '../games/vatra/progression/forge';
import { packProfile, unpackProfile, type Bundle } from '../profile/bundle';
import { cleanIdentity } from '../profile/identity';
import { cleanProgress } from '../profile/progress';
import { cleanStats } from '../profile/stats';
import type { FileStore } from '../profile/storage';
import { inherit } from './idb';
import { cleanKept } from './lessons';

/** Until 2027 the game was called ANUN. Nobody may lose anything they saved under that name. */

describe('the script in index.html that carries the saved texts over', () => {
  const code = /<script id="old-name">([\s\S]*?)<\/script>/.exec(readFileSync('index.html', 'utf8'))?.[1] ?? 'throw new Error("no such script")';
  /** Object.keys of a real localStorage gives its keys, so the pretend one keeps them as its own properties, too. */
  function run(saved: Record<string, string>): Record<string, string> {
    const box: Record<string, string> = { ...saved };
    const how = { getItem: (k: string) => box[k] ?? null, setItem: (k: string, v: string) => void (box[k] = v), removeItem: (k: string) => void delete box[k] };
    const store = new Proxy(box, { get: (_, k) => how[k as keyof typeof how] ?? box[k as string] });
    new Function('localStorage', code)(store);
    return box;
  }

  it('moves every record of the game and touches nobody else’s', () => {
    expect(run({ 'anun.settings': '{"a":1}', 'anun.vatra.ledger': '{}', anun: 'x', 'other.anun.settings': 'y' })).toEqual({ 'adun.settings': '{"a":1}', 'adun.vatra.ledger': '{}', anun: 'x', 'other.anun.settings': 'y' });
  });

  it('never puts an old record over a new one', () => {
    expect(run({ 'anun.profile': '{"xp":1}', 'adun.profile': '{"xp":9}' })).toEqual({ 'adun.profile': '{"xp":9}' });
  });

  it('stands before anything that reads them, and survives a forbidden storage', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html.indexOf('id="old-name"')).toBeLessThan(html.indexOf('id="theme-boot"'));
    expect(() => new Function('localStorage', code)(null)).not.toThrow();
  });
});

describe('what lies on a shelf of the old name', () => {
  const shelf = (kept: Record<string, unknown>): FileStore & { kept: Map<string, unknown> } => {
    const map = new Map(Object.entries(kept));
    return { kept: map, get: async (k) => map.get(k), put: async (k, v) => void map.set(k, v), delete: async (k) => void map.delete(k), keys: async () => [...map.keys()] };
  };

  it('comes over whole, but not over what is already there', async () => {
    const [old, now] = [shelf({ picture: 'old', 'sticker:1': 'one' }), shelf({ picture: 'new' })];
    await inherit(old, now);
    expect(Object.fromEntries(now.kept)).toEqual({ picture: 'new', 'sticker:1': 'one' });
  });
});

describe('the old name inside the records', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the rules of the card game and the game that was chosen last', async () => {
    const cleanSettings = async (saved: object) => {
      vi.resetModules();
      vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'adun.settings' ? JSON.stringify(saved) : null), setItem: () => undefined, removeItem: () => undefined });
      vi.stubGlobal('document', { documentElement: {} });
      return (await import('./settings')).settings.value;
    };
    const now = await cleanSettings({ game: 'anun', gameRules: { anun: { stacking: 'off', timer: 30 }, spygrid: {} } });
    expect(now.game).toBe('adun');
    expect(now.gameRules.adun).toMatchObject({ stacking: 'off', timer: 30 });
    expect((await cleanSettings({ gameRules: { anun: { timer: 30 }, adun: { timer: 10 } } })).gameRules.adun).toMatchObject({ timer: 10 });
    expect((await cleanSettings({ rules: { timer: 30 } })).gameRules.adun).toMatchObject({ timer: 30 });
  });

  it('keeps the advice that was given', () => {
    expect(cleanKept({ seen: { anun: ['play', 'anun'] }, done: ['anun', 'memes'] })).toEqual({ seen: { adun: ['play', 'adun'] }, done: ['adun', 'memes'], again: false });
  });

  it('counts the matches by rule on, old and new together', () => {
    expect(cleanStats({ rules: { 'anun:stacking': 24, 'adun:stacking': 2, 'spygrid:timer': 3 } }).rules).toEqual({ 'adun:stacking': 26, 'spygrid:timer': 3 });
  });
});

describe('files from before', () => {
  const old = (text: string): string => text.replace('adun', 'anun');

  it('opens a profile', () => {
    const bundle: Bundle = { identity: cleanIdentity({ name: 'Nova' }), progress: cleanProgress({ xp: 70, stats: { rules: { 'anun:jumpIn': 4 } } }), owned: [], picture: null, cover: null, stickers: [] };
    const text = old(packProfile(bundle));
    expect(text).toContain('anun.io/profile');
    expect(unpackProfile(text).progress).toMatchObject({ xp: 70, stats: { rules: { 'adun:jumpIn': 4 } } });
    expect(() => unpackProfile(text.slice(0, -20))).toThrow('damaged');
  });

  it('opens what was saved from the sanctuary', () => {
    const now = packLedger(forge(null));
    const text = old(now);
    expect(text).toContain('anun.io/vatra');
    expect(unpackLedger(text)).toEqual(unpackLedger(now));
    expect(() => unpackLedger(text.slice(0, -20))).toThrow('damaged');
  });

  it('opens a pack of memes as far as an empty one goes', () => {
    const text = writePack({ id: 'x', name: 'Office', items: [] } as unknown as Parameters<typeof writePack>[0], new Map());
    expect(old(text)).toContain('anun-memes');
    expect(readPack(old(text))).toEqual(readPack(text));
    expect(readPack(text)).toEqual({ fault: 'empty' });
  });
});
