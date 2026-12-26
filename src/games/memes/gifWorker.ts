import type { GifMovie, Told } from './gif';
import { filming } from './gifWrite';

/** Writes a GIF in its own thread, so that nothing on the page stands still meanwhile. */
const here = globalThis as unknown as { onmessage: (e: MessageEvent<GifMovie>) => void; postMessage(data: Told, pass?: Transferable[]): void };
here.onmessage = ({ data }) => {
  const work = filming(data);
  for (;;) {
    const { done, value } = work.next();
    if (done) return here.postMessage({ file: value }, [value.buffer as ArrayBuffer]);
    here.postMessage({ k: value });
  }
};
here.postMessage({ k: 0 });
