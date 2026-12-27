import { tube } from '../app/nav';
import type { Screen } from '../app/route';
import { settings } from '../app/settings';
import { screen, staging } from '../app/state';
import { sfx } from '../audio/sfx';
import { CARTRIDGES } from '../games';
import { css, type Pose } from './camera';
import { held } from './Room';
import { between, flight, glide, lies, poseOf, pushed, seat, SEATED, type Hold, type Plan, type Shot } from './roomPlan';
import { drawn } from './tube';

/**
 * From the table into a game and back. The hand puts the cartridge into the console, the television goes over to the game,
 * and the camera moves on until its glass is the window. What is seen on the glass is no picture of the game: it is the
 * game, drawn into the television by the same camera. Only transforms and opacity move.
 */
const PICK = 1250;
const SEAT = 760;
const FALL = 260;
/** Nothing but static, at least for so long. */
const STATIC = 240;
const FLY = 1650;
/** So long before it ends nothing of the room can be seen any more. */
const LAST = 70;
const RISE = 520;
/** The way back is a little shorter: nobody waits for anything there. */
const AWAY = 1150;
const HOME = 1200;
/** Whoever has seen it presses anything, and the rest goes by quickly. */
const HURRY = 3.5;
const STEPS = 30;
const RISING = 'cubic-bezier(.2,.75,.3,1)';

const film = (f: (k: number) => Keyframe): Keyframe[] => Array.from({ length: STEPS + 1 }, (_, i) => f(i / STEPS));

/** The room as Hub.tsx has furnished it. */
export const furnished: { plan: Plan | null } = { plan: null };

