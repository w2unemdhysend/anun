import { computed, signal } from '@preact/signals';
import { useLayoutEffect } from 'preact/hooks';
import type { Arena } from '../../../scene/arena';
import type { Mesa } from '../../../scene/mesa';
import { calm } from '../../../app/settings';
import { sfx } from '../../../audio/sfx';
import { view } from '../state';
import type { SoundId } from '../forge/kit';
import { rectOf } from '../../../ui/TableWindow';
import { Smithy } from './smithy';

/** Where the page wants the picture to stand. The table follows it. null: nobody has said so yet. */
export const mesa = signal<Mesa | null>(null);
/** What lies on the table of this match. */
export const bench: { smithy: Smithy | null; strike(power: number): void } = { smithy: null, strike: () => {} };

let users = 0;
/** Puts the things of a forge on the table, once for everybody who asks. The function that comes back takes them away again. */
export function layBench(arena: Arena): () => void {
  if (!users++) {
    const smithy = new Smithy(arena);
    arena.host(smithy);
    bench.smithy = smithy;
    bench.strike = (power) => {
      arena.strike(power);
      arena.impact(power * 0.5);
    };
  }
  let mine = true;
  return () => {
    if (!mine) return;
    mine = false;
    if (--users) return;
    arena.host(null);
    bench.smithy?.dispose();
    bench.smithy = null;
    bench.strike = () => {};
  };
}

/** Room for people on both sides of the picture. The styles ask the same. */
const ROOMY = '(min-width: 1041px) and (min-height: 561px)';
const query = typeof matchMedia === 'undefined' ? null : matchMedia(ROOMY);
export const roomy = signal(!!query?.matches);
query?.addEventListener('change', () => (roomy.value = query.matches));

/** Everybody sits around the table. While somebody writes, or where the scores stand beside the picture, there is no room for that. */
export const around = computed(() => {
  const v = view.value;
  if (!v || !roomy.value) return false;
  if (v.phase === 'write') return !!v.desk?.sent;
  return v.phase !== 'round' || v.rules.mode === 'relax';
});

/** What one screen asks of the table. A screen that lies on top of another one decides. */
interface Claim {
  top: boolean;
  mesa: Mesa;
  /** Width of the picture that stands there, null for no stand. */
  stand: number | null;
}
const claims: Claim[] = [];
/** Gives the table to whoever asked last. Also after somebody outside of the match has used the stand. */
export function settle(): void {
  const c = claims.find((it) => it.top) ?? claims.at(-1);
  if (!c) return;
  mesa.value = c.mesa;
  bench.smithy?.stand(c.stand);
}
/** Calls `measure` now and whenever one of these elements has got another size or place. */
function follow(els: readonly Element[], measure: () => void): () => void {
  measure();
  const watch = new ResizeObserver(measure);
  for (const el of els) watch.observe(el);
  // The same size can still be another place.
  addEventListener('resize', measure);
  return () => {
    watch.disconnect();
    removeEventListener('resize', measure);
  };
}
/** Asks for the table as long as `measure` returns something, until the function that comes back is called. */
function claim(top: boolean, els: readonly Element[], measure: () => Omit<Claim, 'top'> | null): () => void {
  let mine: Claim | null = null;
  const drop = (): void => void (mine && claims.splice(claims.indexOf(mine), 1));
  const leave = follow(els, () => {
    const next = measure();
    if (!next) return;
    drop();
    claims.push((mine = { top, ...next }));
    settle();
  });
  return () => {
    leave();
    drop();
    settle();
  };
}

/**
 * Puts the table under `box`. `picture` is the shape of what stands there, and the stand gets its width from it; without one there is
 * no stand. `desk` is what lies in front.
 */
export function useBoard(box: () => Element | null | undefined, { picture = null, desk, seats = 0 }: { picture?: number | null; desk?: () => Element | null; seats?: number }): void {
  const n = around.value ? seats : 0;
  useLayoutEffect(() => {
    const el = box();
    if (!el) return;
    const front = desk?.();
    return claim(false, front ? [el, front] : [el], () => {
      const board = rectOf(el);
      if (board.w < 60 || board.h < 60) return null;
      return { mesa: { board, desk: front ? rectOf(front) : null, seats: n }, stand: picture === null ? null : Math.min(board.w, board.h * picture) };
    });
  }, [picture, n]);
}

/** The colours of the first, second and third step. */
const METALS = ['#e9a32c', '#aca6bb', '#c26f3b'] as const;
/** The lowest step comes first and the winner's last. In seconds, by place. */
export const RISES: Record<number, number> = { 1: 1.1, 2: 0.65, 3: 0.2 };

/**
 * The podium of the results as steps on the table. The page lays them out and writes on their fronts: every `li` has a class with its
 * place, and in it lie `.mf-champ`, seen on the upper side of the step, and `.mf-step`, its front.
 */
export function usePodium(box: () => HTMLElement | null, on: boolean): void {
  useLayoutEffect(() => {
    const el = box();
    if (!on || !el) return;
    const steps = [...el.querySelectorAll('li')];
    const places = steps.map((li) => Number(/p(\d)/.exec(li.className)?.[1] ?? 3));
    const leave = claim(true, [el], () => {
      const board = rectOf(el);
      return board.w < 60 ? null : { mesa: { board, desk: null, seats: 0, beside: 0.2 }, stand: null };
    });
    const build = follow([el], () => {
      const { smithy } = bench;
      if (!smithy) return;
      smithy.podium(
        steps.map((li, i) => {
          const { x, width, bottom } = li.getBoundingClientRect();
          const h = li.querySelector<HTMLElement>('.mf-step')!.offsetHeight;
          const top = li.querySelector<HTMLElement>('.mf-champ')!.offsetHeight + 12;
          return { x, y: bottom - h, w: width, h, top, tone: METALS[places[i]! - 1]!, wait: RISES[places[i]!]! };
        }),
      );
    });
    const lift = (li: HTMLElement, up: number, seen: number): void => {
      li.style.setProperty('--up', `${up}`);
      li.style.setProperty('--seen', `${seen}`);
    };
    const still = calm.peek() || !bench.smithy;
    for (const li of steps) lift(li, still ? 1 : 0, still ? 1 : 0);
    // Where the table is not drawn for some reason, nobody waits for it.
    const late = setTimeout(() => steps.forEach((li) => lift(li, 1, 1)), 6000);
    if (bench.smithy) {
      bench.smithy.lifts = (i, up, soon) => steps[i] && lift(steps[i], up, Math.max(0, Math.min(1, 1 - (soon - 0.05) / 0.2)));
      const last = places.indexOf(1);
      bench.smithy.raised = (i) => {
        bench.strike(places[i] === 1 ? 0.9 : 0.4);
        sfx.thud();
        if (i === last) bench.smithy?.cheer();
      };
    }
    return () => {
      clearTimeout(late);
      build();
      leave();
      if (!bench.smithy) return;
      bench.smithy.lifts = bench.smithy.raised = () => {};
      bench.smithy.podium([]);
    };
  }, [on]);
}

/** How hard the table is hit by what is heard in a forging animation. */
const BLOWS: Partial<Record<SoundId, number>> = { hammer: 0.42, bighammer: 1, press: 0.8, stamp: 0.7, boom: 1.1, latch: 0.16, coin: 0.14, zap: 0.2 };
export const blow = (sound: SoundId, share = 1): void => {
  const power = BLOWS[sound];
  if (power) bench.strike(power * share);
};
