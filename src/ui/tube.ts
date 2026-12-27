import { tube } from '../app/nav';
import { glow } from '../app/settings';
import { sfx } from '../audio/sfx';

/**
 * An old television between the shelf of cartridges and a game: the picture folds into a line, the line into a dot,
 * and the next picture opens the same way back. Only transforms and opacity move, so a phone's compositor does all of it.
 */
const FOLD = 290;
const PINCH = 200;
const DARK = 90;
const LINE = 140;
const OPEN = 380;
/** Eye-Comfort: a plain cross-fade through a dark, warm grey. */
const FADE = [260, 360] as const;

const FLAT = 'scaleY(.004)';
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
/** Until the browser has drawn the new screen. A page in the background gets no frames, so it does not wait for them for long. */
export const drawn = (): Promise<unknown> => Promise.race([new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))), wait(120)]);

export function mountTube(): void {
  const root = document.documentElement;
  const box = document.createElement('div');
  box.id = 'tube';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<i class="tube-wash"></i><i class="tube-lines"></i><i class="tube-beam"></i><i class="tube-dot"></i>';
  document.body.append(box);
  const [wash, lines, beam, dot] = [...box.children] as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  /** The loading screen is part of the picture for as long as it stands there. */
  const picture = ['load', 'room', 'stage', 'ui', 'fx'].flatMap((id) => document.getElementById(id) ?? []);

  let running: Animation[] = [];
  const move = (els: HTMLElement[], frames: Keyframe[], duration: number, easing = 'linear'): void => {
    for (const el of els) running.push(el.animate(frames, { duration, easing, fill: 'forwards' }));
  };
  const clear = (): void => {
    for (const a of running) a.cancel();
    running = [];
  };
  /** Nothing of the old picture is left, and nothing is squeezed: the new screen can measure itself. */
  const blank = (): void => {
    clear();
    move(picture, [{ opacity: 0 }, { opacity: 0 }], 1);
  };
  const start = (calm: boolean): void => {
    box.className = calm ? 'calm' : '';
    root.toggleAttribute('data-tube', true);
  };
  const stop = (): void => {
    clear();
    root.toggleAttribute('data-tube', false);
  };

  const off = async (): Promise<void> => {
    const g = glow.peek();
    sfx.tubeOff();
    move(picture, [{ transform: 'none' }, { transform: 'scaleY(.55)', offset: 0.5 }, { transform: FLAT }], FOLD, 'cubic-bezier(.5,0,.9,.6)');
    move([wash], [{ transform: 'none', opacity: 0 }, { transform: 'scaleY(.55)', opacity: 0.25 * g, offset: 0.5 }, { transform: FLAT, opacity: g }], FOLD, 'cubic-bezier(.5,0,.9,.6)');
    move([beam], [{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], FOLD);
    await wait(FOLD);
    move([...picture, wash], [{ opacity: 0 }, { opacity: 0 }], 1);
    move([beam], [{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'scaleX(.01)', offset: 0.6 }, { opacity: 0, transform: 'scaleX(.001)' }], PINCH, 'cubic-bezier(.4,0,.6,1)');
    move([dot], [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)', offset: 0.6 }, { opacity: 1, transform: 'scale(.25)' }], PINCH);
    await wait(PINCH);
  };

  const on = async (): Promise<void> => {
    const g = glow.peek();
    sfx.tubeOn();
    move([beam], [{ opacity: 1, transform: 'scale(.002,1)' }, { opacity: 1, transform: 'none' }], LINE, 'cubic-bezier(.2,.7,.3,1)');
    await wait(LINE);
    const rise = 'cubic-bezier(.15,.8,.3,1)';
    move(picture, [{ opacity: 1, transform: FLAT }, { opacity: 1, transform: 'scaleY(1.015)', offset: 0.8 }, { opacity: 1, transform: 'none' }], OPEN, rise);
    move([wash], [{ opacity: 0.9 * g, transform: FLAT }, { opacity: 0.2 * g, transform: 'none', offset: 0.7 }, { opacity: 0, transform: 'none' }], OPEN, rise);
    move([lines], [{ opacity: 0.5 }, { opacity: 0.18, offset: 0.35 }, { opacity: 0.4, offset: 0.5 }, { opacity: 0 }], OPEN);
    move([beam], [{ opacity: 0.8 }, { opacity: 0 }], OPEN * 0.6);
    await wait(OPEN);
  };

  const wake = async (calm: boolean): Promise<void> => {
    await drawn();
    if (calm) {
      clear();
      sfx.tubeOn();
      move([box], [{ opacity: 1 }, { opacity: 0 }], FADE[1], 'ease-in-out');
      await wait(FADE[1]);
    } else {
      await wait(DARK);
      await on();
    }
    stop();
  };

  tube.play = (swap, calm) => {
    start(calm);
    void (async () => {
      if (calm) {
        sfx.tubeOff();
        move([box], [{ opacity: 0 }, { opacity: 1 }], FADE[0], 'ease-in-out');
        await wait(FADE[0]);
      } else {
        await off();
        blank();
      }
      swap();
      await wake(calm);
    })();
  };
  tube.on = (calm) => {
    start(calm);
    if (!calm) blank();
    void wake(calm);
  };
}
