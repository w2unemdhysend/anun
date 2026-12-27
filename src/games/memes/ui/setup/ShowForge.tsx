import { useEffect, useRef, useState } from 'preact/hooks';
import { calm } from '../../../../app/settings';
import { modal, studio, workshop } from '../../../../app/state';
import { TEMPLATES } from '../../catalog';
import { bare, SHOW_WAYS, SHOWCASE } from '../../showcase';
import { ForgeTable, type Forged } from '../ForgeTable';
import { printMeme } from '../MemeCanvas';
import { Source } from '../Source';

/** How long a finished meme stands there. */
const REST = 3400;

/** Goes through a list in random order, and never shows the same thing twice in a row. */
function* around<T>(list: readonly T[]): Generator<T, never> {
  let last: T | undefined;
  for (;;) {
    const deck = [...list].sort(() => Math.random() - 0.5);
    if (deck.length > 1 && deck[0] === last) deck.push(deck.shift()!);
    for (const it of deck) yield (last = it);
  }
}

/** Forges one famous picture after another next to the choices of the menu, each in another way. There is no word on them, and no sound. */
export const ShowForge = () => {
  const [now, setNow] = useState<Forged | null>(null);
  const go = useRef<{ next(): void; rest(ms: number): void } | null>(null);
  useEffect(() => {
    const [ways, pictures] = [around(SHOW_WAYS), around(SHOWCASE)];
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
      const info = TEMPLATES[pictures.next().value]!;
      const meme = bare(info.id);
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
  }, []);
  // In Eye-Comfort one finished meme stands there, and stays.
  return (
    <ForgeTable now={now} quiet plain cls="mfr-show" done={() => !calm.peek() && go.current?.rest(REST + Math.min(now?.info.ms ?? 0, 1500))}>
      {now && <Source id={now.meme.tpl} />}
    </ForgeTable>
  );
};
