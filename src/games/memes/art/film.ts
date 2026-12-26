import type { OwnTemplate } from '../meme';
import type { Draw } from '../paint';

/** It goes on for so long after it was last painted. */
const LINGER = 400;

let stage: HTMLElement | null = null;
/** Some browsers only play films that are a part of the page. Here they are, too small to be seen. */
function backstage(): HTMLElement {
  if (!stage) {
    stage = document.createElement('div');
    stage.setAttribute('aria-hidden', 'true');
    stage.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1';
    document.body.append(stage);
  }
  return stage;
}

/**
 * A clip that is shown from another site. That site lets it be seen but not read, so a canvas with it cannot be saved.
 * It plays only while somebody paints it. All copies on screen show the same moment.
 */
export async function film(url: string, { w, h }: Pick<OwnTemplate, 'w' | 'h'>, patience: number): Promise<{ draw: Draw; free: () => void }> {
  const v = document.createElement('video');
  [v.muted, v.loop, v.playsInline, v.preload, v.tabIndex] = [true, true, true, 'auto', -1];
  v.disableRemotePlayback = true;
  backstage().append(v);
  const load = (): void => {
    v.src = url;
    v.load();
  };
  const free = (): void => {
    v.pause();
    v.removeAttribute('src');
    v.load();
    v.remove();
  };
  await new Promise<void>((done, fail) => {
    const timer = setTimeout(() => fail(new Error(`no answer: ${url}`)), patience);
    v.addEventListener('loadeddata', () => done(), { once: true });
    v.addEventListener('error', () => fail(new Error(url)), { once: true });
    void Promise.resolve().then(load);
    v.addEventListener('loadeddata', () => clearTimeout(timer), { once: true });
  }).catch((e: unknown) => {
    free();
    throw e;
  });

  let painted = 0;
  let nap: ReturnType<typeof setTimeout> | undefined;
  /** Where it has been stopped. */
  let held: number | null = null;
  let there: (() => void) | undefined;

  const sleep = (): void => {
    nap = undefined;
    const left = painted + LINGER - performance.now();
    if (left > 0) nap = setTimeout(sleep, left);
    else v.pause();
  };
  const wake = (): void => {
    painted = performance.now();
    if (held !== null) return;
    if (v.paused) void v.play().catch(() => {});
    nap ??= setTimeout(sleep, LINGER);
  };
  /** The moment it is on its way to. */
  let asked: number | null = null;
  const seek = (): void => {
    if (held === null || v.seeking) return;
    asked = held;
    const at = Math.min(held, 0.999) * v.duration;
    if (Math.abs(v.currentTime - at) < 0.012) return there?.();
    v.currentTime = at;
  };
  v.addEventListener('seeked', () => {
    if (held === null) return;
    there?.();
    // While it was on its way, somebody has asked for another moment.
    if (held !== asked) seek();
  });

  const draw: Draw = (g) => {
    // It was given back to make room, and is needed again.
    if (!v.isConnected) {
      backstage().append(v);
      load();
    }
    wake();
    if (v.readyState >= 2) g.drawImage(v, 0, 0, w, h);
    else {
      g.fillStyle = '#1c1418';
      g.fillRect(0, 0, w, h);
    }
  };
  draw.film = {
    now: () => (v.duration ? Math.min(0.9999, v.currentTime / v.duration) : 0),
    hold: (t, then) => {
      [held, there] = [t, then];
      if (t === null) return wake();
      v.pause();
      seek();
    },
  };
  return { draw, free };
}
