import { signal } from '@preact/signals';
import type { FunctionComponent, VNode } from 'preact';
import { useEffect } from 'preact/hooks';

/** Halves of the game that nobody needs in the first seconds. They come quietly after the start, or as soon as they are to be shown. */
const halves = new Set<() => Promise<void>>();
/** Milliseconds until something that did not come is asked for again. */
export const AGAIN = 2000;

export interface Half<M> {
  /** Settles when it is there or could not be had; then the next call asks again. */
  load(): Promise<void>;
  here(): M | null;
  /** One of its components, to be used as if it had always been there. `Meanwhile` stands in its place until then. */
  part<P extends object = object>(pick: (m: M) => FunctionComponent<P>, Meanwhile?: FunctionComponent): (props?: P) => VNode | null;
}

/** Several components that are loaded in one piece. `quiet: false` leaves it until somebody opens what is in it. */
export function half<M extends object>(get: () => Promise<M>, { quiet = true } = {}): Half<M> {
  const all = signal<M | null>(null);
  let coming: Promise<void> | null = null;
  const load = (): Promise<void> =>
    (coming ??= get().then(
      (m) => void (all.value = m),
      () => void (coming = null),
    ));
  if (quiet) halves.add(load);
  return {
    load,
    here: () => all.peek(),
    part: <P extends object>(pick: (m: M) => FunctionComponent<P>, Meanwhile?: FunctionComponent) => (props?: P) => {
      const m = all.value;
      useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const go = (): void => void load().then(() => void (all.peek() ?? (timer = setTimeout(go, AGAIN))));
        go();
        return () => clearTimeout(timer);
      }, []);
      if (!m) return Meanwhile ? <Meanwhile /> : null;
      const Part = pick(m);
      return <Part {...(props as P)} />;
    },
  };
}

/** Brings everything that is still missing. */
export const loadLater = async (): Promise<void> => void (await Promise.all([...halves].map((load) => load())));
