import { useEffect, useRef } from 'preact/hooks';
import { theme } from '../../../../app/settings';
import { drawText, lay, lettersReady } from '../../letters';
import type { TextBox } from '../../meme';

type Style = Pick<TextBox, 'f' | 'k'> & { c?: string; up?: boolean };

/** #rrggbb of whatever colour the letters around it have. */
const inkOf = (el: Element): string => {
  const [r = 0, g = 0, b = 0] = (getComputedStyle(el).color.match(/[\d.]+/g) ?? []).map(Number);
  return `#${[r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
};

/** A word in the letters it stands for, as large as its small canvas allows. */
export const Sample = ({ text, style, fill = 0.6 }: { text: string; style: Style; fill?: number }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const scheme = theme.value;
  useEffect(() => {
    const el = ref.current!;
    let here = true;
    const draw = (): void => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!here || !w || !h) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      [el.width, el.height] = [Math.round(w * dpr), Math.round(h * dpr)];
      const g = el.getContext('2d')!;
      g.scale(dpr, dpr);
      const box: TextBox = { s: text, x: 0.5, y: 0.5, w: 1, a: 0, z: (h * fill) / w, f: style.f, k: style.k, c: style.c ?? inkOf(el), al: 'c', ...(style.up && { up: true }) };
      // With a little more than the word itself on one line there is air at both ends.
      while (box.z * w > 7 && lay(g, { ...box, s: `${text} i` }, w).lines.length > 1) box.z *= 0.94;
      drawText(g, box, w, h);
    };
    const watch = new ResizeObserver(draw);
    watch.observe(el);
    void lettersReady().then(draw);
    return () => {
      here = false;
      watch.disconnect();
    };
  }, [text, style.f, style.k, style.c, style.up, fill, scheme]);
  return <canvas ref={ref} class="ed-sample" aria-hidden="true" />;
};
