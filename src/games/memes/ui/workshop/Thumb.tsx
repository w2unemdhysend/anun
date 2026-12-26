import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { lettersReady } from '../../letters';
import { sheetOf, type Meme, type OwnTemplate } from '../../meme';
import type { Pen } from '../../paint';
import { MemeCanvas } from '../MemeCanvas';
import { sampleOf } from './places';
import { Sign } from './signs';

/**
 * A small picture in a list. It is only drawn while it is near the part of the list that can be seen: there are more than
 * a hundred of them, and each one is a canvas. It moves when `moving` says so, the badge tells that it can.
 */
export const Thumb = ({ info, meme, moving = false, label }: { info: OwnTemplate; meme?: Meme; moving?: boolean; label?: string }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current!;
    const eye = new IntersectionObserver((seen) => setNear(seen.at(-1)!.isIntersecting), { root: el.closest('.ws-scroll'), rootMargin: '260px' });
    eye.observe(el);
    return () => eye.disconnect();
  }, []);
  const shown = useMemo<Meme>(() => meme ?? { tpl: info.id, sheet: 'over', boxes: [] }, [meme, info.id]);
  const { w, h } = sheetOf(shown.sheet, info);
  return (
    <span ref={ref} class="ws-thumb" style={{ aspectRatio: `${w} / ${h}`, '--r': w / h }}>
      {near && <MemeCanvas meme={shown} info={info} still={!moving} {...(label !== undefined && { label })} />}
      {!!info.ms && (
        <i class="ws-film">
          <Sign of="film" size={11} />
        </i>
      )}
    </span>
  );
};

/** Whether the picture under the mouse or in focus may move. A finger only taps, so on phones everything stands still. */
export function useLive(): [live: boolean, on: { onPointerEnter(e: PointerEvent): void; onPointerLeave(): void; onFocus(e: FocusEvent): void; onBlur(): void }] {
  const [live, setLive] = useState(false);
  return [
    live,
    {
      onPointerEnter: (e) => e.pointerType === 'mouse' && setLive(true),
      onPointerLeave: () => setLive(false),
      onFocus: (e) => setLive((e.target as HTMLElement).matches(':focus-visible')),
      onBlur: () => setLive(false),
    },
  ];
}

let ruler: Pen | null = null;
/** The template with words in its places. Without them until the typefaces are there, because nothing could be measured. */
export function useSample(info: OwnTemplate, words: readonly string[]): Meme {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let mine = true;
    void lettersReady().then(() => mine && setReady(true));
    return () => void (mine = false);
  }, []);
  return useMemo(() => (ready ? sampleOf((ruler ??= document.createElement('canvas').getContext('2d')!), info, words) : { tpl: info.id, sheet: 'over', boxes: [] }), [ready, info, words]);
}
