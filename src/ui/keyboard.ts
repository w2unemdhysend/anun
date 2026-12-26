import { useEffect, useState } from 'preact/hooks';

/** Chrome on Android tells a page that asked for it how tall its keyboard is. Safari shrinks the visual viewport instead. */
type Keys = EventTarget & { overlaysContent: boolean; boundingRect: DOMRect };

/** While somebody types on a phone, the keyboard covers the foot of the page: the game makes room for it. */
export function useAboveKeyboard(): (on: boolean) => void {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!typing) return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    const keys = (navigator as Navigator & { virtualKeyboard?: Keys }).virtualKeyboard;
    if (keys) keys.overlaysContent = true;
    const fit = (): void => {
      const tall = Math.max(keys?.boundingRect.height ?? 0, vv ? innerHeight - vv.height - vv.offsetTop : 0);
      root.toggleAttribute('data-typing', tall > 80);
      root.style.setProperty('--keyboard', `${Math.max(0, tall)}px`);
    };
    fit();
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    keys?.addEventListener('geometrychange', fit);
    return () => {
      vv?.removeEventListener('resize', fit);
      vv?.removeEventListener('scroll', fit);
      keys?.removeEventListener('geometrychange', fit);
      root.removeAttribute('data-typing');
      root.style.removeProperty('--keyboard');
    };
  }, [typing]);
  return setTyping;
}
