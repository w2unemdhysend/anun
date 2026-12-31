import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Play } from '../../hud/play';
import { keyName } from '../../player/keys';
import { bags } from '../../words/now';
import { pageOf, PAGES, type PageId } from './desk';

/** Engraved with one line each, on a grid of 24. Where there is no room for words they stand for them. */
const SIGNS: Record<PageId, string> = {
  bag: 'M5 9H19L20.500 20H3.500ZM8.500 9V7A3.500 3.500 0 0 1 15.500 7V9M4.500 13H9.500V15.500H14.500V13H19.500',
  skills: 'M12 2.500L14.500 9.500 21.500 12 14.500 14.500 12 21.500 9.500 14.500 2.500 12 9.500 9.500ZM12 9.500V14.500M9.500 12H14.500',
  ways: 'M12 21.500V13L5 7M12 13L19 7M3 11V5H9M15 5H21V11',
  stones: 'M8 2.500H16L19 7V17L16 21.500H8L5 17V7ZM12 7L15 12 12 17 9 12Z',
  home: 'M4 21.500V11C4 6 7.500 3 12 2.500 16.500 3 20 6 20 11V21.500ZM12 9C14.500 12 15.500 13.500 15.500 16A3.500 3.500 0 0 1 8.500 16C8.500 13.500 9.500 12 12 9Z',
};

/** The slim bar over the five pages of the hero. Each has a key of its own, and the shoulders of a gamepad go from one to the next. */
export const Nav = ({ g }: { g: Play }) => {
  const page = pageOf(g.over.value);
  const bar = useRef<HTMLElement>(null);
  const w = bags.value;
  // Pages that stood here before there was a bar leave room for it (`--bi-nav`, in pixels of the screen).
  useLayoutEffect(() => {
    const el = bar.current!;
    const root = el.closest<HTMLElement>('.va')!;
    const measure = (): void => root.style.setProperty('--bi-nav', `${Math.round(el.getBoundingClientRect().height)}px`);
    measure();
    const eye = new ResizeObserver(measure);
    eye.observe(el);
    return () => {
      eye.disconnect();
      root.style.removeProperty('--bi-nav');
    };
  }, []);
  return (
    <nav ref={bar} class="bi-nav" aria-label={w.bar}>
      <div class="ir-grow">
        {PAGES.map((p) => (
          <button key={p} type="button" class="quiet" aria-current={p === page ? 'page' : undefined} aria-label={w.pages[p]} onClick={() => p !== page && g.goTo(p)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={SIGNS[p]} />
            </svg>
            <span>{w.pages[p]}</span>
            {!g.touch.value && keyName(p) && <kbd aria-hidden="true">{keyName(p)}</kbd>}
          </button>
        ))}
      </div>
    </nav>
  );
};
