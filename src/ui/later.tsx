import { signal } from '@preact/signals';
import type { FunctionComponent, VNode } from 'preact';
import { useEffect } from 'preact/hooks';

/** Parts of the game that nobody needs in the first seconds. They come right after the start, or as soon as they are to be shown. */
const parts = new Set<() => Promise<void>>();
const AGAIN = 2000;

export interface Later<P> {
  (props?: P): VNode | null;
  load(): Promise<void>;
  here(): boolean;
}

export function later<P extends object = object>(get: () => Promise<FunctionComponent<P>>): Later<P> {
  const part = signal<FunctionComponent<P> | null>(null);
  let coming: Promise<void> | null = null;
  const load = (): Promise<void> =>
    (coming ??= get().then(
      (Part) => void (part.value = Part),
      () => void (coming = null),
    ));
  parts.add(load);
  const Later = (props?: P): VNode | null => {
    const Part = part.value;
    useEffect(() => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const go = (): void => void load().then(() => void (part.peek() ?? (timer = setTimeout(go, AGAIN))));
      go();
      return () => clearTimeout(timer);
    }, []);
    return Part && <Part {...(props as P)} />;
  };
  return Object.assign(Later, { load, here: () => part.peek() !== null });
}

/** Brings everything that is still missing. */
export const loadLater = async (): Promise<void> => void (await Promise.all([...parts].map((load) => load())));
