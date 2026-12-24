import { useEffect, useRef } from 'preact/hooks';
import { calm } from '../app/settings';
import type { ThemeId } from '../scene/palette';
import type { Sheet } from '../scene/window';

/** Pictures a second: as many as an old game had. */
const PACE = 9;
const done = new Map<ThemeId, Sheet>();

/** A small window onto the pixel world of an arena: the same pixels that stand around the table, as alive as there. */
export const WorldArt = ({ id }: { id: ThemeId }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const still = calm.value;
  useEffect(() => {
    let timer = 0;
    let gone = false;
    // The painter is loaded only for those who come to look.
    void import('../scene/window').then(({ W, H, paintWindow, drawWindow }) => {
      const g = ref.current?.getContext('2d');
      if (!g || gone) return;
      const out = new ImageData(W, H);
      const next = (): void => {
        let sheet = done.get(id);
        if (!sheet) done.set(id, (sheet = paintWindow(id)));
        if (!document.hidden) g.putImageData(drawWindow(sheet, still ? 0 : performance.now() / 1000, out), 0, 0);
        if (!still) timer = window.setTimeout(next, 1000 / PACE);
      };
      timer = window.setTimeout(next, 30);
    }, () => {});
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [id, still]);
  return <canvas ref={ref} width={160} height={96} class="world-art" aria-hidden="true" />;
};
