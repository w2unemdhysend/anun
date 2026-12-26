import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { calm } from '../../../../app/settings';
import type { ForgeId } from '../../../../profile/design';
import { runForge } from '../../forge';
import type { Meme, OwnTemplate } from '../../meme';
import { blow } from '../../table/ground';
import { printMeme } from '../MemeCanvas';
import { Pic } from './bits';

/** A meme that is being forged, the way its author likes it. After that it is a meme like any other. A tap skips the rest. */
export const Hero = ({ meme, info, forge, hint, quiet = false, done }: { meme: Meme; info: OwnTemplate; forge: ForgeId; hint?: string; /** Nothing is heard, and the table hardly shakes. */ quiet?: boolean; done: () => void }) => {
  const stage = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [forging, setForging] = useState(true);
  const stop = useRef<(() => void) | null>(null);
  // Its stage has the meme in the middle and reaches to the edges of the window: a hammer that comes from outside is not cut off.
  useLayoutEffect(() => {
    const place = (): void => {
      const [c, b, pic] = [stage.current, box.current!.getBoundingClientRect(), box.current!.querySelector('.meme')];
      if (!c || !pic) return;
      const at = pic.getBoundingClientRect();
      const [x, y] = [at.x + at.width / 2, at.y + at.height / 2];
      const [w, h] = [Math.max(x, innerWidth - x), Math.min(Math.max(y, at.height * 0.75), innerHeight - y + 60)];
      Object.assign(c.style, { left: `${x - w - b.x}px`, top: `${y - h - b.y}px`, width: `${w * 2}px`, height: `${h * 2}px` });
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    let mine = true;
    const end = (): void => {
      if (!mine) return;
      setForging(false);
      done();
    };
    void printMeme(meme, info, 1200)
      .then((print) => {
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
    <div class={`mf-hero ${forging ? 'forging' : ''}`} ref={box}>
      <Pic meme={meme} info={info} still={forging} />
      {forging && <canvas ref={stage} title={hint} aria-hidden="true" onClick={() => stop.current?.()} />}
    </div>
  );
};
