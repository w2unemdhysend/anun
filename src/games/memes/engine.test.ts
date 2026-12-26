import { describe, expect, it } from 'vitest';
import { ALL_TEMPLATES, PACK_IDS, TEMPLATES } from './catalog';
import { memes } from './core';
import { applyAction, createMatch, DEFAULT_RULES, grow, keyOf, viewFor, type Action, type GameEvent, type GameState, type Rules, lacksKind, pool } from './engine';
import { cleanMeme, MAX_BOXES, sheetOf, startBoxes, type Meme } from './meme';
import { TOPIC_COUNT } from './topics';

const rules = (r: Partial<Rules> = {}): Rules => ({ ...DEFAULT_RULES, ...r });
const match = (r: Partial<Rules> = {}, players = 4, seed = 11): GameState => createMatch({ players, rules: rules(r), seed }).state;

function play(s: GameState, ...actions: Action[]): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  for (const a of actions) {
    const r = applyAction(s, a);
    if ('error' in r) throw new Error(`${a.type}: ${r.error}`);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}
const errorOf = (s: GameState, a: Action): string | null => {
  const r = applyAction(s, a);
  return 'error' in r ? r.error : null;
};
const close = (s: GameState): GameState => play(s, { type: 'close', key: keyOf(s) }).state;
const say = (s: GameState, seat: number, text = `joke ${seat}`): Meme => ({ tpl: s.desks[seat]!.offers[0]!, sheet: 'over', boxes: cleanMeme({ tpl: 'x-x', boxes: [{ s: text }] })!.boxes });
const send = (s: GameState, seat: number, text?: string): GameState => play(s, { type: 'send', seat, meme: say(s, seat, text) }).state;
const sendAll = (s: GameState): GameState => s.desks.reduce((now, _d, seat) => send(now, seat), s);
/** Everybody gives every meme the same mark. */
function rateAll(s: GameState, mark: (author: number, judge: number) => number): GameState {
  while (s.phase === 'show') {
    const { by } = s.entries[s.at]!;
    if (s.rules.mode !== 'relax') for (let seat = 0; seat < s.desks.length; seat++) if (!by.includes(seat)) s = play(s, { type: 'rate', seat, n: mark(by[0]!, seat) }).state;
    s = close(s);
    if (s.phase === 'verdict') s = close(s);
  }
  return s;
}

describe('dealing templates', () => {
  it('gives everybody another picture', () => {
    const s = match({}, 12);
    expect(s.phase).toBe('write');
    const dealt = s.desks.map((d) => d.offers[0]);
    expect(new Set(dealt).size).toBe(12);
    expect(dealt.every((id) => TEMPLATES[id!])).toBe(true);
  });

  it('gives everybody the same one where that is the mode', () => {
    expect(new Set(match({ mode: 'same' }).desks.map((d) => d.offers[0])).size).toBe(1);
  });

  it('keeps to the packs of the room', () => {
    const [pack] = PACK_IDS;
    const s = match({ packs: [pack!] }, 12);
    const all = new Set(ALL_TEMPLATES.filter((t) => t.pack === pack).map((t) => t.id));
    expect(s.desks.every((d) => all.has(d.offers[0]!))).toBe(true);
  });

  it('can leave out what moves, or everything else', () => {
    for (const moving of ['still', 'moving'] as const) for (const d of match({ moving }, 12).desks) expect(!!TEMPLATES[d.offers[0]!]!.ms).toBe(moving === 'moving');
  });

  it('deals the templates of the room as well', () => {
    const own = [{ id: '~abcdefghijk', w: 640, h: 480, slots: [] }];
    const s = match({ packs: [], own }, 3);
    expect(s.desks.map((d) => d.offers[0])).toEqual(Array(3).fill('~abcdefghijk'));
  });

  it('shows no picture twice before all have been seen', () => {
    let s = match({ rounds: 3 }, 6);
    const seen: string[] = [];
    while (s.phase !== 'over') {
      if (s.phase === 'write') {
        seen.push(...s.desks.map((d) => d.offers[0]!));
        s = sendAll(s);
      }
      s = close(s);
    }
    expect(seen).toHaveLength(18);
    expect(new Set(seen).size).toBe(18);
  });

  it('swaps a picture as often as the rules say and keeps the ones before it', () => {
    let s = match({ swaps: 1 });
    s = play(s, { type: 'swap', seat: 2 }).state;
    expect(new Set(s.desks[2]!.offers).size).toBe(2);
    expect(errorOf(s, { type: 'swap', seat: 2 })).toBe('noSwaps');
    // The first one is still good to use.
    expect(errorOf(s, { type: 'send', seat: 2, meme: say(s, 2) })).toBeNull();
    expect(errorOf(match({ mode: 'same', swaps: 3 }), { type: 'swap', seat: 0 })).toBe('noSwaps');
  });
});