export function mountJourney(): void {
  const root = document.documentElement;
  const plain = tube.play;
  const byId = (id: string): HTMLElement => document.getElementById(id)!;
  /** The game: the table, everything written over it, and the effects. */
  const layers = ['stage', 'ui', 'fx'].map(byId);
  const pane = document.createElement('div');
  pane.id = 'pane';
  pane.setAttribute('aria-hidden', 'true');
  pane.innerHTML = '<i class="pane-half"></i><i class="pane-half"></i><i class="pane-static"></i><i class="pane-lines"></i><i class="pane-beam"></i><i class="tv-shine"></i>';
  document.body.append(pane);
  const [upper, lower, fuzz, lines, beam, shine] = [...pane.children] as HTMLElement[] as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];

  let rate = 1;
  let running: Animation[] = [];
  const play = (el: Element | null | undefined, frames: Keyframe[], duration: number, more: KeyframeAnimationOptions = {}): void => {
    if (!el) return;
    const a = el.animate(frames, { duration, fill: 'both', easing: 'linear', ...more });
    a.playbackRate = rate;
    running.push(a);
  };
  /** Runs on the same clock as the pictures, so that hurrying shortens it, too. A page in the background has no such clock. */
  const wait = (ms: number): Promise<unknown> => {
    const a = pane.animate([{ visibility: 'visible' }, { visibility: 'visible' }], ms);
    a.playbackRate = rate;
    running.push(a);
    return Promise.race([a.finished.catch(() => {}), new Promise((done) => setTimeout(done, ms + 700))]);
  };
  const hurry = (): void => {
    rate = HURRY;
    for (const a of running) a.updatePlaybackRate(rate);
  };

  const begin = (): void => {
    rate = 1;
    root.toggleAttribute('data-tube', true);
    window.addEventListener('pointerdown', hurry);
    window.addEventListener('keydown', hurry);
    if (!root.style.getPropertyValue('--static')) root.style.setProperty('--static', `url(${speckle()})`);
  };
  const end = (): void => {
    window.removeEventListener('pointerdown', hurry);
    window.removeEventListener('keydown', hurry);
    staging.value = false;
    for (const a of running) a.cancel();
    running = [];
    delete root.dataset.journey;
    for (const name of ['data-power', 'data-tube', 'data-there']) root.toggleAttribute(name, false);
  };

  const find = (selector: string): HTMLElement | null => document.querySelector(`#room ${selector}`);
  const chosen = (): number => Math.max(0, CARTRIDGES.findIndex((c) => c.id === settings.peek().game));
  const cartOf = (i: number): Element | null | undefined => document.querySelectorAll('#room .gc')[i]?.firstElementChild;
  const shadeOf = (i: number): Element | null | undefined => document.querySelectorAll('#room .gc')[i]?.lastElementChild;

  const move = (plan: Plan, a: Shot, b: Shot, ms: number, more?: KeyframeAnimationOptions): void => play(find('.den-cam'), film((k) => ({ transform: css(poseOf(plan, between(a, b, glide(k)))) })), ms, more);
  const carry = (i: number, path: (k: number) => Hold, ms: number, more?: KeyframeAnimationOptions): void => play(cartOf(i), film((k) => ({ transform: held(path(k)) })), ms, more);

  /** Draws something that belongs to the window onto the glass. (x, y) is its corner in the window, in the size of the window. */
  const onGlass = ({ lens, glass, w, h }: Plan, pose: Pose, x: number, y: number): string =>
    `translate(${lens.x - x}px, ${lens.y - y}px) perspective(${lens.far}px) ${css(pose)} translate3d(${glass.x + (x - w / 2) * glass.share}px, ${glass.y + (y - h / 2) * glass.share}px, ${glass.z}px) scale(${glass.share})`;
  /** The game and the pane over it go where the glass goes. */
  const project = (plan: Plan, a: Shot, b: Shot, ms: number): void => {
    const { glass, w, h } = plan;
    const [pw, ph] = [glass.w / glass.share, glass.h / glass.share];
    const [x, y] = [(w - pw) / 2, (h - ph) / 2];
    Object.assign(pane.style, { left: `${x}px`, top: `${y}px`, width: `${pw}px`, height: `${ph}px`, borderRadius: `${pw * 0.045}px / ${pw * 0.05}px`, boxShadow: `0 0 0 ${pw * 0.02}px #160a09` });
    const near = plan.shots.screen.zoom;
    const shots = film(() => ({})).map((_, i) => between(a, b, glide(i / STEPS)));
    for (const el of layers) play(el, shots.map((s) => ({ transform: onGlass(plan, poseOf(plan, s), 0, 0) })), ms);
    // Close to the glass its round corners have to leave the window.
    play(
      pane,
      shots.map((s) => {
        const out = 1 + 0.09 * glide(Math.max(0, 1 - Math.log(near / s.zoom) / 0.5));
        return { transform: `${onGlass(plan, poseOf(plan, s), x, y)} translate(${pw / 2}px, ${ph / 2}px) scale(${out}) translate(${-pw / 2}px, ${-ph / 2}px)` };
      }),
      ms,
    );
  };
  const hold = (els: readonly HTMLElement[], opacity: number): void => els.forEach((el) => play(el, [{ opacity }, { opacity }], 1));

  const enter = async (plan: Plan, swap: () => void): Promise<void> => {
    const i = chosen();
    const { rest, look, screen: close } = plan.shots;
    begin();
    root.dataset.journey = 'hand';

    // The hand takes it, wherever the mouse has already raised it to.
    const cart = cartOf(i);
    const m = new DOMMatrix(cart ? getComputedStyle(cart).transform : '');
    const from: Hold = { ...lies(plan, i), y: m.m42, pitch: (Math.acos(Math.min(1, Math.max(-1, m.m22))) * 180) / Math.PI };
    sfx.rustle();
    sfx.whoosh();
    move(plan, rest, look, PICK + 150);
    carry(i, (k) => flight(plan, i, k, from), PICK);
    play(shadeOf(i), [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 1.4 }], PICK * 0.5);
    await wait(PICK - 40);

    carry(i, (k) => seat(plan, k), SEAT);
    play(find('.deck3'), [{ transform: 'none' }, { transform: 'none', offset: SEATED - 0.04 }, { transform: 'translateY(4px)', offset: SEATED + 0.02 }, { transform: 'none' }], SEAT);
    await wait(SEAT * SEATED - 75);
    sfx.insert();
    await wait(SEAT * (1 - SEATED) + 75);
    root.toggleAttribute('data-power', true);
    await wait(170);

    // What was on the television falls into a line, and the camera sets off.
    staging.value = true;
    root.dataset.journey = 'glass';
    hold(layers, 0);
    hold([upper, lower, fuzz, lines, beam, shine], 0);
    sfx.tubeOff();
    move(plan, look, close, FLY);
    project(plan, look, close, FLY);
    play(find('.tv-picture'), [{ transform: 'none' }, { transform: 'scaleY(.5)', offset: 0.5 }, { transform: 'scaleY(.004)', offset: 0.98 }, { transform: 'scaleY(0)' }], FALL, { easing: 'cubic-bezier(.5,0,.9,.6)' });
    play(find('.tv-beam'), [{ opacity: 0 }, { opacity: 1, offset: 0.7 }, { opacity: 1 }], FALL);
    await wait(FALL);
    hold([upper, lower], 1);
    play(fuzz, [{ opacity: 0 }, { opacity: 1 }], 90);
    play(shine, [{ opacity: 1 }, { opacity: 1 }], 1);
    sfx.tubeOn();
    await wait(60);
    swap();
    await Promise.all([drawn(), wait(STATIC)]);
    hold(layers, 1);

    // And out of the static comes the game.
    play(beam, [{ opacity: 1 }, { opacity: 0 }], RISE * 0.7);
    play(upper, [{ transform: 'none' }, { transform: 'translateY(-101%)' }], RISE, { easing: RISING });
    play(lower, [{ transform: 'none' }, { transform: 'translateY(101%)' }], RISE, { easing: RISING });
    play(fuzz, [{ opacity: 1 }, { opacity: 0.4, offset: 0.35 }, { opacity: 0 }], RISE * 1.6);
    play(lines, [{ opacity: 0.55 }, { opacity: 0.4, offset: 0.6 }, { opacity: 0 }], FLY - FALL - STATIC - 60);
    play(shine, [{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], FLY - FALL - STATIC - 60);
    await wait(FLY - FALL - STATIC - 60 - LAST);
    // The game covers the window by now. Standing still so near, the room would be painted once more, many times its size: a third of a second.
    root.toggleAttribute('data-there', true);
    await wait(LAST);
    end();
  };

  const leave = async (swap: () => void): Promise<void> => {
    begin();
    root.dataset.journey = 'glass';
    staging.value = true;
    // The room stands behind the game now, and nobody sees it yet.
    for (let i = 0; i < 4 && !(furnished.plan && find('.den-cam')); i++) await drawn();
    const { plan } = furnished;
    if (!plan || !find('.den-cam')) {
      end();
      return plain(swap, false);
    }
    const i = chosen();
    const { rest, look, screen: close } = plan.shots;
    root.toggleAttribute('data-power', true);
    carry(i, () => pushed(plan, 1), 1);
    play(shadeOf(i), [{ opacity: 0 }, { opacity: 0 }], 1);
    play(find('.tv-picture'), [{ transform: 'scaleY(0)' }, { transform: 'scaleY(0)' }], 1);
    hold([upper, lower, fuzz, beam], 0);
    play(lines, [{ opacity: 0 }, { opacity: 0.4 }], AWAY * 0.7);
    play(shine, [{ opacity: 0 }, { opacity: 1 }], AWAY * 0.7);
    move(plan, close, look, AWAY);
    project(plan, close, look, AWAY);
    sfx.whoosh();
    await wait(AWAY - FALL);
    sfx.tubeOff();
    hold([upper, lower], 1);
    play(upper, [{ transform: 'translateY(-101%)' }, { transform: 'none' }], FALL, { easing: 'cubic-bezier(.5,0,.9,.6)' });
    play(lower, [{ transform: 'translateY(101%)' }, { transform: 'none' }], FALL, { easing: 'cubic-bezier(.5,0,.9,.6)' });
    play(beam, [{ opacity: 0 }, { opacity: 1, offset: 0.8 }, { opacity: 1 }], FALL);
    await wait(FALL);

    swap();
    staging.value = false;
    hold(layers, 0);
    hold([upper, lower, fuzz, lines, beam, shine], 0);
    root.dataset.journey = 'hand';
    root.toggleAttribute('data-power', false);
    play(find('.tv-picture'), [{ transform: 'scaleY(.004)' }, { transform: 'none' }], RISE, { easing: RISING });
    play(find('.tv-beam'), [{ opacity: 1 }, { opacity: 0 }], RISE * 0.7);
    sfx.tubeOn();
    move(plan, look, rest, HOME, { delay: 160 });
    carry(i, (k) => pushed(plan, 1 - glide(k)), 380);
    await wait(360);
    carry(i, (k) => flight(plan, i, 1 - k), HOME - 200);
    play(shadeOf(i), [{ opacity: 0, scale: 1.4 }, { opacity: 0, scale: 1.4, offset: 0.5 }, { opacity: 1, scale: 1 }], HOME - 200);
    await wait(HOME - 200);
    sfx.slap(0.22);
    end();
  };

  tube.play = (swap: () => void, calm: boolean, to?: Screen) => {
    const { plan } = furnished;
    const here = screen.peek() === 'hub';
    if (!calm && here && to === 'menu' && plan && find('.den-cam')) void enter(plan, swap);
    else if (!calm && !here && to === 'hub') void leave(swap);
    else plain(swap, calm);
  };
}

/** One tile of static, drawn once. */
function speckle(): string {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const d = g.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 26 + Math.random() ** 2.2 * 150;
    d.data.set([v * 0.92, v * 0.95, v * 1.08, 255], i);
  }
  g.putImageData(d, 0, 0);
  return c.toDataURL();
}
