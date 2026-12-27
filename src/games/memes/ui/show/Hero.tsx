import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { calm } from '../../../../app/settings';
import type { ForgeId } from '../../../../profile/design';
import { runForge } from '../../forge';
import type { Meme, OwnTemplate } from '../../meme';
import { upright } from '../../../../ui/upright';
import { blow } from '../../table/ground';
import { printMeme } from '../MemeCanvas';
import { Pic } from './bits';

/** A meme that is being forged, the way its author likes it. After that it is a meme like any other. A tap skips the rest. */
export const Hero = ({ meme, info, forge, hint, quiet = false, plain = false, wait = 0, done }: { meme: Meme; info: OwnTemplate; forge: ForgeId; hint?: string; /** Nothing is heard, and the table hardly shakes. */ quiet?: boolean; /** No line in the frame about where the picture is from. */ plain?: boolean; /** Milliseconds until it begins: another meme is still on its way off the stand. */ wait?: number; done: () => void }) => {
  const stage = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'forging' | 'leaving' | 'done'>('forging');
  const forging = state === 'forging';
  const stop = useRef<(() => void) | null>(null);
  // Its stage has the meme in the middle and reaches to the edges of the page, or of the window onto the table:
  // a hammer that comes from outside is not cut off.
  useLayoutEffect(() => {
    const place = (): void => {
      const [c, b, pic] = [stage.current, box.current!.getBoundingClientRect(), box.current!.querySelector('.meme')];
      if (!c || !pic) return;
      const at = pic.getBoundingClientRect();
      const [x, y] = [at.x + at.width / 2, at.y + at.height / 2];
      const room = box.current!.closest('.forge-window')?.getBoundingClientRect() ?? { left: 0, right: innerWidth, bottom: innerHeight };
      const w = Math.max(x - room.left, room.right - x);
      const h = Math.max(y, room.bottom - y);
      Object.assign(c.style, { left: `${x - w - b.x}px`, top: `${y - h - b.y}px`, width: `${w * 2}px`, height: `${h * 2}px` });
    };
    const settle = (): void => upright(place);
    settle();
    const watch = new ResizeObserver(settle);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    let mine = true;
    const end = (): void => {
      if (!mine) return;
      // The last picture of the forge lies on the meme in its frame and melts into it: a GIF is somewhere else by now.
      setState(calm.peek() ? 'done' : 'leaving');
      done();
    };
    void Promise.all([printMeme(meme, info, 1200), new Promise((go) => setTimeout(go, wait))])
      .then(([print]) => {
        const [c, pic] = [stage.current, box.current?.querySelector('.meme')];
        if (!mine || !c || !pic) return;
        // It has to end exactly where the picture is going to be.
        const ratio = print.width / print.height;
        const fill = (): number => Math.max(pic.clientWidth / ratio, pic.clientHeight) / Math.max(1, Math.min(c.clientWidth / ratio, c.clientHeight));
        stop.current = runForge(c, forge, print, { calm: calm.peek(), quiet, fill, table: true, hit: (sound) => blow(sound, quiet ? 0.35 : 1), done: end });
      })
      .catch(end);
    return () => {
      mine = false;
      stop.current?.();
    };
  }, []);
  return (
    <div class={`mf-hero ${{ forging: 'forging', leaving: 'melting', done: '' }[state]}`} ref={box}>
      <Pic meme={meme} info={info} still={forging} bare={plain} />
      {state !== 'done' && <canvas ref={stage} title={hint} aria-hidden="true" onClick={() => stop.current?.()} onAnimationEnd={() => setState('done')} />}
    </div>
  );
};
