import { describe, expect, it } from 'vitest';
import { cleanProgress, earn } from '../../../profile/progress';
import type { FileStore, TextStore } from '../../../profile/storage';
import { ITEM_IDS } from '../items/items';
import { satchel, type Satchel } from '../maps/satchel';
import { plainStone, stone } from '../maps/waystones';
import { CLASSES } from '../player/classes';
import { hazardsOf, pageOf, pagesOf } from '../progression/codex';
import { boons, boonsOf, buy, cleanLevels, costOf, dayOf, forge, fullLevels, ledgerOf, merge, mastery, PASSIVE_IDS, PASSIVES, PLAIN_BOONS, MASTERS, setOpen, together, type Ledger } from '../progression/forge';
import { bringHome, cleanHaul, type Fresh, type Haul } from '../progression/haul';
import { rewardsDue, rewardStep, REWARDS } from '../progression/rewards';
import { KEYS, packLedger, unpackLedger, Vault } from '../progression/store';
import { en } from '../words/forge.en';
import { uk } from '../words/forge.uk';
import { freshLine } from '../words/fresh';
import { BIOMES } from '../world/plan';

const DAY = '2026-12-30';
const haul = (more: Partial<Haul> = {}): Haul => ({
  module: 'expedition', seals: [], won: true, time: 640, loop: 0, tier: 1, segments: 0,
  lands: [{ id: 'crypts', foes: 80, masters: ['warden'], time: 640, done: true }],
  ash: 60, stones: [2], items: { whetstone: 2 }, cls: 'ranger', path: null, ...more,
});
const home = (l: Ledger, more: Partial<Haul> = {}) => bringHome(l, haul(more), DAY, () => 0.4);
const rich = (ash: number): Ledger => forge({ bag: { ...satchel(null), ash } });
const frozen = <T>(v: T): T => {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) for (const q of Object.values(Object.freeze(v))) frozen(q);
  return v;
};

describe('passives of the forge', () => {
  it('has about ten of them, each with three to five levels that cost more and more', () => {
    expect(PASSIVE_IDS.length).toBe(10);
    for (const id of PASSIVE_IDS) {
      const { cost } = PASSIVES[id];
      expect(cost.length).toBeGreaterThanOrEqual(3);
      expect(cost.length).toBeLessThanOrEqual(5);
      for (let i = 1; i < cost.length; i++) expect(cost[i]!).toBeGreaterThan(cost[i - 1]!);
    }
  });

  it('takes the ash and gives the level, and nothing is changed in place', () => {
    const l = frozen(rich(100));
    const next = buy(l, 'heart');
    expect(next.levels.heart).toBe(1);
    expect(next.bag.ash).toBe(100 - costOf(l, 'heart')!);
    expect(l.levels).toEqual({});
  });

  it('sells nothing without the ash, and nothing above the last level', () => {
    const poor = rich(1);
    expect(buy(poor, 'heart')).toBe(poor);
    const full = forge({ ...rich(1e6), levels: fullLevels() });
    expect(costOf(full, 'heart')).toBeNull();
    expect(buy(full, 'heart')).toBe(full);
  });

  it('changes nothing for somebody who has bought nothing', () => {
    expect(boons(forge(null))).toEqual(PLAIN_BOONS);
    expect(boonsOf({})).toEqual(PLAIN_BOONS);
  });

  it('stays gentle at the very top: a friend without anything is still of use', () => {
    const top = boonsOf(fullLevels());
    expect(top.hp).toBeGreaterThan(1);
    expect(top.hp).toBeLessThanOrEqual(1.25);
    expect(top.heal).toBeLessThanOrEqual(1.35);
    expect(top.flasks[0] + top.flasks[1]).toBeLessThanOrEqual(3);
    expect(top.raise).toBeGreaterThanOrEqual(0.6);
    expect(top.raise).toBeLessThan(1);
    expect(top.gauge).toBeLessThanOrEqual(1);
    expect(top.ash).toBeLessThanOrEqual(1.3);
  });

  it('checks what comes over the line', () => {
    expect(cleanLevels({ heart: 3, flask: 99, purse: -1, brew: 'x', spark: 1.7, other: 2 })).toEqual({ heart: 3, flask: PASSIVES.flask.cost.length, spark: 1 });
    expect(cleanLevels('nonsense')).toEqual({});
  });

  it('adds up what a party shares, but the free chests are those of one', () => {
    const a = boonsOf({ purse: 2, key: 1 });
    const b = boonsOf({ purse: 1, key: 3 });
    expect(together([a, b])).toEqual({ souls: a.souls + b.souls, chests: 3 });
    expect(together([])).toEqual({ souls: 0, chests: 0 });
  });
});

