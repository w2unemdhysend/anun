import type { ForgeId } from '../../../profile/design';
import { paintForge } from '.';

/**
 * The first time a graphics card meets a new mixture of gradient, clipping and glow it stops everything for a tenth of a second or
 * two. These moments hold every mixture there is in the twenty ways (measured one after the other in a fresh browser).
 */
export const FIRST: readonly (readonly [way: ForgeId, moment: number])[] = [['anvil', 0.05], ['anvil', 0.8], ['press', 0.05], ['press', 0.65], ['kiln', 0.2], ['layers', 0.2], ['meteor', 0.02], ['meteor', 0.86]];

const frame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));

/** Paints them once behind the loading screen, so that nobody has to wait for them in the game. `enough` ends it early. */
export async function warmForge(host: HTMLElement, tell: (share: number) => void, enough = (): boolean => false): Promise<void> {
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1' });
  const meme = document.createElement('canvas');
  meme.width = meme.height = 600;
  const g = meme.getContext('2d')!;
  g.fillStyle = '#8a5a3c';
  g.fillRect(0, 0, 600, 600);
  host.append(canvas);
  for (const [i, [way, moment]] of FIRST.entries()) {
    if (enough()) break;
    paintForge(canvas, way, meme, moment, false, 0.42, true);
    // One for the picture to be sent, one for it to be there.
    await frame();
    await frame();
    tell((i + 1) / FIRST.length);
  }
  canvas.remove();
}
