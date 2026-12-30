import { describe, expect, it } from 'vitest';
import { BundleError, packProfile, unpackProfile, type Bundle } from './bundle';
import { cleanOwned, FRAMES, gateOf, isOpen, TITLES } from './cosmetics';
import { PACKS, STARTERS } from './design';
import { MAX_LEVEL, rankOf, xpAt } from './level';
import { completion, MEDALS, medalOf, TRACKS } from './medals';
import { cleanProgress, earn, freshProgress, type Room } from './progress';
import { favouriteRule, winRate } from './stats';
import { LocalProfileStorage, type FileStore, type TextStore } from './storage';
import { stickerId } from '../stickers/custom';

const bots: Room = { players: 4, humans: 1, hosting: true, game: 'anun' };
const friends: Room = { players: 9, humans: 3, hosting: false, game: 'anun' };

describe('levels', () => {
  it('starts at 1 and asks for a little more XP every level', () => {
    expect(rankOf(0)).toMatchObject({ level: 1, into: 0 });
    const steps = Array.from({ length: 20 }, (_, i) => xpAt(i + 2) - xpAt(i + 1));
    expect(steps.every((s, i) => i === 0 || s > steps[i - 1]!)).toBe(true);
  });

  it('changes level exactly on the threshold and reports progress towards the next one', () => {
    expect(rankOf(xpAt(7) - 1).level).toBe(6);
    expect(rankOf(xpAt(7))).toMatchObject({ level: 7, into: 0, share: 0 });
    const half = rankOf(xpAt(7) + (xpAt(8) - xpAt(7)) / 2);
    expect(half.share).toBeCloseTo(0.5);
  });

  it('stops at the top level instead of running past it', () => {
    expect(rankOf(1e12)).toMatchObject({ level: MAX_LEVEL, share: 1 });
  });
});

describe('career stats', () => {
  it('adds up a finished match with friends apart from one with bots', () => {
    let p = freshProgress();
    p = earn(p, { add: { points: 80 }, round: { won: true }, match: { won: true, rules: ['stacking', 'jumpIn'] } }, friends).next;
    p = earn(p, { round: { won: false }, match: { won: false, rules: ['stacking'] } }, bots).next;
    p = earn(p, { round: { won: true }, match: { won: true, rules: ['stacking'] } }, bots).next;
    expect(p.stats).toMatchObject({ matches: 3, onlineWins: 1, botWins: 1, friendMatches: 1, hosted: 0, points: 80, table: 9 });
    expect(winRate(p.stats)).toBeCloseTo(2 / 3);
    expect(favouriteRule(p.stats)).toEqual({ game: 'anun', rule: 'stacking', n: 3 });
  });

  it('keeps the best of peaks instead of adding them', () => {
    let p = freshProgress();
    for (const stack of [6, 14, 8]) p = earn(p, { peak: { stack } }, bots).next;
    expect(p.stats.stack).toBe(14);
  });

  it('has no win rate and no favourite rule before the first match', () => {
    const { stats } = freshProgress();
    expect(winRate(stats)).toBeNull();
    expect(favouriteRule(stats)).toBeNull();
  });
});

describe('medals', () => {
  it('offers at least 18 of them over three tracks, each with rising goals', () => {
    expect(MEDALS.length).toBeGreaterThanOrEqual(18);
    expect(new Set(MEDALS.map((m) => m.track))).toEqual(new Set(TRACKS));
    for (const m of MEDALS) expect(m.goals[0] < m.goals[1] && m.goals[1] < m.goals[2]).toBe(true);
  });

  it('awards a tier once, with XP and coins on top of the ordinary reward', () => {
    const goal = medalOf('ears').goals[0];
    const before = earn(freshProgress(), { add: { catches: goal - 1 } }, bots);
    expect(before.haul.medals.some((m) => m.id === 'ears')).toBe(false);
    const hit = earn(before.next, { add: { catches: 1 } }, bots);
    expect(hit.haul.medals).toEqual([{ id: 'ears', tier: 1 }]);
    expect(hit.haul.xp).toBeGreaterThan(0);
    expect(hit.next.coins).toBe(before.next.coins + hit.haul.coins);
    const again = earn(hit.next, { peak: { combo: 2 } }, bots);
    expect(again.haul).toMatchObject({ medals: [], xp: 0, coins: 0 });
  });

  it('awards every tier that one big result passes', () => {
    const [, , gold] = medalOf('stack').goals;
    const { haul, next } = earn(freshProgress(), { peak: { stack: gold } }, bots);
    expect(haul.medals.filter((m) => m.id === 'stack').map((m) => m.tier)).toEqual([1, 2, 3]);
    expect(next.medals.stack).toBe(3);
  });

  it('counts completion by tiers, overall and per track', () => {
    const p = earn(freshProgress(), { peak: { stack: 1000 } }, bots).next;
    expect(completion(p.medals, 'action').done).toBe(3);
    expect(completion(p.medals, 'social').done).toBe(0);
    expect(completion(p.medals).total).toBe(MEDALS.length * 3);
  });
});