describe('writing', () => {
  it('takes a meme only on a picture that was dealt, and only with words', () => {
    const s = match();
    expect(errorOf(s, { type: 'send', seat: 0, meme: say(s, 1) })).toBe('foreign');
    expect(errorOf(s, { type: 'send', seat: 0, meme: { ...say(s, 0), boxes: [] } })).toBe('empty');
    expect(send(s, 0).desks[0]!.sent).toBe(true);
  });

  it('gives a sent meme back for a last change', () => {
    let s = send(match(), 1);
    expect(errorOf(s, { type: 'send', seat: 1, meme: say(s, 1) })).toBe('sent');
    s = play(s, { type: 'reopen', seat: 1 }).state;
    expect(s.desks[1]).toMatchObject({ sent: false, meme: { boxes: [{ s: 'joke 1' }] } });
  });

  it('leaves out whoever has written nothing', () => {
    const s = close(send(send(match(), 0), 3));
    expect(s.phase).toBe('show');
    expect(s.entries.map((e) => e.by[0]).sort()).toEqual([0, 3]);
  });

  it('goes straight to the scores of a round without memes', () => {
    const s = close(match());
    expect(s).toMatchObject({ phase: 'round', entries: [], gains: [0, 0, 0, 0] });
  });

  it('ignores a clock that belongs to a phase already over', () => {
    const s = match();
    const key = keyOf(s);
    expect(errorOf(close(sendAll(s)), { type: 'close', key })).toBe('wrongPhase');
  });

  it('gives a round with a topic one topic, another one each time', () => {
    let s = match({ mode: 'topic', rounds: 3 });
    const seen = [s.topic];
    while (s.phase !== 'over') if ((s = close(s)).phase === 'write') seen.push(s.topic);
    expect(new Set(seen).size).toBe(3);
    expect(seen.every((t) => typeof t === 'number' && t < TOPIC_COUNT)).toBe(true);
    expect(match().topic).toBeNull();
  });

  it("takes the friends' own topics first", () => {
    const s = match({ mode: 'topic', topics: 'Our cat\n\n  Our trip  ' });
    expect(['Our cat', 'Our trip']).toContain(s.topic);
  });
});

describe('rating', () => {
  const shown = (r: Partial<Rules> = {}, players = 4): GameState => close(sendAll(match(r, players)));

  it('does not let anybody rate their own meme', () => {
    const s = shown();
    const author = s.entries[0]!.by[0]!;
    expect(errorOf(s, { type: 'rate', seat: author, n: 5 })).toBe('own');
    expect(errorOf(s, { type: 'rate', seat: (author + 1) % 4, n: 6 })).toBe('badVote');
    expect(errorOf(s, { type: 'rate', seat: (author + 1) % 4, n: 2.5 })).toBe('badVote');
  });

  it('lets a judge change their mind until the next meme', () => {
    let s = shown();
    const seat = (s.entries[0]!.by[0]! + 1) % 4;
    s = play(s, { type: 'rate', seat, n: 2 }, { type: 'rate', seat, n: 4 }).state;
    expect(s.entries[0]!.votes[seat]).toBe(4);
  });

  it('adds the points up at the end of the round', () => {
    const s = rateAll(shown(), (author) => author + 2);
    expect(s.phase).toBe('round');
    expect(s.gains).toEqual([250, 500, 750, 1000]);
    expect(s.scores).toEqual(s.gains);
  });

  it('tells who made a meme right after it, if the room wants that', () => {
    let s = shown({ reveal: 'each' });
    s = close(s);
    expect(s.phase).toBe('verdict');
    expect(viewFor(s, 0).entry!.by).toHaveLength(1);
    expect(close(s)).toMatchObject({ phase: 'show', at: 1 });
  });

  it('doubles the last round where the rules say so', () => {
    let s = match({ rounds: 2, finale: true });
    s = close(rateAll(close(sendAll(s)), () => 5));
    s = rateAll(close(sendAll(s)), () => 5);
    expect(s.gains).toEqual([2000, 2000, 2000, 2000]);
    expect(s.scores).toEqual([3000, 3000, 3000, 3000]);
  });

  it('counts nothing in a room that plays for fun', () => {
    let s = shown({ mode: 'relax' });
    expect(errorOf(s, { type: 'rate', seat: 0, n: 4 })).toBe('wrongPhase');
    while (s.phase === 'show') s = close(s);
    expect(s).toMatchObject({ phase: 'round', scores: [0, 0, 0, 0] });
  });
});