describe('what somebody brings home', () => {
  it('adds ash and stones, and keeps the bests', () => {
    const l = frozen(forge(null));
    const { ledger, news } = home(l, { tier: 2 });
    expect(ledger.bag.ash).toBe(60);
    expect(ledger.bag.stones.some((s) => s.tier === 2)).toBe(true);
    expect(ledger.tier).toBe(2);
    expect(ledger.lands.crypts).toEqual({ first: DAY, runs: 1, won: 1, foes: 80, masters: 1, best: 640, tier: 2 });
    expect(ledger.masters).toEqual({ warden: 1 });
    expect(ledger.items).toEqual({ whetstone: 2 });
    expect(news).toContainEqual({ k: 'land', id: 'crypts' });
    expect(news).toContainEqual({ k: 'best', what: 'tier', n: 2 });
    expect(news).toContainEqual({ k: 'master', id: 'warden' });
    expect(news).toContainEqual({ k: 'item', id: 'whetstone' });
  });

  it('says a thing once', () => {
    const once = home(forge(null)).ledger;
    const again = home(once, { time: 700, lands: [{ id: 'crypts', foes: 20, masters: ['warden'], time: 700, done: true }] });
    expect(again.news).toEqual([]);
    expect(again.ledger.lands.crypts).toMatchObject({ runs: 2, won: 2, foes: 100, masters: 2, best: 640 });
    const quick = home(once, { lands: [{ id: 'crypts', foes: 20, masters: ['warden'], time: 500, done: true }] });
    expect(quick.news).toEqual([{ k: 'time', id: 'crypts', n: 500 }]);
  });

  it('counts a lost run, but not its time', () => {
    const { ledger } = home(forge(null), { won: false, tier: 0, lands: [{ id: 'coast', foes: 12, masters: [], time: 90, done: false }] });
    expect(ledger.tier).toBe(0);
    expect(ledger.lands.coast).toMatchObject({ runs: 1, won: 0, foes: 12, best: 0 });
    expect(ledger.classes.ranger).toEqual({ runs: 1, won: 0, tier: 0 });
  });

  it('knows a drift, a loop and the last of the fourteen lands', () => {
    const many = BIOMES.map((id) => ({ id, foes: 5, masters: [], time: 100, done: true }));
    const { ledger, news } = home(forge(null), { module: 'drift', tier: 0, segments: 14, loop: 1, lands: many });
    expect(ledger.drift).toBe(14);
    expect(ledger.loop).toBe(1);
    expect(news).toContainEqual({ k: 'best', what: 'drift', n: 14 });
    expect(news).toContainEqual({ k: 'best', what: 'loop', n: 1 });
    expect(news.filter((n) => n.k === 'atlas')).toHaveLength(1);
    expect(home(ledger, { module: 'drift', segments: 3 }).news.some((n) => n.k === 'atlas')).toBe(false);
  });

  it('lets a class grow into its master', () => {
    let l = forge(null);
    expect(mastery(l, 'ranger')).toBe(0);
    const first = home(l);
    expect(first.news).toContainEqual({ k: 'class', id: 'ranger', n: 1 });
    l = home(first.ledger, { tier: 5 }).ledger;
    expect(mastery(l, 'ranger')).toBe(2);
    l = home(l, { tier: 10 }).ledger;
    expect(mastery(l, 'ranger')).toBe(3);
    expect(mastery(l, 'cleric')).toBe(0);
  });

  it('makes something sound out of whatever is given to it', () => {
    const odd = cleanHaul({ module: 7, won: 'yes', tier: 99, loop: NaN, lands: [{ id: 'moon' }, { id: 'dunes', foes: -4, time: Infinity }, null], ash: 1e12, stones: [2, 40, 'x'], items: { ['__proto__']: 1, spurs: 3 }, cls: 'king' });
    expect(odd.tier).toBe(10);
    expect(odd.loop).toBe(0);
    expect(odd.lands).toEqual([{ id: 'dunes', foes: 0, masters: [], time: 0, done: false }]);
    expect(odd.stones).toEqual([2, 10]);
    expect(odd.items).toEqual({ spurs: 3 });
    expect(odd.cls).toBe('warrior');
    expect(() => bringHome(forge(null), odd, DAY)).not.toThrow();
  });
});