describe('unlocks', () => {
  const locked = FRAMES.find((f) => f.level > 5)!;

  it('opens a frame by level, by coins, or for everybody in sandbox mode', () => {
    expect(FRAMES.length).toBeGreaterThanOrEqual(12);
    const me = { level: 1, owned: [] as string[], medals: {}, sandbox: false };
    expect(isOpen(locked, me)).toBe(false);
    expect(isOpen(locked, { ...me, level: locked.level })).toBe(true);
    expect(isOpen(locked, { ...me, owned: [locked.key] })).toBe(true);
    expect(isOpen(locked, { ...me, sandbox: true })).toBe(true);
  });

  it('opens a title with its medal', () => {
    const title = TITLES.find((x) => x.medal?.id === 'jump')!;
    const me = { level: 1, owned: [], medals: {}, sandbox: false };
    expect(isOpen(title, me)).toBe(false);
    expect(isOpen(title, { ...me, medals: { jump: title.medal!.tier } })).toBe(true);
  });

  it('opens what VATRA gives with its medal, and with nothing else', () => {
    const rich = { level: 99, owned: ['frame:ashen', 'back:vatra'], medals: {}, sandbox: false };
    const gates = [...FRAMES, ...TITLES, gateOf('back', 'vatra')!].filter((g) => g.medal?.id === 'vatra');
    const open = (tier: 0 | 1 | 2 | 3): string[] => gates.filter((g) => isOpen(g, { ...rich, medals: tier ? { vatra: tier } : {} })).map((g) => g.key);
    expect(open(0)).toEqual([]);
    expect(open(1)).toEqual(['frame:forged', 'title:vatraWalker']);
    expect(open(2)).toEqual(['frame:forged', 'frame:horizon', 'title:vatraWalker', 'title:horizonBreaker', 'back:vatra']);
    expect(open(3)).toHaveLength(gates.length);
    expect(cleanOwned(rich.owned)).toEqual([]);
  });
});

/* ------------------------------------------------------------ backup file */

const PIC = 'data:image/webp;base64,UklGRg==';
const sticker = { id: stickerId(PIC), name: 'cat', data: PIC };
const bundle = (): Bundle => ({
  identity: { name: 'Mavka', avatar: 'img', frame: 'neon', title: 'stackSurvivor', medal: 'stack', designs: [{ ...PACKS.solar, world: 'pixel', piles: 'farLeft', shout: 'neon', theme: 'neon', skin: 'noir', back: 'tide' }, { ...PACKS.sakura, world: 'plain', piles: 'pair', shout: 'mix' }, { ...PACKS.tavern, world: 'plain', piles: 'pair', shout: 'mix' }, { ...PACKS.rain, world: 'pixel', piles: 'farLeft', shout: 'mix', call: 'drop' }], slot: 2, covers: [false, false, true, false], symbols: true, sandbox: false, pins: [sticker.id, 'laugh', null, null, null, null, null, null, null] },
  progress: earn(freshProgress(), { add: { points: 320 }, peak: { stack: 12 }, match: { won: true, rules: ['jumpIn'] } }, friends).next,
  owned: [FRAMES.filter((f) => f.price > 0).at(-1)!.key, 'theme:sakura', 'call:horn'],
  picture: PIC,
  cover: PIC,
  stickers: [sticker],
});