describe('passing half-made memes on', () => {
  it('locks the first line, credits both and never hands a meme back to its author', () => {
    let s = match({ mode: 'relay' });
    s = close(sendAll(s));
    expect(s).toMatchObject({ phase: 'write', step: 2 });
    s.desks.forEach((d, seat) => {
      expect(d.base!.by).not.toBe(seat);
      expect(d.offers).toEqual([d.base!.meme.tpl]);
    });
    expect(new Set(s.desks.map((d) => d.base!.by)).size).toBe(4);
    // The view does not give the first author away.
    expect(viewFor(s, 0).desk!.base).not.toHaveProperty('by');
    const first = s.desks[0]!.base!;
    s = send(s, 0, 'the rest');
    expect(s.desks[0]!.meme!.boxes.map((b) => b.s)).toEqual([first.meme.boxes[0]!.s, 'the rest']);
    s = close(send(send(send(s, 1), 2), 3));
    expect(s.entries.every((e) => e.by.length === 2)).toBe(true);
    s = rateAll(s, () => 5);
    expect(s.gains).toEqual([1000, 1000, 1000, 1000]);
  });

  it('starts somebody afresh when there is nothing to pass on', () => {
    const s = close(send(send(match({ mode: 'relay' }), 0), 1));
    expect(s.step).toBe(2);
    const fresh = s.desks.filter((d) => !d.base);
    expect(fresh).toHaveLength(2);
    expect(fresh.every((d) => d.offers.length === 1)).toBe(true);
  });

  it('needs three people', () => {
    expect(match({ mode: 'relay' }, 2).rules.mode).toBe('mix');
  });
});

describe('what a seat may see', () => {
  it('hides what the others are making', () => {
    const s = send(send(match(), 0, 'secret of zero'), 1, 'secret of one');
    const v = viewFor(s, 1);
    expect(JSON.stringify(v)).not.toContain('secret of zero');
    expect(v.desk!.meme!.boxes[0]!.s).toBe('secret of one');
    expect(v.ready).toEqual([true, true, false, false]);
  });

  it('shows a meme without its author and without the votes of others', () => {
    let s = close(sendAll(match()));
    const author = s.entries[0]!.by[0]!;
    const [a, b] = [0, 1, 2, 3].filter((i) => i !== author);
    s = play(s, { type: 'rate', seat: a!, n: 5 }).state;
    const v = viewFor(s, b!);
    expect(v.entry).toMatchObject({ by: null, mine: false, vote: null, votes: null });
    expect(v.ready[a!]).toBe(true);
    expect(viewFor(s, a!).entry!.vote).toBe(5);
    expect(viewFor(s, author).entry!.mine).toBe(true);
    expect(v.entries).toEqual([]);
  });

  it('names every picture of the round as soon as they are shown, so that they are there in time', () => {
    const s = close(sendAll(match()));
    expect([...viewFor(s, 0).pictures].sort()).toEqual(s.entries.map((e) => e.meme.tpl).sort());
  });
});

describe('the end', () => {
  const whole = (r: Partial<Rules> = {}): GameState => {
    let s = match({ rounds: 2, ...r });
    while (s.phase !== 'over') s = s.phase === 'write' ? close(sendAll(s)) : s.phase === 'show' ? rateAll(s, (author, judge) => (judge === 0 ? 1 : Math.min(5, author + 2))) : close(s);
    return s;
  };

  it('keeps the best meme of everybody and hands out prizes', () => {
    const s = whole();
    const v = viewFor(s, 0);
    expect(v.best.map((e) => e.by![0]).sort()).toEqual([0, 1, 2, 3]);
    expect(v.best[0]!.points).toBe(Math.max(...v.best.map((e) => e.points!)));
    expect(v.prizes.find((p) => p.id === 'strict')?.seat).toBe(0);
    expect(v.prizes.map((p) => p.id)).toContain('crown');
  });

  it('can be brought about early by the host', () => {
    const s = close(rateAll(close(sendAll(match({ rounds: 5 }))), () => 4));
    expect(play(s, { type: 'end' }).state).toMatchObject({ phase: 'over', scores: [750, 750, 750, 750] });
  });

  it('gives no prizes for fun', () => {
    expect(viewFor(whole({ mode: 'relax' }), 0).prizes).toEqual([]);
  });
});