describe('rewards in the hub', () => {
  const at = (more: Partial<Ledger>): number => rewardStep(forge(more));
  it('come at tier 3, at tier 5 or six lands of drift, at tier 10 or the second loop', () => {
    expect([at({}), at({ tier: 2 }), at({ tier: 3 }), at({ tier: 4 }), at({ tier: 5 }), at({ tier: 9 }), at({ tier: 10 })]).toEqual([0, 0, 1, 1, 2, 2, 3]);
    expect([at({ drift: 5 }), at({ drift: 6 }), at({ loop: 1 }), at({ loop: 2 })]).toEqual([0, 2, 0, 3]);
    expect(REWARDS.map((r) => r.id)).toEqual(['walker', 'breaker', 'sovereign']);
  });

  it('come only once', () => {
    const first = home(forge(null), { tier: 3 });
    expect(first.news.filter((n) => n.k === 'reward')).toEqual([{ k: 'reward', id: 'walker' }]);
    expect(first.ledger.won).toEqual(['walker']);
    expect(home(first.ledger, { tier: 4 }).news.some((n) => n.k === 'reward')).toBe(false);
    expect(rewardsDue(first.ledger)).toEqual([]);
    const high = home(first.ledger, { tier: 10 });
    expect(high.news.filter((n) => n.k === 'reward').map((n) => n.k === 'reward' && n.id)).toEqual(['breaker', 'sovereign']);
  });

  it('do not come while everything is unlocked, and not afterwards for what was done then', () => {
    const open = setOpen(forge(null), true);
    expect(boons(open)).toEqual(boonsOf(fullLevels()));
    const run = home(open, { tier: 10, loop: 3, segments: 9, module: 'drift' });
    expect(run.news.some((n) => n.k === 'reward' || n.k === 'best')).toBe(false);
    expect(run.ledger.bag.ash).toBe(60);
    expect(run.ledger.lands.crypts?.runs).toBe(1);
    expect(rewardStep(run.ledger)).toBe(0);
    // The old way of the page writes down the depth in the satchel, too.
    const shut = setOpen({ ...run.ledger, bag: { ...run.ledger.bag, deep: 10 } }, false);
    expect(rewardStep(forge(shut))).toBe(0);
    expect(boons(shut)).toEqual(PLAIN_BOONS);
    expect(rewardsDue(home(shut, { tier: 3 }).ledger)).toEqual([]);
    expect(home(shut, { tier: 3 }).ledger.won).toEqual(['walker']);
  });

  it('are kept when somebody unlocks everything afterwards', () => {
    const l = setOpen(home(forge(null), { tier: 5 }).ledger, true);
    expect(rewardStep(l)).toBe(2);
    expect(l.won).toEqual(['walker', 'breaker']);
  });

  it('are a medal of the profile, one tier for each step', () => {
    const room = { game: 'vatra', players: 1, humans: 1, hosting: true };
    const one = earn(cleanProgress(null), { peak: { vatra: 1 } }, room);
    expect(one.haul.medals).toEqual([{ id: 'vatra', tier: 1 }]);
    expect(earn(one.next, { peak: { vatra: 1 } }, room).haul.medals).toEqual([]);
    expect(earn(one.next, { peak: { vatra: 3 } }, room).haul.medals).toEqual([{ id: 'vatra', tier: 2 }, { id: 'vatra', tier: 3 }]);
  });
});

