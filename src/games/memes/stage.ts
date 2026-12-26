import { effect } from '@preact/signals';
import { act } from '../../app/session';
import { modal } from '../../app/state';
import { sfx } from '../../audio/sfx';
import type { Arena } from '../../scene/arena';
import { footOf, type Landing, type Room } from '../../scene/landing';
import { banner } from '../../ui/fx';
import type { GameMessage, Stage } from '../types';
import { deedsOf } from './deeds';
import { templateIn, type GameEvent, type PlayerView } from './engine';
import { drawingOf } from './art';
import { freshId, tonight } from './own';
import { clock, draft, results, tx, view } from './state';
import { bench, layBench, mesa } from './table/ground';
import { SWEEP } from './ui/show/Dealt';

type Message = GameMessage<PlayerView, GameEvent>;

/** Whether the game waits for this player. */
export const mayAct = (v: PlayerView): boolean => {
  if (v.phase === 'write') return !v.desk?.sent;
  return v.phase === 'show' && !!v.entry && !v.entry.mine && !v.ready[v.me];
};

/** Turns what the host reports into sounds and words. The screens themselves follow the signals. */
export function mountMemes(arena: Arena): Stage<PlayerView, GameEvent> {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (ms: number, run: () => void): void => {
    const id = setTimeout(() => {
      timers.delete(id);
      run();
    }, ms);
    timers.add(id);
  };

  // No cards here: on the table stand the pictures of the page, and around them lies what belongs to a forge.
  arena.reset(2, []);
  arena.sync([0, 0], [], 0, []);
  arena.relayout(true);
  arena.ring.visible(false);
  arena.spotlight(null);
  const clear = layBench(arena);
  const smithy = bench.smithy!;
  // A forge may have been on show before the match.
  smithy.stack(0);
  smithy.vote(0);
  smithy.left = () => {
    const c = clock.peek();
    return c && !results.peek() ? Math.max(0, Math.min(1, (c.end - performance.now()) / c.total)) : null;
  };
  const follow = effect(() => arena.setMesa(mesa.value));

  const boxOf = (selector: string): DOMRect | null => {
    for (const el of document.querySelectorAll(selector)) {
      const box = el.getBoundingClientRect();
      if (box.width) return box;
    }
    return null;
  };
  const seatPx = (seat: number): { x: number; y: number } => {
    const box = boxOf(`.mf [data-seat="${seat}"] .face`);
    return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : { x: innerWidth / 2, y: innerHeight - 40 };
  };
  /** Stickers lie around the picture, never on it: everybody wants to read what is written there. */
  const room = (seat: number, lying: readonly Landing[]): Room => {
    const [w, h, rim] = [innerWidth, innerHeight, 6];
    const flat = arena.flat;
    const plates = [...document.querySelectorAll('.mf-bar, .mf-crowd li, .mf [data-plate], .corner')].map((el) => el.getBoundingClientRect());
    return {
      near: seatPx(seat),
      within: [{ x: rim, y: rim }, { x: w - rim, y: rim }, { x: w - rim, y: h - rim }, { x: rim, y: h - rim }],
      taken: [...plates.filter((b) => b.width > 0).map((b) => ({ x: b.x, y: b.y, w: b.width, h: b.height })), ...lying.map((s) => footOf(s, flat))],
      size: Math.max(66, Math.min(150, Math.min(w, h) * 0.2)),
      flat,
    };
  };
  const say = (text: string, tone: Parameters<typeof banner>[1], ms = 1100): void => {
    const b = boxOf('.mf-main');
    if (b) banner(text, tone, ms, { x: b.x, y: b.y, w: b.width, h: b.height });
  };

  function play(v: PlayerView, events: GameEvent[]): void {
    for (const e of events) {
      switch (e.t) {
        case 'start':
          sfx.shockwave(false);
          break;
        case 'round':
          later(200, () => {
            say(e.n === 1 ? tx.value.start : e.last ? tx.value.lastRound : tx.value.round(e.n, v.rules.rounds), 'yellow', 1200);
            sfx.myTurn();
          });
          break;
        case 'pass':
          sfx.whoosh();
          smithy.shuffle();
          later(700, () => smithy.stack(0));
          later(200, () => say(tx.value.passed, 'blue', 1300));
          break;
        case 'sent':
          // A player's own sheet leaves when it has been forged.
          if (e.seat !== v.me) {
            sfx.pop(4);
            smithy.send(seatPx(e.seat));
          }
          break;
        case 'rated':
          if (e.seat !== v.me) sfx.pop(1);
          break;
        case 'verdict': {
          const votes = v.entry?.votes?.filter((n) => n !== null) ?? [];
          smithy.open(votes);
          const mean = votes.reduce((a, b) => a + b, 0) / (votes.length || 1);
          smithy.heat((mean - 1) / 4);
          later(260, () => bench.strike(0.1 + mean * 0.12));
          break;
        }
        case 'show':
          if (e.at === 0) {
            smithy.shuffle();
            say(tx.value.showing, 'yellow', 1000);
          }
          break;
        case 'over':
          results.value = true;
          if (Math.max(...v.scores) > 0 && v.scores[v.me] === Math.max(...v.scores)) sfx.win();
          break;
        default:
      }
    }
  }

  /** What has to lie on the table in this phase, whatever was seen of it before. */
  const furnish = (v: PlayerView, anew: boolean): void => {
    if (v.phase === 'write') {
      const sent = v.ready.filter(Boolean).length;
      if (anew || smithy.sheetCount > sent) smithy.stack(sent);
      smithy.vote(0);
      smithy.heat(0);
    } else if (v.phase === 'show') {
      // One of them stands there already.
      const [n, seen] = [v.total - v.at - 1, v.at];
      if (anew) smithy.stack(n, seen);
      else if (smithy.sheetCount !== n) {
        smithy.stack(n, smithy.seenCount);
        // The last one is still on its way over there.
        later(SWEEP, () => view.peek()?.phase === 'show' && view.peek()!.at === v.at && smithy.stack(n, seen));
      }
      const rates = v.rules.mode !== 'relax';
      const old = view.peek();
      // A player's own token comes from the mark they have pressed. Those of the others just drop: nobody has to know whose is missing.
      const key = !anew && old?.key === v.key && !old.ready[v.me] && v.ready[v.me] && !v.entry?.mine ? boxOf('.mf-scale .on') : null;
      smithy.vote(rates ? v.ready.filter(Boolean).length - (v.rules.mode === 'relay' ? 0 : 1) : 0, key && { x: key.x + key.width / 2, y: key.y });
      smithy.heat(0);
    } else {
      if (v.phase !== 'verdict') {
        smithy.stack(0);
        smithy.vote(0);
        const best = v.entries[0]?.verdict?.mean;
        smithy.heat(best ? (best - 1) / 4 : 0.2);
      }
    }
  };

  /** Everything that has been on screen can still be saved afterwards. */
  const remember = (v: PlayerView): void => {
    const fresh = v.entries.flatMap((e) => {
      const info = templateIn(v.rules, e.meme.tpl);
      return info ? [{ id: freshId(), meme: e.meme, info, at: Date.now() }] : [];
    });
    tonight.value = [...fresh, ...tonight.peek()].slice(0, 120);
  };

  // The last five seconds are audible while something is still to be done.
  const ticks = effect(() => {
    const c = clock.value;
    const v = view.peek();
    if (!c || !v || !mayAct(v)) return;
    const left = c.end - performance.now();
    const ids = [5, 4, 3, 2, 1].filter((s) => left > s * 1000).map((s) => setTimeout(() => view.peek() && mayAct(view.peek()!) && sfx.tick(s <= 2), left - s * 1000));
    return () => ids.forEach(clearTimeout);
  });

  return {
    push: (m: Message) => {
      const v = m.view;
      furnish(v, m.resync);
      if (m.resync || m.events.some((e) => e.t === 'start')) {
        timers.forEach(clearTimeout);
        timers.clear();
        results.value = false;
      }
      const same = view.peek()?.key === v.key && clock.peek();
      view.value = v;
      const left = m.left === null ? null : { end: m.at + m.left, total: Math.max(m.left, v.phase === 'write' ? v.rules.write * 1000 : v.phase === 'show' ? v.rules.rate * 1000 : m.left) };
      // Every message says how much time is left. The clock only starts anew when it really is another one.
      if (!left || !same || Math.abs(same.end - left.end) > 400) clock.value = left;
      // Nobody waits for a picture that is about to be needed.
      for (const id of v.pictures) {
        const info = templateIn(v.rules, id);
        if (info) void drawingOf(info).catch(() => null);
      }
      if (m.resync) {
        if (v.phase === 'over') results.value = true;
        return;
      }
      if (m.events.some((e) => e.t === 'results')) remember(v);
      play(v, m.events);
    },
    deeds: deedsOf,
    seatPx,
    room,
    bare: true,
    key: (e) => {
      const v = view.peek();
      if (!v || modal.peek() || results.peek()) return false;
      const n = Number(/^(?:Digit|Numpad)([1-5])$/.exec(e.code)?.[1] ?? 0);
      if (v.phase === 'show' && v.rules.mode !== 'relax' && v.entry && !v.entry.mine) {
        if (n && !e.repeat) {
          sfx.colorTick(n - 1);
          act({ type: 'rate', n });
        }
        // Other digits throw stickers everywhere else. Here a slip of the finger would be a surprise.
        return n > 0 || /^(?:Digit|Numpad)\d$/.test(e.code);
      }
      return false;
    },
    dispose: () => {
      ticks();
      follow();
      mesa.value = null;
      arena.setMesa(null);
      smithy.left = () => null;
      smithy.podium([]);
      clear();
      timers.forEach(clearTimeout);
      timers.clear();
      view.value = null;
      clock.value = null;
      draft.value = null;
      results.value = false;
    },
  };
}