describe('backup file', () => {
  it('brings everything back on another device', () => {
    expect(unpackProfile(packProfile(bundle()))).toEqual(bundle());
  });

  it('reads a file from before there were design slots', () => {
    const raw = JSON.parse(packProfile(bundle())) as Record<string, any>;
    delete raw.identity.designs;
    delete raw.identity.slot;
    Object.assign(raw.identity, { theme: 'reef', skin: 'bloc', back: 'petals' });
    const { identity } = unpackProfile(JSON.stringify(raw));
    expect(identity.slot).toBe(0);
    expect(identity.designs[0]).toEqual({ ...STARTERS[0], theme: 'reef', skin: 'bloc', back: 'petals' });
    expect(identity.designs.slice(1)).toEqual(STARTERS.slice(1));
  });

  it('refuses files that are not a profile, are damaged, or come from a newer version', () => {
    const text = packProfile(bundle());
    const reason = (s: string): string => {
      try {
        unpackProfile(s);
        return 'accepted';
      } catch (e) {
        return e instanceof BundleError ? e.reason : 'crashed';
      }
    };
    expect(reason('{"hello":1}')).toBe('foreign');
    expect(reason(text.slice(0, -40))).toBe('damaged');
    expect(reason(text.replace('"v":1', '"v":99'))).toBe('newer');
  });

  it('drops anything in the file that the game would not have written', () => {
    const raw = JSON.parse(packProfile(bundle())) as Record<string, any>;
    raw.identity.frame = 'admin';
    raw.identity.pins = ['~forged', 'laugh'];
    raw.progress.xp = 'lots';
    raw.progress.medals = { stack: 9, hacker: 3 };
    raw.owned = ['frame:nope', 7];
    raw.picture = 'https://example.com/track.png';
    raw.cover = 'https://example.com/track.png';
    raw.stickers = [{ id: '~forged', name: 'x', data: PIC }, { id: sticker.id, name: 'cat', data: 'data:image/svg+xml,<svg/>' }];
    const out = unpackProfile(JSON.stringify(raw));
    expect(out.identity).toMatchObject({ frame: 'none', avatar: 'p0', covers: [false, false, false, false], pins: [null, 'laugh', null, null, null, null, null, null, null] });
    expect(out.progress.xp).toBe(0);
    expect(out.progress.medals).toEqual({});
    expect(out).toMatchObject({ owned: [], picture: null, cover: null, stickers: [] });
  });
});

/* ------------------------------------------------------------ storage */

const memory = (): { text: TextStore; files: FileStore; box: Map<string, unknown>; lines: Map<string, string> } => {
  const box = new Map<string, unknown>();
  const lines = new Map<string, string>();
  return {
    box,
    lines,
    text: { getItem: (k) => lines.get(k) ?? null, setItem: (k, v) => void lines.set(k, v), removeItem: (k) => void lines.delete(k) },
    files: {
      get: async (k) => box.get(k),
      put: async (k, v) => void box.set(k, v),
      delete: async (k) => void box.delete(k),
      keys: async () => [...box.keys()],
    },
  };
};

describe('storage', () => {
  it('keeps small records as text and pictures as binary files, and finds both after a restart', async () => {
    const m = memory();
    const first = new LocalProfileStorage(m.text, m.files);
    await first.save('progress', { ...freshProgress(), coins: 70 });
    await first.putPicture(PIC);
    await first.putCover(PIC);
    await first.putSticker(sticker);
    await first.putOwned(['frame:neon']);
    expect([...m.box.values()].filter((v) => v instanceof Blob || (v as { blob?: unknown }).blob instanceof Blob)).toHaveLength(3);
    expect([...m.lines.values()].join()).not.toContain('base64');

    const second = new LocalProfileStorage(m.text, m.files);
    expect(cleanProgress(await second.load('progress')).coins).toBe(70);
    expect(await second.loadMedia()).toEqual({ picture: PIC, cover: PIC, stickers: [sticker], owned: ['frame:neon'] });
    await second.dropSticker(sticker.id);
    expect((await second.loadMedia()).stickers).toEqual([]);
  });

  it('keeps the picture and purchases as text where IndexedDB is blocked', async () => {
    const m = memory();
    const no = async (): Promise<never> => {
      throw new Error('blocked');
    };
    const blocked: FileStore = { get: no, put: no, delete: no, keys: no };
    const first = new LocalProfileStorage(m.text, blocked);
    await first.putPicture(PIC);
    await first.putCover(PIC);
    await first.putOwned(['frame:neon']);
    expect(await new LocalProfileStorage(m.text, blocked).loadMedia()).toEqual({ picture: PIC, cover: PIC, stickers: [], owned: ['frame:neon'] });
    await first.putPicture(null);
    await first.putCover(null);
    expect(await first.loadMedia()).toMatchObject({ picture: null, cover: null });
  });

  it('reads damaged records as a fresh start', () => {
    const m = memory();
    m.lines.set('anun.profile', '{"xp":');
    expect(cleanProgress(new LocalProfileStorage(m.text, m.files).cached('progress'))).toEqual(freshProgress());
  });
});