describe('repair and migration', () => {
  it('begins with what lies in the old satchel', () => {
    const old: Satchel = { ...satchel(null), ash: 321, stones: [stone(5, 4), plainStone(9)], deep: 3, cls: 'reaper', tps: true };
    const l = ledgerOf(null, old);
    expect(l.bag).toMatchObject({ ash: 321, cls: 'reaper', tps: true, deep: 3 });
    expect(l.bag.stones.map((s) => s.seed)).toEqual([5, 9]);
    expect(l.tier).toBe(3);
    expect(l.won).toEqual([]);
    expect(rewardsDue(l)).toEqual(['walker']);
  });

  it('mends a record field by field', () => {
    const good = home(home(forge(null), { tier: 6 }).ledger, { cls: 'cleric' }).ledger;
    const bad = { ...JSON.parse(JSON.stringify(good)), loop: 'many', drift: -3, levels: { heart: 77, junk: 1 }, won: ['walker', 'king', 'walker'], lands: { ...good.lands, moon: { runs: 3 }, dunes: 'sand', coast: { foes: 5, first: 12 } }, classes: { cleric: { runs: 1, won: 1, tier: 2 }, king: { runs: 9 } }, items: { whetstone: 4, '<b>': 2 } };
    const l = forge(bad);
    expect(l.bag.ash).toBe(120);
    expect([l.tier, l.loop, l.drift]).toEqual([6, 0, 0]);
    expect(l.levels).toEqual({ heart: PASSIVES.heart.cost.length });
    expect(l.won).toEqual(['walker']);
    expect(Object.keys(l.lands).sort()).toEqual(['coast', 'crypts']);
    expect(l.lands.coast).toEqual({ first: '', runs: 1, won: 0, foes: 5, masters: 0, best: 0, tier: 0 });
    expect(Object.keys(l.classes)).toEqual(['cleric']);
    expect(l.items).toEqual({ whetstone: 4 });
  });

  it('is the same after it was cleaned twice', () => {
    const l = home(forge(null), { tier: 7, module: 'drift', segments: 3 }).ledger;
    expect(forge(JSON.parse(JSON.stringify(l)))).toEqual(l);
    for (const junk of [null, undefined, 3, 'x', [], { v: 99 }]) expect(forge(junk).tier).toBe(0);
  });
});

