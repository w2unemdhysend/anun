import { effect } from '@preact/signals';
import { showOn } from '../../app/live';
import { act } from '../../app/session';
import { settings } from '../../app/settings';
import { modal } from '../../app/state';
import { sfx } from '../../audio/sfx';
import type { Arena } from '../../scene/arena';
import { footOf, type Landing, type Room } from '../../scene/landing';
import { stickers } from '../../stickers/pack';
import { banner } from '../../ui/fx';
import type { GameMessage, Stage } from '../types';
import { deedsOf } from './deeds';
import { ENDLESS, isAgent, isCaptain, teamOf, type Color, type GameEvent, type PlayerView, type Team } from './engine';
import { shatter, shock } from './fx';
import { clock, keyShown, results, tx, view } from './state';
import { canGuess } from './ui/Board';

type Message = GameMessage<PlayerView, GameEvent>;

const TONES = ['red', 'blue', 'green'] as const;
/** Faces for the three moments worth one. */
const FACES = {
  gift: ['facepalm', 'oops-i-did-it-again', 'stare'],
  sweep: ['shades', 'party'],
  black: ['freaked-out', 'instant-regret-with-hands-on-head'],
};
/** When the tile lies face up, in ms after the event. The sounds count the same way. */
const LANDED = 240;

export const mayAct = (v: PlayerView): boolean => canGuess(v) || (v.phase === 'clue' && isCaptain(v.role) && teamOf(v.role) === v.team);