describe('coming late', () => {
  it('finds a place at once and writes along', () => {
    const s = grow(match())!;
    expect(s.desks).toHaveLength(5);
    expect(s.desks[4]!.offers).toHaveLength(1);
    expect(s.scores).toEqual([0, 0, 0, 0, 0]);
    const seen = close(sendAll(s));
    expect(seen.entries).toHaveLength(5);
  });

  it('may rate what is being shown', () => {
    let s = grow(close(sendAll(match())))!;
    expect(s.desks[4]!.offers).toEqual([]);
    s = play(s, { type: 'rate', seat: 4, n: 3 }).state;
    expect(rateAll(s, () => 3).gains).toEqual([500, 500, 500, 500, 0]);
  });

  it('waits outside where the rules say so', () => {
    expect(grow(match({ late: false }))).toBeNull();
  });
});

describe('what comes from guests', () => {
  it('only lets the host move the evening on', () => {
    const raw = { type: 'next', key: '1' };
    expect(memes.claim(raw, 1, false)).toBeNull();
    expect(memes.claim(raw, 0, true)).toEqual({ type: 'close', key: '1' });
    expect(memes.claim({ type: 'end' }, 1, false)).toBeNull();
    expect(memes.claim({ type: 'close', key: '1' }, 0, true)).toBeNull();
  });

  it('puts every action on the seat it came from', () => {
    expect(memes.claim({ type: 'rate', seat: 3, n: 4 }, 1, false)).toEqual({ type: 'rate', seat: 1, n: 4 });
    expect(memes.claim({ type: 'send', seat: 3, meme: { tpl: '../x' } }, 1, false)).toBeNull();
  });

  it('cuts a meme down to what can be drawn', () => {
    const m = cleanMeme({ tpl: 'cat-box', sheet: 'moon', extra: 1, boxes: [{ s: 'a\u202eb\u0000', x: 99, z: -4, a: 725, f: 'x', c: 'url(x)', k: 1 }, { s: '   ' }, null, ...Array(20).fill({ s: 'y' })] })!;
    expect(m.sheet).toBe('over');
    expect(m).not.toHaveProperty('extra');
    expect(m.boxes[0]).toEqual({ s: 'ab', x: 1.2, y: 0.5, w: 0.8, a: 5, z: 0.018, f: 'classic', c: '#ffffff', k: 'outline', al: 'c' });
    expect(m.boxes.length).toBeLessThanOrEqual(MAX_BOXES);
    expect(cleanMeme({ tpl: 'cat-box', boxes: Array(8).fill({ s: 'z'.repeat(400) }) })!.boxes.reduce((n, b) => n + b.s.length, 0)).toBeLessThanOrEqual(600);
  });

  it('mends saved rules', () => {
    expect(memes.cleanRules(null)).toEqual(DEFAULT_RULES);
    const r = memes.cleanRules({ mode: 'x', rounds: 99, packs: [], own: [{ id: 'nope' }], write: 60 }) as Rules;
    expect(r).toMatchObject({ mode: DEFAULT_RULES.mode, rounds: DEFAULT_RULES.rounds, packs: DEFAULT_RULES.packs, own: [], write: 60 });
  });
});

describe('sheets', () => {
  const info = { w: 640, h: 480, slots: [{ x: 0.5, y: 0.1, w: 0.9, h: 0.2 }] };
  it('makes room for a caption outside the picture', () => {
    expect(sheetOf('over', info)).toEqual({ w: 640, h: 480, at: { x: 0, y: 0, w: 640, h: 480 } });
    for (const id of ['top', 'bottom', 'poster'] as const) {
      const s = sheetOf(id, info);
      expect(s.h).toBeGreaterThan(480 + 60);
      const [cap] = startBoxes(info, id);
      // The caption stands on the strip and not on the picture.
      const y = cap!.y * s.h;
      expect(y < s.at.y || y > s.at.y + s.at.h).toBe(true);
    }
  });
  it("keeps the template's own places where they are on the picture", () => {
    const s = sheetOf('top', info);
    const b = startBoxes(info, 'top')[1]!;
    expect((b.y * s.h - s.at.y) / s.at.h).toBeCloseTo(0.1, 2);
  });
});

describe('pictures or GIFs', () => {
  const own = [{ id: '~aaaaaaaaaaa', w: 400, h: 300, slots: [] }];
  it('deals only the kind that was asked for', () => {
    expect(pool({ packs: ['classic', 'gifs'], own, moving: 'moving' })).not.toContain(own[0]!.id);
    expect(pool({ packs: ['classic', 'gifs'], own, moving: 'still' })).toContain(own[0]!.id);
    expect(lacksKind({ packs: ['classic', 'gifs'], own, moving: 'moving' })).toBe(false);
  });
  it('says so when there is nothing of that kind, and deals what there is', () => {
    expect(lacksKind({ packs: ['classic'], own, moving: 'moving' })).toBe(true);
    expect(pool({ packs: ['classic'], own, moving: 'moving' }).length).toBeGreaterThan(1);
  });
});