describe('files', () => {
  it('goes out and comes back whole', () => {
    const l = buy(home(forge(null), { tier: 6 }).ledger, 'heart');
    const text = packLedger(l);
    expect(JSON.parse(text)).toMatchObject({ app: 'anun.io/vatra', v: 1 });
    expect(unpackLedger(text)).toEqual(l);
  });

  it('says why a file does not do', () => {
    const why = (text: string): string => {
      try {
        unpackLedger(text);
      } catch (e) {
        return (e as { reason: string }).reason;
      }
      return 'fine';
    };
    const text = packLedger(forge(null));
    expect(why(text.slice(0, 60))).toBe('damaged');
    expect(why('hello')).toBe('foreign');
    expect(why('{"app":"anun.io/profile","v":1}')).toBe('foreign');
    expect(why('null')).toBe('foreign');
    expect(why(text.replace('"v":1', '"v":2'))).toBe('newer');
    expect(why(text)).toBe('fine');
  });

  it('keeps the better of both', () => {
    const mine = frozen(buy(home(forge({ bag: { ...satchel(null), ash: 100 } }), { tier: 4, lands: [{ id: 'crypts', foes: 80, masters: ['warden'], time: 640, done: true }] }).ledger, 'heart'));
    const theirs = frozen(forge({
      ...home(forge(null), { tier: 2, loop: 1, cls: 'cleric', lands: [{ id: 'crypts', foes: 10, masters: ['warden'], time: 300, done: true }, { id: 'dunes', foes: 7, masters: [], time: 60, done: false }] }).ledger,
      levels: { heart: 3, purse: 1 }, won: ['walker'],
    }));
    const both = merge(mine, theirs);
    expect(both.bag.ash).toBe(Math.max(mine.bag.ash, theirs.bag.ash));
    expect([both.tier, both.loop]).toEqual([4, 1]);
    expect(both.levels).toEqual({ heart: 3, purse: 1 });
    expect(both.lands.crypts).toMatchObject({ foes: 80, best: 300, tier: 4 });
    expect(both.lands.dunes?.foes).toBe(7);
    expect(both.won).toEqual(['walker']);
    expect(Object.keys(both.classes).sort()).toEqual(['cleric', 'ranger']);
    expect(both.bag.cls).toBe(mine.bag.cls);
    for (const s of [...mine.bag.stones, ...theirs.bag.stones]) expect(both.bag.stones).toContainEqual(s);
    // The same file twice gives nothing more.
    expect(merge(both, theirs)).toEqual(both);
  });
});

/* ------------------------------------------------------------ the store */

function shelf(works = true): FileStore & { data: Map<string, unknown>; works: boolean; puts: number } {
  const data = new Map<string, unknown>();
  const need = (s: { works: boolean }): void => {
    if (!s.works) throw new Error('blocked');
  };
  return {
    data, works, puts: 0,
    async get(k) { need(this); return structuredClone(data.get(k)); },
    async put(k, v) { need(this); this.puts++; data.set(k, structuredClone(v)); },
    async delete(k) { need(this); data.delete(k); },
    async keys() { need(this); return [...data.keys()]; },
  };
}
function text(works = true): TextStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  const need = (): void => {
    if (!works) throw new Error('blocked');
  };
  return { data, getItem: (k) => (need(), data.get(k) ?? null), setItem: (k, v) => (need(), void data.set(k, v)), removeItem: (k) => (need(), void data.delete(k)) };
}
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

