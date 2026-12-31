import { useEffect, useMemo, useRef } from 'preact/hooks';
import { shown } from '../app/profile';
import { t } from '../app/settings';
import { FORGE, paintForge } from '../games/memes/forge';
import { TEMPLATES, type Template } from '../games/memes/catalog';
import { startBoxes, type Meme } from '../games/memes/meme';
import { ForgeTable } from '../games/memes/ui/ForgeTable';
import '../games/memes/ui/look';
import { printMeme } from '../games/memes/ui/MemeCanvas';
import type { ForgeId } from '../profile/design';
import { strikes } from './strikes';

/** What is forged where there is no real meme at hand. */
const SAMPLE = 'drake';
type Sample = { meme: Meme; info: Template };

function sampleOf(words: readonly string[]): Sample {
  const info = TEMPLATES[SAMPLE] ?? Object.values(TEMPLATES)[0]!;
  return { info, meme: { tpl: info.id, sheet: 'over', boxes: startBoxes(info, 'over').slice(0, words.length).map((b, i) => ({ ...b, s: words[i]! })) } };
}

/** The studio's look at the way memes are forged: it plays once for every choice, and again when somebody taps it. */
export const ForgeWindow = () => {
  const words = t.value.design.forgeSample;
  const sample = useMemo(() => sampleOf(words), [words]);
  const { forge } = shown.value;
  return <ForgeTable now={{ key: `${forge} ${strikes.value}`, ...sample, way: forge }} onClick={() => strikes.value++} />;
};

/** All pictures of the list show the same meme, so it is printed once. */
const prints = new Map<readonly string[], Promise<HTMLCanvasElement>>();
function printOf(words: readonly string[]): Promise<HTMLCanvasElement> {
  let print = prints.get(words);
  if (!print) {
    const { meme, info } = sampleOf(words);
    prints.set(words, (print = printMeme(meme, info, 480)));
    // Without a connection it is asked for again the next time.
    print.catch(() => prints.delete(words));
  }
  return print;
}
/** Until the picture is there, and where it cannot be had: a sheet of paper. */
let paper: HTMLCanvasElement | null = null;
function blank(): HTMLCanvasElement {
  if (paper) return paper;
  paper = document.createElement('canvas');
  [paper.width, paper.height] = [240, 240];
  const g = paper.getContext('2d')!;
  g.fillStyle = '#f0e2c4';
  g.fillRect(0, 0, 240, 240);
  g.strokeStyle = '#7a2a1c';
  g.lineWidth = 6;
  g.strokeRect(15, 15, 210, 210);
  return paper;
}

/** One moment of an animation, for the list. */
export const ForgeThumb = ({ id }: { id: ForgeId }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const words = t.value.design.forgeSample;
  useEffect(() => {
    let mine = true;
    const paint = (print: HTMLCanvasElement): void => void (mine && ref.current && paintForge(ref.current, id, print, FORGE[id].still, false, 0.8));
    paint(blank());
    printOf(words).then(paint, () => undefined);
    return () => void (mine = false);
  }, [id, words]);
  return <canvas ref={ref} class="tile-art forge-thumb" aria-hidden="true" />;
};
