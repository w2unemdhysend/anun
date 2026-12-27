import type { ForgeId } from '../../../profile/design';
import { flow, type Box, type Forge, type SoundId } from './kit';
import { ring } from './sounds';
import { anvil } from './ways/anvil';
import { cat } from './ways/cat';
import { clockwork } from './ways/clockwork';
import { conveyor } from './ways/conveyor';
import { crane } from './ways/crane';
import { dragon } from './ways/dragon';
import { folds } from './ways/folds';
import { kiln } from './ways/kiln';
import { laser } from './ways/laser';
import { layers } from './ways/layers';
import { letterpress } from './ways/letterpress';
import { meteor } from './ways/meteor';
import { mint } from './ways/mint';
import { pour } from './ways/pour';
import { press } from './ways/press';
import { quench } from './ways/quench';
import { rollers } from './ways/rollers';
import { runes } from './ways/runes';
import { seal } from './ways/seal';
import { weld } from './ways/weld';

/** The ways a finished meme is made. Which one a player sees is a part of MyDesign. */
export const FORGE: Readonly<Record<ForgeId, Forge>> = { anvil, press, pour, quench, rollers, kiln, crane, laser, weld, mint, conveyor, letterpress, layers, clockwork, runes, cat, folds, meteor, dragon, seal };

/** Where a picture of that shape lies on a stage when everything is done. */
export function restOf(w: number, h: number, ratio: number, fill = 0.86): Box {
  const k = Math.min((w * fill) / ratio, h * fill);
  return { x: (w - k * ratio) / 2, y: (h - k) / 2, w: k * ratio, h: k };
}

/** Paints one moment on a canvas that is `w` by `h` CSS pixels large. */
export function paintForge(canvas: HTMLCanvasElement, id: ForgeId, meme: HTMLCanvasElement, p: number, calm: boolean, fill?: number, table = false): void {
  const g = canvas.getContext('2d')!;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w || !h) return;
  const [bw, bh] = [Math.round(w * dpr), Math.round(h * dpr)];
  if (canvas.width !== bw || canvas.height !== bh) [canvas.width, canvas.height] = [bw, bh];
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.save();
  FORGE[id].draw({ g, w, h, p, meme, rest: restOf(w, h, meme.width / meme.height, fill), calm, table });
  g.restore();
}

/** Plays an animation once. `done` comes at its end, also when it was stopped. */
export function runForge(canvas: HTMLCanvasElement, id: ForgeId, meme: HTMLCanvasElement, { calm = false, quiet = false, fill = () => undefined, table = false, hit, done }: { calm?: boolean; quiet?: boolean; /** How much of the canvas the meme fills. Asked again for every frame, because a window can change. */ fill?: () => number | undefined; /** It is played over a table that is really there. */ table?: boolean; /** Told of every sound, at the moment it is due. */ hit?: (sound: SoundId) => void; done?: () => void } = {}): () => void {
  const forge = FORGE[id];
  const start = performance.now();
  let next = 0;
  let raf = 0;
  let over = false;
  const stop = (): void => {
    if (over) return;
    over = true;
    cancelAnimationFrame(raf);
    clearTimeout(guard);
    paintForge(canvas, id, meme, 1, calm, fill(), table);
    done?.();
  };
  // A hidden tab draws nothing, and the game goes on all the same.
  const guard = setTimeout(stop, forge.ms + 400);
  const frame = (now: number): void => {
    const p = flow(Math.max(0, Math.min(1, (now - start) / forge.ms)));
    while (next < forge.cues.length && forge.cues[next]![0] <= p) {
      if (!quiet) ring(forge.cues[next]![1]);
      hit?.(forge.cues[next]![1]);
      next++;
    }
    if (p >= 1) return stop();
    paintForge(canvas, id, meme, p, calm, fill(), table);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return stop;
}
