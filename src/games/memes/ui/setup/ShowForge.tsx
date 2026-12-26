import { useEffect, useRef, useState } from 'preact/hooks';
import { calm } from '../../../../app/settings';
import { modal, studio, workshop } from '../../../../app/state';
import { FORGES, type ForgeId } from '../../../../profile/design';
import { ALL_TEMPLATES, type Template } from '../../catalog';
import { fit } from '../../letters';
import { sheetOf, startBoxes, type Meme } from '../../meme';
import { tx } from '../../state';
import { ForgeTable, type Forged } from '../ForgeTable';
import { printMeme } from '../MemeCanvas';

/** How long a finished meme stands there. */
const REST = 2600;

/** Goes through a list in random order, and never shows the same thing twice in a row. */
function* around<T>(list: readonly T[]): Generator<T, never> {
  let last: T | undefined;
  for (;;) {
    const deck = [...list].sort(() => Math.random() - 0.5);
    if (deck.length > 1 && deck[0] === last) deck.push(deck.shift()!);
    for (const it of deck) yield (last = it);
  }
}

/** Somebody's words in the first place that the template has for them. */
function caption(info: Template, words: string, g: CanvasRenderingContext2D): Meme {
  const [box] = startBoxes(info, 'over');
  if (!box) return { tpl: info.id, sheet: 'over', boxes: [] };
  const sheet = sheetOf('over', info);
  const said = { ...box, s: words };
  return { tpl: info.id, sheet: 'over', boxes: [{ ...said, z: fit(g, said, sheet.w, (info.slots[0]?.h ?? 0.2) * info.h, box.z) }] };
}

/** Forges one meme after another next to the choices of the menu, each in another way. It makes no sound. */
export const ShowForge = () => {
  const [now, setNow] = useState<Forged | null>(null);
  const words = tx.value.setup.show;
  const go = useRef<{ next(): void; rest(ms: number): void } | null>(null);
  useEffect(() => {
    const pen = document.createElement('canvas').getContext('2d')!;
    const [ways, pictures, lines] = [around<ForgeId>(FORGES), around(ALL_TEMPLATES), around(words)];
    let gone = false;
    let count = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Nobody sees it, or something lies on top of it.
    const covered = (): boolean => document.hidden || !!(workshop.peek() ?? studio.peek() ?? modal.peek());
    const rest = (ms: number): void => {
      clearTimeout(timer);
      timer = setTimeout(next, ms);
    };
    const next = async (): Promise<void> => {
      if (gone) return;
      if (count && covered()) return rest(700);
      const info = pictures.next().value;
      const meme = caption(info, lines.next().value, pen);
      const there = await printMeme(meme, info, 600).catch(() => null);
      if (gone) return;
      // A picture that could not be fetched: the next one, after a breath.
      if (!there) return rest(1500);
      setNow({ key: `${++count}`, meme, info, way: ways.next().value });
    };
    go.current = { next, rest };
    void next();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [words]);
  // In Eye-Comfort one finished meme stands there, and stays.
  return <ForgeTable now={now} quiet cls="mfr-show" done={() => !calm.peek() && go.current?.rest(REST + Math.min(now?.info.ms ?? 0, 1500))} />;
};