describe('where it is kept', () => {
  it('takes over the satchel of an older version, and leaves it where it is', async () => {
    const t = text();
    const s = shelf();
    t.data.set(KEYS.bag, JSON.stringify({ ...satchel(null), ash: 77, deep: 4 }));
    const l = await new Vault(t, s, 1).open();
    expect([l.bag.ash, l.tier]).toEqual([77, 4]);
    expect(t.data.has(KEYS.bag)).toBe(true);
    expect((s.data.get(KEYS.ledger) as Ledger).bag.ash).toBe(77);
  });

  it('writes after a while, many changes at once, and is there again the next time', async () => {
    const [t, s] = [text(), shelf()];
    const v = new Vault(t, s, 5);
    let l = await v.open();
    const before = s.puts;
    for (let i = 0; i < 9; i++) v.keep((l = { ...l, bag: { ...l.bag, ash: l.bag.ash + 10 } }));
    expect(s.puts).toBe(before);
    // The satchel is what the first picture is drawn from, so it does not wait.
    expect(JSON.parse(t.data.get(KEYS.bag)!).ash).toBe(90);
    await wait(40);
    expect(s.puts).toBe(before + 1);
    expect((await new Vault(t, s, 5).open()).bag.ash).toBe(90);
  });

  it('loses nothing when the page is closed in the middle', async () => {
    const [t, s] = [text(), shelf()];
    const v = new Vault(t, s, 1e6);
    const l = await v.open();
    s.works = false;
    v.keep({ ...l, tier: 6, bag: { ...l.bag, ash: 5 } });
    v.leave();
    s.works = true;
    const next = await new Vault(t, s, 1).open();
    expect([next.tier, next.bag.ash]).toEqual([6, 5]);
    expect(t.data.has(KEYS.spare)).toBe(false);
  });

  it('believes the satchel in ash and stones when an older page has played on', async () => {
    const [t, s] = [text(), shelf()];
    const v = new Vault(t, s, 1);
    v.keep({ ...(await v.open()), tier: 5, loop: 1 });
    await v.flush();
    t.data.set(KEYS.bag, JSON.stringify({ ...satchel(null), ash: 444, deep: 7 }));
    const l = await new Vault(t, s, 1).open();
    expect([l.bag.ash, l.tier, l.loop]).toEqual([444, 7, 1]);
  });

  it('comes back from the shelf when the satchel is gone', async () => {
    const [t, s] = [text(), shelf()];
    const v = new Vault(t, s, 1);
    const l = await v.open();
    v.keep({ ...l, bag: { ...l.bag, ash: 60, cls: 'weaver' } });
    await v.flush();
    t.data.clear();
    const next = await new Vault(t, s, 1).open();
    expect([next.bag.ash, next.bag.cls]).toEqual([60, 'weaver']);
    expect(JSON.parse(t.data.get(KEYS.bag)!).ash).toBe(60);
  });

  it('waits for the shelf before it believes an empty satchel', async () => {
    const [t, s] = [text(), shelf()];
    const v = new Vault(t, s, 1);
    v.keep({ ...(await v.open()), bag: { ...satchel(null), ash: 900 } });
    await v.flush();
    // The satchel is still there: whatever changes in the first moments is the newest.
    const w = new Vault(t, s, 1);
    const opening = w.open();
    w.tuck({ ...satchel(null), ash: 880 });
    expect((await opening).bag.ash).toBe(880);
    // It is gone: a page that has just begun knows nothing yet.
    t.data.clear();
    const x = new Vault(t, s, 1);
    const again = x.open();
    x.tuck({ ...satchel(null), ash: 0 });
    expect((await again).bag.ash).toBe(880);
    expect(JSON.parse(t.data.get(KEYS.bag)!).ash).toBe(880);
  });

  it('keeps to plain text without the shelf, and to its memory without both', async () => {
    const t = text();
    const v = new Vault(t, shelf(false), 1);
    v.keep({ ...(await v.open()), tier: 4 });
    await v.flush();
    expect((await new Vault(t, shelf(false), 1).open()).tier).toBe(4);
    for (const none of [null, text(false)]) {
      const m = new Vault(none, shelf(false), 1);
      m.keep({ ...(await m.open()), tier: 8 });
      await m.flush();
      expect(m.ledger.tier).toBe(8);
    }
  });

  it('does not take away what another tab has won', async () => {
    const [t, s] = [text(), shelf()];
    const [a, b] = [new Vault(t, s, 1e6), new Vault(t, s, 1e6)];
    const [la, lb] = [await a.open(), await b.open()];
    a.keep({ ...la, tier: 5, won: ['walker', 'breaker'] });
    await a.flush();
    b.keep({ ...lb, loop: 1 });
    await b.flush();
    const l = await new Vault(t, s, 1).open();
    expect([l.tier, l.loop, l.won.length]).toEqual([5, 1, 2]);
  });

  it('can be put in the place of the old one, whatever that was', async () => {
    const [t, s] = [text(), shelf()];
    const v = new Vault(t, s, 1e6);
    v.keep({ ...(await v.open()), tier: 9 });
    await v.flush();
    await v.replace(forge({ tier: 1 }));
    expect((await new Vault(t, s, 1).open()).tier).toBe(1);
  });
});