/** Turns what the host reports into flips, rings, sounds and words. */
export function mountSpy(arena: Arena): Stage<PlayerView, GameEvent> {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (ms: number, run: () => void): void => {
    const id = setTimeout(() => {
      timers.delete(id);
      run();
    }, ms);
    timers.add(id);
  };

  // The table is only the ground the board stands on.
  arena.reset(2, []);
  arena.sync([0, 0], [], 0, []);
  arena.relayout(true);
  arena.ring.visible(false);
  arena.spotlight(null);
  keyShown.value = true;

  const boxOf = (selector: string): DOMRect | null => {
    const box = document.querySelector(selector)?.getBoundingClientRect();
    return box?.width ? box : null;
  };
  const middle = (b: DOMRect): { x: number; y: number } => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  const seatPx = (seat: number): { x: number; y: number } => {
    const box = boxOf(`.spy [data-seat="${seat}"] .face`);
    return box ? middle(box) : { x: innerWidth / 2, y: innerHeight - 40 };
  };
  /** The board fills the middle: what is left is the ground around it that no plate covers. */
  const room = (seat: number, lying: readonly Landing[]): Room => {
    const [w, h, rim] = [innerWidth, innerHeight, 6];
    const flat = arena.flat;
    const plates = [...document.querySelectorAll('.spy-tally, .crew-plate, .spy-banner, .spy-board, .spy-dock, .spy-aside > *, .corner')].map((el) => el.getBoundingClientRect());
    return {
      near: seatPx(seat),
      within: [{ x: rim, y: rim }, { x: w - rim, y: rim }, { x: w - rim, y: h - rim }, { x: rim, y: h - rim }],
      taken: [...plates.filter((b) => b.width > 0).map((b) => ({ x: b.x, y: b.y, w: b.width, h: b.height })), ...lying.map((s) => footOf(s, flat))],
      size: Math.max(66, Math.min(150, Math.min(w, h) * 0.2)),
      flat,
    };
  };
  const say = (text: string, tone: Parameters<typeof banner>[1], ms = 1100): void => {
    const b = boxOf('.spy-board');
    if (b) banner(text, tone, ms, { x: b.x, y: b.y, w: b.width, h: b.height });
  };
  const react = (seat: number, moment: keyof typeof FACES): void => {
    if (!settings.value.auto) return;
    const faces = FACES[moment];
    const url = stickers.value.find((s) => s.id === faces[Math.floor(Math.random() * faces.length)])?.url;
    if (url) showOn(seat, url);
  };
  const tint = (v: PlayerView, power: number): void => arena.recolor(v.phase === 'over' ? (v.outcome?.winner ?? -1) : v.team, power);
  const nameOf = (v: PlayerView, team: Team): string => (v.teams.length === 1 ? tx.value.ours : tx.value.teams[team]!.name);

  function reveal(e: Extract<GameEvent, { t: 'reveal' }>): void {
    sfx.flip();
    const own = e.color === e.team;
    if (own) sfx.hit(e.hits);
    else if (e.color === 3) sfx.thud();
    else if (e.color === 4) sfx.blackout();
    else sfx.alarm();
    later(LANDED, () => {
      const box = boxOf(`.spy [data-tile="${e.tile}"]`);
      if (!box) return;
      const at = middle(box);
      arena.impact(e.color === 4 ? 1.3 : own ? 0.35 : e.color === 3 ? 0.15 : 0.6);
      if (e.color === 4) {
        shatter(at, box.width, box.height);
        say(tx.value.table.blackHit, 'ink', 1500);
        react(e.seat, 'black');
        return;
      }
      if (e.color !== 3) shock(at, e.color as Color, Math.max(box.width, 90) * 1.5);
      if (e.sweep) {
        say(tx.value.table.sweep, 'yellow');
        react(e.seat, 'sweep');
      } else if (!own && e.color !== 3) {
        say(tx.value.table.wrong(tx.value.teams[e.color as Team]!.short), TONES[e.color as Team]);
        react(e.seat, 'gift');
      }
    });
  }

  function play(v: PlayerView, events: GameEvent[]): void {
    let at = 0;
    for (const e of events) {
      const when = at;
      switch (e.t) {
        case 'start':
          sfx.shockwave(false);
          later(120, () => {
            say(tx.value.table.starts(nameOf(v, e.team)), TONES[e.team], 1500);
            if (mayAct(v)) sfx.myTurn();
          });
          break;
        case 'clue':
          sfx.transmit();
          later(60, () => say((e.count === ENDLESS ? e.word : `${e.word} ${e.count}`).toUpperCase(), TONES[e.team]));
          if (mayAct(v)) later(420, () => sfx.myTurn());
          break;
        case 'reveal':
          reveal(e);
          at += 1100;
          break;
        case 'out':
          later(when, () => say(tx.value.table.knocked(nameOf(v, e.team)), 'ink', 1200));
          at += 1000;
          break;
        case 'turn':
          later(when, () => {
            tint(v, 0.3);
            if (mayAct(v)) {
              sfx.myTurn();
              say(tx.value.table.yourClue, TONES[e.team]);
            }
          });
          break;
        case 'over':
          later(when + 250, () => {
            const team = teamOf(v.role);
            tint(v, 0.6);
            results.value = 'open';
            // Those who only watch celebrate with the winners.
            if (e.outcome.winner !== null && (team === null || team === e.outcome.winner)) sfx.win();
            else sfx.lose();
          });
      }
    }
  }

  // The last five seconds of my own turn are audible.
  const ticks = effect(() => {
    const c = clock.value;
    const v = view.peek();
    if (!c || !v || !mayAct(v)) return;
    const left = c.end - performance.now();
    const ids = [5, 4, 3, 2, 1].filter((s) => left > s * 1000).map((s) => setTimeout(() => sfx.tick(s <= 2), left - s * 1000));
    return () => ids.forEach(clearTimeout);
  });

  const push = (m: Message): void => {
    const v = m.view;
    if (m.resync || m.events.some((e) => e.t === 'start')) {
      timers.forEach(clearTimeout);
      timers.clear();
      results.value = 'none';
      keyShown.value = true;
    }
    view.value = v;
    clock.value = m.left === null ? null : { end: m.at + m.left, total: Math.max(m.left, v.rules.timer * 1000) };
    if (m.resync || m.events.some((e) => e.t === 'start')) tint(v, 0.3);
    if (m.resync) {
      if (v.phase === 'over') results.value = 'open';
      return;
    }
    play(v, m.events);
  };

  /** Arrows walk over the tiles that are still closed; Enter is a click, as everywhere. */
  const walk = (dx: number, dy: number): void => {
    const tiles = [...document.querySelectorAll<HTMLButtonElement>('.spy [data-tile]')];
    const board = document.querySelector('.spy-board');
    if (!tiles.length || !board) return;
    const cols = getComputedStyle(board).gridTemplateColumns.split(' ').length;
    const rows = Math.ceil(tiles.length / cols);
    let i = tiles.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return tiles.find((b) => !b.disabled)?.focus();
    for (let step = 0; step < tiles.length; step++) {
      const x = ((i % cols) + dx + cols) % cols;
      const y = (Math.floor(i / cols) + dy + rows) % rows;
      i = y * cols + x;
      if (tiles[i] && !tiles[i]!.disabled) return tiles[i]!.focus();
    }
  };

  return {
    push,
    deeds: deedsOf,
    seatPx,
    room,
    bare: true,
    key: (e) => {
      const v = view.peek();
      if (!v || modal.peek() || results.peek() === 'open') return false;
      const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
      if (arrow && canGuess(v)) {
        walk(...arrow);
        return true;
      }
      if (e.code === 'KeyK' && v.key && v.phase !== 'over') {
        keyShown.value = !keyShown.value;
        sfx.toggle(keyShown.value);
        return true;
      }
      const mine = v.votes[v.me];
      if (e.code === 'KeyR' && !e.repeat && isAgent(v.role) && canGuess(v) && mine != null) {
        act({ type: 'reveal', tile: mine });
        return true;
      }
      return false;
    },
    dispose: () => {
      ticks();
      timers.forEach(clearTimeout);
      timers.clear();
      arena.recolor(-1, 0);
      view.value = null;
      clock.value = null;
      results.value = 'none';
    },
  };
}