describe('the codex', () => {
  it('has a page for every land, closed until somebody was there', () => {
    const none = pagesOf(forge(null));
    expect(none.map((p) => p.id)).toEqual([...BIOMES]);
    expect(none.every((p) => !p.known)).toBe(true);
    const { ledger } = home(forge(null));
    expect(pageOf(ledger, 'crypts')).toMatchObject({ known: true, master: 'warden', log: { foes: 80 } });
    expect(pageOf(ledger, 'crypts').foes).toContain('bones');
    expect(pagesOf(setOpen(forge(null), true)).every((p) => p.known)).toBe(true);
  });
  it('names the hazards of a land from its rules', () => {
    expect(hazardsOf('foundry')).toEqual(expect.arrayContaining(['chasm', 'gears', 'steams']));
    expect(hazardsOf('ashwood')).toContain('brush');
    expect(hazardsOf('astral')).toEqual(expect.arrayContaining(['abyss', 'low']));
    for (const id of BIOMES) expect(hazardsOf(id).length).toBeGreaterThan(0);
  });
});

describe('words', () => {
  const flat = (v: unknown, at = ''): [string, string][] =>
    typeof v === 'string' ? [[at, v]] : typeof v === 'function' ? [1, 2, 5, 12, 21].map((n): [string, string] => [`${at}(${n})`, String((v as (...all: number[]) => string)(n, n))]) : Object.entries(v as object).flatMap(([k, q]) => flat(q, `${at}.${k}`));
  it('says everything in both languages, each in its own letters', () => {
    const [a, b] = [flat(en), flat(uk)];
    expect(b.map(([k]) => k)).toEqual(a.map(([k]) => k));
    for (const [k, s] of a) expect(`${k} ${s.replace(/[^а-яіїєґ]/giu, '')}`).toBe(`${k} `);
    for (const [k, s] of b) {
      expect(`${k} ${s.replace(/[^ыэъё'"]/giu, '')}`).toBe(`${k} `);
      expect(`${k} ${s.replace(/ANUN\.io|VATRA|\.anun/g, '').replace(/[^a-z]/gi, '')}`).toBe(`${k} `);
    }
    for (const [k, s] of [...a, ...b]) expect(`${k}: ${s}`).not.toMatch(/undefined|NaN|\{|  /);
  });
  it('has a word for every passive, land, hazard, class and reward', () => {
    expect(Object.keys(en.passives)).toEqual([...PASSIVE_IDS]);
    expect(Object.keys(en.lands)).toEqual([...BIOMES]);
    expect(Object.keys(en.masteries)).toEqual([...CLASSES]);
    for (const id of BIOMES) for (const h of hazardsOf(id)) expect(en.hazards[h]).toBeTruthy();
  });
});

it('writes a day the way it is on the clock of the player', () => {
  expect(dayOf(new Date(2026, 11, 30, 1, 5))).toBe('2026-12-30');
});

describe('the page at the end', () => {
  it('has a line for everything that can be new', () => {
    const all: Fresh[] = [
      { k: 'reward', id: 'walker' }, { k: 'atlas' }, { k: 'best', what: 'tier', n: 4 }, { k: 'best', what: 'loop', n: 1 }, { k: 'best', what: 'drift', n: 5 },
      { k: 'class', id: 'weaver', n: 2 }, { k: 'land', id: 'coast' }, { k: 'time', id: 'canals', n: 184 }, ...MASTERS.map((id): Fresh => ({ k: 'master', id })), ...ITEM_IDS.map((id): Fresh => ({ k: 'item', id })),
    ];
    for (const lang of ['en', 'uk'] as const)
      for (const n of all) {
        const line = freshLine(n, lang);
        expect(line, JSON.stringify(n)).toMatch(/\S/);
        expect(line, JSON.stringify(n)).not.toMatch(/undefined|null|NaN/);
      }
    expect(freshLine({ k: 'time', id: 'canals', n: 184 }, 'en')).toContain('3:04');
    expect(freshLine({ k: 'item', id: 'something-newer' }, 'uk')).toBe('');
  });
});
